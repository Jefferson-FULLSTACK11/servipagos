import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColumn } from '../lib/layout';
import { c, shadow2 } from '../theme';
import { IconBtn, Row, T } from './ui';

/** Hoja inferior simple (mismo estilo que Aprobar). */
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const col = useColumn();
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* El velo va en el contenedor: en tablet cubre también los lados de la hoja centrada. */}
      <View style={{ flex: 1, backgroundColor: 'rgba(11,31,23,.5)' }}>
        <Pressable accessibilityLabel="Cerrar" onPress={onClose} style={{ flex: 1 }} />
        <View style={[{ backgroundColor: c.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 20, maxHeight: '90%', ...shadow2 }, col]}>
          <View style={{ width: 44, height: 5, borderRadius: 9, backgroundColor: '#C9D3CE', alignSelf: 'center', marginBottom: 8 }} />
          <Row style={{ marginBottom: 8 }}>
            <T v="l">{title}</T>
            <IconBtn icon={X} label="Cerrar" onPress={onClose} />
          </Row>
          <ScrollView contentContainerStyle={{ gap: 14 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}
