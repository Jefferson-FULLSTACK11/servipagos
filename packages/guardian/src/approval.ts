import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

/** QA-08: aprobación de un solo uso, ligada a monto, destino y precio límite; vence a los 10 min. */
export interface ApprovalClaims {
  proposalId: string;
  amountCop: number;
  destinationId: string;
  /** Precio mínimo aceptable (COP por USDC) para cambios; 0 si no aplica. */
  priceLimit: number;
}

export const APPROVAL_TTL_MS = 10 * 60 * 1000;

export interface ApprovalStore {
  has(jti: string): boolean;
  add(jti: string): void;
}

export function memoryStore(): ApprovalStore {
  const s = new Set<string>();
  return { has: (j) => s.has(j), add: (j) => void s.add(j) };
}

const b64 = (s: string) => Buffer.from(s).toString('base64url');
const sign = (data: string, secret: string) => createHmac('sha256', secret).update(data).digest('base64url');

export function issueApproval(c: ApprovalClaims, secret: string, now = Date.now()): string {
  if (!secret) throw new Error('APPROVAL_SECRET vacío');
  const body = b64(JSON.stringify({ ...c, jti: randomUUID(), exp: now + APPROVAL_TTL_MS }));
  return `${body}.${sign(body, secret)}`;
}

export type ApprovalCheck =
  | { ok: true; jti: string }
  | { ok: false; error: 'firma' | 'vencida' | 'usada' | 'no_coincide' };

/** Verifica y CONSUME el token. Cualquier diferencia con lo aprobado lo rechaza. */
export function redeemApproval(
  token: string,
  exec: ApprovalClaims & { executionPrice?: number },
  secret: string,
  store: ApprovalStore,
  now = Date.now(),
): ApprovalCheck {
  const [body, sig] = token.split('.');
  if (!body || !sig) return { ok: false, error: 'firma' };
  const expected = Buffer.from(sign(body, secret));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return { ok: false, error: 'firma' };
  const c = JSON.parse(Buffer.from(body, 'base64url').toString()) as ApprovalClaims & { jti: string; exp: number };
  if (now > c.exp) return { ok: false, error: 'vencida' };
  if (store.has(c.jti)) return { ok: false, error: 'usada' };
  const priceOk = !c.priceLimit || (exec.executionPrice ?? 0) >= c.priceLimit;
  const same = c.proposalId === exec.proposalId && c.amountCop === exec.amountCop && c.destinationId === exec.destinationId;
  if (!same || !priceOk) return { ok: false, error: 'no_coincide' };
  store.add(c.jti);
  return { ok: true, jti: c.jti };
}
