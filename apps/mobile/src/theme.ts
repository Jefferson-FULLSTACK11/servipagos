import { colors, fonts, radius, space, type } from '@servipagos/tokens';
import type { TextStyle, ViewStyle } from 'react-native';

export { colors, radius, space, fonts };

export const c = colors;

/** sh1 / sh2 de sp.css traducidas a RN (Android usa elevation). */
export const shadow1: ViewStyle = {
  shadowColor: '#0B1F17',
  shadowOpacity: 0.07,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};
export const shadow2: ViewStyle = {
  shadowColor: '#0B1F17',
  shadowOpacity: 0.14,
  shadowRadius: 28,
  shadowOffset: { width: 0, height: 8 },
  elevation: 10,
};

export type Variant = keyof typeof type;

function family(kind: 'display' | 'body', weight: string) {
  if (kind === 'display') {
    if (weight >= '700') return fonts.display[700];
    if (weight >= '600') return fonts.display[600];
    return fonts.display[500];
  }
  if (weight >= '700') return fonts.body[700];
  if (weight >= '600') return fonts.body[600];
  if (weight >= '500') return fonts.body[500];
  return fonts.body[400];
}

export const text: Record<Variant, TextStyle> = Object.fromEntries(
  Object.entries(type).map(([k, t]) => [
    k,
    {
      fontFamily: family(t.family, t.fontWeight),
      fontSize: t.fontSize,
      lineHeight: t.lineHeight,
      letterSpacing: t.letterSpacing,
      color: colors.text,
      ...(t.uppercase ? { textTransform: 'uppercase' as const } : null),
    },
  ]),
) as Record<Variant, TextStyle>;

/** Fuerza el peso con la familia correcta (RN en Android no sintetiza pesos de fuentes cargadas). */
export function weight(w: 400 | 500 | 600 | 700, display = false): TextStyle {
  if (display) return { fontFamily: fonts.display[w === 400 ? 500 : w] };
  return { fontFamily: fonts.body[w] };
}

export const tnum: TextStyle = { fontVariant: ['tabular-nums'] };
