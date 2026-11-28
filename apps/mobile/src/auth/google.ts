/**
 * Ingreso con Google — SIMULADO para la demo (igual que el código 123456).
 * Las pantallas solo usan signInWithGoogle(); para el proveedor real se cambia
 * este archivo (p. ej. Credential Manager / Firebase) sin tocar las pantallas.
 */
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

type Pending = { resolve: (g: GoogleIdentity) => void; reject: (e: Error) => void };
let pending: Pending | null = null;
const listeners = new Set<(open: boolean) => void>();

/** Abre el selector de cuentas (simulado) y resuelve con la cuenta elegida; rechaza con GoogleCancelled. */
export function signInWithGoogle(): Promise<GoogleIdentity> {
  pending?.reject(new GoogleCancelled());
  return new Promise<GoogleIdentity>((resolve, reject) => {
    pending = { resolve, reject };
    listeners.forEach((l) => l(true));
  });
}

/* ---- Puente con el selector visual (components/GooglePicker.tsx) ---- */

export function onPickerChange(l: (open: boolean) => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function finishPicker(account: GoogleIdentity | null) {
  const p = pending;
  pending = null;
  listeners.forEach((l) => l(false));
  if (!p) return;
  if (account) p.resolve(account);
  else p.reject(new GoogleCancelled());
}
