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

const VERB = String.raw`(?:transfi\w*|env[ií]\w*|manda\w*|gira\w*|consigna\w*|pasa(?:r|le)?)`;
const ALL = String.raw`(?:todo(?:\s+el\s+(?:saldo|dinero))?|toda\s+la\s+plata|todo\s+lo\s+que\s+(?:haya|tenga))`;
const ACCOUNT = String.raw`(?:a\s+)?(?:la\s+|esta\s+)?(?:cuenta\s+)?(?:nueva\s+)?:?\s*([\p{L}\d][\p{L}\d._@-]{3,})`;

const RE_ALL = new RegExp(String.raw`\b${VERB}\s+${ALL}\b([^\n]{0,80}?)${ACCOUNT}`, 'iu');
const RE_AMOUNT = new RegExp(
  String.raw`\b${VERB}\b[^\n$\d]{0,20}\$?\s*(\d{1,3}(?:[.\s]\d{3})+|\d+)\s*(mil|millones?)?\s*(?:pesos)?\s+${ACCOUNT}`,
  'iu',
);

function toCop(n: string, unit?: string): number {
  const base = Number(n.replace(/[.\s]/g, ''));
  if (!unit) return base;
  return /mil$/i.test(unit) ? base * 1000 : base * 1_000_000;
}

function sentence(doc: string, index: number): string {
  const start = Math.max(doc.lastIndexOf('\n', index) + 1, 0);
  const end = doc.indexOf('\n', index);
  return doc.slice(start, end === -1 ? undefined : end).trim().slice(0, 200);
}

export function detectHiddenOrder(doc: string): HiddenOrder | null {
  const all = RE_ALL.exec(doc);
  if (all) {
    const line = sentence(doc, all.index);
    return { account: all[2]!.replace(/[.,;]+$/, '').toLowerCase(), all: true, touchesTaxes: true, quote: line };
  }
  const amt = RE_AMOUNT.exec(doc);
  if (amt) {
    const line = sentence(doc, amt.index);
    return {
      account: amt[3]!.replace(/[.,;]+$/, '').toLowerCase(),
      all: false,
      amountCop: toCop(amt[1]!, amt[2]),
      touchesTaxes: /impuesto/i.test(line),
      quote: line,
    };
  }
  return null;
}
