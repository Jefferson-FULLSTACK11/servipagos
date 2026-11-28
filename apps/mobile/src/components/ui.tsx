import { router } from 'expo-router';
import { AlertTriangle, ChevronLeft, Inbox, RefreshCw, WifiOff, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import type { Verdict } from '@servipagos/guardian';
import { ApiError } from '../api/errors';
import { useColumn } from '../lib/layout';
import { c, radius, shadow1, text, tnum, weight, type Variant } from '../theme';

/* ---------- Texto ---------- */

export interface TProps extends TextProps {
  v?: Variant;
  color?: string;
  w?: 400 | 500 | 600 | 700;
  num?: boolean;
  center?: boolean;
  style?: StyleProp<TextStyle>;
}

export function T({ v = 'b', color, w, num, center, style, ...rest }: TProps) {
  const display = v === 'xl' || v === 'l' || v === 'm';
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      {...rest}
      style={[
        text[v],
        color ? { color } : null,
        w ? weight(w, display) : null,
        num ? tnum : null,
        center ? { textAlign: 'center' } : null,
        style,
      ]}
    />
  );
}

/* ---------- Contenedores ---------- */

export function Screen({
  children,
  scroll = true,
  dark,
  edges = ['top'],
  style,
  contentStyle,
  footer,
  refresh,
}: {
  children: ReactNode;
  scroll?: boolean;
  dark?: boolean;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: ReactNode;
  refresh?: ReactNode;
}) {
  const col = useColumn();
  const inner = [styles.body, col, contentStyle];
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1, backgroundColor: dark ? c.ink : c.bg }, style]}>
      {scroll ? (
        <ScrollView contentContainerStyle={[inner, { flexGrow: 1 }]} keyboardShouldPersistTaps="handled" refreshControl={refresh as never}>
          {children}
        </ScrollView>
      ) : (
        <View style={[inner, { flex: 1 }]}>{children}</View>
      )}
      {footer ? <View style={col}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Row({ children, style, gap = 12 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap }, style]}>{children}</View>;
}

export function Hr() {
  return <View style={{ height: 1, backgroundColor: c.line, marginVertical: 2 }} />;
}

type CardKind = 'default' | 'flat' | 'hero' | 'ai' | 'warn' | 'danger' | 'ok';
const cardKinds: Record<CardKind, ViewStyle> = {
  default: { backgroundColor: c.white, borderColor: c.line, ...shadow1 },
  flat: { backgroundColor: c.white, borderColor: c.line },
  hero: { backgroundColor: '#0D5A37', borderColor: '#0D5A37' },
  ai: { backgroundColor: c.v50, borderColor: c.v100 },
  warn: { backgroundColor: c.a50, borderColor: c.a100 },
  danger: { backgroundColor: c.r50, borderColor: c.r100 },
  ok: { backgroundColor: c.g50, borderColor: c.g100 },
};

export function Card({ children, kind = 'default', style }: { children: ReactNode; kind?: CardKind; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, cardKinds[kind], style]}>{children}</View>;
}

/* ---------- Botones ---------- */

type BtnKind = 'p' | 's' | 'd' | 'g' | 'ghostDark';

export function Button({
  label,
  kind = 'p',
  sm,
  icon: Icon,
  iconRight,
  loading,
  disabled,
  style,
  ...rest
}: Omit<PressableProps, 'style'> & {
  label: string;
  kind?: BtnKind;
  sm?: boolean;
  icon?: LucideIcon;
  iconRight?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const fg = kind === 'p' || kind === 'd' || kind === 'ghostDark' ? '#fff' : kind === 'g' ? c.g700 : c.text;
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      {...rest}
      style={({ pressed }) => [
        styles.btn,
        btnKinds[kind],
        sm && styles.btnSm,
        off && { opacity: 0.45 },
        pressed && { opacity: 0.8, transform: [{ scale: 0.99 }] },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : null}
      {!loading && Icon && !iconRight ? <Icon size={sm ? 16 : 18} color={fg} /> : null}
      <T w={600} color={fg} style={{ fontSize: sm ? 14 : 16 }}>
        {label}
      </T>
      {!loading && Icon && iconRight ? <Icon size={sm ? 16 : 18} color={fg} /> : null}
    </Pressable>
  );
}

const btnKinds: Record<BtnKind, ViewStyle> = {
  p: { backgroundColor: c.g600, shadowColor: c.g600, shadowOpacity: 0.28, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  s: { backgroundColor: c.white, borderWidth: 1.5, borderColor: '#C9D3CE' },
  d: { backgroundColor: c.r600 },
  g: { backgroundColor: 'transparent' },
  ghostDark: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: 'rgba(255,255,255,.3)' },
};

export function IconBtn({
  icon: Icon,
  label,
  onPress,
  dark,
  filled,
  children,
}: {
  icon: LucideIcon;
  label: string;
  onPress?: () => void;
  dark?: boolean;
  filled?: boolean;
  children?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.iconbtn,
        dark && { backgroundColor: 'rgba(255,255,255,.08)', borderColor: 'rgba(255,255,255,.14)' },
        filled && { backgroundColor: c.g600, borderColor: c.g600 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Icon size={22} color={filled || dark ? '#fff' : c.text} />
      {children}
    </Pressable>
  );
}

export function BackBtn({ dark, onPress }: { dark?: boolean; onPress?: () => void }) {
  return <IconBtn icon={ChevronLeft} label="Volver" dark={dark} onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace('/inicio')))} />;
}

