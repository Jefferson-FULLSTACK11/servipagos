import { StatusBar } from 'expo-status-bar';
import { Home, Lock, ShieldX, Smartphone } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signInWithGoogle } from '../../auth/google';
import { GoogleButton } from '../../components/GoogleButton';
import { ProtoChip, goStep } from '../../components/onb';
import { setSettings } from '../../store/settings';
import { Badge, Button, Card, ListItem, T } from '../../components/ui';
import { Gradient, Logo } from '../../components/visual';
import { useColumn } from '../../lib/layout';
import { c } from '../../theme';

export default function Bienvenida() {
  const [busy, setBusy] = useState(false);
  const col = useColumn();

  async function google() {
    setBusy(true);
    try {
      const g = await signInWithGoogle();
      await setSettings({ googleDraft: g, mode: 'google' });
      goStep('google');
    } catch {
      // Canceló el selector: se queda en Bienvenida.
    } finally {
      setBusy(false);
    }
  }

  return (
    <Gradient from="#0B3A26" to="#06180F" angle={170} glow style={{ flex: 1 }}>
      <StatusBar style="light" />
      <SafeAreaView style={[{ flex: 1, paddingHorizontal: 20, paddingBottom: 16, gap: 16 }, col]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 16 }}>
          <Logo />
          <T v="m" color="#fff" style={{ fontSize: 20 }}>
            Servipagos
          </T>
          <View style={{ marginLeft: 'auto' }}>
            <ProtoChip />
          </View>
        </View>

        <View
          style={{ height: 250 }}
          accessible
          accessibilityLabel="Ejemplo: llegó un pago, el agente apartó impuestos solo, te pide permiso para el arriendo y nunca toca tus impuestos"
        >
          <View style={{ position: 'absolute', left: 0, right: 40, top: 4, padding: 16, borderRadius: 20, backgroundColor: 'rgba(255,255,255,.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,.14)' }}>
            <T v="xs" color={c.g300}>
              Llegó un pago
            </T>
            <T v="l" num color="#fff" style={{ marginTop: 4 }}>
              +US$ 1.200,00
            </T>
            <T v="s" color="#A9BDB4">
              Studio Norte · EE. UU.
            </T>
          </View>
          <Card style={{ position: 'absolute', left: 36, right: 0, top: 108, paddingVertical: 6 }}>
            <ListItem icon={Lock} tone="g" minHeight={44} title="Impuestos apartados" subtitle="15 % · lo hizo solo" right={<Badge label="Hecho" kind="ok" />} />
          </Card>
          <Card style={{ position: 'absolute', left: 12, right: 28, top: 180, paddingVertical: 6 }}>
            <ListItem icon={Home} tone="a" minHeight={44} title="Pagar arriendo" subtitle="$1.400.000 · mañana" right={<Badge label="Tu OK" kind="ask" />} />
          </Card>
        </View>

        <T v="xl" color="#fff">
          Cobras en global,{'\n'}gastas en local.{'\n'}
          <T v="xl" color={c.g300}>
            Tu agente lo cuadra.
          </T>
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Badge label="Hace solo" kind="ok" />
          <Badge label="Te pregunta" kind="ask" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: c.r100 }}>
            <ShieldX size={13} color={c.r700} />
            <T w={600} color={c.r700} style={{ fontSize: 12, lineHeight: 16 }}>
              Nunca toca impuestos
            </T>
          </View>
        </View>

        <View style={{ marginTop: 'auto', gap: 10 }}>
          <GoogleButton loading={busy} onPress={() => void google()} />
          <Button label="Usar mi celular" kind="ghostDark" icon={Smartphone} onPress={() => goStep('cuenta')} />
          <Pressable accessibilityRole="link" accessibilityLabel="Ya tengo cuenta. Ingresar" onPress={() => goStep('ingresar')} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <T v="s" color="#A9BDB4">
              Ya tengo cuenta ·{' '}
              <T v="s" w={700} color="#fff" style={{ textDecorationLine: 'underline' }}>
                Ingresar
              </T>
            </T>
          </Pressable>
        </View>
      </SafeAreaView>
    </Gradient>
  );
}
