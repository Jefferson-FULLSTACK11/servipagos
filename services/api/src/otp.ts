/** OTP por correo (Resend). Solo se guarda el hash; 5 min de vida y 3 intentos. */
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 3;

export function newOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashOtp(code: string, proposalId: string, secret: string): string {
  return createHmac('sha256', secret).update(`${proposalId}:${code}`).digest('base64url');
}

export function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function sendOtpEmail(opts: { apiKey: string; from: string; to: string; code: string; what: string }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${opts.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: opts.from,
      to: [opts.to],
      subject: `Tu código de Servipagos: ${opts.code}`,
      text: `Tu código para aprobar «${opts.what}» es ${opts.code}. Vence en 5 minutos. Si no fuiste tú, no lo compartas.`,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Resend respondió ${res.status}`);
}
