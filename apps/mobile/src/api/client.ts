import type { Verdict } from '@servipagos/guardian';
import { getSettings } from '../store/settings';
import { fakeApi } from './fake';
import { ApiError } from './errors';
import type { Api, ProposalStatus } from './types';

export { ApiError, errorText } from './errors';

/**
 * API de prueba en memoria: SOLO si se compila con EXPO_PUBLIC_FAKE_API=1
 * o si en Perfil › Demo la URL es «fake». Por defecto se usa la API real.
 */
export function usingFake() {
  return process.env.EXPO_PUBLIC_FAKE_API === '1' || getSettings().apiUrl.trim().toLowerCase() === 'fake';
}

const TIMEOUT_MS = 15_000;

async function req<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown, timeoutMs = TIMEOUT_MS): Promise<T> {
  const base = getSettings().apiUrl.replace(/\/+$/, '');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', 'x-demo-user': 'camila' },
      body: body === undefined ? (method === 'GET' ? undefined : '{}') : JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new ApiError('timeout', 'Servipagos tardó mucho en responder');
    throw new ApiError('offline', 'Sin conexión con Servipagos');
  } finally {
    clearTimeout(timer);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error || `Algo falló (${res.status})`;
    throw new ApiError('http', msg, res.status);
  }
  return data as T;
}

const q = (k: string, v?: string) => (v ? `?${k}=${encodeURIComponent(v)}` : '');

const realApi: Api = {
  health: () => req('GET', '/health'),
  state: () => req('GET', '/state'),
  agents: () => req('GET', '/agents'),
  createAgent: (body) => req('POST', '/agents', body),
  messages: (id) => req('GET', `/agents/${id}/messages`),
  chat: (id, body) => req('POST', `/agents/${id}/chat`, body, 60_000),
  proposals: (status?: ProposalStatus) => req('GET', `/proposals${q('status', status)}`),
  proposal: (id) => req('GET', `/proposals/${id}`),
  approve: (id) => req('POST', `/proposals/${id}/approve`, { biometric: true }),
  execute: (id, body) => req('POST', `/proposals/${id}/execute`, body, 30_000),
  reject: (id) => req('POST', `/proposals/${id}/reject`, {}),
  receipt: (id) => req('GET', `/receipts/${id}`),
  history: (verdict?: Verdict) => req('GET', `/history${q('verdict', verdict)}`),
  profiles: () => req('GET', '/profiles'),
  putRules: (rules) => req('PUT', '/rules', { rules, biometric: true }),
  pause: (paused) => req('POST', '/pause', { paused }),
  demoIncome: (usdc) => req('POST', '/demo/income', { usdc }),
  demoPrice: (deltaPct) => req('POST', '/demo/price', { deltaPct }),
  demoReset: () => req('POST', '/demo/reset', {}),
};

/** Proxy: decide en cada llamada si va a la API real o a la de prueba. */
export const api: Api = new Proxy({} as Api, {
  get(_t, prop: keyof Api) {
    const impl = usingFake() ? fakeApi : realApi;
    return impl[prop];
  },
});
