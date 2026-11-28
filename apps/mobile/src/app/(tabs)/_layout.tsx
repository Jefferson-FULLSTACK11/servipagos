import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { Bot, History, Home, UserRound, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T } from '../../components/ui';
import { Gradient } from '../../components/visual';
import { useColumn } from '../../lib/layout';
import { c } from '../../theme';

const TABS: Record<string, { label: string; icon: LucideIcon; fab?: boolean }> = {
  inicio: { label: 'Inicio', icon: Home },
  agentes: { label: 'Agentes', icon: Bot, fab: true },
  historial: { label: 'Historial', icon: History },
  perfil: { label: 'Perfil', icon: UserRound },
};

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const col = useColumn();
  const bar = (
    <View
      accessibilityRole="tablist"
      style={[{
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'flex-start',
        backgroundColor: c.white,
        borderTopWidth: 1,
        borderTopColor: c.line,
        paddingTop: 8,
        paddingBottom: Math.max(insets.bottom, 10),
      }, col && { borderLeftWidth: 1, borderRightWidth: 1, borderColor: c.line, borderTopLeftRadius: 20, borderTopRightRadius: 20 }, col]}
    >
      {state.routes.map((route, i) => {
        const meta = TABS[route.name];
        if (!meta) return null;
        const on = state.index === i;
        const Icon = meta.icon;
        const color = on ? c.g700 : c.faint;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={meta.label}
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) navigateToTab(route.key);
            }}
            style={{ width: 72, minHeight: 52, alignItems: 'center', gap: 3, marginTop: meta.fab ? -26 : 0 }}
          >
            {meta.fab ? (
              <View style={{ borderRadius: 33, borderWidth: 4, borderColor: c.white, elevation: 8, shadowColor: c.v700, shadowOpacity: 0.35, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } }}>
                <Gradient from={c.v500} to={c.g600} radius={29} style={{ width: 58, height: 58, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={26} color="#fff" />
                </Gradient>
              </View>
            ) : (
              <Icon size={24} color={color} strokeWidth={on ? 2.4 : 2} />
            )}
            <T w={on ? 700 : 500} color={color} style={{ fontSize: 11, lineHeight: 14 }}>
              {meta.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
  // Tablet: la barra mide lo que la columna y queda centrada sobre el fondo.
  return col ? <View style={{ backgroundColor: c.bg }}>{bar}</View> : bar;
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}>
      <Tabs.Screen name="inicio" />
      <Tabs.Screen name="agentes" />
      <Tabs.Screen name="historial" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  );
}
