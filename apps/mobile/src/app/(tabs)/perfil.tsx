import { formatCop } from '@servipagos/guardian';
import { router } from 'expo-router';
import {
  AlarmClock,
  Bell,
  BellRing,
  ChevronDown,
  ChevronRight,
  DollarSign,
  Fingerprint,
  FlaskConical,
  Link2,
  LogOut,
  MapPin,
  Pause,
  Play,
  Receipt,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  TrendingDown,
  Wallet,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, RefreshControl, TextInput, View } from 'react-native';
import { api, errorText, usingFake } from '../../api/client';
import { signOutGoogle } from '../../auth/google';
import { Async, Badge, Button, Card, Chip, Hr, ListItem, Row, Screen, T, Toggle } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import { useFingerprintToggle } from '../../hooks/useFingerprint';
import { askNotifPermission, delayNextNotification, scheduleReminder } from '../../lib/notify';
import { simulatePaymentRequest } from '../../lib/demoFlows';
import { DEFAULT_REGION, regionLabel } from '../../lib/region';
import { prettyPhone } from '../../lib/validate';
import { DEFAULT_API_URL, LAN_API_URL, logout, resetOnboarding, setSettings, useSettings } from '../../store/settings';
import { c, fonts } from '../../theme';

function Demo({ onChanged }: { onChanged: () => void }) {
  const s = useSettings();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(s.apiUrl);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    setMsg('');
    try {
      await fn();
      setMsg(ok);
      onChanged();
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setBusy('');
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel="Demo" onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}>
        <FlaskConical size={14} color={c.faint} />
        <T v="xs" color={c.faint}>
          Demo
        </T>
        <ChevronDown size={14} color={c.faint} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>
      {open ? (
        <Card kind="flat" style={{ gap: 10 }}>
          <Button
            sm
            label={busy === 'push' ? 'Enviando…' : 'Simular pedido de pago (10 s)'}
            icon={BellRing}
            loading={busy === 'push'}
            onPress={() =>
              void run(
                'push',
                async () => {
                  await simulatePaymentRequest(10);
                },
                'Listo: sal al escritorio. El aviso llega en 10 s.',
              )
            }
          />
          <Button
            sm
            kind="s"
            label={busy === 'rem' ? 'Programando…' : 'Simular recordatorio (10 s)'}
            icon={AlarmClock}
            loading={busy === 'rem'}
            onPress={() =>
              void run(
                'rem',
                async () => {
                  if (!(await askNotifPermission())) throw new Error('Activa las notificaciones de Servipagos en Ajustes');
                  const agents = await api.agents();
                  let p = (await api.proposals('awaiting_approval')).find((x) => x.action.kind === 'pay');
                  if (!p) {
                    const a = agents.find((x) => /equipo/i.test(x.name)) ?? agents.find((x) => x.purpose === 'pagos') ?? agents[0];
                    if (!a) throw new Error('Crea un agente primero');
                    delayNextNotification(-1);
                    const r = await api.chat(a.id, { text: 'Págale 250 mil a Laura' });
                    p = r.proposals.find((x) => x.status === 'awaiting_approval');
                    if (!p) {
                      delayNextNotification(0);
                      throw new Error('El agente no dejó el pago en espera');
                    }
                  }
                  await scheduleReminder(p, agents.find((x) => x.id === p!.agentId)?.name, 10);
                },
                'Listo: sal al escritorio. El recordatorio llega en 10 s.',
              )
            }
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip icon={DollarSign} label={busy === 'inc' ? '…' : 'Ingreso US$ 100'} onPress={() => void run('inc', () => api.demoIncome(100), 'Entró un pago de US$ 100,00')} />
            <Chip icon={TrendingDown} label={busy === 'p1' ? '…' : 'Precio peor +1 %'} onPress={() => void run('p1', () => api.demoPrice(1), 'El precio empeoró 1 %')} />
            <Chip icon={TrendingDown} label={busy === 'p3' ? '…' : 'Precio peor +3 %'} onPress={() => void run('p3', () => api.demoPrice(3), 'El precio empeoró 3 %')} />
            <Chip icon={RotateCcw} label={busy === 'rs' ? '…' : 'Reiniciar datos'} onPress={() => void run('rs', () => api.demoReset(), 'Datos de demo reiniciados')} />
          </View>
          <T v="s" w={600} color={c.muted}>
            URL de la API
          </T>
          <TextInput
            maxFontSizeMultiplier={1.3}
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            accessibilityLabel="URL de la API"
            style={{ minHeight: 48, borderRadius: 12, borderWidth: 1.5, borderColor: '#C9D3CE', paddingHorizontal: 12, fontFamily: fonts.body[400], fontSize: 14, color: c.text }}
          />
          <Row gap={8}>
            <Button
              sm
              kind="s"
              label="Guardar y probar"
              loading={busy === 'url'}
              style={{ flex: 1 }}
              onPress={() =>
                void run(
                  'url',
                  async () => {
                    await setSettings({ apiUrl: url.trim() });
                    const h = await api.health();
                    return h;
                  },
                  'Conectado',
                )
              }
            />
            <Button sm kind="g" label="Nube" onPress={() => setUrl(DEFAULT_API_URL)} />
            <Button sm kind="g" label="LAN" onPress={() => setUrl(LAN_API_URL)} />
          </Row>
          {usingFake() ? <Badge label="API de prueba local" kind="ai" /> : null}
          {msg ? (
            <T v="s" color={c.muted} accessibilityLiveRegion="polite">
              {msg}
            </T>
          ) : null}
          <Button
            sm
            kind="g"
            label="Volver a la bienvenida"
            icon={LogOut}
            onPress={() => {
              void resetOnboarding().then(() => router.replace('/onboarding/bienvenida'));
            }}
          />
        </Card>
      ) : null}
    </View>
  );
}

