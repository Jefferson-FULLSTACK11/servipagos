import * as WebBrowser from 'expo-web-browser';
import { Database, ExternalLink, Scale, Target, Users } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { RIGHTS_URL } from '../lib/consent';
import { c } from '../theme';
import { Sheet } from './Sheet';
import { Button, Chip, Hr, IconTile, T, type Tone } from './ui';

const ROWS: { icon: typeof Database; tone: Tone; label: string; text: string }[] = [
  { icon: Database, tone: 'g', label: 'Guardamos', text: 'Nombre, celular, reglas, chat y movimientos' },
  { icon: Target, tone: 'g', label: 'Para qué', text: 'Que tu agente proponga y cumpla tus reglas' },
  { icon: Users, tone: 'v', label: 'Con quién', text: 'belo · Anthropic (EE. UU.) · Google Cloud' },
  { icon: Scale, tone: 'g', label: 'Tus derechos', text: 'Conocer, corregir, borrar y revocar' },
];

/** 7.8 «Tus datos» (Ley 1581 de 2012): qué, para qué, con quién y derechos. */
export function DataSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} title="Tus datos" onClose={onClose}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Chip small icon={Database} label="Qué" />
        <Chip small icon={Target} label="Para qué" />
        <Chip small icon={Users} label="Con quién" />
        <Chip small icon={Scale} label="Derechos" />
      </View>
      <View>
        {ROWS.map((r, i) => (
          <View key={r.label}>
            {i ? <Hr /> : null}
            <View accessible accessibilityLabel={`${r.label}: ${r.text}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 }}>
              <IconTile icon={r.icon} tone={r.tone} size={36} />
              <View style={{ flex: 1 }}>
                <T v="xs" color={c.muted}>
                  {r.label}
                </T>
                <T v="s" w={600}>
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
