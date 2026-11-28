import { router } from 'expo-router';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { setSettings, type OnbStep } from '../store/settings';
import { c } from '../theme';
import { BackBtn, Badge, Bar, T } from './ui';

export function goStep(step: OnbStep) {
  void setSettings({ step });
  router.replace(step === 'done' ? '/inicio' : `/onboarding/${step}`);
}

export function OnbHeader({ n, back, total = 3 }: { n: 1 | 2 | 3; back: OnbStep; total?: 2 | 3 }) {
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <BackBtn onPress={() => goStep(back)} />
        <T v="s" color={c.muted}>
          Paso {n} de {total}
        </T>
        <View style={{ width: 44 }} />
      </View>
      <Bar pct={(n / total) * 100} />
    </View>
  );
}

/** Aviso de prototipo: badge ámbar «Datos ficticios». */
export function ProtoChip({ style }: { style?: StyleProp<ViewStyle> }) {
  return <Badge label="Datos ficticios" kind="ask" style={style} />;
}
