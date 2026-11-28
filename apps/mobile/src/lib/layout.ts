import * as ScreenOrientation from 'expo-screen-orientation';
import { Dimensions, useWindowDimensions, type ViewStyle } from 'react-native';

/** Ancho máximo de la columna de contenido en tablet (dp). */
export const MAX_W = 560;
/** Desde este ancho (dp) el contenido se centra en columna. */
export const WIDE_MIN = 600;

const column: ViewStyle = { width: '100%', maxWidth: MAX_W, alignSelf: 'center' };

/** Estilo de columna centrada cuando la ventana mide ≥600 dp; null en celular (no cambia nada). */
export function useColumn(): ViewStyle | null {
  const { width } = useWindowDimensions();
  return width >= WIDE_MIN ? column : null;
}

/** Tablet = lado más corto de la pantalla ≥600 dp. */
export function isTablet(): boolean {
  const { width, height } = Dimensions.get('screen');
  return Math.min(width, height) >= WIDE_MIN;
}

/** Celular: solo vertical. Tablet: gira libre (la columna sigue centrada). */
export function applyOrientation(): void {
  const p = isTablet() ? ScreenOrientation.unlockAsync() : ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
  void p.catch(() => {});
}

/** Relleno lateral que deja el contenido en la misma columna de 560 dp sin tocar fondos ni bordes. */
export function useGutter(base: number): number {
  const { width } = useWindowDimensions();
  return width >= WIDE_MIN ? Math.max(base, (width - MAX_W) / 2 + base) : base;
}
