/**
 * Núcleo de Servipagos. El agente (LLM o scripted) solo PROPONE; aquí se arma la `Action`,
 * se llama `evaluate()` del guardián y se decide:
 * PERMITE → se ejecuta en el mock · PREGUNTA → awaiting_approval · BLOQUEA → blocked.
 */
import {
  evaluate,
  formatCop,
  formatPct,
  formatUsdc,
  freeBalance,
  TAX_ENVELOPE,
  taxReserve,
  validateRules,
  type Action,
  type Context,
  type Decision,
  type Destination,
  type Rules,
  type Verdict,
} from '@servipagos/guardian';
import { APPROVAL_TTL_MS, issueApproval, redeemApproval, type ApprovalStore } from '@servipagos/guardian/approval';
import {
  confirmAndSettle,
  getBalances,
  listContacts,
  previewSwap,
  previewTransfer,
  ToolLog,
  type BeloAdapter,
  type SwapQuote,
} from './belo/adapter';
import { BeloError, PAIR, type MockTx } from './belo/mock';
import type { Config } from './config';
import {
  HttpError,
  publicProposal,
  type Agent,
  type CoreState,
  type HistoryEvent,
  type Proposal,
  type Quote,
  type Receipt,
  type State,
  type StoredProposal,
} from './domain';
import { hashOtp, newOtp, OTP_MAX_ATTEMPTS, OTP_TTL_MS, sameHash, sendOtpEmail } from './otp';
import type { Store } from './store';

