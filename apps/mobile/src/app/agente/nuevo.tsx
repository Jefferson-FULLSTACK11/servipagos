import { router } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, TextInput, View } from 'react-native';
import { api, errorText } from '../../api/client';
import type { Purpose } from '../../api/types';
import { BackBtn, Button, Card, Chip, Screen, T, TopBar } from '../../components/ui';
import { AgentAvatar } from '../../components/visual';
import { c, fonts } from '../../theme';

const PURPOSES: { id: Purpose; label: string; emoji: string; name: string }[] = [
  { id: 'cobros', label: 'Cobros', emoji: '💱', name: 'Cobros y cambio' },
  { id: 'pagos', label: 'Pagos', emoji: '🧾', name: 'Pagos del mes' },
  { id: 'ahorro', label: 'Ahorro', emoji: '🐷', name: 'Ahorro viaje' },
  { id: 'general', label: 'General', emoji: '✨', name: 'Mi asistente' },
];
const EMOJIS = ['💱', '🧾', '🐷', '✨', '🏠', '💡', '✈️', '🎯'];

/** Crear agente: nombre, propósito en chips y emoji → POST /agents. */
export default function NuevoAgente() {
  const [purpose, setPurpose] = useState<Purpose>('pagos');
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🧾');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const sel = PURPOSES.find((p) => p.id === purpose)!;
  const finalName = name.trim() || sel.name;

  async function create() {
    setBusy(true);
    setErr('');
    try {
      const a = await api.createAgent({ name: finalName, purpose, emoji });
      router.replace(`/agente/${a.id}`);
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
      <Screen
        footer={
          <View style={{ padding: 20, paddingTop: 8 }}>
            <Button label="Crear agente" icon={Sparkles} loading={busy} onPress={() => void create()} />
          </View>
        }
      >
        <TopBar left={<BackBtn />} title="Nuevo agente" />
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
          <AgentAvatar emoji={emoji} size={72} />
          <T v="m" center>
            {finalName}
          </T>
        </View>

        <View style={{ gap: 8 }}>
          <T v="xs" color={c.muted}>
            ¿Para qué?
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PURPOSES.map((p) => (
              <Chip
                key={p.id}
                label={`${p.emoji} ${p.label}`}
                on={purpose === p.id}
                onPress={() => {
                  setPurpose(p.id);
                  setEmoji(p.emoji);
                }}
              />
            ))}
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <T v="xs" color={c.muted}>
            Nombre
          </T>
          <TextInput
            maxFontSizeMultiplier={1.3}
            value={name}
            onChangeText={(t) => setName(t.slice(0, 30))}
            placeholder={sel.name}
            placeholderTextColor={c.faint}
            accessibilityLabel="Nombre del agente"
            style={{ minHeight: 56, borderRadius: 14, backgroundColor: c.white, borderWidth: 1.5, borderColor: '#C9D3CE', paddingHorizontal: 16, fontSize: 17, fontFamily: fonts.body[400], color: c.text }}
          />
        </View>

        <View style={{ gap: 8 }}>
          <T v="xs" color={c.muted}>
            Emoji
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {EMOJIS.map((e) => (
              <Pressable
                key={e}
                accessibilityRole="button"
                accessibilityLabel={`Emoji ${e}`}
                accessibilityState={{ selected: emoji === e }}
                onPress={() => setEmoji(e)}
                style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: emoji === e ? c.v100 : c.white, borderWidth: 1.5, borderColor: emoji === e ? c.v500 : c.line }}
              >
                <T style={{ fontSize: 22, lineHeight: 28 }}>{e}</T>
              </Pressable>
            ))}
          </View>
        </View>

        <Card kind="ai">
          <T v="s" color={c.v700}>
            Usa tus mismas reglas. Nunca toca tus impuestos.
          </T>
        </Card>
        {err ? (
          <Card kind="danger">
            <T v="s" w={600} color={c.r700}>
              {err}
            </T>
          </Card>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
