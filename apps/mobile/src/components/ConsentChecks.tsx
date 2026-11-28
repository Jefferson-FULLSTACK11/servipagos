import * as WebBrowser from 'expo-web-browser';
import { Check, Info } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { PRIVACY_URL, TERMS_URL } from '../lib/consent';
import { TERMS_VERSION, type Consents } from '../store/settings';
import { c } from '../theme';
import { DataSheet } from './DataSheet';
import { T } from './ui';

function CheckRow({ checked, onToggle, a11y, children }: { checked: boolean; onToggle: () => void; a11y: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 44 }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={a11y}
        onPress={onToggle}
        hitSlop={10}
        style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -9, marginRight: -9 }}
      >
        <View style={{ width: 26, height: 26, borderRadius: 7, backgroundColor: checked ? c.g600 : c.white, borderWidth: checked ? 0 : 1.5, borderColor: '#C9D3CE', alignItems: 'center', justifyContent: 'center' }}>
          {checked ? <Check size={16} color="#fff" /> : null}
        </View>
      </Pressable>
      <T v="s" style={{ flex: 1 }} onPress={onToggle}>
        {children}
      </T>
    </View>
  );
}

const link = { textDecorationLine: 'underline', color: c.g700 } as const;

/** Consentimientos (Ley 1581): Términos + Política (obligatorio) y datos de uso (opcional, desmarcado). */
export function ConsentChecks({ terms, analytics, onTerms, onAnalytics }: { terms: boolean; analytics: boolean; onTerms: (v: boolean) => void; onAnalytics: (v: boolean) => void }) {
  const [sheet, setSheet] = useState(false);
  return (
    <View style={{ gap: 2 }}>
      <CheckRow checked={terms} onToggle={() => onTerms(!terms)} a11y="Acepto los Términos y la Política de datos (obligatorio)">
        Acepto los{' '}
        <T v="s" style={link} accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(TERMS_URL)}>
          Términos
        </T>{' '}
        y la{' '}
        <T v="s" style={link} accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(PRIVACY_URL)}>
          Política de datos
        </T>{' '}
        <T v="s" color={c.r700}>
          *
        </T>
      </CheckRow>
      <CheckRow checked={analytics} onToggle={() => onAnalytics(!analytics)} a11y="Ayúdanos a mejorar con datos de uso anónimos (opcional)">
        Ayúdanos a mejorar con datos de uso anónimos <T v="s" color={c.faint}>(opcional)</T>
      </CheckRow>
      <Pressable accessibilityRole="button" accessibilityLabel="Qué datos usamos y para qué" onPress={() => setSheet(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' }}>
        <Info size={16} color={c.g700} />
        <T v="s" style={link}>
          Qué datos usamos y para qué
        </T>
      </Pressable>
      <DataSheet visible={sheet} onClose={() => setSheet(false)} />
    </View>
  );
}

export function buildConsents(analytics: boolean): Consents {
  const at = new Date().toISOString();
  return { terms: { accepted: true, at, version: TERMS_VERSION }, analytics: { accepted: analytics, at } };
}
