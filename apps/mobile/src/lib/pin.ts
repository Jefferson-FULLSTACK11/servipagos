import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

/**
 * Clave de 6 números (7.10). Solo se guarda el HASH: SHA-256(sal + clave), con sal aleatoria,
 * en el almacén seguro del sistema (Keystore). La clave en claro nunca se guarda.
 */
const KEY = 'sp_pin_v1';
/** Sin clave creada (cuentas anteriores a 7.10), el demo acepta este PIN. */
export const DEMO_PIN = '123456';

interface Stored {
  salt: string;
  hash: string;
}

async function digest(salt: string, pin: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

async function read(): Promise<Stored | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

export async function hasPin() {
  return (await read()) !== null;
}

export async function savePin(pin: string) {
  const bytes = Crypto.getRandomBytes(16);
  const salt = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const hash = await digest(salt, pin);
  await SecureStore.setItemAsync(KEY, JSON.stringify({ salt, hash }));
}

export async function verifyPin(pin: string) {
  const s = await read();
  if (!s) return pin === DEMO_PIN;
  return (await digest(s.salt, pin)) === s.hash;
}

export async function clearPin() {
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Nada que borrar.
  }
}

/** «Sin 1-2-3-4»: rechaza secuencias (123456, 654321) y repetidos (111111, 121212). */
export function weakSequence(pin: string) {
  if (pin.length < 2) return false;
  const d = pin.split('').map(Number);
  const steps = d.slice(1).map((x, i) => x - d[i]!);
  if (steps.every((s) => s === 1) || steps.every((s) => s === -1) || steps.every((s) => s === 0)) return true;
  if (pin.length >= 4 && new Set(d).size <= 2) return true;
  return false;
}

/** «Sin tu fecha»: rechaza claves con forma de fecha (DDMMAA, AAAAMM…) o años 19xx/20xx al inicio o al final. */
export function looksLikeDate(pin: string) {
  if (pin.length !== 6) return false;
  const dd = Number(pin.slice(0, 2));
  const mm = Number(pin.slice(2, 4));
  const ddmmaa = dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12;
  const mm2 = Number(pin.slice(0, 2));
  const dd2 = Number(pin.slice(2, 4));
  const mmddaa = mm2 >= 1 && mm2 <= 12 && dd2 >= 1 && dd2 <= 31;
  const year = /^(19|20)\d\d/.test(pin) || /(19|20)\d\d$/.test(pin);
  // Una fecha completa DDMMAA o MMDDAA con año razonable (40-99 o 00-26).
  const yy = Number(pin.slice(4, 6));
  const yyOk = yy >= 40 || yy <= 26;
  return ((ddmmaa || mmddaa) && yyOk) || year;
}
