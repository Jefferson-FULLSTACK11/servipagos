/** Tipos del contrato (docs/api-contract.md). Los de dominio vienen del guardián. */
import type { Action, Decision, Envelope, Rules, Verdict } from '@servipagos/guardian';

export type Mode = 'mock' | 'live-reads';

export interface State {
  mode: Mode;
  balances: { usdc: number; cop: number };
  envelopes: Envelope[];
  freeCop: number;
  refPrice: number;
  rules: Rules;
  paused: boolean;
  spentTodayCop: number;
  pendingCount: number;
}

export type Purpose = 'cobros' | 'pagos' | 'ahorro' | 'general';

export interface Agent {
  id: string;
  name: string;
  purpose: Purpose;
  emoji: string;
  lastMessageAt: string | null;
  lastMessage: string | null;
}

export interface Message {
  id: string;
  agentId: string;
  role: 'user' | 'agent' | 'system';
  text: string;
  createdAt: string;
  tools?: string[];
  proposalId?: string;
  document?: { name: string };
}

export type ProposalStatus = 'executed' | 'awaiting_approval' | 'price_changed' | 'blocked' | 'rejected' | 'expired';

export interface Quote {
  transactionId: string;
  price: number;
  fromUsdc?: number;
  toCop?: number;
  feeCop: number;
  expiresAt: string;
  simulated: true;
}

export interface Proposal {
  id: string;
  agentId: string;
  createdAt: string;
  title: string;
  why: string;
  action: Action;
  decision: Decision;
  status: ProposalStatus;
  quote?: Quote;
  needsOtp: boolean;
  receiptId?: string;
}

/** Datos internos que no salen por la API (se quitan en `publicProposal`). */
export interface StoredProposal extends Proposal {
  taint?: { fromDocument: boolean; userText: string };
  /** USDC del cambio, para recotizar. */
  usdc?: number;
  otp?: { hash: string; exp: number; attempts: number };
}

export interface Receipt {
  id: string;
  proposalId: string;
  createdAt: string;
  what: string;
  why: string;
  costCop: number;
  rule: string;
  beloTransactionId: string;
  simulated: true;
  status: 'success' | 'failed';
}

export interface HistoryEvent {
  id: string;
  at: string;
  kind: 'income' | 'tax' | 'swap' | 'pay' | 'blocked' | 'rules' | 'pause';
  verdict?: Verdict;
  title: string;
  amountCop?: number;
  detail?: string;
  proposalId?: string;
  receiptId?: string;
}

/** Estado propio de Servipagos (lo que belo no sabe: sobres, reglas, pausa). */
export interface CoreState {
  user: string;
  envelopes: Envelope[];
  rules: Rules;
  paused: boolean;
  spentToday: { day: string; cop: number };
  /** Destinos ya pagados: cuentan como conocidos. */
  usedDestinations: string[];
}

/** Error con texto para la persona y código HTTP. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function publicProposal(p: StoredProposal): Proposal {
  const { taint: _t, usdc: _u, otp: _o, ...rest } = p;
  return rest;
}
