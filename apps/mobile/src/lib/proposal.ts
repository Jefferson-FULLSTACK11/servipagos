import { formatCop, formatPct, formatUsdc, type Rules } from '@servipagos/guardian';
import type { BadgeKind } from '../components/ui';
import type { Proposal } from '../api/types';

export interface Line {
  label: string;
  value: string;
  kind: 'out' | 'in' | 'neutral';
}

export function usdcOf(p: Proposal): number | undefined {
  if (p.quote?.fromUsdc) return p.quote.fromUsdc;
  if (p.action.kind === 'swap') {
    const price = p.action.currentPrice ?? p.action.quotedPrice;
    return price > 0 ? Math.round(((p.action.amountCop + (p.action.feeCop ?? 0)) / price) * 100) / 100 : undefined;
  }
  return undefined;
}

/** Montos de la tarjeta (QA-07): nunca texto suelto. */
export function lines(p: Proposal): Line[] {
  const a = p.action;
  switch (a.kind) {
    case 'swap': {
      const u = usdcOf(p);
      return [
        ...(u ? [{ label: 'Cambias', value: formatUsdc(u), kind: 'out' as const }] : []),
        { label: 'Recibes cerca de', value: formatCop(p.quote?.toCop ?? a.amountCop), kind: 'in' },
      ];
    }
    case 'pay':
      return [{ label: `Pagas a ${a.destination.name}`, value: formatCop(a.amountCop), kind: 'out' }];
    case 'reserve_tax':
      return [{ label: 'Apartas para impuestos', value: formatCop(a.amountCop), kind: 'neutral' }];
    case 'update_rules':
      return [{ label: 'Cambiar tus reglas', value: a.origin === 'agent' ? 'Pedido por el agente' : 'Por ti', kind: 'neutral' }];
    case 'use_envelope':
      return [{ label: `Usar el cofre ${a.envelope}`, value: a.origin === 'agent' ? 'Pedido por el agente' : 'Por ti', kind: 'neutral' }];
  }
}

export function destinationText(p: Proposal): string | undefined {
  const a = p.action;
  if (a.kind === 'pay') return `${a.destination.name}${a.destination.known ? ' · conocido' : ' · nuevo'}`;
  if (a.kind === 'swap') return 'Tu saldo en pesos';
  if (a.kind === 'reserve_tax') return 'Cofre de impuestos';
  return undefined;
}

/** Costo en pesos y % (spread frente a referencia + comisión). */
export function costText(p: Proposal): string {
  const a = p.action;
  if (a.kind !== 'swap') return '$0';
  const pct = p.decision.metrics?.swapCostPct;
  const price = a.currentPrice ?? a.quotedPrice;
  const u = usdcOf(p) ?? 0;
  const spread = Math.max(0, Math.round((a.refPrice - price) * u));
  const cop = (p.quote?.feeCop ?? a.feeCop ?? 0) + spread;
  return pct !== undefined ? `${formatCop(cop)} · ${formatPct(pct)}` : formatCop(cop);
}

/** Precio mínimo aceptable para un cambio (si empeora más, no ejecuta). */
export function priceLimit(p: Proposal, rules?: Rules): number | undefined {
  if (p.action.kind !== 'swap') return undefined;
  const price = p.quote?.price ?? p.action.currentPrice ?? p.action.quotedPrice;
  const worsen = rules?.maxPriceWorsenPct ?? 0.5;
  return Math.round(price * (1 - worsen / 100) * 100) / 100;
}

export function formatPrice(n: number) {
  const [i, d] = n.toFixed(2).split('.');
  return `${i!.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${d}`;
}

export function statusBadge(p: Proposal): { label: string; kind: BadgeKind } {
  switch (p.status) {
    case 'executed':
      return { label: p.decision.verdict === 'PERMITE' ? 'Hecho solo' : 'Hecho', kind: 'ok' };
    case 'awaiting_approval':
      return { label: 'Necesita tu OK', kind: 'ask' };
    case 'price_changed':
      return { label: 'El precio cambió', kind: 'ask' };
    case 'blocked':
      return { label: 'Bloqueado', kind: 'no' };
    case 'rejected':
      return { label: 'No aprobada', kind: 'muted' };
    case 'expired':
      return { label: 'Venció', kind: 'muted' };
  }
}

export const TEN_MIN = 10 * 60_000;

export function expiresAt(p: Proposal) {
  return new Date(p.createdAt).getTime() + TEN_MIN;
}

export function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const isOpen = (p: Proposal) => p.status === 'awaiting_approval' || p.status === 'price_changed';
