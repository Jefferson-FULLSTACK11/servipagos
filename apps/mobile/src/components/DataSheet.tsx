import * as WebBrowser from 'expo-web-browser';
import { Database, ExternalLink, Scale, Target, Users } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { RIGHTS_URL } from '../lib/consent';
import { c } from '../theme';
import { Sheet } from './Sheet';
import { Button, Chip, Hr, IconTile, T, type Tone } from './ui';

const ROWS: { icon: typeof Database; tone: Tone; chip: string; label: string; text: string }[] = [
  { icon: Database, tone: 'g', chip: 'Qué', label: 'Guardamos', text: 'Nombre, celular, reglas, chat y movimientos' },
  { icon: Target, tone: 'v', chip: 'Para qué', label: 'Para qué', text: 'Que tu agente proponga y cumpla tus reglas' },
  { icon: Users, tone: 'a', chip: 'Con quién', label: 'Con quién', text: 'belo · Anthropic (EE. UU.) · Google Cloud' },
  { icon: Scale, tone: 'n', chip: 'Derechos', label: 'Tus derechos', text: 'Conocer, corregir, borrar y revocar' },
];

/** 7.8 «Tus datos» (Ley 1581 de 2012): qué, para qué, con quién y derechos. */
export function DataSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [sel, setSel] = useState(0);
  useEffect(() => {
    if (visible) setSel(0);
  }, [visible]);
  return (
    <Sheet visible={visible} title="Tus datos" onClose={onClose}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {ROWS.map((r, i) => (
          <Chip key={r.chip} small label={r.chip} on={sel === i} onPress={() => setSel(i)} />
        ))}
      </View>
      <View>
        {ROWS.map((r, i) => (
          <View key={r.label}>
            {i ? <Hr /> : null}
            <View accessible accessibilityLabel={`${r.label}: ${r.text}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: 12, backgroundColor: sel === i ? c.g50 : 'transparent' }}>
              <IconTile icon={r.icon} tone={r.tone} size={36} />
              <View style={{ flex: 1 }}>
                <T v="s" w={700}>
                  {r.label}
                </T>
                <T v="s" color={c.muted}>
                  {r.text}
                </T>
              </View>
            </View>
          </View>
        ))}
      </View>
      <View style={{ gap: 2 }}>
        <T v="s" color={c.muted}>
          Ley 1581 de 2012 · Envío a EE. UU. con tu autorización
        </T>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Cómo ejercer tus derechos"
          onPress={() => void WebBrowser.openBrowserAsync(RIGHTS_URL)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' }}
        >
          <T v="s" w={600} color={c.g700} style={{ textDecorationLine: 'underline' }}>
            Cómo ejercerlos
          </T>
          <ExternalLink size={15} color={c.g700} />
        </Pressable>
      </View>
      <Button label="Entendido" onPress={onClose} />
    </Sheet>
  );
}
