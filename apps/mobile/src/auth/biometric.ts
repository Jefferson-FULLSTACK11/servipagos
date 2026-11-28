import * as LocalAuthentication from 'expo-local-authentication';
import { getSettings } from '../store/settings';

export type AuthResult = 'ok' | 'cancel' | 'unavailable';

/**
 * Pide huella; si el equipo no tiene huella cae al PIN/patrón del sistema.
 * Si no hay ninguno (emulador), devuelve 'unavailable' y la UI muestra un botón de confirmar.
 */
export async function confirmIdentity(reason: string): Promise<AuthResult> {
  if (!getSettings().biometric) return 'unavailable';
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if (level === LocalAuthentication.SecurityLevel.NONE) return 'unavailable';
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      cancelLabel: 'Cancelar',
      disableDeviceFallback: false,
    });
    if (r.success) return 'ok';
    if (r.error === 'not_enrolled' || r.error === 'not_available' || r.error === 'passcode_not_set') return 'unavailable';
    return 'cancel';
  } catch {
    return 'unavailable';
  }
}
