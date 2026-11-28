import { Delete } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { OnbHeader, goStep } from '../../components/onb';
import { BackBtn, Chip, Screen, T } from '../../components/ui';
import { DEMO_CODE, prettyPhone } from '../../lib/validate';
import { setSettings, useSettings } from '../../store/settings';
import { c } from '../../theme';

const LOCK_MS = 5 * 60_000;

export default function Codigo() {
  const { phone, mode } = useSettings();
  const login = mode === 'login';
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [fails, setFails] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [resend, setResend] = useState(30);

  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
      setResend((r) => Math.max(0, r - 1));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const locked = lockedUntil > now;

  function press(d: string) {
    if (locked) return;
    setErr('');
    const next = (code + d).slice(0, 6);
    setCode(next);
    if (next.length === 6) {
      if (next === DEMO_CODE) {
        if (login) void setSettings({ mode: 'signup' });
        goStep(login ? 'done' : 'clave');
        return;
      }
      const f = fails + 1;
      setFails(f);
      setCode('');
      if (f >= 3) {
        setLockedUntil(Date.now() + LOCK_MS);
        setFails(0);
        setErr('3 intentos fallidos. Espera 5 min.');
      } else {
        setErr('Código incorrecto. Lo borré: escríbelo otra vez.');
      }
    }
  }

  const left = Math.max(0, Math.ceil((lockedUntil - now) / 1000));

  return (
    <Screen scroll={false}>
      {login ? (
        <View style={{ minHeight: 44, justifyContent: 'center' }}>
          <BackBtn onPress={() => goStep('ingresar')} />
        </View>
      ) : (
        <OnbHeader n={2} back="cuenta" />
      )}
      <View style={{ gap: 6 }}>
        <T v="l">Escribe el código</T>
        <T color={c.muted}>
          Lo enviamos al <T w={700} num>{prettyPhone(phone)}</T>.{' '}
          <T color={c.g700} w={600} style={{ textDecorationLine: 'underline' }} onPress={() => goStep(login ? 'ingresar' : 'cuenta')} accessibilityRole="link">
            Cambiar
          </T>
        </T>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'space-between' }} accessible accessibilityLabel={`Código, ${code.length} de 6 dígitos`}>
        {Array.from({ length: 6 }).map((_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              maxWidth: 52,
              height: 58,
              borderRadius: 14,
              backgroundColor: err ? c.r50 : c.white,
              borderWidth: 1.5,
              borderColor: err ? c.r600 : i === code.length ? c.g600 : '#C9D3CE',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T v="l" num>
              {code[i] ?? ''}
            </T>
          </View>
        ))}
      </View>

      {err ? (
        <T v="s" w={600} color={c.r700} accessibilityLiveRegion="assertive">
          {err}
          {locked ? ` (${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')})` : ''}
        </T>
      ) : (
        <T v="s" color={c.muted}>
          {resend > 0 ? (
            <>
              ¿No llegó? Reenviar en <T v="s" w={700} num>0:{String(resend).padStart(2, '0')}</T>
            </>
          ) : (
            <T v="s" color={c.g700} w={600} onPress={() => setResend(30)}>
              Reenviar código
            </T>
          )}
        </T>
      )}
      <Chip small label={`Demo: ${DEMO_CODE}`} style={{ alignSelf: 'flex-start' }} />

      <View style={{ marginTop: 'auto', flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginHorizontal: -8 }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) =>
          k === '' ? (
            <View key={i} style={{ width: '31.5%' }} />
          ) : (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={k === 'del' ? 'Borrar' : k}
              disabled={locked}
              onPress={() => (k === 'del' ? setCode(code.slice(0, -1)) : press(k))}
              style={({ pressed }) => ({
                width: '31.5%',
                minHeight: 54,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: k === 'del' ? 'transparent' : pressed ? c.g50 : c.white,
                borderWidth: k === 'del' ? 0 : 1.5,
                borderColor: '#C9D3CE',
                opacity: locked ? 0.4 : 1,
              })}
            >
              {k === 'del' ? <Delete size={24} color={c.g700} /> : <T v="l" w={600} num style={{ fontSize: 22 }}>{k}</T>}
            </Pressable>
          ),
        )}
      </View>
    </Screen>
  );
}
