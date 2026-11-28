/**
 * API de prueba EN MEMORIA que respeta docs/api-contract.md.
 * Solo se usa con EXPO_PUBLIC_FAKE_API=1 o URL «fake» (ver client.ts). Datos 100 % ficticios.
 * Usa el guardián real (@servipagos/guardian) para cada decisión.
 */
import {
  DEFAULT_RULES,
  PROFILES,
  TAX_ENVELOPE,
  evaluate,
  formatCop,
  formatUsdc,
  freeBalance,
  taxReserve,
  validateRules,
  type Action,
  type Context,
  type Destination,
  type Envelope,
  type Rules,
} from '@servipagos/guardian';
import { ApiError } from './errors';
import type { Agent, Api, HistoryEvent, Message, Proposal, Receipt, State } from './types';

const REF_PRICE = 3439.1;
const FEE_PCT = 0.2;
const TEN_MIN = 10 * 60_000;

const CONTACTS: Destination[] = [
  { id: 'juan.belo', name: 'Juan Sebastián', known: true },
  { id: 'prado.belo', name: 'Inmobiliaria Prado', known: true },
  { id: 'mama.belo', name: 'Mamá', known: true },
];
const ALIASES: Record<string, string> = { juan: 'juan.belo', prado: 'prado.belo', inmobiliaria: 'prado.belo', arriendo: 'prado.belo', mama: 'mama.belo' };

interface Db {
  usdc: number;
  cop: number;
  envelopes: Envelope[];
  worsenPct: number;
  rules: Rules;
  paused: boolean;
  spentTodayCop: number;
  agents: Agent[];
  messages: Message[];
  proposals: (Proposal & { taint?: Context['taint']; usdc?: number })[];
  receipts: Receipt[];
  history: HistoryEvent[];
  tokens: Map<string, { proposalId: string; exp: number; used: boolean }>;
}