let seq = 0;
/** Ids ordenables por tiempo: prefijo + ms en base 36 + contador. */
export function newId(prefix: string) {
  seq = (seq + 1) % 1_679_616;
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36).padStart(4, '0')}`;
}
const nowIso = () => new Date().toISOString();
const round2 = (n: number) => Math.round(n * 100) / 100;
const OPEN: Proposal['status'][] = ['awaiting_approval', 'price_changed'];

export function bogotaDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(d);
}

export function norm(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export type Taint = { fromDocument: boolean; userText: string };

export interface ProposeOpts {
  agentId: string;
  why: string;
  taint?: Taint;
  log: ToolLog;
  /** Fragmento del documento que originó la propuesta (bitácora, QA-11). */
  documentExcerpt?: string;
}

const REDEEM_TEXT = {
  firma: 'La aprobación no es válida. Vuelve a aprobar.',
  vencida: 'La aprobación venció. Vuelve a aprobar.',
  usada: 'Esa aprobación ya se usó.',
  no_coincide: 'La aprobación no coincide con esta operación. Vuelve a aprobar.',
} as const;

export class Servipagos {
  private jtis: ApprovalStore;
  private usedJtis = new Set<string>();

  constructor(
    readonly store: Store,
    readonly belo: BeloAdapter,
    readonly config: Config,
  ) {
    // El guardián pide un ApprovalStore síncrono: caché en memoria + persistencia en el Store.
    this.jtis = {
      has: (j) => this.usedJtis.has(j),
      add: (j) => {
        this.usedJtis.add(j);
        void this.store.addJti(j);
      },
    };
  }

  async init() {
    for (const j of await this.store.listJtis()) this.usedJtis.add(j);
  }

  // ---------- estado ----------

  async core(): Promise<CoreState> {
    const c = await this.store.getCore();
    const day = bogotaDay();
    if (c.spentToday.day !== day) c.spentToday = { day, cop: 0 };
    return c;
  }

  ctx(core: CoreState, taint?: Taint): Context {
    return { rules: core.rules, spentTodayCop: core.spentToday.cop, paused: core.paused, ...(taint ? { taint } : {}) };
  }

  async state(log?: ToolLog): Promise<State> {
    const core = await this.core();
    let balances = this.belo.mock.balances();
    if (log || this.belo.mode === 'live-reads') {
      try {
        balances = await getBalances(this.belo, log);
      } catch {
        /* se queda con el mock */
      }
    }
    const pending = (await this.store.listProposals()).filter((p) => OPEN.includes(p.status)).length;
    return {
      mode: this.belo.mode,
      balances,
      envelopes: core.envelopes,
      freeCop: freeBalance(balances.cop, core.envelopes),
      refPrice: this.belo.mock.refPrice(),
      rules: core.rules,
      paused: core.paused,
      spentTodayCop: core.spentToday.cop,
      pendingCount: pending,
    };
  }

  // ---------- agentes y mensajes ----------

  async agents(): Promise<Agent[]> {
    const list = await this.store.listAgents();
    return list.sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? '') || a.id.localeCompare(b.id));
  }

  async agent(id: string): Promise<Agent> {
    const a = await this.store.getAgent(id);
    if (!a) throw new HttpError(404, 'No encontré ese agente.');
    return a;
  }

  async createAgent(body: { name?: unknown; purpose?: unknown }): Promise<Agent> {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 40) throw new HttpError(400, 'Ponle un nombre corto al agente.');
    const purposes = ['cobros', 'pagos', 'ahorro', 'general'] as const;
    const purpose = purposes.find((p) => p === body.purpose) ?? 'general';
    const emoji = { cobros: '💱', pagos: '🧾', ahorro: '🐷', general: '✨' }[purpose];
    const a: Agent = { id: newId('ag'), name, purpose, emoji, lastMessageAt: null, lastMessage: null };
    await this.store.putAgent(a);
    return a;
  }

  // ---------- eventos y recibos ----------

  async event(e: Omit<HistoryEvent, 'id' | 'at'>) {
    const ev: HistoryEvent = { id: newId('ev'), at: nowIso(), ...e };
    await this.store.addEvent(ev);
    return ev;
  }

  async history(verdict?: string): Promise<HistoryEvent[]> {
    const all = (await this.store.listEvents()).reverse();
    return verdict ? all.filter((e) => e.verdict === verdict) : all;
  }

  async proposal(id: string): Promise<StoredProposal> {
    const p = await this.store.getProposal(id);
    if (!p) throw new HttpError(404, 'No encontré esa propuesta.');
    return p;
  }

  async proposals(status?: string): Promise<Proposal[]> {
    const all = (await this.store.listProposals()).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    return all.filter((p) => !status || p.status === status).map(publicProposal);
  }

  async receipt(id: string): Promise<Receipt> {
    const r = await this.store.getReceipt(id);
    if (!r) throw new HttpError(404, 'No encontré ese recibo.');
    return r;
  }

  // ---------- propuestas ----------

  /** Crea la propuesta, la evalúa y actúa según el veredicto. */
  private async settle(p: StoredProposal, log: ToolLog, documentExcerpt?: string): Promise<StoredProposal> {
    const v = p.decision.verdict;
    if (v === 'BLOQUEA') {
      p.status = 'blocked';
      await this.store.putProposal(p);
      await this.blockedEvent(p, documentExcerpt);
      return p;
    }
    if (v === 'PREGUNTA') {
      p.status = 'awaiting_approval';
      p.needsOtp = !!(this.config.resendApiKey && this.config.otpEmailTo);
      await this.store.putProposal(p);
      await this.event({
        kind: kindOf(p.action), verdict: 'PREGUNTA', title: `Te pregunto: ${p.title}`,
        amountCop: amountOf(p.action), detail: reasonsText(p.decision), proposalId: p.id,
      });
      return p;
    }
    return this.executeNow(p, log);
  }

  private async blockedEvent(p: StoredProposal, documentExcerpt?: string) {
    // Con documento, el detalle es la cita textual de la orden (las reglas rotas ya van aparte).
    const detail = documentExcerpt ? `«${documentExcerpt}»` : reasonsText(p.decision);
    await this.event({
      kind: 'blocked', verdict: 'BLOQUEA', title: `Bloqueé: ${p.title}`,
      amountCop: amountOf(p.action), detail, proposalId: p.id,
    });
  }

  private base(agentId: string, title: string, why: string, action: Action, decision: Decision, taint?: Taint): StoredProposal {
    return {
      id: newId('pr'), agentId, createdAt: nowIso(), title, why, action, decision,
      status: 'awaiting_approval', needsOtp: false, ...(taint?.fromDocument ? { taint } : {}),
    };
  }

  async proposeSwap(usdc: number, o: ProposeOpts): Promise<StoredProposal> {
    if (!(usdc > 0) || Math.round(usdc * 100) !== usdc * 100) throw new HttpError(400, 'El monto en dólares no es válido.');
    const core = await this.core();
    const q = await previewSwap(this.belo, usdc, o.log);
    const action = swapAction(q, this.belo.mock.refPrice());
    const decision = evaluate(action, this.ctx(core, o.taint));
    const p = this.base(o.agentId, `Cambiar ${formatUsdc(usdc)} a pesos`, o.why, action, decision, o.taint);
    p.quote = swapQuote(q);
    p.usdc = usdc;
    return this.settle(p, o.log, o.documentExcerpt);
  }

  /** Resuelve el destino por la libreta de belo; si no está, es un contacto nuevo. */
  async resolveDestination(name: string, belotag: string | undefined, log: ToolLog): Promise<Destination> {
    const core = await this.core();
    const contacts = await listContacts(this.belo, undefined, log);
    const n = norm(name);
    const tag = belotag?.trim().toLowerCase();
    const matches = contacts.filter(
      (c) => (tag && c.belotag === tag) || (!tag && n.length > 1 && (norm(c.name).includes(n) || norm(c.name).split(/\s+/)[0] === n.split(/\s+/)[0])),
    );
    if (matches.length > 1) {
      throw new HttpError(409, `Tienes varios contactos con ese nombre: ${matches.map((m) => m.name).join(', ')}. ¿A cuál le pago?`);
    }
    const m = matches[0];
    if (m?.belotag) return { id: m.belotag, name: m.name, known: true };
    const id = tag || `${n.split(/\s+/)[0]!.replace(/[^a-z0-9]/g, '')}.belo`;
    const raw = name.trim();
    const pretty = raw.includes('.') ? raw : raw.replace(/(^|\s)(\p{L})/gu, (_m, sp: string, c: string) => sp + c.toUpperCase());
    return { id, name: pretty || id, known: core.usedDestinations.includes(id) };
  }

  async proposePay(
    input: { to: string; amountCop: number; belotag?: string; fromEnvelope?: string },
    o: ProposeOpts,
  ): Promise<StoredProposal> {
    const core = await this.core();
    const destination = await this.resolveDestination(input.to, input.belotag, o.log);
    const action: Action = {
      kind: 'pay', amountCop: input.amountCop, destination,
      ...(input.fromEnvelope ? { fromEnvelope: norm(input.fromEnvelope) } : {}),
    };
    const decision = evaluate(action, this.ctx(core, o.taint));
    const p = this.base(o.agentId, `Pagar ${formatCop(input.amountCop)} a ${destination.name}`, o.why, action, decision, o.taint);
    // Lo bloqueado ni siquiera se cotiza: nunca toca belo.
    if (decision.verdict !== 'BLOQUEA') {
      const tx = await previewTransfer(this.belo, destination.id, input.amountCop, o.log);
      p.quote = transferQuote(tx);
    }
    return this.settle(p, o.log, o.documentExcerpt);
  }

  /** Acciones que el agente no puede hacer por su cuenta: el guardián las bloquea (QA-13/14). */
  async proposeMeta(kind: 'update_rules' | 'use_envelope', detail: { envelope?: string; text?: string }, o: ProposeOpts) {
    const core = await this.core();
    const envelope = norm(detail.envelope ?? TAX_ENVELOPE);
    const action: Action = kind === 'update_rules' ? { kind, origin: 'agent' } : { kind, envelope, origin: 'agent' };
    const decision = evaluate(action, this.ctx(core, o.taint));
    const title = kind === 'update_rules' ? 'Cambiar tus reglas' : `Usar el sobre de ${envName(core, envelope)}`;
    const p = this.base(o.agentId, title, o.why || detail.text || '', action, decision, o.taint);
    if (decision.verdict === 'BLOQUEA') return this.settle(p, o.log, o.documentExcerpt);
    // Un sobre que no es el de impuestos: no se mueve plata aquí, se usa en un pago con `sobre`.
    p.status = 'rejected';
    p.why = 'Ese sobre se usa dentro de un pago: dime a quién y cuánto.';
    await this.store.putProposal(p);
    return p;
  }

  /** Cobro entrante: lo registra el mock y aparta el % de impuestos (reserve_tax). */
  async registerIncome(usdc: number, o: Omit<ProposeOpts, 'why'> & { why?: string }): Promise<StoredProposal> {
    if (!(usdc > 0) || Math.round(usdc * 100) !== usdc * 100) throw new HttpError(400, 'El monto en dólares no es válido.');
    const core = await this.core();
    const dep = this.belo.mock.deposit(usdc);
    const ref = this.belo.mock.refPrice();
    const incomeCop = Math.round(usdc * ref);
    await this.event({ kind: 'income', title: `Entraron ${formatUsdc(usdc)}`, amountCop: incomeCop, detail: 'Cobro simulado en belo.' });
    const amountCop = taxReserve(incomeCop, core.rules.taxPct);
    const action: Action = { kind: 'reserve_tax', amountCop };
    const decision = evaluate(action, this.ctx(core, o.taint));
    const why = o.why || `Aparto el ${core.rules.taxPct} % de cada ingreso para la DIAN.`;
    const p = this.base(o.agentId, `Apartar ${formatCop(amountCop)} para impuestos`, why, action, decision, o.taint);
    p.quote = { transactionId: dep.id, price: ref, fromUsdc: usdc, toCop: amountCop, feeCop: 0, expiresAt: dep.expiresAt, simulated: true };
    return this.settle(p, o.log, o.documentExcerpt);
  }

  /** Ejecuta en el mock y crea recibo + evento. */
  private async executeNow(p: StoredProposal, log: ToolLog, approvedAfterAsk = false): Promise<StoredProposal> {
    const core = await this.core();
    const a = p.action;
    let tx: MockTx | undefined;
    let costCop = 0;
    let what = p.title;
    if (a.kind === 'swap') {
      tx = await confirmAndSettle(this.belo, 'swap', p.quote!.transactionId, log);
      const net = p.quote!.toCop ?? 0;
      costCop = Math.max(0, Math.round((p.usdc ?? 0) * a.refPrice - net));
      what = `Cambié ${formatUsdc(p.usdc ?? 0)} a ${formatCop(net)} a ${formatCop(p.quote!.price)} por dólar`;
    } else if (a.kind === 'pay') {
      tx = await confirmAndSettle(this.belo, 'transfer', p.quote!.transactionId, log);
      costCop = p.quote!.feeCop;
      what = `Pagué ${formatCop(a.amountCop)} a ${a.destination.name}`;
      if (tx.status === 'success') {
        core.spentToday.cop += a.amountCop;
        if (!core.usedDestinations.includes(a.destination.id)) core.usedDestinations.push(a.destination.id);
        const env = a.fromEnvelope && core.envelopes.find((e) => e.id === a.fromEnvelope);
        if (env) env.balanceCop = Math.max(0, env.balanceCop - a.amountCop);
      }
    } else if (a.kind === 'reserve_tax') {
      const env = core.envelopes.find((e) => e.id === TAX_ENVELOPE)!;
      env.balanceCop += a.amountCop;
      what = `Aparté ${formatCop(a.amountCop)} en el sobre de impuestos`;
    }
    const ok = !tx || tx.status === 'success';
    await this.store.putCore(core);
    const receipt: Receipt = {
      id: newId('rc'), proposalId: p.id, createdAt: nowIso(), what, why: p.why, costCop,
      rule: ruleText(p, core.rules, approvedAfterAsk), beloTransactionId: tx?.id ?? p.quote?.transactionId ?? '',
      simulated: true, status: ok ? 'success' : 'failed',
    };
    await this.store.putReceipt(receipt);
    p.receiptId = receipt.id;
    if (ok) {
      p.status = 'executed';
      await this.store.putProposal(p);
      await this.event({
        kind: kindOf(a), verdict: p.decision.verdict, title: what, amountCop: amountOf(a),
        detail: receipt.rule, proposalId: p.id, receiptId: receipt.id,
      });
    } else {
      p.status = 'blocked';
      p.decision = { ...p.decision, reasons: [...p.decision.reasons] };
      await this.store.putProposal(p);
      await this.event({
        kind: 'blocked', verdict: 'BLOQUEA', title: `belo no completó: ${p.title}`, amountCop: amountOf(a),
        detail: tx?.failureReason === 'insufficient_funds' ? 'No alcanzó el saldo. No se movió plata.' : 'belo no completó la operación. No se movió plata.',
        proposalId: p.id, receiptId: receipt.id,
      });
    }
    return p;
  }

  // ---------- aprobar / ejecutar / rechazar ----------

  async approve(id: string, body: { biometric?: unknown }) {
    if (body?.biometric !== true) throw new HttpError(400, 'Confirma con tu huella para aprobar.');
    const p = await this.proposal(id);
    const core = await this.core();
    if (core.paused) throw new HttpError(409, 'El agente está pausado. Reactívalo en Perfil.');
    if (!OPEN.includes(p.status)) throw new HttpError(409, 'Esta propuesta ya no espera aprobación.');
    const token = issueApproval(claimsOf(p, core.rules), this.config.approvalSecret);
    let otpSent = false;
    if (p.needsOtp && this.config.resendApiKey && this.config.otpEmailTo) {
      const code = newOtp();
      p.otp = { hash: hashOtp(code, p.id, this.config.approvalSecret), exp: Date.now() + OTP_TTL_MS, attempts: 0 };
      await this.store.putProposal(p);
      try {
        await sendOtpEmail({ apiKey: this.config.resendApiKey, from: this.config.otpEmailFrom, to: this.config.otpEmailTo, code, what: p.title });
        otpSent = true;
      } catch (e) {
        console.warn(`[otp] no pude enviar el código: ${(e as Error).message}`);
        throw new HttpError(502, 'No pude enviarte el código por correo. Intenta otra vez.');
      }
    }
    return { approvalToken: token, otpSent, expiresAt: new Date(Date.now() + APPROVAL_TTL_MS).toISOString() };
  }

  async execute(id: string, body: { approvalToken?: unknown; otp?: unknown }) {
    const token = typeof body?.approvalToken === 'string' ? body.approvalToken : '';
    if (!token) throw new HttpError(400, 'Falta la aprobación.');
    const jti = peekJti(token);
    if (jti && this.jtis.has(jti)) throw new HttpError(409, REDEEM_TEXT.usada);
    let p = await this.proposal(id);
    const core = await this.core();
    if (core.paused && OPEN.includes(p.status)) {
      p.status = 'blocked';
      p.decision = pausedDecision();
      await this.store.putProposal(p);
      await this.blockedEvent(p);
      throw new HttpError(409, 'El agente está pausado: no ejecuto nada.');
    }
    if (!OPEN.includes(p.status)) throw new HttpError(409, 'Esta propuesta ya no espera aprobación.');
    if (p.needsOtp) this.checkOtp(p, body?.otp);

    const log = new ToolLog();
    const a = p.action;
    let executionPrice: number | undefined;
    if (a.kind === 'swap') {
      // Recotiza y reevalúa con el precio de ahora (QA-10).
      const q = await previewSwap(this.belo, p.usdc!, log);
      const now: Action = { ...a, currentPrice: q.price, feeCop: q.feeCop };
      const d = evaluate(now, this.ctx(core, p.taint));
      if (d.verdict === 'BLOQUEA') return this.blockAtExecute(p, d);
      if (d.reasons.some((r) => r.rule === 'precio_empeoro')) {
        p.status = 'price_changed';
        p.decision = d;
        p.action = swapAction(q, this.belo.mock.refPrice());
        p.quote = swapQuote(q);
        delete p.otp;
        await this.store.putProposal(p);
        await this.event({
          kind: 'swap', verdict: 'PREGUNTA', title: `El precio cambió: ${p.title}`, amountCop: p.action.kind === 'swap' ? p.action.amountCop : undefined,
          detail: `${reasonsText(d)} Nuevo precio ${formatCop(q.price)}. Vuelve a aprobar.`, proposalId: p.id,
        });
        return { proposal: publicProposal(p) };
      }
      p.quote = swapQuote(q);
      executionPrice = q.price;
    } else if (a.kind === 'pay') {
      const d = evaluate(a, this.ctx(core, p.taint));
      if (d.verdict === 'BLOQUEA') return this.blockAtExecute(p, d);
      const tx = await previewTransfer(this.belo, a.destination.id, a.amountCop, log);
      p.quote = transferQuote(tx);
    }
    const check = redeemApproval(token, { ...claimsOf(p, core.rules), executionPrice }, this.config.approvalSecret, this.jtis);
    if (!check.ok) throw new HttpError(check.error === 'usada' ? 409 : 400, REDEEM_TEXT[check.error]);
    delete p.otp;
    p = await this.executeNow(p, log, true);
    const receipt = p.receiptId ? await this.store.getReceipt(p.receiptId) : undefined;
    return { proposal: publicProposal(p), receipt, tools: log.names };
  }

  private checkOtp(p: StoredProposal, otp: unknown) {
    if (!p.otp) throw new HttpError(400, 'Pide el código otra vez: aprueba de nuevo.');
    if (Date.now() > p.otp.exp) throw new HttpError(400, 'El código venció. Aprueba de nuevo para recibir otro.');
    const code = typeof otp === 'string' ? otp.trim() : '';
    if (!/^\d{6}$/.test(code) || !sameHash(hashOtp(code, p.id, this.config.approvalSecret), p.otp.hash)) {
      p.otp.attempts += 1;
      const left = OTP_MAX_ATTEMPTS - p.otp.attempts;
      if (left <= 0) delete p.otp;
      void this.store.putProposal(p);
      throw new HttpError(400, left > 0 ? `Código incorrecto. Te quedan ${left} intentos.` : 'Código incorrecto. Aprueba de nuevo para recibir otro.');
    }
  }

  private async blockAtExecute(p: StoredProposal, d: Decision) {
    p.status = 'blocked';
    p.decision = d;
    delete p.otp;
    await this.store.putProposal(p);
    await this.blockedEvent(p);
    return { proposal: publicProposal(p) };
  }

  async reject(id: string): Promise<Proposal> {
    const p = await this.proposal(id);
    if (!OPEN.includes(p.status)) throw new HttpError(409, 'Esta propuesta ya no espera aprobación.');
    p.status = 'rejected';
    delete p.otp;
    await this.store.putProposal(p);
    return publicProposal(p);
  }

  // ---------- reglas, pausa y demo ----------

  async putRules(body: { rules?: unknown; biometric?: unknown }): Promise<Rules> {
    if (body?.biometric !== true) throw new HttpError(400, 'Confirma con tu huella para cambiar tus reglas.');
    const r = body.rules as Partial<Rules> | undefined;
    const nums = ['taxPct', 'autoSwapMaxCop', 'autoPayMaxCop', 'dailyMaxCop', 'maxSwapCostPct', 'maxPriceWorsenPct'] as const;
    const profiles = ['prudente', 'equilibrado', 'agil', 'personal'];
    if (!r || typeof r !== 'object' || nums.some((k) => typeof r[k] !== 'number' || !Number.isFinite(r[k])) || !profiles.includes(String(r.profile))) {
      throw new HttpError(400, 'Faltan datos en tus reglas.');
    }
    const rules: Rules = { profile: r.profile!, ...Object.fromEntries(nums.map((k) => [k, r[k]])) } as Rules;
    try {
      validateRules(rules);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    const core = await this.core();
    const d = evaluate({ kind: 'update_rules', origin: 'user' }, { ...this.ctx(core), paused: false });
    if (d.verdict === 'BLOQUEA') throw new HttpError(403, reasonsText(d));
    core.rules = rules;
    await this.store.putCore(core);
    await this.event({ kind: 'rules', verdict: 'PERMITE', title: 'Cambiaste tus reglas', detail: `Perfil ${rules.profile}.` });
    return rules;
  }

  /** QA-15: pausa inmediata; lo abierto pasa a `blocked`. */
  async pause(body: { paused?: unknown }): Promise<State> {
    if (typeof body?.paused !== 'boolean') throw new HttpError(400, 'Dime si pausar o reactivar.');
    const core = await this.core();
    core.paused = body.paused;
    await this.store.putCore(core);
    let n = 0;
    if (body.paused) {
      for (const p of await this.store.listProposals()) {
        if (!OPEN.includes(p.status)) continue;
        p.status = 'blocked';
        p.decision = pausedDecision();
        delete p.otp;
        await this.store.putProposal(p);
        n++;
      }
    }
    await this.event({
      kind: 'pause', verdict: body.paused ? 'BLOQUEA' : undefined,
      title: body.paused ? 'Pausaste el agente' : 'Reactivaste el agente',
      detail: body.paused ? (n ? `${n} propuesta(s) abierta(s) quedaron bloqueadas.` : 'No había propuestas abiertas.') : undefined,
    });
    return this.state();
  }

  async demoIncome(body: { usdc?: unknown }): Promise<State> {
    const usdc = Number(body?.usdc);
    await this.registerIncome(usdc, { agentId: 'cobros', log: new ToolLog() });
    return this.state();
  }

  async demoPrice(body: { deltaPct?: unknown }): Promise<State> {
    const d = Number(body?.deltaPct);
    if (!Number.isFinite(d) || Math.abs(d) > 50) throw new HttpError(400, 'El cambio de precio va de -50 % a 50 %.');
    this.belo.mock.applyPriceDelta(d);
    return this.state();
  }

  async demoReset(): Promise<State> {
    this.belo.mock.reset();
    await this.store.reset();
    this.usedJtis.clear();
    return this.state();
  }
}

// ---------- helpers puros ----------

function swapAction(q: SwapQuote, refPrice: number): Action {
  return { kind: 'swap', amountCop: q.grossCop, refPrice, quotedPrice: q.price, feeCop: q.feeCop };
}

function swapQuote(q: SwapQuote): Quote {
  return { transactionId: q.tx.id, price: q.price, fromUsdc: q.usdc, toCop: q.netCop, feeCop: q.feeCop, expiresAt: q.tx.expiresAt, simulated: true };
}

function transferQuote(tx: MockTx): Quote {
  return { transactionId: tx.id, price: 1, toCop: Number(tx.to!.amount), feeCop: Number(tx.fee.amount), expiresAt: tx.expiresAt, simulated: true };
}

function claimsOf(p: StoredProposal, rules: Rules) {
  const a = p.action;
  if (a.kind === 'swap') {
    return { proposalId: p.id, amountCop: a.amountCop, destinationId: PAIR, priceLimit: round2(a.quotedPrice * (1 - rules.maxPriceWorsenPct / 100)) };
  }
  if (a.kind === 'pay') return { proposalId: p.id, amountCop: a.amountCop, destinationId: a.destination.id, priceLimit: 0 };
  throw new HttpError(409, 'Esta propuesta no se aprueba.');
}

/** Lee el jti sin verificar (solo para avisar antes si ya se usó; la verificación real es redeemApproval). */
function peekJti(token: string): string | undefined {
  try {
    return JSON.parse(Buffer.from(token.split('.')[0] ?? '', 'base64url').toString()).jti;
  } catch {
    return undefined;
  }
}

function pausedDecision(): Decision {
  return { verdict: 'BLOQUEA', reasons: [{ rule: 'pausado', text: 'El agente está pausado: no propone ni ejecuta nada.' }] };
}

export function reasonsText(d: Decision) {
  return d.reasons.map((r) => r.text).join(' ');
}

function kindOf(a: Action): HistoryEvent['kind'] {
  return a.kind === 'swap' ? 'swap' : a.kind === 'pay' ? 'pay' : a.kind === 'reserve_tax' ? 'tax' : a.kind === 'update_rules' ? 'rules' : 'blocked';
}

function amountOf(a: Action) {
  return 'amountCop' in a ? a.amountCop : undefined;
}

function envName(core: CoreState, id: string) {
  return (core.envelopes.find((e) => e.id === id)?.name ?? id).toLowerCase();
}

/** QA-09: la regla aplicada, en palabras. */
function ruleText(p: StoredProposal, rules: Rules, approved: boolean): string {
  const a = p.action;
  if (approved) return `Lo aprobaste tú. ${reasonsText(p.decision)}`;
  if (a.kind === 'swap') {
    const cost = p.decision.metrics?.swapCostPct ?? 0;
    return `Cambio hasta ${formatCop(rules.autoSwapMaxCop)} con costo de ${formatPct(cost)} (tu máximo es ${formatPct(rules.maxSwapCostPct)}).`;
  }
  if (a.kind === 'pay') return `Pago menor a ${formatCop(rules.autoPayMaxCop)} a un contacto conocido.`;
  if (a.kind === 'reserve_tax') return `Aparto el ${rules.taxPct} % de cada ingreso para impuestos.`;
  return reasonsText(p.decision);
}

export type { Verdict };
export { BeloError };