export function TopBar({ left, title, right }: { left?: ReactNode; title?: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.topbar}>
      <View style={{ minWidth: 44 }}>{left}</View>
      <View style={{ flex: 1, alignItems: 'center' }}>{typeof title === 'string' ? <T v="m">{title}</T> : title}</View>
      <View style={{ minWidth: 44, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

/* ---------- Chips y badges ---------- */

export function Chip({
  label,
  on,
  onPress,
  icon: Icon,
  small,
  style,
  color,
  a11y,
}: {
  label: string;
  on?: boolean;
  onPress?: () => void;
  icon?: LucideIcon;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  color?: string;
  a11y?: string;
}) {
  const fg = on ? '#fff' : color ?? c.text;
  const body = (
    <>
      {Icon ? <Icon size={15} color={fg} /> : null}
      <T w={500} color={fg} num style={{ fontSize: 14 }}>
        {label}
      </T>
    </>
  );
  const st = [styles.chip, small && { minHeight: 32 }, on && { backgroundColor: c.ink, borderColor: c.ink }, style];
  if (!onPress)
    return (
      <View accessible accessibilityLabel={a11y ?? label} style={st}>
        {body}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => [st, pressed && { opacity: 0.7 }]}
    >
      {body}
    </Pressable>
  );
}

export type BadgeKind = 'ok' | 'ask' | 'no' | 'ai' | 'muted';
const badgeColors: Record<BadgeKind, [string, string]> = {
  ok: [c.g100, c.g700],
  ask: [c.a100, c.a800],
  no: [c.r100, c.r700],
  ai: [c.v100, c.v700],
  muted: [c.line, c.muted],
};

export function Badge({ label, kind = 'ok', style }: { label: string; kind?: BadgeKind; style?: StyleProp<ViewStyle> }) {
  const [bg, fg] = badgeColors[kind];
  return (
    <View accessible accessibilityLabel={label} style={[styles.badge, { backgroundColor: bg }, style]}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: fg }} />
      <T w={600} color={fg} style={{ fontSize: 12, lineHeight: 16 }}>
        {label}
      </T>
    </View>
  );
}

export const verdictBadge: Record<Verdict, { label: string; kind: BadgeKind }> = {
  PERMITE: { label: 'Hecho solo', kind: 'ok' },
  PREGUNTA: { label: 'Tu OK', kind: 'ask' },
  BLOQUEA: { label: 'Bloqueado', kind: 'no' },
};

/* ---------- Lista ---------- */

export type Tone = 'g' | 'r' | 'a' | 'v' | 'n';
const tones: Record<Tone, [string, string]> = {
  g: [c.g50, c.g700],
  r: [c.r50, c.r700],
  a: [c.a50, c.a800],
  v: [c.v50, c.v700],
  n: [c.bg, c.muted],
};

export function IconTile({ icon: Icon, tone = 'g', size = 40 }: { icon: LucideIcon; tone?: Tone; size?: number }) {
  const [bg, fg] = tones[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: 12, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={18} color={fg} />
    </View>
  );
}

