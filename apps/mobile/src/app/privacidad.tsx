import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { ArrowLeftRight, ArrowRight, BarChart3, ChevronRight, Database, Download, Eye, FileText, Lock, MessageSquareWarning, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorText } from '../api/client';
import { signOutGoogle } from '../auth/google';
import { DataSheet } from '../components/DataSheet';
import { Sheet } from '../components/Sheet';
import { BackBtn, Badge, Button, Card, Hr, ListItem, Screen, T, Toggle, TopBar } from '../components/ui';
import { PRIVACY_URL, RIGHTS_URL } from '../lib/consent';
import { dayLabel } from '../lib/validate';
import { TERMS_VERSION, getSettings, setSettings, useSettings, wipeLocal } from '../store/settings';
import { c } from '../theme';

/** Perfil › Privacidad (Ley 1581 de 2012): consentimiento opcional, política, exportar y borrar. */
export default function Privacidad() {
  const s = useSettings();
  const analytics = s.consents?.analytics;
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  function setAnalytics(accepted: boolean) {
    const at = new Date().toISOString();
    const prev = getSettings().consents;
    void setSettings({
      consents: {
        terms: prev?.terms ?? { accepted: true, at, version: TERMS_VERSION },
        analytics: { accepted, at },
      },
    });
  }

  async function download() {
    setBusy('dl');
    setMsg('');
    try {
      const [state, history] = await Promise.all([api.state(), api.history()]);
      const { apiUrl: _apiUrl, ...local } = getSettings();
      const body = { exportadoEn: new Date().toISOString(), app: 'Servipagos (prototipo)', local, agente: state, movimientos: history };
      const f = new File(Paths.cache, 'servipagos-mis-datos.json');
      try {
        f.delete();
      } catch {
        // No existía.
      }
      await f.write(JSON.stringify(body, null, 2));
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(f.uri, { mimeType: 'application/json', dialogTitle: 'Mis datos de Servipagos' });
      } else {
        setMsg('Archivo listo en el equipo');
      }
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setBusy('');
    }
  }

  async function deleteAccount() {
    setBusy('del');
    try {
      await api.demoReset();
    } catch {
      // Si la API no responde, igual se borra lo local.
    }
    await signOutGoogle();
    await wipeLocal();
    setBusy('');
    setConfirm(false);
    router.dismissAll();
    router.replace('/onboarding/bienvenida');
  }

  return (
    <Screen>
      <TopBar left={<BackBtn />} title="Privacidad" />

      <T v="xs" color={c.muted}>
        Permisos
      </T>
      <Card style={{ paddingVertical: 4 }}>
        <ListItem
          icon={Eye}
          tone="g"
          title="Consultar"
          subtitle="Saldos y movimientos"
          a11y="Consultar: siempre activo"
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Lock size={14} color={c.g700} />
              <Badge label="Siempre" kind="ok" />
            </View>
          }
        />
        <Hr />
        <ListItem icon={ArrowLeftRight} tone="g" title="Cambiar a pesos" right={<Toggle label="Cambiar a pesos" value={s.perms.swap} onChange={(v) => void setSettings({ perms: { ...getSettings().perms, swap: v } })} />} />
        <Hr />
        <ListItem icon={ArrowRight} tone="a" title="Pagar a tus contactos" right={<Toggle label="Pagar a tus contactos" value={s.perms.pay} onChange={(v) => void setSettings({ perms: { ...getSettings().perms, pay: v } })} />} />
        <Hr />
        <ListItem
          icon={BarChart3}
          tone="v"
          title="Datos de uso anónimos"
          subtitle={analytics?.at ? `${analytics.accepted ? 'Sí' : 'No'} · ${dayLabel(analytics.at)}` : 'No'}
          right={<Toggle label="Datos de uso anónimos" value={!!analytics?.accepted} onChange={setAnalytics} />}
        />
      </Card>

      <T v="xs" color={c.muted}>
        Tus datos
      </T>
      <Card style={{ paddingVertical: 4 }}>
        <ListItem icon={Database} tone="n" title="Qué guardamos y con quién" subtitle="Tus datos · Ley 1581" a11y="Qué guardamos y con quién" onPress={() => setSheet(true)} right={<ChevronRight size={18} color={c.muted} />} />
        <Hr />
        <ListItem
          icon={Download}
          tone="n"
          title={busy === 'dl' ? 'Preparando…' : 'Descargar mis datos'}
          subtitle="Archivo JSON"
          a11y="Descargar mis datos"
          onPress={busy ? undefined : () => void download()}
          right={<ChevronRight size={18} color={c.muted} />}
        />
        <Hr />
        <ListItem icon={MessageSquareWarning} tone="n" title="Corregir o reclamar" a11y="Corregir o reclamar" onPress={() => void WebBrowser.openBrowserAsync(RIGHTS_URL)} right={<ChevronRight size={18} color={c.muted} />} />
        <Hr />
        <ListItem icon={FileText} tone="n" title="Ver política de datos" a11y="Ver política de datos" onPress={() => void WebBrowser.openBrowserAsync(PRIVACY_URL)} right={<ChevronRight size={18} color={c.muted} />} />
      </Card>
      {msg ? (
        <T v="s" color={c.muted} accessibilityLiveRegion="polite">
          {msg}
        </T>
      ) : null}

      <Card kind="danger" style={{ paddingVertical: 4 }}>
        <ListItem icon={Trash2} tone="r" title={<T w={700} color={c.r700}>Borrar mi cuenta</T>} subtitle="Revoca permisos y borra tus datos" a11y="Borrar mi cuenta" onPress={() => setConfirm(true)} right={<ChevronRight size={18} color={c.r700} />} />
      </Card>

      {s.consents?.terms ? (
        <T v="s" color={c.faint}>
          Términos v{s.consents.terms.version} · aceptados {dayLabel(s.consents.terms.at)}
        </T>
      ) : null}

      <DataSheet visible={sheet} onClose={() => setSheet(false)} />
      <Sheet visible={confirm} title="¿Borrar tu cuenta?" onClose={() => (busy ? undefined : setConfirm(false))}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {['Datos del equipo', 'Reglas', 'Chat', 'Movimientos de demo'].map((l) => (
            <View key={l} style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: c.r50 }}>
              <T v="s" w={600} color={c.r700}>
                {l}
              </T>
            </View>
          ))}
        </View>
        <T v="s" color={c.muted}>
          No se puede deshacer. Tu cuenta belo no se toca.
        </T>
        <Button kind="d" label={busy === 'del' ? 'Borrando…' : 'Sí, borrar todo'} icon={Trash2} loading={busy === 'del'} onPress={() => void deleteAccount()} />
        <Button kind="g" label="Cancelar" disabled={!!busy} onPress={() => setConfirm(false)} />
      </Sheet>
    </Screen>
  );
}