export default function Perfil() {
  const s = useSettings();
  const r = useApi(async () => {
    const [state, history] = await Promise.all([api.state(), api.history()]);
    const today = new Date().toDateString();
    const todays = history.filter((h) => new Date(h.at).toDateString() === today);
    return { state, done: todays.filter((h) => h.verdict === 'PERMITE' || h.verdict === 'PREGUNTA').length, blocked: todays.filter((h) => h.verdict === 'BLOQUEA').length };
  });
  const fp = useFingerprintToggle(s.biometric, (v) => void setSettings({ biometric: v }));
  const [pausing, setPausing] = useState(false);
  const [err, setErr] = useState('');

  async function togglePause(paused: boolean) {
    setPausing(true);
    setErr('');
    try {
      const state = await api.pause(paused);
      r.setData((d) => ({ ...(d ?? { done: 0, blocked: 0 }), state }));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setPausing(false);
    }
  }

  return (
    <Screen refresh={<RefreshControl refreshing={r.loading && !r.initial} onRefresh={r.reload} colors={[c.g600]} />}>
      <T v="l">Perfil</T>
      <Card>
        <Row>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.g100, alignItems: 'center', justifyContent: 'center' }}>
            <T w={700} color={c.g700}>
              {(s.name || 'Camila Ríos').split(' ').slice(0, 2).map((w) => w[0]).join('')}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T v="m">{s.name || 'Camila Ríos'}</T>
            <T v="s" color={c.muted} num>
              {s.phone ? prettyPhone(s.phone) : s.email || prettyPhone('3005550142')}
            </T>
          </View>
        </Row>
      </Card>

      <Async r={r} loadingLabel="Cargando tu agente…">
        {({ state, done, blocked }) => (
          <Card style={{ gap: 10, borderColor: state.paused ? c.r100 : c.line }}>
            <Row>
              <View style={{ flex: 1 }}>
                <T w={700}>{state.paused ? 'Agente pausado' : 'Agente activo'}</T>
                <T v="s" color={c.muted}>
                  {state.paused ? 'No propone ni ejecuta nada' : `Hoy: ${done} hechas · ${blocked} bloqueadas`}
                </T>
              </View>
              <Badge label={state.paused ? 'Pausado' : 'Activo'} kind={state.paused ? 'no' : 'ok'} />
            </Row>
            {state.paused ? (
              <Button label="Activar agente" icon={Play} loading={pausing} onPress={() => void togglePause(false)} />
            ) : (
              <Button kind="s" label="Pausar agente ahora" icon={Pause} loading={pausing} onPress={() => void togglePause(true)} />
            )}
            {err ? (
              <T v="s" color={c.r700}>
                {err}
              </T>
            ) : null}
            <Row>
              <T v="s" color={c.muted}>
                Gastado hoy
              </T>
              <T v="s" w={700} num>
                {formatCop(state.spentTodayCop)} de {formatCop(state.rules.dailyMaxCop)}
              </T>
            </Row>
          </Card>
        )}
      </Async>

      <Card style={{ paddingVertical: 4 }}>
        <ListItem icon={SlidersHorizontal} tone="g" title="Mis reglas" onPress={() => router.push('/reglas')} right={<ChevronRight size={18} color={c.muted} />} a11y="Mis reglas" />
        <Hr />
        <ListItem icon={Wallet} tone="g" title="Cofres" onPress={() => router.push('/sobres')} right={<ChevronRight size={18} color={c.muted} />} a11y="Cofres" />
        <Hr />
        <ListItem icon={Receipt} tone="v" title="Pagos" onPress={() => router.push('/pagos')} right={<ChevronRight size={18} color={c.muted} />} a11y="Pagos" />
        <Hr />
        <ListItem
          icon={MapPin}
          tone="g"
          title="País y moneda"
          subtitle={regionLabel(s.region ?? DEFAULT_REGION)}
          onPress={() => router.push('/onboarding/ubicacion?desde=perfil')}
          right={<ChevronRight size={18} color={c.muted} />}
          a11y={`País y moneda: ${regionLabel(s.region ?? DEFAULT_REGION)}`}
        />
      </Card>

      <Card kind="ok" style={{ paddingVertical: 4 }}>
        <ListItem
          icon={ShieldCheck}
          tone="g"
          title={<T w={700}>Privacidad y datos</T>}
          subtitle="Permisos, tus datos, borrar cuenta"
          a11y="Privacidad y datos"
          onPress={() => router.push('/privacidad')}
          right={<ChevronRight size={18} color={c.g700} />}
        />
      </Card>

      <T v="xs" color={c.muted}>
        Conexiones
      </T>
      <Card style={{ paddingVertical: 4, gap: 4 }}>
        <ListItem
          icon={Link2}
          tone="n"
          title="Cuenta belo"
          subtitle="Conectada"
          subtitleColor={c.g700}
          right={<Button sm kind="s" label="Reconectar" onPress={() => router.push('/onboarding/belo?desde=perfil')} />}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 10 }}>
          <Badge label="Consultar" kind="ok" />
          <Badge label={s.perms.swap ? 'Cambiar' : 'Cambiar: no'} kind={s.perms.swap ? 'ok' : 'muted'} />
          <Badge label={s.perms.pay ? 'Pagar' : 'Pagar: no'} kind={s.perms.pay ? 'ok' : 'muted'} />
        </View>
      </Card>

      <T v="xs" color={c.muted}>
        Seguridad
      </T>
      <Card style={{ paddingVertical: 4 }}>
        <ListItem
          icon={Fingerprint}
          tone="g"
          title="Aprobar con huella"
          subtitle={fp.note || undefined}
          subtitleColor={c.a800}
          right={<Toggle label="Aprobar con huella" value={s.biometric} disabled={fp.busy} onChange={fp.toggle} />}
        />
        <Hr />
        <ListItem
          icon={Bell}
          tone="v"
          title="Avisarme para aprobar"
          subtitle="Notificación con botones"
          right={
            <Toggle
              label="Avisarme para aprobar"
              value={s.notify}
              onChange={(v) => {
                if (!v) return void setSettings({ notify: false });
                void askNotifPermission().then((ok) => setSettings({ notify: ok }));
              }}
            />
          }
        />
      </Card>

      <Button
        kind="s"
        label="Cerrar sesión"
        icon={LogOut}
        onPress={() => {
          void signOutGoogle();
          void logout().then(() => router.replace('/onboarding/ingresar'));
        }}
      />

      <Demo onChanged={r.reload} />
    </Screen>
  );
}