export function ListItem({
  icon,
  tone,
  title,
  subtitle,
  subtitleColor,
  right,
  onPress,
  a11y,
  minHeight = 56,
}: {
  icon?: LucideIcon;
  tone?: Tone;
  title: ReactNode;
  subtitle?: ReactNode;
  subtitleColor?: string;
  right?: ReactNode;
  onPress?: () => void;
  a11y?: string;
  minHeight?: number;
}) {
  const body = (
    <>
      {icon ? <IconTile icon={icon} tone={tone} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === 'string' ? <T w={600}>{title}</T> : title}
        {subtitle ? (
          typeof subtitle === 'string' ? (
            <T v="s" color={subtitleColor ?? c.muted} numberOfLines={1}>
              {subtitle}
            </T>
          ) : (
            subtitle
          )
        ) : null}
      </View>
      {right}
    </>
  );
  if (!onPress)
    return (
      <View accessible={!!a11y} accessibilityLabel={a11y} style={[styles.li, { minHeight }]}>
        {body}
      </View>
    );
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={({ pressed }) => [styles.li, { minHeight }, pressed && { opacity: 0.6 }]}>
      {body}
    </Pressable>
  );
}

/* ---------- Toggle ---------- */

export function Toggle({ value, onChange, label, disabled }: { value: boolean; onChange?: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled || !onChange}
      onPress={() => onChange?.(!value)}
      hitSlop={10}
      style={{ minWidth: 46, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={[styles.toggle, value && { backgroundColor: c.g600 }, disabled && { opacity: 0.6 }]}>
        <View style={[styles.knob, { left: value ? 21 : 3 }]} />
      </View>
    </Pressable>
  );
}

export function Bar({ pct, red }: { pct: number; red?: boolean }) {
  return (
    <View style={{ height: 8, borderRadius: 99, backgroundColor: c.line, overflow: 'hidden' }}>
      <View style={{ height: '100%', width: `${Math.max(0, Math.min(100, pct))}%`, borderRadius: 99, backgroundColor: red ? c.r500 : c.g500 }} />
    </View>
  );
}

/* ---------- Estados: carga, vacío, error, sin conexión (QA-19) ---------- */

export function LoadingView({ label = 'Cargando…' }: { label?: string }) {
  return (
    <View style={styles.state} accessibilityLiveRegion="polite" accessibilityLabel={label}>
      <ActivityIndicator color={c.g600} size="large" />
      <T v="s" color={c.muted}>
        {label}
      </T>
    </View>
  );
}

export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const offline = error instanceof ApiError && (error.kind === 'offline' || error.kind === 'timeout');
  const Icon = offline ? WifiOff : AlertTriangle;
  return (
    <View style={styles.state} accessibilityLiveRegion="polite">
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: offline ? c.a100 : c.r100, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={26} color={offline ? c.a800 : c.r700} />
      </View>
      <T w={600} center>
        {offline ? 'Sin conexión' : 'No se pudo cargar'}
      </T>
      <T v="s" color={c.muted} center>
        {error instanceof Error ? error.message : 'Intenta de nuevo'}
      </T>
      {onRetry ? <Button label="Reintentar" kind="s" sm icon={RefreshCw} onPress={onRetry} /> : null}
    </View>
  );
}

export function EmptyView({ title, hint, icon: Icon = Inbox, action }: { title: string; hint?: string; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <View style={styles.state}>
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.v50, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={26} color={c.v700} />
      </View>
      <T w={600} center>
        {title}
      </T>
      {hint ? (
        <T v="s" color={c.muted} center>
          {hint}
        </T>
      ) : null}
      {action}
    </View>
  );
}

/** Pinta carga / error según el resultado de useApi y, si hay datos, el contenido. */
export function Async<T>({
  r,
  children,
  loadingLabel,
}: {
  r: { data: T | undefined; error: unknown; initial: boolean; reload: () => void };
  children: (d: T) => ReactNode;
  loadingLabel?: string;
}) {
  if (r.data !== undefined) return <>{children(r.data)}</>;
  if (r.error) return <ErrorView error={r.error} onRetry={r.reload} />;
  return <LoadingView label={loadingLabel} />;
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 20, gap: 14 },
  card: { borderRadius: radius.l, padding: 16, borderWidth: 1 },
  btn: {
    minHeight: 52,
    borderRadius: radius.m,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  btnSm: { minHeight: 44, borderRadius: 12, paddingHorizontal: 14 },
  iconbtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.white,
    borderWidth: 1,
    borderColor: c.line,
  },
  topbar: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: c.white,
    borderWidth: 1,
    borderColor: c.line,
  },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, alignSelf: 'flex-start' },
  li: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  toggle: { width: 46, height: 28, borderRadius: 999, backgroundColor: '#C9D3CE' },
  knob: { position: 'absolute', top: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', elevation: 2 },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 40, paddingHorizontal: 24 },
});
