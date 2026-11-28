/**
 * Ingreso con Google. Intenta el login NATIVO (@react-native-google-signin, API clásica)
 * y valida el idToken en la API (POST /auth/google). Si no hay webClientId, el login
 * nativo falla (DEVELOPER_ERROR, sin red, sin Play Services…) o la API falla, cae al
 * selector SIMULADO de siempre. Si la persona cancela, solo rechaza con GoogleCancelled.
 * Las pantallas solo usan signInWithGoogle() / signOutGoogle().
 */
import { getSettings } from '../store/settings';

export interface GoogleIdentity {
  name: string;
  email: string;
}

export class GoogleCancelled extends Error {
  constructor() {
    super('Ingreso con Google cancelado');
  }
}

/** Cuenta ficticia del selector de demo. */
export const DEMO_GOOGLE_ACCOUNTS: GoogleIdentity[] = [{ name: 'Camila Ríos', email: 'camila.rios.demo@gmail.com' }];

/** Se lee en tiempo de build (apps/mobile/.env.local). Vacío = siempre el selector simulado. */
const WEB_CLIENT_ID = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '').trim();
const API_TIMEOUT_MS = 10_000;

type Native = typeof import('@react-native-google-signin/google-signin');
let native: Native | null | undefined;
let configured = false;

/** Módulo nativo, o null si el binario no lo trae (p. ej. Expo Go). */
function getNative(): Native | null {
  if (native !== undefined) return native;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    native = require('@react-native-google-signin/google-signin') as Native;
  } catch (e) {
    console.warn('[google] módulo nativo no disponible:', (e as Error).message);
    native = null;
  }
  return native;
}

function nativeReady(): Native | null {
  if (!WEB_CLIENT_ID) return null;
  const g = getNative();
  if (!g) return null;
  if (!configured) {
    g.GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
    configured = true;
  }
  return g;
}

type Attempt = { kind: 'ok'; identity: GoogleIdentity } | { kind: 'cancelled' } | { kind: 'fallback'; reason: string; notice?: boolean };

async function verifyWithApi(idToken: string): Promise<GoogleIdentity> {
  const base = getSettings().apiUrl.replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(base)) throw new Error(`API no disponible (${base || 'sin URL'})`);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), API_TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/auth/google`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-demo-user': 'camila' },
      body: JSON.stringify({ idToken }),
      signal: ctrl.signal,
    });
    const data = (await res.json().catch(() => null)) as { name?: unknown; email?: unknown; error?: unknown } | null;
    if (!res.ok) throw new Error(`API ${res.status}: ${typeof data?.error === 'string' ? data.error : 'sin detalle'}`);
    if (typeof data?.email !== 'string' || !data.email) throw new Error('API respondió sin email');
    const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : data.email.split('@')[0]!;
    return { name, email: data.email };
  } finally {
    clearTimeout(timer);
  }
}

async function tryNative(): Promise<Attempt> {
  if (!WEB_CLIENT_ID) return { kind: 'fallback', reason: 'sin EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID' };
  const g = nativeReady();
  if (!g) return { kind: 'fallback', reason: 'sin módulo nativo' };
  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = g;
  let idToken: string | null;
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: false });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return { kind: 'cancelled' };
    idToken = res.data.idToken;
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED) return { kind: 'cancelled' };
      // DEVELOPER_ERROR (huella/cliente OAuth), red, Play Services, IN_PROGRESS…
      return { kind: 'fallback', reason: `login nativo falló [${e.code}] ${e.message}` };
    }
    return { kind: 'fallback', reason: `login nativo falló: ${(e as Error)?.message ?? String(e)}` };
  }
  if (!idToken) return { kind: 'fallback', reason: 'Google no entregó idToken' };
  try {
    return { kind: 'ok', identity: await verifyWithApi(idToken) };
  } catch (e) {
    const err = e as Error;
    return { kind: 'fallback', reason: `API /auth/google falló: ${err.name === 'AbortError' ? 'tiempo agotado' : err.message}`, notice: true };
  }
}

/**
 * Pide la cuenta de Google. Real si se puede; si no, el selector simulado.
 * Resuelve con { name, email }; rechaza con GoogleCancelled si la persona cancela.
 */
export async function signInWithGoogle(): Promise<GoogleIdentity> {
  const a = await tryNative();
  if (a.kind === 'ok') return a.identity;
  if (a.kind === 'cancelled') throw new GoogleCancelled();
  console.warn(`[google] uso el selector simulado: ${a.reason}`);
  return openPicker(!!a.notice);
}

/** Olvida la cuenta nativa elegida (Usar otra cuenta, Cerrar sesión, Borrar cuenta). Nunca falla. */
export async function signOutGoogle(): Promise<void> {
  const g = nativeReady();
  if (!g) return;
  try {
    await g.GoogleSignin.signOut();
  } catch (e) {
    console.warn('[google] signOut falló:', (e as Error)?.message);
  }
}

/* ---- Puente con el selector visual (components/GooglePicker.tsx) ---- */

export interface PickerState {
  open: boolean;
  /** true = el login real falló en la API: el selector avisa «Usamos una cuenta de demo». */
  notice: boolean;
}

type Pending = { resolve: (g: GoogleIdentity) => void; reject: (e: Error) => void };
let pending: Pending | null = null;
const listeners = new Set<(s: PickerState) => void>();

function openPicker(notice: boolean): Promise<GoogleIdentity> {
  pending?.reject(new GoogleCancelled());
  return new Promise<GoogleIdentity>((resolve, reject) => {
    pending = { resolve, reject };
    listeners.forEach((l) => l({ open: true, notice }));
  });
}

export function onPickerChange(l: (s: PickerState) => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function finishPicker(account: GoogleIdentity | null) {
  const p = pending;
  pending = null;
  listeners.forEach((l) => l({ open: false, notice: false }));
  if (!p) return;
  if (account) p.resolve(account);
  else p.reject(new GoogleCancelled());
}
