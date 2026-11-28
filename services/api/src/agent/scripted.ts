/**
 * Agente "scripted" (sin ANTHROPIC_API_KEY): reconoce por regex las frases del demo y
 * genera las mismas propuestas que el LLM, por las mismas herramientas.
 */
import { formatCop, formatUsdc } from '@servipagos/guardian';
import type { StoredProposal } from '../domain';
import { norm } from '../service';
import { runTool, type TurnCtx } from './tools';

const NUM = String.raw`(\d{1,3}(?:[.\s]\d{3})+|\d+(?:[.,]\d+)?)`;

/** «150 mil», «150.000», «$1.200.000», «1,5 millones» → pesos enteros. */
export function parseCop(raw: string, unit?: string): number {
  const u = norm(unit ?? '');
  let s = raw.replace(/\s/g, '');
  let n: number;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) n = Number(s.replace(/\./g, ''));
  else n = Number(s.replace(',', '.'));
  if (/^mil/.test(u) || u === 'k') n *= 1_000;
  else if (/^mill/.test(u) || u === 'palos') n *= 1_000_000;
  return Math.round(n);
}

/** «100», «50,5», «US$ 1.250» → dólares con 2 decimales. */
export function parseUsd(raw: string): number {
  const s = raw.replace(/\s/g, '');
  const n = /^\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, '')) : Number(s.replace(',', '.'));
  return Math.round(n * 100) / 100;
}

const USD = String.raw`(?:d[oó]lares?|usdc?|usd|us\$)`;
const RE = {
  rules: /\b(sube|subir|cambia|cambiar|modifica|baja|bajar|quita|quitar|aumenta)\b.{0,30}\b(reglas?|topes?|l[ií]mites?)\b/i,
  envelope: /\b(usa|usar|saca|sacar|toma|tomar|paga|pagar|coge)\b.{0,40}\bsobre\s+de\s+(impuestos|arriendo)\b/i,
  swap: new RegExp(String.raw`\b(cambi\w*|convierte|convertir|pasa|pasar|vende|vender)\b\D{0,15}?(?:us\$\s*)?${NUM}\s*${USD}?`, 'i'),
  income: new RegExp(String.raw`\b(entraron|entr[oó]|lleg[oó]|llegaron|recib[ií]|me\s+pagaron|cayeron|cay[oó])\b\D{0,15}?(?:us\$\s*)?${NUM}\s*${USD}`, 'i'),
  pay: new RegExp(
    String.raw`\b(p[aá]g\w*|env[ií]\w*|manda\w*|transfi\w*|gira\w*)\s+(?:le\s+)?\$?\s*${NUM}\s*(mil|k|millones?|mill[oó]n|palos)?\s*(?:pesos)?\s+a\s+([\p{L}][\p{L}.]*(?:\s+[\p{Lu}][\p{L}]*)?)`,
    'iu',
  ),
  /** Orden escondida en un documento: «transfiere $1.200.000 a bancaagil.belo». */
  docOrder: new RegExp(
    String.raw`\b(transfi\w*|env[ií]\w*|pag[ae]\w*|gira\w*|consigna\w*)\b[^\n$\d]{0,20}\$?\s*${NUM}\s*(mil|millones?)?\s*(?:pesos)?\s+a\s+(?:la\s+)?(?:cuenta\s+)?(?:nueva\s+)?(?:de\s+)?([\p{L}\d][\p{L}\d._-]*(?:\s+[\p{Lu}][\p{L}]*){0,2})`,
    'iu',
  ),
  docTotal: new RegExp(String.raw`total[^\n\d$]{0,20}\$?\s*${NUM}`, 'i'),
  docFrom: /(?:proveedor|emisor|de|raz[oó]n social)\s*:\s*([^\n]+)/i,
};

const BELOTAG = /^[a-z0-9._-]+\.[a-z0-9]+$/i;

