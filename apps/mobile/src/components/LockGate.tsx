import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { Fingerprint, KeyRound, LogIn } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { confirmIdentity } from '../auth/biometric';
import { signOutGoogle } from '../auth/google';
import { getSettings, logout, setSettings, useSettings } from '../store/settings';
import { c } from '../theme';
import { Button, T } from './ui';
import { Keypad, PinDots } from './Keypad';
import { verifyPin } from '../lib/pin';
import { Gradient, Logo } from './visual';
import { useColumn } from '../lib/layout';

const AWAY_MS = 60_000;

/** Al abrir desde «Aprobar» de la notificación no se bloquea: la hoja 8.19 ya pide huella o clave. */
let skipUntil = 0;
export function skipNextLock() {
  skipUntil = Date.now() + 5_000;
}

function shouldLock() {
  const s = getSettings();
  return s.step === 'done' && s.biometric;
}

/**
 * Desbloqueo con huella: al abrir en frío y al volver del fondo tras más de 60 s,
 * si la persona activó «Aprobar con huella». Sin huella cae al PIN del sistema;
 * sin ninguno (emulador), muestra «Entrar».
 */
export function LockGate() {
  const [locked, setLocked] = useState(shouldLock);
  const col = useColumn();
  const [phase, setPhase] = useState<'asking' | 'retry' | 'fallback' | 'pin'>('asking');
  const [pin, setPin] = useState('');
  const [pinErr, setPinErr] = useState('');
  const awayAt = useRef<number | null>(null);
  const asking = useRef(false);

  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setPhase('asking');
    const r = await confirmIdentity('Desbloquea Servipagos');
    asking.current = false;
    if (r === 'ok') setLocked(false);
    else setPhase(r === 'unavailable' ? 'pin' : 'retry');
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') {
        // El diálogo de huella también manda el app al fondo: no cuenta como salida.
        if (!asking.current && awayAt.current === null) awayAt.current = Date.now();
      } else if (st === 'active') {
        const away = awayAt.current;
        awayAt.current = null;
        if (away !== null && Date.now() - away > AWAY_MS && shouldLock() && Date.now() > skipUntil) setLocked(true);
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!locked) return;
    void ask();
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [locked, ask]);

  const { name } = useSettings();
  const first = (name || 'Camila').split(' ')[0];

  async function digit(d: string) {
    setPinErr('');
    const next = (pin + d).slice(0, 6);
    setPin(next);
    if (next.length < 6) return;
    setPin('');
    if (await verifyPin(next)) {
      setPhase('asking');
      setLocked(false);
    } else setPinErr('Clave incorrecta');
  }

  if (!locked) return null;
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <Gradient from="#0B3A26" to="#06180F" angle={170} glow style={{ flex: 1 }}>
        <StatusBar style="light" />
        <SafeAreaView style={[{ flex: 1, padding: 20, gap: 10 }, col]}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
            <Logo size={56} />
            <T v="xl" color="#fff" center>
              Hola, {first}
            </T>
            {phase === 'pin' ? (
              <View style={{ width: '100%', gap: 12, marginTop: 4 }}>
                <T v="s" color="#A9BDB4" center>
                  Escribe tu clave
                </T>
                <PinDots n={pin.length} error={!!pinErr} dark />
                {pinErr ? (
                  <T v="s" w={600} color="#FFB4A8" center accessibilityLiveRegion="assertive">
                    {pinErr}
                  </T>
                ) : null}
                <Keypad dark onDigit={(d) => void digit(d)} onDelete={() => setPin(pin.slice(0, -1))} />
              </View>
            ) : phase === 'fallback' ? (
              <View style={{ width: '100%', gap: 8, marginTop: 12 }}>
                <T v="s" color="#A9BDB4" center>
                  Este equipo no tiene huella ni bloqueo de pantalla
                </T>
                <Button label="Entrar" icon={LogIn} onPress={() => setLocked(false)} />
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Desbloquear con huella"
                accessibilityState={{ busy: phase === 'asking' }}
                onPress={() => void ask()}
                style={({ pressed }) => ({ width: 104, height: 104, borderRadius: 52, marginTop: 12, backgroundColor: pressed ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,.18)', alignItems: 'center', justifyContent: 'center' })}
              >
                <Fingerprint size={52} color={c.g300} />
              </Pressable>
            )}
            {phase !== 'fallback' && phase !== 'pin' ? (
              <T v="s" color="#A9BDB4" center>
                Toca para desbloquear
              </T>
            ) : null}
          </View>
          {phase === 'pin' ? (
            <Button kind="ghostDark" label="Usar mi huella" icon={Fingerprint} onPress={() => void ask()} />
          ) : (
            <Button kind="ghostDark" label="Usar mi clave" icon={KeyRound} onPress={() => setPhase('pin')} />
          )}
          <Button
            kind="ghostDark"
            label="Usar código por SMS"
            onPress={() => {
              void setSettings({ step: 'ingresar', mode: 'login' });
              setLocked(false);
              router.replace('/onboarding/ingresar');
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`No soy ${first}`}
            onPress={() => {
              void signOutGoogle();
              void logout('bienvenida');
              setLocked(false);
              router.replace('/onboarding/bienvenida');
            }}
            style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <T v="s" w={600} color="#A9BDB4" style={{ textDecorationLine: 'underline' }}>
              No soy {first}
            </T>
          </Pressable>
        </SafeAreaView>
      </Gradient>
    </View>
  );
}
