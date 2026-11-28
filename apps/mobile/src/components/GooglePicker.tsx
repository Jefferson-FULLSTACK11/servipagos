import { Info, UserPlus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEMO_GOOGLE_ACCOUNTS, finishPicker, onPickerChange, type PickerState } from '../auth/google';
import { useColumn } from '../lib/layout';
import { c, shadow2 } from '../theme';
import { GoogleG } from './GoogleButton';
import { Badge, Hr, T } from './ui';

/** Selector de cuentas de Google SIMULADO (solo la cuenta ficticia de demo). Es la caída del login real. */
export function GooglePicker() {
  const [{ open, notice }, setState] = useState<PickerState>({ open: false, notice: false });
  const insets = useSafeAreaInsets();
  const col = useColumn();
  useEffect(() => onPickerChange(setState), []);
  if (!open) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => finishPicker(null)} statusBarTranslucent navigationBarTranslucent>
      {/* El velo va en el contenedor: en tablet cubre también los lados de la hoja centrada. */}
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.45)' }}>
        <Pressable accessibilityLabel="Cancelar" onPress={() => finishPicker(null)} style={{ flex: 1 }} />
        <View style={[{ backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingBottom: insets.bottom + 16, ...shadow2 }, col]}>
          <View style={{ width: 44, height: 5, borderRadius: 9, backgroundColor: '#DADCE0', alignSelf: 'center', marginBottom: 14 }} />
          <View style={{ alignItems: 'center', gap: 6, paddingHorizontal: 20, paddingBottom: 14 }}>
            <GoogleG size={26} />
            <T v="m" center>
              Elige una cuenta
            </T>
            <T v="s" color={c.muted} center>
              para continuar a Servipagos
            </T>
            {notice ? (
              <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#F1F4F2' }}>
                <Info size={14} color={c.muted} />
                <T v="s" color={c.muted}>
                  Usamos una cuenta de demo
                </T>
              </View>
            ) : null}
          </View>
          <Hr />
          {DEMO_GOOGLE_ACCOUNTS.map((a) => (
            <Pressable
              key={a.email}
              accessibilityRole="button"
              accessibilityLabel={`${a.name}, ${a.email}, cuenta de demo`}
              onPress={() => finishPicker(a)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, paddingHorizontal: 20, backgroundColor: pressed ? '#F1F4F2' : '#fff' })}
            >
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#7B1FA2', alignItems: 'center', justifyContent: 'center' }}>
                <T w={600} color="#fff">
                  {a.name[0]}
                </T>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T w={600}>{a.name}</T>
                <T v="s" color={c.muted} numberOfLines={1}>
                  {a.email}
                </T>
              </View>
              <Badge label="Demo" kind="ask" style={{ alignSelf: 'center' }} />
            </Pressable>
          ))}
          <Hr />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 20, opacity: 0.45 }} accessible accessibilityLabel="Agregar otra cuenta, no disponible en la demo">
            <View style={{ width: 40, alignItems: 'center' }}>
              <UserPlus size={20} color={c.muted} />
            </View>
            <T color={c.muted}>Agregar otra cuenta</T>
          </View>
        </View>
      </View>
    </Modal>
  );
}
