import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/** API en Cloud Run (HTTPS). Se cambia con EXPO_PUBLIC_API_URL al compilar o en Perfil › Demo. */
export const DEFAULT_API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://servipagos-api-372527136105.us-east1.run.app';
/** API local del PC del demo en la red Wi-Fi (opción en Perfil › Demo; requiere cleartext). */
export const LAN_API_URL = 'http://192.168.1.40:8080';

export type OnbStep = 'bienvenida' | 'cuenta' | 'codigo' | 'belo' | 'listo' | 'done';

export interface Settings {
  apiUrl: string;
  step: OnbStep;
  name: string;
  phone: string;
  email: string;
  perms: { swap: boolean; pay: boolean };
  biometric: boolean;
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

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => current);
}
