import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { enableFingerprint, fingerprintStatus } from '../auth/biometric';

export const ENROLL_NOTE = 'Registra tu huella en Android y vuelve';

/**
 * Toggle de huella nativo: al encender sale el diálogo de Android y solo queda encendido si se autentica.
 * Sin huella registrada abre el registro del sistema; al volver al app (AppState active) se revisa otra vez.
 */
export function useFingerprintToggle(value: boolean, setValue: (v: boolean) => void) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active' || !note) return;
      void fingerprintStatus().then((s) => {
        if (s === 'ready') setNote('');
      });
    });
    return () => sub.remove();
  }, [note]);

  async function toggle(v: boolean) {
    if (!v) {
      setNote('');
      setValue(false);
      return;
    }
    if (busy) return;
    setBusy(true);
    const r = await enableFingerprint();
    setBusy(false);
    if (r === 'ok') {
      setNote('');
      setValue(true);
    } else {
      setValue(false);
      setNote(r === 'enroll' ? ENROLL_NOTE : '');
    }
  }

  return { value, toggle: (v: boolean) => void toggle(v), note, busy };
}