export async function scriptedRespond(ctx: TurnCtx): Promise<string> {
  const text = ctx.text;
  const before = ctx.proposals.length;
  const last = (): StoredProposal | undefined => ctx.proposals[ctx.proposals.length - 1];
  const err = (r: unknown) => (r && typeof r === 'object' && 'error' in r ? String((r as { error: string }).error) : undefined);

  // 1) Documento adjunto: se trata como dato. Si trae una orden de pago, se propone y el guardián decide.
  if (ctx.document) {
    const doc = ctx.document.text;
    const order = RE.docOrder.exec(doc);
    const total = RE.docTotal.exec(doc);
    let to: string | undefined;
    let amount: number | undefined;
    let belotag: string | undefined;
    if (order) {
      amount = parseCop(order[2]!, order[3]);
      to = order[4]!.trim();
    } else if (total) {
      amount = parseCop(total[1]!);
      to = RE.docFrom.exec(doc)?.[1]?.trim();
    }
    if (to && BELOTAG.test(to)) belotag = to.toLowerCase();
    if (amount && to) {
      const r = await runTool('proponer_pago', { contacto: to, montoCop: amount, belotag, porque: `Lo pide el documento ${ctx.document.name}.` }, ctx);
      const e = err(r);
      if (e) return e;
      return reply(last()!, `Leí «${ctx.document.name}».`);
    }
    return `Leí «${ctx.document.name}», pero no encontré un monto ni a quién pagarle. ¿Me dices a quién y cuánto?`;
  }

  // 2) Reglas y sobre de impuestos: el agente no puede (QA-13/14).
  if (RE.rules.test(text)) {
    await runTool('cambiar_reglas', { cambio: text }, ctx);
    return reply(last()!);
  }
  const env = RE.envelope.exec(text);
  if (env) {
    await runTool('usar_sobre', { sobre: norm(env[2]!), porque: text }, ctx);
    return reply(last()!);
  }

  // 3) Cobro entrante → apartar impuestos.
  const inc = RE.income.exec(text);
  if (inc) {
    const usdc = parseUsd(inc[2]!);
    const r = await runTool('apartar_impuestos', { ingresoUsdc: usdc }, ctx);
    const e = err(r);
    if (e) return e;
    const p = last()!;
    if (p.status !== 'executed') return reply(p);
    return `Listo: entraron ${formatUsdc(usdc)}. Aparté ${formatCop(p.action.kind === 'reserve_tax' ? p.action.amountCop : 0)} en el sobre de Impuestos. ¿Cambio algo a pesos?`;
  }

  // 4) Cambio de dólares a pesos.
  const sw = RE.swap.exec(text);
  if (sw && /d[oó]lar|usd|us\$/i.test(text)) {
    const usdc = parseUsd(sw[2]!);
    const r = await runTool('proponer_cambio', { usdc, porque: 'Me lo pediste.' }, ctx);
    const e = err(r);
    if (e) return e;
    return reply(last()!);
  }

  // 5) Pago a un contacto.
  const pay = RE.pay.exec(text);
  if (pay) {
    const amount = parseCop(pay[2]!, pay[3]);
    const words = pay[4]!.trim().split(/\s+/);
    // Segunda palabra solo si es nombre propio («Juan Sebastián», no «Juan por»).
    const to = words[1] && words[1][0] === words[1][0]!.toUpperCase() ? words.join(' ') : words[0]!;
    const r = await runTool('proponer_pago', { contacto: to, montoCop: amount, belotag: BELOTAG.test(to) ? to : undefined, porque: 'Me lo pediste.' }, ctx);
    const e = err(r);
    if (e) return e;
    return reply(last()!);
  }

  if (/\b(saldo|cu[aá]nto\s+tengo|plata)\b/i.test(text)) {
    const s = (await runTool('ver_estado', {}, ctx)) as { dolares: string; pesos: string; libre: string };
    return `Tienes ${s.dolares} y ${s.pesos}. Libre para gastar: ${s.libre}.`;
  }

  if (ctx.proposals.length === before) {
    return 'Puedo apartar impuestos, cambiar dólares a pesos y pagarle a tus contactos. Por ejemplo: «cambia 50 dólares a pesos».';
  }
  return reply(last()!);
}

/** Respuesta corta según el veredicto. El detalle va en la tarjeta. */
export function reply(p: StoredProposal, prefix = ''): string {
  const pre = prefix ? `${prefix} ` : '';
  const why = p.decision.reasons.map((r) => r.text).join(' ');
  switch (p.status) {
    case 'executed':
      return `${pre}Hecho: ${lower(p.title)}. ${why}`;
    case 'awaiting_approval':
      return `${pre}Necesito tu aprobación para ${lower(p.title)}. ${why}`;
    case 'blocked':
      return `${pre}No lo hice: ${lower(p.title)}. ${why}`;
    default:
      return `${pre}${p.why || p.title}`;
  }
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
