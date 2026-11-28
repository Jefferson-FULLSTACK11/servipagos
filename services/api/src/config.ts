import { randomBytes } from 'node:crypto';

export interface Config {
  port: number;
  approvalSecret: string;
  anthropicApiKey?: string;
  anthropicModel: string;
  /** Forzar el agente: 'scripted' ignora la clave de Anthropic (pruebas). */
  llm?: 'anthropic' | 'scripted';
  resendApiKey?: string;
  otpEmailTo?: string;
  otpEmailFrom: string;
  beloAccessToken?: string;
  store: 'memory' | 'firestore';
  /** Leer el precio público de belo al arrancar y cada 60 s. */
  priceFeed: boolean;
}

const DEFAULT_MODEL = 'claude-sonnet-5-5';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  let approvalSecret = env.APPROVAL_SECRET?.trim() ?? '';
  if (!approvalSecret) {
    approvalSecret = randomBytes(32).toString('base64url');
    console.warn('[api] APPROVAL_SECRET vacío: generé uno aleatorio. Las aprobaciones no sobreviven a un reinicio.');
  }
  let model = env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;
  if (/fable|mythos/i.test(model)) {
    console.warn(`[api] ANTHROPIC_MODEL=${model} no está permitido en este proyecto; uso ${DEFAULT_MODEL}.`);
    model = DEFAULT_MODEL;
  }
  return {
    port: Number(env.PORT) || 8080,
    approvalSecret,
    anthropicApiKey: env.ANTHROPIC_API_KEY?.trim() || undefined,
    anthropicModel: model,
    resendApiKey: env.RESEND_API_KEY?.trim() || undefined,
    otpEmailTo: env.OTP_EMAIL_TO?.trim() || undefined,
    otpEmailFrom: env.OTP_EMAIL_FROM?.trim() || 'Servipagos <onboarding@resend.dev>',
    beloAccessToken: env.BELO_ACCESS_TOKEN?.trim() || undefined,
    store: env.STORE === 'firestore' ? 'firestore' : 'memory',
    priceFeed: env.PRICE_FEED !== 'off',
  };
}
