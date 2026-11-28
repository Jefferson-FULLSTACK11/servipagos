import { Check } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, TextInput, View } from 'react-native';
import { OnbHeader, goStep } from '../../components/onb';
import { Button, Screen, T } from '../../components/ui';
import { validPhone } from '../../lib/validate';
import { getSettings, setSettings } from '../../store/settings';
import { c, fonts } from '../../theme';

function Field({ label, children, err, focus }: { label: string; children: ReactNode; err?: boolean; focus?: boolean }) {
  return (
    <View>
      <T v="s" w={600} color={c.muted} style={{ marginBottom: 6 }}>
        {label}
      </T>
      <View
        style={[
          { minHeight: 56, borderRadius: 14, backgroundColor: c.white, borderWidth: 1.5, borderColor: '#C9D3CE', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
          focus && { borderColor: c.g600 },
          err && { borderColor: c.r600, backgroundColor: c.r50 },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const inputStyle = { flex: 1, fontSize: 17, fontFamily: fonts.body[400], color: c.text, minHeight: 52 } as const;

export default function Cuenta() {
  const s = getSettings();
  const [name, setName] = useState(s.name || '');
  const [phone, setPhone] = useState(s.phone || '');
  const [email, setEmail] = useState(s.email || '');
  const [terms, setTerms] = useState(false);
  const [focus, setFocus] = useState<string>();

  const phoneOk = validPhone(phone);
  const phoneErr = phone.length > 0 && !phoneOk && (phone.length >= 10 || /\D/.test(phone) || !phone.startsWith('3'));
  const canGo = name.trim().length > 1 && phoneOk && terms;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
      <Screen
        footer={
          <View style={{ padding: 20, paddingTop: 8 }}>
            <Button
              label="Enviarme el código"
              disabled={!canGo}
              onPress={() => {
                void setSettings({ name: name.trim(), phone, email: email.trim() });
                goStep('codigo');
              }}
            />
          </View>
        }
      >
        <OnbHeader n={1} back="bienvenida" />
        <View style={{ gap: 6 }}>
          <T v="l">Crea tu cuenta</T>
          <T color={c.muted}>Te enviamos un código por WhatsApp o SMS.</T>
        </View>
        <Field label="Nombre" focus={focus === 'n'}>
          <TextInput value={name} onChangeText={setName} placeholder="Camila Ríos" placeholderTextColor={c.faint} style={inputStyle} accessibilityLabel="Nombre" onFocus={() => setFocus('n')} autoCapitalize="words" />
        </Field>
        <View>
          <Field label="Celular" focus={focus === 'p'} err={phoneErr}>
            <T w={700}>+57</T>
            <View style={{ width: 1, height: 24, backgroundColor: c.line }} />
            <TextInput
              value={phone}
              onChangeText={(t) => setPhone(t.replace(/\s/g, '').slice(0, 10))}
              placeholder="300 555 0142"
              placeholderTextColor={c.faint}
              keyboardType="phone-pad"
              maxLength={10}
              style={[inputStyle, { fontVariant: ['tabular-nums'] }]}
              accessibilityLabel="Celular, 10 dígitos que empiezan por 3"
              onFocus={() => setFocus('p')}
            />
          </Field>
          {phoneErr ? (
            <T v="s" color={c.r700} style={{ marginTop: 6 }} accessibilityLiveRegion="polite">
              10 dígitos y empieza por 3
            </T>
          ) : null}
        </View>
        <Field label="Correo (opcional)" focus={focus === 'e'}>
          <TextInput value={email} onChangeText={setEmail} placeholder="camila@correo.co" placeholderTextColor={c.faint} keyboardType="email-address" autoCapitalize="none" style={inputStyle} accessibilityLabel="Correo" onFocus={() => setFocus('e')} />
        </Field>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: terms }}
          accessibilityLabel="Acepto los términos y el tratamiento de datos"
          onPress={() => setTerms(!terms)}
          style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 44 }}
        >
          <View style={{ width: 26, height: 26, borderRadius: 7, backgroundColor: terms ? c.g600 : c.white, borderWidth: terms ? 0 : 1.5, borderColor: '#C9D3CE', alignItems: 'center', justifyContent: 'center' }}>
            {terms ? <Check size={16} color="#fff" /> : null}
          </View>
          <T v="s" style={{ flex: 1 }}>
            Acepto los <T v="s" style={{ textDecorationLine: 'underline' }}>términos</T> y el{' '}
            <T v="s" style={{ textDecorationLine: 'underline' }}>tratamiento de datos</T>.
          </T>
        </Pressable>
      </Screen>
    </KeyboardAvoidingView>
  );
}
