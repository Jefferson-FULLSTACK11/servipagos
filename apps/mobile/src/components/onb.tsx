import { router } from 'expo-router';
import { View } from 'react-native';
import { setSettings, type OnbStep } from '../store/settings';
import { c } from '../theme';
import { BackBtn, Bar, T } from './ui';

export function goStep(step: OnbStep) {
  void setSettings({ step });
  router.replace(step === 'done' ? '/inicio' : `/onboarding/${step}`);
}

export function OnbHeader({ n, back }: { n: 1 | 2 | 3; back: OnbStep }) {
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <BackBtn onPress={() => goStep(back)} />
        <T v="s" color={c.muted}>
          Paso {n} de 3
        </T>
        <View style={{ width: 44 }} />
      </View>
      <Bar pct={(n / 3) * 100} />
    </View>
  );
}
