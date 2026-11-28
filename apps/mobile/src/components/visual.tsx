import { ArrowLeftRight, PiggyBank, ReceiptText, Sparkles, Users, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Purpose } from '../api/types';
import { c } from '../theme';
import { T } from './ui';

let gid = 0;

/** Degradado lineal de fondo (sp.css usa linear-gradient en hero, logo y avatar del agente). */
export function Gradient({
  from,
  to,
  angle = 135,
  radius = 0,
  style,
  children,
  glow,
}: {
  from: string;
  to: string;
  angle?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** Brillo radial verde arriba a la derecha (pantalla de bienvenida). */
  glow?: boolean;
}) {
  const [id] = useState(() => `g${++gid}`);
  const [size, setSize] = useState<{ w: number; h: number }>();
  const a = ((angle - 90) * Math.PI) / 180;
  const x1 = 0.5 - Math.cos(a) / 2;
  const y1 = 0.5 - Math.sin(a) / 2;
  return (
    <View
      style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: to }, style]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        if (!size || Math.abs(size.w - w) > 0.5 || Math.abs(size.h - h) > 0.5) setSize({ w, h });
      }}
    >
      {size ? (
      <Svg style={StyleSheet.absoluteFill} width={size.w} height={size.h}>
        <Defs>
          <LinearGradient id={id} x1={x1} y1={y1} x2={1 - x1} y2={1 - y1}>
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
          {glow ? (
            <RadialGradient id={`${id}r`} cx="0.8" cy="0.1" rx="0.9" ry="0.55">
              <Stop offset="0" stopColor={c.g500} stopOpacity={0.35} />
              <Stop offset="1" stopColor={c.g500} stopOpacity={0} />
            </RadialGradient>
          ) : null}
        </Defs>
        <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${id})`} />
        {glow ? <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${id}r)`} /> : null}
      </Svg>
      ) : null}
      {children}
    </View>
  );
}

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Gradient from={c.g500} to={c.g900} angle={140} radius={size * 0.3} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <T v="m" color="#fff" style={{ fontSize: size * 0.5, lineHeight: size * 0.62 }}>
        S
      </T>
    </Gradient>
  );
}

/** Tipo de agente visible (8.15). La API no tiene «equipo»: se guarda como `general`. */
export type AgentKind = 'cobros' | 'pagos' | 'equipo' | 'ahorro';

export const AGENT_KINDS: Record<AgentKind, { icon: LucideIcon; bg: string; fg: string; purpose: Purpose }> = {
  cobros: { icon: ArrowLeftRight, bg: c.g100, fg: c.g700, purpose: 'cobros' },
  pagos: { icon: ReceiptText, bg: c.a100, fg: c.a800, purpose: 'pagos' },
  equipo: { icon: Users, bg: c.v100, fg: c.v700, purpose: 'general' },
  ahorro: { icon: PiggyBank, bg: c.line, fg: c.muted, purpose: 'ahorro' },
};

/** purpose / emoji de la API → tipo visible. */
export function agentKind(a?: { purpose?: string; emoji?: string } | null): AgentKind {
  const p = a?.purpose;
  if (p === 'cobros' || a?.emoji === '💱') return 'cobros';
  if (p === 'pagos' || a?.emoji === '🧾') return 'pagos';
  if (p === 'ahorro' || a?.emoji === '🐷') return 'ahorro';
  return 'equipo';
}

const KIND_GRAD: Record<AgentKind, [string, string]> = {
  cobros: [c.g500, c.g700],
  pagos: [c.a500, c.a800],
  equipo: [c.v500, c.v700],
  ahorro: [c.faint, c.muted],
};

/** Avatar del agente: ícono de línea sobre degradado del color de su propósito (sin emojis). */
export function AgentAvatar({ agent, kind, size = 44 }: { agent?: { purpose?: string; emoji?: string } | null; kind?: AgentKind; size?: number }) {
  const k = kind ?? agentKind(agent);
  const [from, to] = KIND_GRAD[k];
  const Icon = AGENT_KINDS[k].icon;
  return (
    <Gradient from={from} to={to} radius={size / 2} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={Math.round(size * 0.48)} color="#fff" />
    </Gradient>
  );
}

/** Píldora con degradado violeta → verde y sombra («Crear tu primer agente», «Crear agente»). */
export function GradientPill({ label, onPress, icon: Icon = Sparkles, style }: { label: string; onPress: () => void; icon?: LucideIcon; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [{ borderRadius: 999, shadowColor: '#5B3FD1', shadowOpacity: 0.3, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 8, opacity: pressed ? 0.85 : 1 }, style]}
    >
      <Gradient from={c.v500} to={c.g600} radius={999} style={{ minHeight: 50, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <Icon size={18} color="#fff" />
        <T w={700} color="#fff">
          {label}
        </T>
      </Gradient>
    </Pressable>
  );
}
