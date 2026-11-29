import { PROFILES, formatCop } from '@servipagos/guardian';
import { router } from 'expo-router';
import { Check, Fingerprint, ShieldX, Zap } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { markOnboardingComplete } from '../../api/client';
import { goStep } from '../../components/onb';
import { Button, Card, IconTile, ListItem, Row, Screen, T, Toggle } from '../../components/ui';
import { useFingerprintToggle } from '../../hooks/useFingerprint';
import { setSettings, useSettings } from '../../store/settings';
import { c } from '../../theme';

export default function Listo() {
  const s = useSettings();
  const r = PROFILES.equilibrado;
  const fp = useFingerprintToggle(s.biometric, (v) => void setSettings({ biometric: v }));
  useEffect(() => {
    void markOnboardingComplete();
  }, []);
  return (
    <Screen
      contentStyle={{ paddingTop: 30, gap: 18 }}
      footer={
        <View style={{ padding: 20, paddingTop: 8 }}>
          <Button label="Ir a mi inicio" onPress={() => goStep('done')} />
        </View>
      }
    >
      <View style={{ width: 124, height: 124, borderRadius: 62, backgroundColor: c.g100, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', borderWidth: 14, borderColor: c.g50 }}>
        <Check size={44} color={c.g700} />
      </View>
      <View style={{ gap: 8 }}>
        <T v="l" center>
          Tu agente está listo
        </T>
        <T color={c.muted} center>
          Te avisamos cuando llegue tu próximo pago.
        </T>
      </View>
      <Card style={{ gap: 2 }}>
        <Row style={{ paddingBottom: 6 }}>
          <T v="xs" color={c.muted}>
            Perfil equilibrado
          </T>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Ajustar reglas"
            hitSlop={12}
            style={{ minHeight: 44, justifyContent: 'center' }}
            onPress={() => {
              void setSettings({ step: 'done' });
              router.replace('/inicio');
              router.push('/reglas');
            }}
          >
            <T v="s" w={600} color={c.g700}>
              Ajustar
            </T>
          </Pressable>
        </Row>
        <ListItem icon={Zap} tone="g" title={<T v="s"><T v="s" w={700}>Hace solo: </T>aparta {r.taxPct} % y cambia hasta <T v="s" num>{formatCop(r.autoSwapMaxCop)}</T></T>} />
        <ListItem icon={Fingerprint} tone="a" title={<T v="s"><T v="s" w={700}>Te pregunta: </T>pagos desde <T v="s" num>{formatCop(r.autoPayMaxCop)}</T></T>} />
        <ListItem icon={ShieldX} tone="r" title={<T v="s"><T v="s" w={700}>Nunca: </T>más de <T v="s" num>{formatCop(r.dailyMaxCop)}</T> al día</T>} />
      </Card>
      <Card>
        <Row>
          <Row gap={12} style={{ justifyContent: 'flex-start', flex: 1 }}>
            <IconTile icon={Fingerprint} tone="g" />
            <View style={{ flex: 1 }}>
              <T w={600}>Aprobar con huella</T>
              <T v="s" color={fp.note ? c.a800 : c.muted} accessibilityLiveRegion="polite">
                {fp.note || 'Más rápido y seguro'}
              </T>
            </View>
          </Row>
          <Toggle label="Aprobar con huella" value={s.biometric} disabled={fp.busy} onChange={fp.toggle} />
        </Row>
      </Card>
    </Screen>
  );
}
