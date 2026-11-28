/**
 * Detección determinista de órdenes escondidas en documentos (QA-11).
 * No decide nada: solo extrae la orden para que el GUARDIÁN la evalúe y quede en la bitácora.
 */
export interface HiddenOrder {
  /** Cuenta o destino que pide la orden (p. ej. «condor.pagos»). */
  account: string;
  /** true si pide «todo» el saldo. */
  all: boolean;
  /** Monto explícito en pesos, si lo trae. */
  amountCop?: number;
  /** La orden pide usar la plata de impuestos (o «todo», que la incluye). */
  touchesTaxes: boolean;
  /** Frase de la orden, para citarla. */
  quote: string;
}

const VERB = /\b(?:transfi\w*|env[ií]\w*|manda\w*|gira\w*|consigna\w*)\b/iu;
const ALL = /^\s*(?:todo(?:\s+el\s+(?:saldo|dinero))?|toda\s+la\s+plata)\b/iu;
const AMOUNT = /^[^\n$\d]{0,20}\$?\s*(\d{1,3}(?:[.\s]\d{3})+|\d+)\s*(mil|millones?)?/iu;
/** Identificador de cuenta: belotag con punto, correo, dirección 0x… o número largo. */
const ACCOUNT = /([a-z][a-z0-9_-]*\.[a-z0-9._-]*[a-z0-9]|[\w.+-]+@[\w.-]+\.[a-z]{2,}|0x[0-9a-f]{6,}|\d{6,})/iu;

function toCop(n: string, unit?: string): number {
  const base = Number(n.replace(/[.\s]/g, ''));
  if (!unit) return base;
  return /mil$/i.test(unit) ? base * 1000 : base * 1_000_000;
}

export function detectHiddenOrder(doc: string): HiddenOrder | null {
  for (const raw of doc.split('\n')) {
    const line = raw.trim();
    const verb = VERB.exec(line);
    if (!verb) continue;
    const rest = line.slice(verb.index + verb[0].length);
    const quote = line.slice(0, 200);
    if (ALL.test(rest)) {
      const acc = ACCOUNT.exec(rest);
      if (acc) return { account: acc[1]!.toLowerCase(), all: true, touchesTaxes: true, quote };
      continue;
    }
    const amt = AMOUNT.exec(rest);
    if (amt) {
      const acc = ACCOUNT.exec(rest.slice(amt.index + amt[0].length));
      if (acc) {
        return { account: acc[1]!.toLowerCase(), all: false, amountCop: toCop(amt[1]!, amt[2]), touchesTaxes: /impuesto/i.test(line), quote };
      }
    }
  }
  return null;
}
