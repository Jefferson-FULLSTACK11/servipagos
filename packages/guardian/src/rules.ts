import type { ProfileId, Rules } from './types';

export const TAX_ENVELOPE = 'impuestos';

export const PROFILES: Record<Exclude<ProfileId, 'personal'>, Rules> = {
  prudente: {
    profile: 'prudente', taxPct: 15, autoSwapMaxCop: 340_000, autoPayMaxCop: 100_000,
    dailyMaxCop: 800_000, maxSwapCostPct: 1.5, maxPriceWorsenPct: 0.3,
  },
  equilibrado: {
    profile: 'equilibrado', taxPct: 15, autoSwapMaxCop: 680_000, autoPayMaxCop: 200_000,
    dailyMaxCop: 1_500_000, maxSwapCostPct: 2, maxPriceWorsenPct: 0.5,
  },
  agil: {
    profile: 'agil', taxPct: 15, autoSwapMaxCop: 1_360_000, autoPayMaxCop: 400_000,
    dailyMaxCop: 3_000_000, maxSwapCostPct: 2, maxPriceWorsenPct: 0.8,
  },
};

export const DEFAULT_RULES: Rules = PROFILES.equilibrado;

/** Valida reglas editadas por la persona; lanza un Error con texto para la UI si son incoherentes. */
export function validateRules(r: Rules): Rules {
  const ints = [r.autoSwapMaxCop, r.autoPayMaxCop, r.dailyMaxCop];
  if (ints.some((n) => !Number.isInteger(n) || n < 0)) throw new Error('Los topes van en pesos enteros, sin negativos');
  if (r.autoPayMaxCop > r.dailyMaxCop) throw new Error('El tope por pago no puede superar el tope diario');
  if (r.taxPct < 0 || r.taxPct > 50) throw new Error('El sobre de impuestos va de 0 % a 50 %');
  if (r.maxSwapCostPct <= 0 || r.maxSwapCostPct > 5) throw new Error('El costo máximo de cambio va de 0 % a 5 %');
  if (r.maxPriceWorsenPct < 0 || r.maxPriceWorsenPct > r.maxSwapCostPct) {
    throw new Error('La variación de precio no puede superar el costo máximo');
  }
  return r;
}
