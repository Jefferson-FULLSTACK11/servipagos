/** Portal admin: métricas de interacción del prototipo. Protegido con `x-admin-token` (env ADMIN_TOKEN). */
import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { App } from '../app';
import { HttpError } from '../domain';
import { loginMetrics } from '../metrics';

const digest = (s: string) => createHash('sha256').update(s).digest();

function checkToken(req: FastifyRequest) {
  const expected = process.env.ADMIN_TOKEN?.trim();
  if (!expected) throw new HttpError(503, 'El portal admin no está configurado.');
  const given = req.headers['x-admin-token'];
  const got = typeof given === 'string' ? given.trim() : '';
  if (!got || !timingSafeEqual(digest(got), digest(expected))) throw new HttpError(401, 'Token de admin inválido.');
}

/** Enmascara correos y números de 7+ dígitos (celulares, documentos) dentro de un texto. */
export function maskPii(text: string): string {
  return text
    .replace(/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '$1***@$2')
    .replace(/\+?\d[\d\s-]{5,}\d/g, (m) => {
      const digits = m.replace(/\D/g, '');
      return digits.length >= 7 ? `***${digits.slice(-2)}` : m;
    });
}

export function adminRoutes(f: FastifyInstance, app: App) {
  f.get('/admin/metrics', async (req, reply) => {
    checkToken(req);
    reply.header('Cache-Control', 'no-store');
    const { store } = app.svc;
    const [agents, proposals, events, jtis] = await Promise.all([
      store.listAgents(),
      store.listProposals(),
      store.listEvents(),
      store.listJtis(),
    ]);
    const messages = (await Promise.all(agents.map((a) => store.listMessages(a.id)))).flat();

    const verdicts = { PERMITE: 0, PREGUNTA: 0, BLOQUEA: 0 };
    const asked = { approved: 0, rejected: 0, expired: 0, pending: 0 };
    let paymentsCount = 0;
    let paymentsCop = 0;
    let executedCount = 0;
    let executedCop = 0;
    for (const p of proposals) {
      verdicts[p.decision.verdict] += 1;
      if (p.decision.verdict === 'PREGUNTA') {
        if (p.status === 'executed') asked.approved += 1;
        else if (p.status === 'rejected') asked.rejected += 1;
        else if (p.status === 'expired') asked.expired += 1;
        else if (p.status === 'awaiting_approval' || p.status === 'price_changed') asked.pending += 1;
      }
      if (p.status === 'executed') {
        const cop = 'amountCop' in p.action ? p.action.amountCop : 0;
        executedCount += 1;
        executedCop += cop;
        if (p.action.kind === 'pay') {
          paymentsCount += 1;
          paymentsCop += cop;
        }
      }
    }

    const login = loginMetrics();
    return {
      generatedAt: new Date().toISOString(),
      people: { registered: login.people, logins: login.logins, onboardingsCompleted: login.onboardings },
      chats: {
        agents: agents.length,
        activeAgents: new Set(messages.map((m) => m.agentId)).size,
        userMessages: messages.filter((m) => m.role === 'user').length,
        agentMessages: messages.filter((m) => m.role === 'agent').length,
      },
      proposals: { total: proposals.length, byVerdict: verdicts, asked },
      approvalsWithBiometric: jtis.length,
      payments: { executed: paymentsCount, totalCop: paymentsCop },
      executed: { count: executedCount, totalCop: executedCop },
      blocks: events.filter((e) => e.kind === 'blocked').length,
      events: events
        .slice(-50)
        .reverse()
        .map((e) => ({ at: e.at, kind: e.kind, verdict: e.verdict ?? null, title: maskPii(e.title), amountCop: e.amountCop ?? null })),
    };
  });
}
