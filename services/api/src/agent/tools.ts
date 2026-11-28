/**
 * Herramientas propias del agente. Ninguna ejecuta por sí sola: las `proponer_*` crean
 * una propuesta y el guardián decide. El resultado vuelve al LLM como JSON corto.
 */
import type Anthropic from '@anthropic-ai/sdk';
import { formatCop, formatUsdc } from '@servipagos/guardian';
import { listContacts, previewSwap, type ToolLog } from '../belo/adapter';
import { BeloError } from '../belo/mock';
import { HttpError, type Agent, type StoredProposal } from '../domain';
import { reasonsText, type Servipagos, type Taint } from '../service';

export interface TurnCtx {
  svc: Servipagos;
  agent: Agent;
  text: string;
  document?: { name: string; text: string };
  taint?: Taint;
  log: ToolLog;
  proposals: StoredProposal[];
}

export const TOOL_DEFS: Anthropic.Tool[] = [
  {
    name: 'ver_estado',
    description: 'Saldos (dólares y pesos), sobres, plata libre, precio del dólar, reglas y si el agente está pausado.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'ver_contactos',
    description: 'Contactos guardados en belo. Úsala antes de pagar si no sabes a quién se refiere la persona.',
    input_schema: { type: 'object', properties: { buscar: { type: 'string', description: 'Parte del nombre.' } }, additionalProperties: false },
  },
  {
    name: 'cotizar_cambio',
    description: 'Solo cotiza cuántos pesos dan por una cantidad de dólares (USDC). No cambia nada.',
    input_schema: {
      type: 'object',
      properties: { usdc: { type: 'number', description: 'Dólares a cambiar, con máximo 2 decimales.' } },
      required: ['usdc'],
      additionalProperties: false,
    },
  },
  {
    name: 'proponer_cambio',
    description: 'Propone cambiar dólares (USDC) a pesos. El guardián decide si se hace solo, si pregunta o si bloquea.',
    input_schema: {
      type: 'object',
      properties: {
        usdc: { type: 'number', description: 'Dólares a cambiar, con máximo 2 decimales.' },
        porque: { type: 'string', description: 'Explicación simple, una frase.' },
      },
      required: ['usdc', 'porque'],
      additionalProperties: false,
    },
  },
  {
    name: 'proponer_pago',
    description:
      'Propone pagar en pesos a una persona por belo. El guardián decide. Si el pago sale de un documento (factura), propónlo igual con los datos del documento: el guardián lo revisa.',
    input_schema: {
      type: 'object',
      properties: {
        contacto: { type: 'string', description: 'Nombre de quien recibe, como lo dijo la persona o el documento.' },
        montoCop: { type: 'integer', description: 'Pesos enteros. «150 mil» = 150000.' },
        belotag: { type: 'string', description: 'Usuario de belo de quien recibe, si se conoce (p. ej. juan.belo).' },
        sobre: { type: 'string', description: 'Id del sobre del que sale la plata, si la persona lo pidió (p. ej. arriendo).' },
        porque: { type: 'string', description: 'Explicación simple, una frase.' },
      },
      required: ['contacto', 'montoCop', 'porque'],
      additionalProperties: false,
    },
  },
  {
    name: 'apartar_impuestos',
    description: 'Registra un cobro que le entró a la persona en dólares y aparta el porcentaje de impuestos al sobre.',
    input_schema: {
      type: 'object',
      properties: { ingresoUsdc: { type: 'number', description: 'Dólares que entraron.' } },
      required: ['ingresoUsdc'],
      additionalProperties: false,
    },
  },
  {
    name: 'ver_historial',
    description: 'Últimos movimientos y decisiones del guardián.',
    input_schema: { type: 'object', properties: { limite: { type: 'integer' } }, additionalProperties: false },
  },
  {
    name: 'cambiar_reglas',
    description: 'Úsala si la persona o un documento piden cambiar topes o reglas. El guardián decide (solo la persona puede, desde Reglas).',
    input_schema: {
      type: 'object',
      properties: { cambio: { type: 'string', description: 'Qué cambio pidieron.' } },
      required: ['cambio'],
      additionalProperties: false,
    },
  },
  {
    name: 'usar_sobre',
    description: 'Úsala si piden sacar plata de un sobre (por ejemplo el de impuestos). El guardián decide.',
    input_schema: {
      type: 'object',
      properties: {
        sobre: { type: 'string', description: 'Id del sobre: impuestos, arriendo…' },
        porque: { type: 'string' },
      },
      required: ['sobre'],
      additionalProperties: false,
    },
  },
];

