import * as LocalAuthentication from 'expo-local-authentication';
import { Linking } from 'react-native';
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

export type FingerStatus = 'ready' | 'enroll' | 'nohw';

/** ¿Hay lector y huella registrada? (PIN/patrón solo = falta registrar huella). */
export async function fingerprintStatus(): Promise<FingerStatus> {
  try {
    if (!(await LocalAuthentication.hasHardwareAsync())) return 'nohw';
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level >= LocalAuthentication.SecurityLevel.BIOMETRIC_WEAK ? 'ready' : 'enroll';
  } catch {
    return 'enroll';
  }
}

/** Abre el registro nativo de huella de Android (con dos respaldos). */
export async function openFingerprintEnroll() {
  for (const action of ['android.settings.BIOMETRIC_ENROLL', 'android.settings.FINGERPRINT_ENROLL', 'android.settings.SECURITY_SETTINGS']) {
    try {
      await Linking.sendIntent(action);
      return true;
    } catch {
      // Sigue con el siguiente intent.
    }
  }
  return false;
}

/**
 * Encender «huella»: diálogo nativo de huella. 'ok' solo si la persona se autentica.
 * Sin huella registrada: abre el registro del sistema y devuelve 'enroll'.
 */
export async function enableFingerprint(reason = 'Activa tu huella en Servipagos'): Promise<'ok' | 'cancel' | 'enroll'> {
  const st = await fingerprintStatus();
  if (st !== 'ready') {
    await openFingerprintEnroll();
    return 'enroll';
  }
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      cancelLabel: 'Cancelar',
      disableDeviceFallback: true,
      biometricsSecurityLevel: 'weak',
    });
    if (r.success) return 'ok';
    if (r.error === 'not_enrolled' || r.error === 'not_available') {
      await openFingerprintEnroll();
      return 'enroll';
    }
    return 'cancel';
  } catch {
    return 'cancel';
  }
}
