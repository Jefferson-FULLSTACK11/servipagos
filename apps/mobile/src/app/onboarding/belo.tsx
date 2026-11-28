import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeftRight, ArrowRight, Eye, Link2, Lock, ShieldX } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { OnbHeader, goStep } from '../../components/onb';
import { BackBtn, Badge, Button, Card, Hr, ListItem, Screen, T, Toggle } from '../../components/ui';
import { Logo } from '../../components/visual';
import { getSettings, setSettings, useSettings } from '../../store/settings';
import { c } from '../../theme';

/** QA-04: nunca hay campo de clave de belo. «Consultar» siempre activo; apagadas = solo consulta. */
export default function Belo() {
  const { desde } = useLocalSearchParams<{ desde?: string }>();
  const reconnect = desde === 'perfil';
  const viaGoogle = useSettings().mode === 'google';
  const [perms, setPerms] = useState(getSettings().perms);
  const [busy, setBusy] = useState(false);

  return (
    <Screen
      footer={
        <View style={{ padding: 20, paddingTop: 8 }}>
          <Button
            label={busy ? 'Conectando…' : 'Conectar con belo'}
            icon={ArrowRight}
            iconRight
            loading={busy}
            onPress={() => {
              setBusy(true);
              void setSettings({ perms });
              setTimeout(() => (reconnect ? router.back() : goStep('listo')), 900);
            }}
          />
        </View>
      }
    >
      {reconnect ? (
        <View style={{ minHeight: 44, justifyContent: 'center' }}>
          <BackBtn onPress={() => router.back()} />
        </View>
      ) : (
        <OnbHeader n={viaGoogle ? 2 : 3} total={viaGoogle ? 2 : 3} back={viaGoogle ? 'google' : 'codigo'} />
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, paddingVertical: 4 }} accessible accessibilityLabel="Servipagos se conecta con belo">
        <Logo size={56} />
        <Link2 size={26} color={c.muted} />
        <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center' }}>
          <T w={700} color="#fff" style={{ fontSize: 18 }}>
            belo
          </T>
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <T v="l" center>
          Conecta tu cuenta belo
        </T>
        <T color={c.muted} center>
          Ahí vive tu plata. Servipagos solo la ordena.
        </T>
      </View>

      <Card style={{ gap: 2 }}>
        <T v="xs" color={c.g700}>
          ¿Qué hará tu agente?
        </T>
        <ListItem
          icon={Eye}
          tone="g"
          title="Consultar"
          subtitle="Saldos y movimientos"
          a11y="Consultar saldos y movimientos: siempre activo"
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Lock size={14} color={c.g700} />
              <Badge label="Siempre" kind="ok" />
            </View>
          }
        />
        <Hr />
        <ListItem
          icon={ArrowLeftRight}
          tone="g"
          title="Cambiar a pesos"
          subtitle="Tú apruebas en belo"
          right={<Toggle label="Cambiar a pesos" value={perms.swap} onChange={(v) => setPerms({ ...perms, swap: v })} />}
        />
        <Hr />
        <ListItem
          icon={ArrowRight}
          tone="a"
          title="Pagar a tus contactos"
          subtitle="Tú apruebas en belo"
          right={<Toggle label="Pagar a tus contactos" value={perms.pay} onChange={(v) => setPerms({ ...perms, pay: v })} />}
        />
      </Card>
      {!perms.swap && !perms.pay ? (
        <Badge label="Solo consulta" kind="muted" />
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Lock size={18} color={c.g700} />
        <T v="s" w={600} style={{ flex: 1 }}>
          Nunca vemos tu clave de belo
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <ShieldX size={18} color={c.r700} />
        <T v="s" color={c.muted} style={{ flex: 1 }}>
          Nunca toca tus impuestos ni pasa tu tope diario
        </T>
      </View>

    </Screen>
  );
}