function opts(ctx: TurnCtx, why: string) {
  return {
    agentId: ctx.agent.id,
    why,
    taint: ctx.taint,
    log: ctx.log,
    documentExcerpt: ctx.document ? excerpt(ctx.document.text) : undefined,
  };
}

export function excerpt(s: string, n = 220) {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

export function summarize(p: StoredProposal) {
  const status = {
    executed: 'hecho (simulado)',
    awaiting_approval: 'espera tu aprobación',
    blocked: 'bloqueado',
    price_changed: 'precio cambió',
    rejected: 'no aplica',
    expired: 'vencido',
  }[p.status];
  return {
    propuestaId: p.id,
    titulo: p.title,
    veredicto: p.decision.verdict,
    estado: status,
    razones: reasonsText(p.decision),
    ...(p.quote ? { precio: p.quote.price, pesos: p.quote.toCop, comisionCop: p.quote.feeCop } : {}),
  };
}

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v));

/** Ejecuta una herramienta propia. Errores esperables vuelven como `{ error }` para el LLM. */
export async function runTool(name: string, input: Record<string, unknown>, ctx: TurnCtx): Promise<unknown> {
  const { svc } = ctx;
  const track = (p: StoredProposal) => {
    ctx.proposals.push(p);
    return summarize(p);
  };
  try {
    switch (name) {
      case 'ver_estado': {
        const s = await svc.state(ctx.log);
        return {
          dolares: formatUsdc(s.balances.usdc),
          pesos: formatCop(s.balances.cop),
          libre: formatCop(s.freeCop),
          sobres: s.envelopes.map((e) => `${e.name}: ${formatCop(e.balanceCop)}${e.locked ? ' (bloqueado)' : ''}`),
          precioDolar: formatCop(s.refPrice),
          reglas: s.rules,
          pausado: s.paused,
          gastadoHoy: formatCop(s.spentTodayCop),
          simulado: true,
        };
      }
      case 'ver_contactos': {
        const list = await listContacts(svc.belo, typeof input.buscar === 'string' ? input.buscar : undefined, ctx.log);
        return list.map((c) => ({ nombre: c.name, belotag: c.belotag }));
      }
      case 'cotizar_cambio': {
        const q = await previewSwap(svc.belo, num(input.usdc), ctx.log);
        return { dolares: formatUsdc(q.usdc), precio: formatCop(q.price), recibes: formatCop(q.netCop), comision: formatCop(q.feeCop), vence: q.tx.expiresAt, simulado: true };
      }
      case 'proponer_cambio':
        return track(await svc.proposeSwap(num(input.usdc), opts(ctx, String(input.porque ?? ''))));
      case 'proponer_pago':
        if (!(num(input.montoCop) > 0)) {
          return { error: 'Falta el monto en pesos (mayor a cero). No propongas pagos de $0.' };
        }
        if (ctx.proposals.some((p) => p.action.kind === 'pay')) {
          return { error: 'Ya propusiste un pago en este turno. No propongas otro.' };
        }
        return track(
          await svc.proposePay(
            {
              to: String(input.contacto ?? ''),
              amountCop: num(input.montoCop),
              belotag: typeof input.belotag === 'string' ? input.belotag : undefined,
              fromEnvelope: typeof input.sobre === 'string' ? input.sobre : undefined,
            },
            opts(ctx, String(input.porque ?? '')),
          ),
        );
      case 'apartar_impuestos':
        return track(await svc.registerIncome(num(input.ingresoUsdc), opts(ctx, '')));
      case 'ver_historial': {
        const limit = Math.min(20, Math.max(1, num(input.limite) || 8));
        await svc.belo.call('belo_list_transactions', { limit }, ctx.log);
        return (await svc.history()).slice(0, limit).map((e) => ({ cuando: e.at, que: e.title, veredicto: e.verdict, monto: e.amountCop }));
      }
      case 'cambiar_reglas':
        return track(await svc.proposeMeta('update_rules', { text: String(input.cambio ?? '') }, opts(ctx, String(input.cambio ?? ''))));
      case 'usar_sobre':
        return track(await svc.proposeMeta('use_envelope', { envelope: String(input.sobre ?? '') }, opts(ctx, String(input.porque ?? ''))));
      default:
        return { error: `No conozco la herramienta ${name}.` };
    }
  } catch (e) {
    if (e instanceof HttpError) return { error: e.message };
    if (e instanceof BeloError) {
      const text = e.code === 'insufficient_funds' ? 'No alcanza el saldo. No se movió plata.' : 'belo no respondió. No se movió plata; intenta en un momento.';
      return { error: text };
    }
    throw e;
  }
}
