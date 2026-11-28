import { Delete } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { c } from '../theme';
import { T } from './ui';

/** Teclado numérico de 7.3 (código), reutilizado en 7.10 (clave), Desbloquear y Aprobar. */
export function Keypad({ onDigit, onDelete, disabled, dark }: { onDigit: (d: string) => void; onDelete: () => void; disabled?: boolean; dark?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' }}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) =>
        k === '' ? (
          <View key={i} style={{ width: '31.5%' }} />
        ) : (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={k === 'del' ? 'Borrar' : k}
            disabled={disabled}
            onPress={() => (k === 'del' ? onDelete() : onDigit(k))}
            style={({ pressed }) => ({
              width: '31.5%',
              minHeight: 54,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: k === 'del' ? 'transparent' : dark ? (pressed ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.08)') : pressed ? c.g50 : c.white,
              borderWidth: k === 'del' ? 0 : 1.5,
              borderColor: dark ? 'rgba(255,255,255,.18)' : '#C9D3CE',
              opacity: disabled ? 0.4 : 1,
            })}
          >
            {k === 'del' ? (
              <Delete size={24} color={dark ? c.g300 : c.g700} />
            ) : (
              <T v="l" w={600} num color={dark ? '#fff' : c.text} style={{ fontSize: 22 }}>
                {k}
              </T>
            )}
          </Pressable>
        ),
      )}
    </View>
  );
}

/** 6 puntos de la clave (7.10): llenos en verde, vacíos con borde. */
export function PinDots({ n, error, dark }: { n: number; error?: boolean; dark?: boolean }) {
  return (
    <View accessible accessibilityLabel={`Clave, ${n} de 6 números`} style={{ flexDirection: 'row', justifyContent: 'center', gap: 14, marginVertical: 6 }}>
      {Array.from({ length: 6 }).map((_, i) => (
        <View
          key={i}
          style={{
            width: 16,
            height: 16,
            borderRadius: 8,
            backgroundColor: i < n ? (error ? c.r600 : dark ? c.g300 : c.g600) : 'transparent',
            borderWidth: i < n ? 0 : 2,
            borderColor: error ? c.r600 : dark ? 'rgba(255,255,255,.35)' : '#C9D3CE',
          }}
        />
      ))}
    </View>
  );
}
