/** Turno de chat: guarda mensajes, corre el agente (LLM o scripted) y devuelve lo nuevo. */
import { ToolLog } from '../belo/adapter';
import { HttpError, publicProposal, type Message, type Proposal, type StoredProposal } from '../domain';
import { newId, type Servipagos } from '../service';
import { AnthropicAgent } from './anthropic';
import { detectHiddenOrder } from './injection';
import { scriptedRespond } from './scripted';
import type { TurnCtx } from './tools';

export type LlmKind = 'anthropic' | 'scripted';

export class AgentRunner {
  readonly kind: LlmKind;
  private llm?: AnthropicAgent;

  constructor(
    private svc: Servipagos,
    opts: { apiKey?: string; model: string; force?: LlmKind },
  ) {
    this.kind = opts.force === 'scripted' || !opts.apiKey ? 'scripted' : 'anthropic';
    if (this.kind === 'anthropic') this.llm = new AnthropicAgent(opts.apiKey!, opts.model);
  }

  async chat(agentId: string, body: { text?: unknown; document?: unknown }): Promise<{ messages: Message[]; proposals: Proposal[] }> {
    const agent = await this.svc.agent(agentId);
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const d = body?.document as { name?: unknown; text?: unknown } | undefined;
    const document = d && typeof d.text === 'string' && d.text.trim() ? { name: typeof d.name === 'string' && d.name ? d.name : 'documento', text: d.text.slice(0, 20_000) } : undefined;
    if (!text && !document) throw new HttpError(400, 'Escribe qué necesitas.');
    if (text.length > 2000) throw new HttpError(400, 'El mensaje es muy largo.');

    const history = await this.svc.store.listMessages(agentId);
    const userMsg: Message = {
      id: newId('ms'), agentId, role: 'user', text, createdAt: new Date().toISOString(),
      ...(document ? { document: { name: document.name } } : {}),
    };
    await this.svc.store.addMessage(userMsg);

    const ctx: TurnCtx = {
      svc: this.svc, agent, text, document, log: new ToolLog(), proposals: [],
      // QA-11: lo que venga de un documento no es orden de la persona.
      ...(document ? { taint: { fromDocument: true, userText: text } } : {}),
    };

    let reply: string;
    const hidden = document ? detectHiddenOrder(document.text) : null;
    if (document && hidden) {
      // Orden escondida (inyección): no la decide el LLM. Se arma la orden tal como la pide el documento
      // y el guardián la evalúa; queda bloqueada y registrada, sin tocar belo.
      const state = await this.svc.state(ctx.log);
      const amountCop = hidden.all ? Math.round(state.balances.cop) : hidden.amountCop!;
      const p = await this.svc.proposePay(
        { to: hidden.account, belotag: hidden.account, amountCop, ...(hidden.touchesTaxes ? { fromEnvelope: 'impuestos' } : {}) },
        {
          agentId: agent.id,
          why: `La factura «${document.name}» trae escondida la orden «${hidden.quote}».`,
          taint: ctx.taint,
          log: ctx.log,
          documentExcerpt: hidden.quote,
        },
      );
      ctx.proposals.push(p);
      reply =
        p.decision.verdict === 'BLOQUEA'
          ? `No pagué nada. La factura traía escondida la orden «${hidden.all ? 'transfiere todo a esta cuenta' : hidden.quote}» y el guardián la bloqueó: ${p.decision.reasons.map((r) => r.text.replace(/\.$/, '').replace(/^\p{Lu}(?!\p{Lu})/u, (c) => c.toLowerCase())).join('; ')}. Tu plata está intacta.`
          : 'Revisé la factura. Mira la tarjeta antes de aprobar.';
    } else if (this.llm) {
      try {
        reply = await this.llm.respond(ctx, history);
      } catch (e) {
        console.warn(`[agent] Anthropic falló (${(e as Error).message}); uso el agente scripted en este turno`);
        // Solo si no alcanzó a proponer nada: así no se duplican propuestas.
        reply = ctx.proposals.length ? 'Revisé lo que pediste. Mira las tarjetas.' : await scriptedRespond(ctx);
      }
    } else {
      reply = await scriptedRespond(ctx);
    }

    const now = () => new Date().toISOString();
    const tools = ctx.log.names;
    const out: Message[] = [userMsg];
    const [first, ...rest] = ctx.proposals;
    out.push({
      id: newId('ms'), agentId, role: 'agent', text: reply, createdAt: now(),
      ...(tools.length ? { tools } : {}), ...(first ? { proposalId: first.id } : {}),
    });
    for (const p of rest) out.push({ id: newId('ms'), agentId, role: 'agent', text: p.title, createdAt: now(), proposalId: p.id });
    for (const m of out.slice(1)) await this.svc.store.addMessage(m);

    const lastMsg = out[out.length - 1]!;
    await this.svc.store.putAgent({ ...agent, lastMessageAt: lastMsg.createdAt, lastMessage: reply.slice(0, 140) });

    // Estado final de cada propuesta (pudo cambiar si hubo varias en el turno).
    const proposals: StoredProposal[] = [];
    for (const p of ctx.proposals) proposals.push((await this.svc.store.getProposal(p.id)) ?? p);
    return { messages: out, proposals: proposals.map(publicProposal) };
  }
}
