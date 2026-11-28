/** Tipos de docs/api-contract.md. Los de dominio vienen del guardián, no se redefinen. */
import type { Action, Decision, Envelope, Rules, Verdict } from '@servipagos/guardian';

export type { Action, Decision, Envelope, Rules, Verdict };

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

export type ProfileKey = 'prudente' | 'equilibrado' | 'agil';

export interface ChatDocument {
  name: string;
  text: string;
}

export interface Api {
  health(): Promise<{ ok: true; mode: Mode; llm: 'anthropic' | 'scripted' }>;
  state(): Promise<State>;
  agents(): Promise<Agent[]>;
  createAgent(body: { name: string; purpose: Purpose; emoji?: string }): Promise<Agent>;
  messages(agentId: string): Promise<Message[]>;
  chat(agentId: string, body: { text: string; document?: ChatDocument }): Promise<{ messages: Message[]; proposals: Proposal[] }>;
  proposals(status?: ProposalStatus): Promise<Proposal[]>;
  proposal(id: string): Promise<Proposal>;
  approve(id: string): Promise<{ approvalToken: string; otpSent: boolean; expiresAt: string }>;
  execute(id: string, body: { approvalToken: string; otp?: string }): Promise<{ proposal: Proposal; receipt?: Receipt; tools?: string[] }>;
  reject(id: string): Promise<Proposal>;
  receipt(id: string): Promise<Receipt>;
  history(verdict?: Verdict): Promise<HistoryEvent[]>;
  profiles(): Promise<Record<ProfileKey, Rules>>;
  putRules(rules: Rules): Promise<Rules>;
  pause(paused: boolean): Promise<State>;
  demoIncome(usdc: number): Promise<State>;
  demoPrice(deltaPct: number): Promise<State>;
  demoReset(): Promise<State>;
}
