import type { Cop } from './types';

export interface Envelope {
  id: string;
  name: string;
  balanceCop: Cop;
  locked?: boolean;
}

/** QA-06: libre = total − sobres. Nunca negativo. */
export function freeBalance(totalCop: Cop, envelopes: Envelope[]): Cop {
  const reserved = envelopes.reduce((s, e) => s + e.balanceCop, 0);
  return Math.max(0, totalCop - reserved);
}

/** Cuánto va al sobre de impuestos de un ingreso. */
export function taxReserve(incomeCop: Cop, taxPct: number): Cop {
  return Math.round((incomeCop * taxPct) / 100);
}
