import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, TextInput, View } from 'react-native';
import { signInWithGoogle, signOutGoogle } from '../../auth/google';
import { ConsentChecks, buildConsents } from '../../components/ConsentChecks';
import { GoogleG } from '../../components/GoogleButton';
import { OnbHeader, ProtoChip, goStep } from '../../components/onb';
import { Button, Card, Screen, T } from '../../components/ui';
import { validPhone } from '../../lib/validate';
import { setSettings, useSettings } from '../../store/settings';
import { c, fonts } from '../../theme';

/** 7.9 «¿Eres tú?»: cuenta de Google (solo lectura) + celular opcional + consentimientos. Sin código SMS. */
export default function GoogleConfirm() {
  const s = useSettings();
  const g = s.googleDraft ?? { name: s.name || 'Camila Ríos', email: s.email || 'camila.rios.demo@gmail.com' };
  const [phone, setPhone] = useState('');
  const [focus, setFocus] = useState(false);
  const [terms, setTerms] = useState(false);
  const [analytics, setAnalytics] = useState(false);

  const phoneOk = phone.length === 0 || validPhone(phone);
  const phoneErr = phone.length > 0 && !validPhone(phone) && (phone.length >= 10 || /\D/.test(phone) || !phone.startsWith('3'));

  async function other() {
    try {
      await signOutGoogle(); // sin esto, Google devuelve la misma cuenta sin preguntar
      const next = await signInWithGoogle();
      await setSettings({ googleDraft: next });
    } catch {
      // Canceló: se queda con la cuenta actual.
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
      <Screen
        footer={
          <View style={{ padding: 20, paddingTop: 8 }}>
            <Button
              label="Continuar"
              disabled={!terms || !phoneOk}
              onPress={() => {
                void setSettings({
                  name: g.name,
                  email: g.email,
                  phone,
                  authProvider: 'google',
                  googleLinked: true,
                  googleDraft: undefined,
                  mode: 'google',
                  consents: buildConsents(analytics),
                });
                goStep('clave');
              }}
            />
          </View>
        }
      >
        <OnbHeader n={1} total={2} back="bienvenida" />
        <T v="l">¿Eres tú?</T>

        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessible accessibilityLabel={`Cuenta de Google: ${g.name}, ${g.email}`}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#7B1FA2', alignItems: 'center', justifyContent: 'center' }}>
              <T w={600} color="#fff">
                {g.name[0]}
              </T>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T w={700}>{g.name}</T>
              <T v="s" color={c.muted} numberOfLines={1}>
                {g.email}
              </T>
            </View>
            <GoogleG size={22} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Usar otra cuenta" onPress={() => void other()} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <T v="s" w={600} color={c.g700} style={{ textDecorationLine: 'underline' }}>
              Usar otra cuenta
            </T>
          </Pressable>
        </Card>

        <View>
          <T v="s" w={600} color={c.muted} style={{ marginBottom: 6 }}>
            Celular para avisos (opcional)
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
              onChangeText={(t) => setPhone(t.replace(/\s/g, '').slice(0, 10))}
              placeholder="300 555 0142"
              placeholderTextColor={c.faint}
              keyboardType="phone-pad"
              maxLength={10}
              style={{ flex: 1, fontSize: 17, fontFamily: fonts.body[400], color: c.text, minHeight: 52, fontVariant: ['tabular-nums'] }}
              accessibilityLabel="Celular para avisos, opcional, 10 dígitos que empiezan por 3"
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

        <ConsentChecks terms={terms} analytics={analytics} onTerms={setTerms} onAnalytics={setAnalytics} />
        <ProtoChip />
      </Screen>
    </KeyboardAvoidingView>
  );
}
