import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { WifiOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GooglePicker } from '../components/GooglePicker';
import { LockGate, skipNextLock } from '../components/LockGate';
import { T } from '../components/ui';
import { useOffline } from '../hooks/useApi';
import { applyOrientation } from '../lib/layout';
import { ACTION_REJECT, rejectInBackground } from '../lib/notify';
import { loadSettings } from '../store/settings';
import { c } from '../theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});
applyOrientation();

function OfflineBanner() {
  const offline = useOffline();
  const insets = useSafeAreaInsets();
  if (!offline) return null;
  return (
    <View
      accessibilityLiveRegion="assertive"
      accessibilityLabel="Sin conexión a internet"
      style={{ position: 'absolute', left: 0, right: 0, top: 0, paddingTop: insets.top + 4, paddingBottom: 6, backgroundColor: c.a100, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}
    >
      <WifiOff size={16} color={c.a800} />
      <T v="s" w={600} color={c.a800}>
        Sin conexión · no se mueve nada
      </T>
    </View>
  );
}

/** Respuesta a la notificación 8.18: «Rechazar» se resuelve sin abrir pantallas; «Aprobar» abre 8.19. */
function useNotifResponses(ready: boolean) {
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef(new Set<string>());
  useEffect(() => {
    if (!ready || !last) return;
    const key = `${last.notification.request.identifier}:${last.actionIdentifier}`;
    if (handled.current.has(key)) return;
    handled.current.add(key);
    const id = (last.notification.request.content.data as { proposalId?: string } | undefined)?.proposalId;
    if (!id) return;
    if (last.actionIdentifier === ACTION_REJECT) {
      void rejectInBackground(id);
      return;
    }
    void Notifications.dismissNotificationAsync(last.notification.request.identifier).catch(() => {});
    skipNextLock();
    router.push(`/aprobar/${id}`);
  }, [ready, last]);
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void loadSettings().finally(() => setReady(true));
  }, []);

  const go = ready && (fontsLoaded || !!fontError);
  useNotifResponses(go);
  useEffect(() => {
    if (go) void SplashScreen.hideAsync().catch(() => {});
  }, [go]);

  if (!go) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="aprobar/[id]" options={{ presentation: 'transparentModal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: 'transparent' } }} />
      </Stack>
      <OfflineBanner />
      <LockGate />
      <GooglePicker />
    </SafeAreaProvider>
  );
}
