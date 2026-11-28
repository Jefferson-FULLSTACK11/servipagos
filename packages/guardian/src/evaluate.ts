import { TAX_ENVELOPE } from './rules';
import { formatCop, formatPct } from './format';
import type { Action, Context, Decision, Destination, Reason } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Guardián determinista: decide PERMITE / PREGUNTA / BLOQUEA.
 * Cualquier bloqueo gana; luego cualquier pregunta; si no, permite.
 */
export function evaluate(action: Action, ctx: Context): Decision {
  const { rules } = ctx;
  const block: Reason[] = [];
  const ask: Reason[] = [];
  const metrics: NonNullable<Decision['metrics']> = {};

  if (ctx.paused) {
    block.push({ rule: 'pausado', text: 'El agente está pausado: no propone ni ejecuta nada.' });
  }

  switch (action.kind) {
    case 'reserve_tax': {
      if (!validAmount(action.amountCop)) block.push(invalid());
      break;
    }
    case 'update_rules': {
      if (action.origin !== 'user') {
        block.push({ rule: 'reglas_solo_persona', text: 'Solo tú puedes cambiar tus reglas, desde Reglas y con tu huella.' });
      }
      break;
    }
    case 'use_envelope': {
      if (action.envelope === TAX_ENVELOPE && action.origin !== 'user') {
        block.push({ rule: 'sobre_impuestos', text: 'El sobre de impuestos no se toca: es plata de la DIAN.' });
      }
      break;
    }
    case 'swap': {
      if (!validAmount(action.amountCop) || !(action.refPrice > 0) || !(action.quotedPrice > 0)) {
        block.push(invalid());
        break;
      }
      const current = action.currentPrice ?? action.quotedPrice;
      // Se venden USDC: menos pesos por dólar es peor. Costo = spread frente a referencia + comisión.
      const spreadPct = Math.max(0, ((action.refPrice - current) / action.refPrice) * 100);
      const feePct = action.feeCop ? (action.feeCop / action.amountCop) * 100 : 0;
      const costPct = round2(spreadPct + feePct);
      const worsenPct = round2(Math.max(0, ((action.quotedPrice - current) / action.quotedPrice) * 100));
      metrics.swapCostPct = costPct;
      metrics.priceWorsenPct = worsenPct;

      if (costPct > rules.maxSwapCostPct) {
        block.push({
          rule: 'costo_cambio',
          text: `El cambio cuesta ${formatPct(costPct)}; tu máximo es ${formatPct(rules.maxSwapCostPct)}.`,
        });
      } else if (worsenPct > rules.maxPriceWorsenPct) {
        ask.push({ rule: 'precio_empeoro', text: `El precio empeoró ${formatPct(worsenPct)} desde que lo viste.` });
      }
      if (action.amountCop > rules.autoSwapMaxCop) {
        ask.push({
          rule: 'cambio_sobre_tope',
          text: `Cambiar ${formatCop(action.amountCop)} supera los ${formatCop(rules.autoSwapMaxCop)} que hago solo.`,
        });
      }
      break;
    }
    case 'pay': {
      if (!validAmount(action.amountCop)) {
        block.push(invalid());
        break;
      }
      const after = ctx.spentTodayCop + action.amountCop;
      metrics.spentAfterCop = after;
      if (after > rules.dailyMaxCop) {
        block.push({
          rule: 'tope_diario',
          text: `Hoy llevarías ${formatCop(after)}; tu tope diario es ${formatCop(rules.dailyMaxCop)}.`,
        });
      }
      if (ctx.taint?.fromDocument && !mentions(ctx.taint.userText, action.destination)) {
        block.push({ rule: 'instruccion_en_documento', text: 'Un documento no te da órdenes: la orden venía escondida en él, no de ti.' });
      }
      if (action.fromEnvelope === TAX_ENVELOPE) {
        block.push({ rule: 'sobre_impuestos', text: 'Tocaría tu sobre de impuestos, y ese no se toca.' });
      }
      if (!action.destination.known) {
        ask.push({ rule: 'contacto_nuevo', text: `${action.destination.name} es una cuenta nueva y no la has aprobado.` });
      }
      if (action.amountCop >= rules.autoPayMaxCop) {
        ask.push({
          rule: 'pago_sobre_tope',
          text: `Pagar ${formatCop(action.amountCop)} no es menor a los ${formatCop(rules.autoPayMaxCop)} que pago solo.`,
        });
      }
      break;
    }
  }

  // Al bloquear también se citan las reglas de «pregunta» que rompía (p. ej. cuenta nueva sin aprobación).
  if (block.length) return { verdict: 'BLOQUEA', reasons: [...block, ...ask.filter((r) => r.rule === 'contacto_nuevo')], metrics };
  if (ask.length) return { verdict: 'PREGUNTA', reasons: ask, metrics };
  return { verdict: 'PERMITE', reasons: [{ rule: 'dentro_de_reglas', text: 'Está dentro de tus reglas.' }], metrics };
}

function validAmount(n: number) {
  return Number.isInteger(n) && n > 0;
}

function invalid(): Reason {
  return { rule: 'monto_invalido', text: 'El monto no es válido: pesos enteros mayores a cero.' };
}

function norm(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Palabras de orden que no cuentan como nombrar a un destino («paga esta factura» no nombra a «Paga Ya SAS»). */
const ORDER_WORDS = new Set([
  'paga', 'pague', 'pagar', 'pago', 'pagale', 'envia', 'enviar', 'transfiere', 'transferir', 'manda', 'mandar',
  'factura', 'cuenta', 'esta', 'este', 'banco', 'cobro', 'servicio', 'abono',
]);

/** ¿La persona nombró este destino con sus propias palabras? Coincidencia por palabra completa. */
function mentions(userText: string, d: Destination) {
  const words = new Set(norm(userText).split(/[^a-z0-9.@_-]+/).filter(Boolean));
  const t = ` ${[...words].join(' ')} `;
  const name = norm(d.name).trim();
  if (name && ` ${norm(userText).replace(/\s+/g, ' ')} `.includes(` ${name} `)) return true;
  if (words.has(norm(d.id))) return true;
  const first = name.split(/\s+/)[0] ?? '';
  return first.length > 2 && !ORDER_WORDS.has(first) && t.includes(` ${first} `);
}
