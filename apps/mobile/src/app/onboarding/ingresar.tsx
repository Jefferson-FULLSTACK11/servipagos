import { router } from 'expo-router';
import { KeyRound, Link2, UserX } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, TextInput, View } from 'react-native';
import { signInWithGoogle, type GoogleIdentity } from '../../auth/google';
import { GoogleButton } from '../../components/GoogleButton';
import { goStep } from '../../components/onb';
import { BackBtn, Button, Card, Row, Screen, T } from '../../components/ui';
import { validPhone } from '../../lib/validate';
import { getSettings, setSettings } from '../../store/settings';
import { c, fonts } from '../../theme';

/** Ingreso simulado: celular guardado en el equipo → código. Sin cuenta guardada, entra como Camila (demo). */
export default function Ingresar() {
  const [phone, setPhone] = useState('');
  const [focus, setFocus] = useState(false);
  const [missing, setMissing] = useState(false);
  const [link, setLink] = useState<GoogleIdentity | null>(null);
  const [gBusy, setGBusy] = useState(false);

  async function google() {
    setGBusy(true);
    setMissing(false);
    try {
      const g = await signInWithGoogle();
      const saved = getSettings();
      const same = !!saved.authProvider && !!saved.email && saved.email.trim().toLowerCase() === g.email.toLowerCase();
      if (same && (saved.authProvider === 'google' || saved.googleLinked)) {
        await setSettings({ mode: 'signup' });
        goStep('done');
      } else if (same) {
        setLink(g); // QA-38: cuenta creada con celular y mismo correo → vincular, no crear otra.
      } else {
        await setSettings({ googleDraft: g, mode: 'google' });
        goStep('google');
      }
    } catch {
      // Canceló el selector.
    } finally {
      setGBusy(false);
    }
  }

  const phoneOk = validPhone(phone);
  const phoneErr = phone.length > 0 && !phoneOk && (phone.length >= 10 || /\D/.test(phone) || !phone.startsWith('3'));

  function next() {
    const s = getSettings();
    const hasAccount = !!s.authProvider || !!s.phone;
    if (hasAccount && s.phone !== phone) {
      setMissing(true);
      return;
    }
    // Demo: sin cuenta guardada, cualquier número válido entra como Camila Ríos.
    void setSettings(hasAccount ? { mode: 'login' } : { mode: 'login', name: 'Camila Ríos', phone, authProvider: 'phone' });
    goStep('codigo');
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
      <Screen
        footer={
          <View style={{ padding: 20, paddingTop: 8 }}>
            <Button label="Enviarme el código" disabled={!phoneOk} onPress={next} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 10 }}>
              <KeyRound size={14} color={c.muted} />
              <T v="s" color={c.muted}>
                Entras con tu clave o tu huella
              </T>
            </View>
          </View>
        }
      >
        <View style={{ minHeight: 44, justifyContent: 'center' }}>
          <BackBtn onPress={() => goStep('bienvenida')} />
        </View>
        <View style={{ gap: 6 }}>
          <T v="l">Hola de nuevo</T>
        </View>
        <GoogleButton loading={gBusy} onPress={() => void google()} />
        {link ? (
          <Card kind="ok" style={{ gap: 12 }}>
            <Row gap={10} style={{ justifyContent: 'flex-start' }}>
              <Link2 size={20} color={c.g700} />
              <T w={700} color={c.g700} style={{ flex: 1 }} accessibilityLiveRegion="polite">
                Ya tienes cuenta con {link.email}
              </T>
            </Row>
            <Button
              label="Vincular Google a tu cuenta"
              onPress={() => {
                void setSettings({ googleLinked: true, mode: 'signup' });
                goStep('done');
              }}
            />
          </Card>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
          <T v="s" color={c.muted}>
            o con tu celular
          </T>
          <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
        </View>
        <View>
          <T v="s" w={600} color={c.muted} style={{ marginBottom: 6 }}>
            Celular
          </T>
          <View
            style={[
              { minHeight: 56, borderRadius: 14, backgroundColor: c.white, borderWidth: 1.5, borderColor: '#C9D3CE', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
              focus && { borderColor: c.g600 },
              phoneErr && { borderColor: c.r600, backgroundColor: c.r50 },
            ]}
          >
            <T w={700}>+57</T>
            <View style={{ width: 1, height: 24, backgroundColor: c.line }} />
            <TextInput
              maxFontSizeMultiplier={1.3}
              value={phone}
              onChangeText={(t) => {
                setMissing(false);
                setPhone(t.replace(/\s/g, '').slice(0, 10));
              }}
              placeholder="300 555 0142"
              placeholderTextColor={c.faint}
              keyboardType="phone-pad"
              maxLength={10}
              style={{ flex: 1, fontSize: 17, fontFamily: fonts.body[400], color: c.text, minHeight: 52, fontVariant: ['tabular-nums'] }}
              accessibilityLabel="Celular, 10 dígitos que empiezan por 3"
              onFocus={() => setFocus(true)}
              onBlur={() => setFocus(false)}
            />
          </View>
          {phoneErr ? (
            <T v="s" color={c.r700} style={{ marginTop: 6 }} accessibilityLiveRegion="polite">
              10 dígitos y empieza por 3
            </T>
          ) : null}
        </View>

        {missing ? (
          <Card kind="warn" style={{ gap: 12 }}>
            <Row gap={10} style={{ justifyContent: 'flex-start' }}>
              <UserX size={20} color={c.a800} />
              <T w={700} color={c.a800} accessibilityLiveRegion="assertive" style={{ flex: 1 }}>
                Este número no tiene cuenta
              </T>
            </Row>
            <Button
              kind="s"
              label="Crear cuenta con este número"
              onPress={() => {
                void setSettings({ mode: 'signup', step: 'cuenta' });
                router.replace({ pathname: '/onboarding/cuenta', params: { tel: phone } });
              }}
            />
          </Card>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
