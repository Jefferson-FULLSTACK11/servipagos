import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { clearPin } from '../lib/pin';

/** API en Cloud Run (HTTPS). Se cambia con EXPO_PUBLIC_API_URL al compilar o en Perfil › Demo. */
export const DEFAULT_API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://servipagos-api-372527136105.us-east1.run.app';
/** API local del PC del demo en la red Wi-Fi (opción en Perfil › Demo; requiere cleartext). */
export const LAN_API_URL = 'http://192.168.1.40:8080';

export type OnbStep = 'bienvenida' | 'cuenta' | 'google' | 'ingresar' | 'codigo' | 'clave' | 'belo' | 'ubicacion' | 'listo' | 'done';

/** País y moneda local (solo en el equipo). source: gps = detectado, manual = elegido, default = Colombia por defecto. */
export interface Region {
  country: string;
  countryName: string;
  currency: string;
  source: 'gps' | 'manual' | 'default';
}

/** Versión vigente de Términos y Política de datos (Ley 1581 de 2012). */
export const TERMS_VERSION = '2026-11-28';

export interface Consents {
  terms: { accepted: boolean; at: string; version: string };
  analytics: { accepted: boolean; at: string };
}

export interface Settings {
  apiUrl: string;
  step: OnbStep;
  name: string;
  phone: string;
  email: string;
  perms: { swap: boolean; pay: boolean };
  biometric: boolean;
  /** «Avisarme para aprobar»: notificación con Aprobar / Rechazar (8.18). */
  notify: boolean;
  /** Ruta: crear con celular (código → belo), ingresar (código → Inicio) o crear con Google (sin código). */
  mode: 'signup' | 'login' | 'google';
  /** Cómo se creó la cuenta guardada; sin valor = no hay cuenta en el equipo. */
  authProvider?: 'google' | 'phone';
  /** Cuenta creada con celular a la que luego se vinculó Google (QA-38). */
  googleLinked?: boolean;
  /** Cuenta de Google elegida en el selector, mientras se completa 7.9. */
  googleDraft?: { name: string; email: string };
  consents?: Consents;
  /** País y moneda (7.12 Permite tu ubicación); sin valor = Colombia / COP. */
  region?: Region;
}

const KEY = 'sp.settings.v1';

const initial: Settings = {
  apiUrl: DEFAULT_API_URL,
  step: 'bienvenida',
  name: '',
  phone: '',
  email: '',
  perms: { swap: true, pay: true },
  biometric: true,
  notify: true,
  mode: 'signup',
};

let current: Settings = initial;
let loaded = false;
const listeners = new Set<() => void>();

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) current = { ...initial, ...JSON.parse(raw) };
  } catch {
    current = initial;
  }
  loaded = true;
  listeners.forEach((l) => l());
  return current;
}

export function getSettings() {
  return current;
}

export function isLoaded() {
  return loaded;
}

export async function setSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  listeners.forEach((l) => l());
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Sin almacenamiento: el avance vive en memoria hasta cerrar el app.
  }
}

/** Borra el avance del onboarding (conserva la URL de la API). */
export async function resetOnboarding() {
  await setSettings({ ...initial, apiUrl: current.apiUrl });
}

/** Cerrar sesión: va a Ingresar; conserva cuenta, permisos, huella y consentimientos (las reglas viven en la API). */
export async function logout(step: 'ingresar' | 'bienvenida' = 'ingresar') {
  await setSettings({ step, mode: step === 'ingresar' ? 'login' : 'signup' });
}

/** Borrar mi cuenta: vacía todo el almacenamiento local (conserva la URL de la API en memoria). */
export async function wipeLocal() {
  const apiUrl = current.apiUrl;
  await clearPin();
  try {
    await AsyncStorage.clear();
  } catch {
    // Sin almacenamiento: igual se limpia la memoria.
  }
  current = { ...initial, apiUrl };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => current);
}