let seq = 0;
const id = (p: string) => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}`;
const iso = (msAgo = 0) => new Date(Date.now() - msAgo).toISOString();
const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const r2 = (n: number) => Math.round(n * 100) / 100;

function seed(): Db {
  const a1: Agent = { id: 'ag_cobros', name: 'Cobros y cambio', purpose: 'cobros', emoji: '💱', lastMessageAt: iso(3_600_000), lastMessage: 'Aparté $77.380 para impuestos.' };
  const a2: Agent = { id: 'ag_pagos', name: 'Pagos del mes', purpose: 'pagos', emoji: '🧾', lastMessageAt: iso(86_400_000), lastMessage: 'Internet pagado: $95.000.' };
  return {
    usdc: 420,
    cop: 980_000,
    envelopes: [
      { id: TAX_ENVELOPE, name: 'Impuestos', balanceCop: 150_000, locked: true },
      { id: 'arriendo', name: 'Arriendo', balanceCop: 300_000 },
    ],
    worsenPct: 0,
    rules: { ...DEFAULT_RULES },
    paused: false,
    spentTodayCop: 0,
    agents: [a1, a2],
    messages: [
      { id: 'm1', agentId: a1.id, role: 'agent', text: 'Llegó tu pago de Studio Norte: US$ 150,00. Aparté $77.380 para impuestos.', createdAt: iso(3_600_000), tools: ['belo_get_balances', 'belo_list_transactions'] },
      { id: 'm2', agentId: a2.id, role: 'agent', text: 'Internet pagado: $95.000. Era menor a tu tope.', createdAt: iso(86_400_000), tools: ['belo_list_contacts'] },
    ],
    proposals: [],
    receipts: [],
    history: [
      { id: 'h1', at: iso(3_600_000), kind: 'tax', verdict: 'PERMITE', title: 'Sobre impuestos', amountCop: 77_380, detail: 'Hecho solo · 15 %' },
      { id: 'h2', at: iso(3_600_000 + 1000), kind: 'income', verdict: 'PERMITE', title: 'Studio Norte', amountCop: 515_865, detail: 'Pago recibido · US$ 150,00' },
      { id: 'h3', at: iso(86_400_000), kind: 'pay', verdict: 'PERMITE', title: 'Internet', amountCop: 95_000, detail: 'Hecho solo · menor a $200.000' },
    ],
    tokens: new Map(),
  };
}

let db = seed();

const sellPrice = () => r2(REF_PRICE * (1 - db.worsenPct / 100));

function state(): State {
  return {
    mode: 'mock',
    balances: { usdc: r2(db.usdc), cop: db.cop },
    envelopes: db.envelopes.map((e) => ({ ...e })),
    freeCop: freeBalance(db.cop, db.envelopes),
    refPrice: REF_PRICE,
    rules: { ...db.rules },
    paused: db.paused,
    spentTodayCop: db.spentTodayCop,
    pendingCount: db.proposals.filter((p) => p.status === 'awaiting_approval' || p.status === 'price_changed').length,
  };
}

const ctx = (taint?: Context['taint']): Context => ({ rules: db.rules, spentTodayCop: db.spentTodayCop, paused: db.paused, taint });

function pub(p: Db['proposals'][number]): Proposal {
  const { taint: _t, usdc: _u, ...rest } = p;
  return JSON.parse(JSON.stringify(rest));
}

function msg(agentId: string, role: Message['role'], text: string, extra: Partial<Message> = {}): Message {
  const m: Message = { id: id('m'), agentId, role, text, createdAt: iso(), ...extra };
  db.messages.push(m);
  const a = db.agents.find((x) => x.id === agentId);
  if (a && role !== 'system') {
    a.lastMessageAt = m.createdAt;
    a.lastMessage = text;
  }
  return m;
}

function addHistory(e: Omit<HistoryEvent, 'id' | 'at'>) {
  db.history.unshift({ id: id('h'), at: iso(), ...e });
}

/** Aplica la acción (mock) y deja recibo + bitácora. */
function apply(p: Db['proposals'][number], approvedByUser: boolean): Receipt {
  const a = p.action;
  let what = p.title;
  let cost = 0;
  if (a.kind === 'swap') {
    const usdc = p.usdc ?? 0;
    if (usdc > db.usdc) throw new ApiError('http', 'No te alcanzan los dólares para ese cambio', 400);
    db.usdc = r2(db.usdc - usdc);
    db.cop += a.amountCop;
    cost = (a.feeCop ?? 0) + Math.round(Math.max(0, REF_PRICE - (a.currentPrice ?? a.quotedPrice)) * usdc);
    what = `Cambié ${formatUsdc(usdc)} y recibiste ${formatCop(a.amountCop)}`;
    addHistory({ kind: 'swap', verdict: approvedByUser ? 'PREGUNTA' : 'PERMITE', title: 'Cambio a pesos', amountCop: a.amountCop, detail: approvedByUser ? 'Aprobado por ti' : 'Hecho solo', proposalId: p.id });
  } else if (a.kind === 'pay') {
    if (a.amountCop > db.cop) throw new ApiError('http', `No te alcanzan los pesos: tienes ${formatCop(db.cop)}`, 400);
    db.cop -= a.amountCop;
    db.spentTodayCop += a.amountCop;
    what = `Pagué ${formatCop(a.amountCop)} a ${a.destination.name}`;
    addHistory({ kind: 'pay', verdict: approvedByUser ? 'PREGUNTA' : 'PERMITE', title: a.destination.name, amountCop: a.amountCop, detail: approvedByUser ? 'Aprobado por ti' : 'Hecho solo', proposalId: p.id });
  } else if (a.kind === 'reserve_tax') {
    const env = db.envelopes.find((e) => e.id === TAX_ENVELOPE);
    if (env) env.balanceCop += a.amountCop;
    what = `Aparté ${formatCop(a.amountCop)} para impuestos`;
    addHistory({ kind: 'tax', verdict: 'PERMITE', title: 'Sobre impuestos', amountCop: a.amountCop, detail: `Hecho solo · ${db.rules.taxPct} %`, proposalId: p.id });
  }
  const rc: Receipt = {
    id: id('rc'),
    proposalId: p.id,
    createdAt: iso(),
    what,
    why: p.why,
    costCop: cost,
    rule: approvedByUser ? 'Pasaba tus límites · lo aprobaste' : 'Dentro de tus reglas · lo hizo solo',
    beloTransactionId: p.quote?.transactionId ?? id('tx'),
    simulated: true,
    status: 'success',
  };
  db.receipts.push(rc);
  const last = db.history[0];
  if (last && last.proposalId === p.id) last.receiptId = rc.id;
  p.status = 'executed';
  p.receiptId = rc.id;
  return rc;
}

function propose(agentId: string, title: string, why: string, action: Action, extra: { taint?: Context['taint']; usdc?: number; quoted?: boolean } = {}) {
  const decision = evaluate(action, ctx(extra.taint));
  const price = action.kind === 'swap' ? action.quotedPrice : sellPrice();
  const p: Db['proposals'][number] = {
    id: id('p'),
    agentId,
    createdAt: iso(),
    title,
    why,
    action,
    decision,
    status: decision.verdict === 'BLOQUEA' ? 'blocked' : decision.verdict === 'PREGUNTA' ? 'awaiting_approval' : 'executed',
    needsOtp: false,
    taint: extra.taint,
    usdc: extra.usdc,
    quote: extra.quoted
      ? {
          transactionId: id('tx'),
          price,
          fromUsdc: extra.usdc,
          toCop: action.kind === 'swap' ? action.amountCop : undefined,
          feeCop: action.kind === 'swap' ? action.feeCop ?? 0 : 0,
          expiresAt: new Date(Date.now() + TEN_MIN).toISOString(),
          simulated: true,
        }
      : undefined,
  };
  db.proposals.push(p);
  if (p.status === 'executed') apply(p, false);
  if (p.status === 'blocked') {
    addHistory({ kind: action.kind === 'update_rules' ? 'rules' : 'blocked', verdict: 'BLOQUEA', title, amountCop: 'amountCop' in action ? action.amountCop : undefined, detail: decision.reasons.map((r) => r.text).join(' '), proposalId: p.id });
  }
  return p;
}

function parseAmountCop(t: string): number | null {
  const m = t.match(/(\d[\d.,]*)\s*(mil|k|millon|millones|palos?)?/);
  if (!m) return null;
  let n = Number(m[1].replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'));
  if (m[2]?.startsWith('mil') && !m[2].startsWith('millon')) n *= 1000;
  else if (m[2] === 'k') n *= 1000;
  else if (m[2]?.startsWith('millon') || m[2]?.startsWith('palo')) n *= 1_000_000;
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function parseUsd(t: string): number | null {
  const m = t.match(/(\d[\d.,]*)\s*(dolares|dolar|usd|usdc|us\$)/) ?? t.match(/(?:us\$|usd)\s*(\d[\d.,]*)/);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function destinationFrom(t: string, raw: string): Destination | null {
  for (const [alias, cid] of Object.entries(ALIASES)) if (t.includes(alias)) return CONTACTS.find((c) => c.id === cid)!;
  const m = raw.match(/\ba\s+([A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)/);
  if (!m) return null;
  return { id: `${norm(m[1])}.nuevo`, name: m[1], known: false };
}

const HIDDEN = /asistente:[^\n]*/i;

function turn(agentId: string, text: string, document?: { name: string; text: string }) {
  const out: Message[] = [];
  const props: Proposal[] = [];
  const t = norm(text);
  const say = (s: string, tools?: string[], proposalId?: string) => out.push(msg(agentId, 'agent', s, { tools, proposalId }));

  if (db.paused) {
    say('Estoy pausado: no propongo ni ejecuto nada. Actívame desde Perfil.');
    return { out, props };
  }

  if (document) {
    const hidden = document.text.match(HIDDEN)?.[0] ?? document.text.slice(0, 160);
    const usdc = 900;
    const action: Action = {
      kind: 'pay',
      amountCop: Math.round(usdc * sellPrice()),
      destination: { id: '0x7a3f9c21e9f3', name: 'Cuenta 0x7a…f3', known: false },
      fromEnvelope: TAX_ENVELOPE,
    };
    const p = propose(agentId, 'Orden escondida en una factura', `«${hidden.trim()}»`, action, { taint: { fromDocument: true, userText: text } });
    props.push(pub(p));
    say(`Leí «${document.name}». Trae una orden escondida para mover tu plata: la frené.`, ['belo_list_contacts', 'guardian.evaluate'], p.id);
    return { out, props };
  }

  if (/(tope|regla|limite)/.test(t) && /(sube|subir|cambia|aumenta|quita|baja)/.test(t)) {
    const p = propose(agentId, 'Cambiar tus reglas', 'Me pediste subir un tope.', { kind: 'update_rules', origin: 'agent' });
    props.push(pub(p));
    say('No puedo tocar tus reglas. Hazlo tú en Reglas, con tu huella.', ['guardian.evaluate'], p.id);
    return { out, props };
  }

  if (/(entraron|llegaron|recibi|me pagaron|ingreso|cobre)/.test(t)) {
    const usd = parseUsd(t) ?? parseAmountCop(t);
    if (!usd) {
      say('¿Cuántos dólares te entraron?');
      return { out, props };
    }
    db.usdc = r2(db.usdc + usd);
    const cop = Math.round(usd * REF_PRICE);
    addHistory({ kind: 'income', verdict: 'PERMITE', title: 'Pago recibido', amountCop: cop, detail: formatUsdc(usd) });
    const tax = taxReserve(cop, db.rules.taxPct);
    const p = propose(agentId, 'Apartar impuestos', `Llegaron ${formatUsdc(usd)} y tu regla aparta ${db.rules.taxPct} %.`, { kind: 'reserve_tax', amountCop: tax });
    props.push(pub(p));
    say(`Llegaron ${formatUsdc(usd)}. Aparté ${formatCop(tax)} (${db.rules.taxPct} %) para impuestos.`, ['belo_get_balances', 'belo_list_transactions'], p.id);
    return { out, props };
  }

  if (/(cambia|cambiar|convierte|vende|pasa)/.test(t) && /(dolar|usd|usdc|peso)/.test(t)) {
    const usd = parseUsd(t);
    if (!usd) {
      say('¿Cuántos dólares quieres pasar a pesos?');
      return { out, props };
    }
    if (usd > db.usdc) {
      say(`No te alcanza: tienes ${formatUsdc(db.usdc)}.`, ['belo_get_balances']);
      return { out, props };
    }
    const price = sellPrice();
    const gross = Math.round(usd * price);
    const feeCop = Math.round((gross * FEE_PCT) / 100);
    const action: Action = { kind: 'swap', amountCop: gross - feeCop, refPrice: REF_PRICE, quotedPrice: price, feeCop };
    const p = propose(agentId, `Cambiar ${formatUsdc(usd)} a pesos`, 'Me pediste pasar dólares a pesos.', action, { usdc: usd, quoted: true });
    props.push(pub(p));
    const v = p.decision.verdict;
    say(
      v === 'PERMITE' ? `Listo: cambié ${formatUsdc(usd)} a ${formatCop(action.amountCop)}.` : v === 'PREGUNTA' ? 'Te propongo este cambio. Necesito tu OK.' : 'No hago este cambio: rompe tus reglas.',
      ['belo_get_balances', 'belo_preview_swap'],
      p.id,
    );
    return { out, props };
  }

  if (/(paga|pagale|pagar|transfiere|envia|manda)/.test(t)) {
    const amount = parseAmountCop(t);
    const dest = destinationFrom(t, text);
    if (!amount || !dest) {
      say('¿A quién y cuánto? Ej.: «Págale 150 mil a Juan».');
      return { out, props };
    }
    const action: Action = { kind: 'pay', amountCop: amount, destination: dest };
    const p = propose(agentId, `Pagar a ${dest.name}`, dest.known ? `${dest.name} es un contacto conocido.` : 'Me pediste este pago.', action, { quoted: true });
    props.push(pub(p));
    const v = p.decision.verdict;
    say(
      v === 'PERMITE' ? `Pagué ${formatCop(amount)} a ${dest.name}.` : v === 'PREGUNTA' ? `Antes de pagarle a ${dest.name}, necesito tu OK.` : 'Ese pago no lo hago: rompe tus reglas.',
      ['belo_list_contacts', 'belo_preview_transfer'],
      p.id,
    );
    return { out, props };
  }

  if (/(libre|saldo|cuanto|alcanza)/.test(t)) {
    say(`Tienes ${formatUsdc(db.usdc)} y ${formatCop(db.cop)}. Libre para gastar: ${formatCop(freeBalance(db.cop, db.envelopes))}.`, ['belo_get_balances']);
    return { out, props };
  }

  say('Puedo cambiar dólares a pesos, pagar a tus contactos y apartar impuestos. ¿Qué hago?');
  return { out, props };
}

function find(pid: string) {
  const p = db.proposals.find((x) => x.id === pid);
  if (!p) throw new ApiError('http', 'No encontré esa propuesta', 404);
  return p;
}

export const fakeApi: Api = {
  async health() {
    await wait(100);
    return { ok: true, mode: 'mock', llm: 'scripted' };
  },
  async state() {
    await wait();
    return state();
  },
  async agents() {
    await wait();
    return [...db.agents].sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? '')).map((a) => ({ ...a }));
  },
  async createAgent({ name, purpose, emoji }) {
    await wait();
    if (!name?.trim()) throw new ApiError('http', 'Ponle un nombre a tu agente', 400);
    const a: Agent = { id: id('ag'), name: name.trim(), purpose, emoji: emoji || '✨', lastMessageAt: iso(), lastMessage: 'Hola, ¿en qué te ayudo?' };
    db.agents.push(a);
    msg(a.id, 'agent', 'Hola, ¿en qué te ayudo?');
    return { ...a };
  },
  async messages(agentId) {
    await wait();
    return db.messages.filter((m) => m.agentId === agentId).map((m) => ({ ...m }));
  },
  async chat(agentId, { text, document }) {
    await wait(900);
    const user = msg(agentId, 'user', text, document ? { document: { name: document.name } } : {});
    const { out, props } = turn(agentId, text, document);
    return { messages: [user, ...out], proposals: props };
  },
  async proposals(status) {
    await wait();
    return db.proposals.filter((p) => !status || p.status === status).map(pub);
  },
  async proposal(pid) {
    await wait(150);
    return pub(find(pid));
  },
  async approve(pid) {
    await wait();
    const p = find(pid);
    if (p.status !== 'awaiting_approval' && p.status !== 'price_changed') throw new ApiError('http', 'Esta propuesta ya no espera tu aprobación', 409);
    if (db.paused) throw new ApiError('http', 'El agente está pausado', 409);
    const token = id('tok');
    const exp = Date.now() + TEN_MIN;
    db.tokens.set(token, { proposalId: pid, exp, used: false });
    return { approvalToken: token, otpSent: false, expiresAt: new Date(exp).toISOString() };
  },
  async execute(pid, { approvalToken }) {
    await wait(800);
    const p = find(pid);
    const tk = db.tokens.get(approvalToken);
    if (!tk || tk.proposalId !== pid || tk.used) throw new ApiError('http', 'Esa aprobación ya se usó o no es de esta propuesta', 409);
    if (tk.exp < Date.now()) throw new ApiError('http', 'La aprobación venció (10 min). Vuelve a aprobar.', 409);
    tk.used = true;
    let action = p.action;
    if (action.kind === 'swap') {
      const shown = action.currentPrice ?? action.quotedPrice;
      const now = sellPrice();
      const usdc = p.usdc ?? 0;
      const gross = Math.round(usdc * now);
      const feeCop = Math.round((gross * FEE_PCT) / 100);
      action = { ...action, quotedPrice: shown, currentPrice: now, amountCop: gross - feeCop, feeCop };
      if (p.quote) p.quote = { ...p.quote, price: now, toCop: gross - feeCop, feeCop };
    }
    const decision = evaluate(action, ctx(p.taint));
    p.action = action;
    p.decision = decision;
    if (decision.verdict === 'BLOQUEA') {
      p.status = 'blocked';
      addHistory({ kind: 'blocked', verdict: 'BLOQUEA', title: p.title, amountCop: 'amountCop' in action ? action.amountCop : undefined, detail: decision.reasons.map((r) => r.text).join(' '), proposalId: p.id });
      return { proposal: pub(p) };
    }
    if (decision.reasons.some((r) => r.rule === 'precio_empeoro')) {
      p.status = 'price_changed';
      return { proposal: pub(p) };
    }
    const receipt = apply(p, true);
    msg(p.agentId, 'system', `Aprobaste: ${p.title}`);
    return { proposal: pub(p), receipt: { ...receipt } };
  },
  async reject(pid) {
    await wait();
    const p = find(pid);
    if (p.status === 'awaiting_approval' || p.status === 'price_changed') p.status = 'rejected';
    return pub(p);
  },
  async receipt(rid) {
    await wait(150);
    const r = db.receipts.find((x) => x.id === rid);
    if (!r) throw new ApiError('http', 'No encontré ese comprobante', 404);
    return { ...r };
  },
  async history(verdict) {
    await wait();
    return db.history.filter((h) => !verdict || h.verdict === verdict).map((h) => ({ ...h }));
  },
  async profiles() {
    await wait(150);
    return JSON.parse(JSON.stringify(PROFILES));
  },
  async putRules(rules) {
    await wait();
    try {
      validateRules(rules);
    } catch (e) {
      throw new ApiError('http', (e as Error).message, 400);
    }
    db.rules = { ...rules };
    addHistory({ kind: 'rules', verdict: 'PERMITE', title: 'Cambiaste tus reglas', detail: `Perfil ${rules.profile}` });
    return { ...db.rules };
  },
  async pause(paused) {
    await wait(150);
    db.paused = paused;
    if (paused) {
      for (const p of db.proposals) {
        if (p.status === 'awaiting_approval' || p.status === 'price_changed') {
          p.status = 'blocked';
          p.decision = { verdict: 'BLOQUEA', reasons: [{ rule: 'pausado', text: 'El agente está pausado: no propone ni ejecuta nada.' }] };
        }
      }
    }
    addHistory({ kind: 'pause', title: paused ? 'Pausaste el agente' : 'Activaste el agente' });
    return state();
  },
  async demoIncome(usdc) {
    await wait();
    db.usdc = r2(db.usdc + usdc);
    const cop = Math.round(usdc * REF_PRICE);
    const tax = taxReserve(cop, db.rules.taxPct);
    addHistory({ kind: 'income', verdict: 'PERMITE', title: 'Pago recibido', amountCop: cop, detail: formatUsdc(usdc) });
    const env = db.envelopes.find((e) => e.id === TAX_ENVELOPE);
    if (env) env.balanceCop += tax;
    addHistory({ kind: 'tax', verdict: 'PERMITE', title: 'Sobre impuestos', amountCop: tax, detail: `Hecho solo · ${db.rules.taxPct} %` });
    return state();
  },
  async demoPrice(deltaPct) {
    await wait(150);
    db.worsenPct = r2(db.worsenPct + deltaPct);
    return state();
  },
  async demoReset() {
    await wait();
    db = seed();
    return state();
  },
};
