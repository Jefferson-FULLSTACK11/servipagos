import { router, useLocalSearchParams } from 'expo-router';
import { ArrowRight, Check, Coins, Globe, LocateFixed, MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { goStep } from '../../components/onb';
import { BackBtn, Badge, Button, Card, Chip, Row, Screen, T } from '../../components/ui';
import { COUNTRIES, DEFAULT_REGION, detectRegion, regionFor, regionLabel } from '../../lib/region';
import { setSettings, useSettings } from '../../store/settings';
import { c } from '../../theme';

/** 7.12 Permite tu ubicación: país → moneda local. Negar o fallar = Colombia / COP, sin bloquear. */
export default function Ubicacion() {
  const { desde } = useLocalSearchParams<{ desde?: string }>();
  const fromProfile = desde === 'perfil';
  const saved = useSettings().region;
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(fromProfile && !!saved);
  const [denied, setDenied] = useState(false);
  const [picking, setPicking] = useState(false);
  const region = saved ?? DEFAULT_REGION;

  async function detect() {
    setBusy(true);
    setPicking(false);
    const r = await detectRegion();
    setDenied(r.denied);
    setAsked(true);
    setBusy(false);
  }

  function next() {
    if (!saved) void setSettings({ region: DEFAULT_REGION });
    if (fromProfile) router.back();
    else goStep('listo');
  }

  return (
    <Screen
      footer={
        <View style={{ padding: 20, paddingTop: 8, gap: 8 }}>
          {asked ? (
            <Button label={fromProfile ? 'Guardar' : 'Seguir'} icon={ArrowRight} iconRight onPress={next} />
          ) : (
            <>
              <Button label={busy ? 'Buscando tu país…' : 'Permitir ubicación'} icon={LocateFixed} loading={busy} onPress={() => void detect()} />
              <Button kind="g" label="Ahora no" disabled={busy} onPress={next} />
            </>
          )}
        </View>
      }
    >
      <Row>
        <BackBtn onPress={() => (fromProfile ? router.back() : goStep('belo'))} />
        <T v="s" color={c.muted}>
          {fromProfile ? 'País y moneda' : 'Último paso'}
        </T>
        <View style={{ width: 44 }} />
      </Row>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.g50, alignItems: 'center', justifyContent: 'center' }}>
          <MapPin size={32} color={c.g700} />
        </View>
        <T v="l" center>
          Permite tu ubicación
        </T>
        <T color={c.muted} center>
          Tu presupuesto en tu moneda
        </T>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        <Chip icon={Globe} label="Detecta tu país" />
        <Chip icon={Coins} label="Tu moneda local" />
        <Chip icon={MapPin} label="Solo aproximada" />
      </View>

      {asked ? (
        <Card kind="ok" style={{ gap: 10 }}>
          <Row>
            <T v="xs" color={c.g700}>
              {region.source === 'gps' ? 'Detectado' : region.source === 'manual' ? 'Elegido' : 'Por defecto'}
            </T>
            {denied ? <Badge label="Sin permiso" kind="muted" /> : null}
          </Row>
          <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Check size={20} color={c.g700} />
            <T v="m" w={700} style={{ flex: 1 }}>
              {regionLabel(region)}
            </T>
          </View>
          <Row gap={8} style={{ justifyContent: 'flex-start' }}>
            <Chip small label="Cambiar país" on={picking} onPress={() => setPicking(!picking)} />
            <Chip small icon={LocateFixed} label={busy ? '…' : 'Detectar otra vez'} onPress={() => void detect()} />
          </Row>
        </Card>
      ) : null}

      {asked && picking ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {COUNTRIES.map((x) => (
            <Chip
              key={x.code}
              label={`${x.name} · ${x.currency}`}
              on={region.country === x.code}
              onPress={() => {
                void setSettings({ region: regionFor(x.code) });
                setDenied(false);
                setPicking(false);
              }}
            />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
