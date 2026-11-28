import { Redirect } from 'expo-router';
import { useSettings } from '../store/settings';

/** Arranque: retoma el onboarding donde quedó o entra a Inicio. */
export default function Index() {
  const { step } = useSettings();
  if (step === 'done') return <Redirect href="/inicio" />;
  return <Redirect href={`/onboarding/${step}`} />;
}
