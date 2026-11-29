import type { Verdict } from '@servipagos/guardian';
import { getSettings } from '../store/settings';
import { fakeApi } from './fake';
import { ApiError } from './errors';
import type { Api, Proposal, ProposalStatus } from './types';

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

/** Aviso «terminé el onboarding» (solo suma un contador en el portal admin). Nunca falla hacia afuera. */
export async function markOnboardingComplete() {
  if (usingFake()) return;
  try {
    await req('POST', '/onboarding/complete', {}, 8_000);
  } catch {
    // Silencioso: el contador no bloquea el onboarding.
  }
}

const agentNames: Record<string, string> = {};

/** Toda respuesta con propuestas PREGUNTA dispara la notificación 8.18 (una vez por propuesta). */
async function notify(ps: Proposal[]) {
  if (!ps.some((p) => p.status === 'awaiting_approval')) return;
  try {
    if (ps.some((p) => !agentNames[p.agentId])) {
      const impl = usingFake() ? fakeApi : realApi;
      for (const a of await impl.agents()) agentNames[a.id] = a.name;
    }
  } catch {
    // Sin nombres: el cuerpo dice «Tu agente».
  }
  const { notifyAwaiting } = await import('../lib/notify');
  await notifyAwaiting(ps, agentNames);
}

const tap = <T,>(pick: (r: T) => Proposal[]) => (r: T) => {
  void notify(pick(r)).catch(() => {});
  return r;
};

function withNotify(impl: Api): Api {
  return {
    ...impl,
    agents: () =>
      impl.agents().then((as) => {
        for (const a of as) agentNames[a.id] = a.name;
        return as;
      }),
    chat: (id, body) => impl.chat(id, body).then(tap((r) => r.proposals)),
    proposals: (status) => impl.proposals(status).then(tap((r) => r)),
    proposal: (id) => impl.proposal(id).then(tap((r) => [r])),
  };
}

const realN = withNotify(realApi);
const fakeN = withNotify(fakeApi);

/** Proxy: decide en cada llamada si va a la API real o a la de prueba. */
export const api: Api = new Proxy({} as Api, {
  get(_t, prop: keyof Api) {
    const impl = usingFake() ? fakeN : realN;
    return impl[prop];
  },
});
