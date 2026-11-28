import { PROFILES, formatCop, type Rules } from '@servipagos/guardian';
import { router } from 'expo-router';
import { Bell, Check, ChevronLeft, Fingerprint, LockKeyhole, Pencil, Plus, Shield, ShieldX, Sparkles, X, Zap } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, PanResponder, Pressable, TextInput, View } from 'react-native';
import { api, errorText } from '../../api/client';
import type { ProfileKey } from '../../api/types';
import { Bar, Button, Card, Hr, IconBtn, IconTile, Screen, T, Toggle } from '../../components/ui';
import { AGENT_KINDS, Gradient, type AgentKind } from '../../components/visual';
import { askNotifPermission } from '../../lib/notify';
import { setSettings, useSettings } from '../../store/settings';
import { c, fonts } from '../../theme';

const PURPOSE_CARDS: { kind: AgentKind; title: string; sub: string; name: string }[] = [
  { kind: 'cobros', title: 'Cobrar y cambiar', sub: 'Dólares a pesos', name: 'Cobros y cambio' },
  { kind: 'pagos', title: 'Pagar cuentas', sub: 'Arriendo, servicios', name: 'Pagos del mes' },
  { kind: 'equipo', title: 'Pagar a mi equipo', sub: 'Contactos conocidos', name: 'Pagos del equipo' },
  { kind: 'ahorro', title: 'Ahorrar', sub: 'Para una meta', name: 'Ahorro para una meta' },
];

const MODES: { key: ProfileKey; label: string; icon?: typeof Shield }[] = [
  { key: 'prudente', label: 'Prudente', icon: Shield },
  { key: 'equilibrado', label: 'Equilibrado' },
  { key: 'agil', label: 'Libre', icon: Zap },
];

/** Contactos de la semilla de belo (ficticios). */
const SEED_CONTACTS = ['Juan', 'Mamá'];

const MIN = 50_000;
const MAX = 1_000_000;
const STEP = 50_000;

/** Slider «Te pregunta desde»: arrastre o toque sobre la barra, en pasos de $50.000. */
function AmountSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const width = useRef(1);
  const pct = (value - MIN) / (MAX - MIN);
  const set = (x: number) => {
    const p = Math.min(1, Math.max(0, x / width.current));
    onChange(Math.round((MIN + p * (MAX - MIN)) / STEP) * STEP);
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => set(e.nativeEvent.locationX),
      onPanResponderMove: (e) => set(e.nativeEvent.locationX),
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Te pregunta desde"
      accessibilityValue={{ text: formatCop(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(Math.min(MAX, Math.max(MIN, value + (e.nativeEvent.actionName === 'increment' ? STEP : -STEP))))}
      onLayout={(e) => (width.current = Math.max(1, e.nativeEvent.layout.width))}
      {...pan.panHandlers}
      style={{ height: 36, justifyContent: 'center' }}
    >
      <View pointerEvents="none">
        <Bar pct={pct * 100} />
      </View>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: `${pct * 100}%`, marginLeft: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: c.white, borderWidth: 3, borderColor: c.g600 }}
      />
    </View>
  );
}

function Header({ n, onBack, close }: { n: 1 | 2 | 3; onBack: () => void; close?: boolean }) {
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <IconBtn icon={close ? X : ChevronLeft} label={close ? 'Cerrar' : 'Volver'} onPress={onBack} />
        <T v="s" color={c.muted}>
          Paso {n} de 3
        </T>
        <View style={{ width: 44 }} />
      </View>
      <Bar pct={(n / 3) * 100} />
    </View>
  );
}

function ModeChip({ label, icon: Icon, on, onPress }: { label: string; icon?: typeof Shield; on: boolean; onPress: () => void }) {
  const fg = on ? '#fff' : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 44, borderRadius: 999, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.ink : c.white, borderWidth: 1.5, borderColor: on ? c.ink : c.line, opacity: pressed ? 0.75 : 1 })}
    >
      {Icon ? <Icon size={16} color={fg} /> : null}
      <T w={600} color={fg} style={{ fontSize: 14 }}>
        {label}
      </T>
    </Pressable>
  );
}

function ContactChip({ label, on, onPress, add }: { label: string; on?: boolean; onPress: () => void; add?: boolean }) {
  const fg = on ? '#fff' : c.text;
  const Icon = add ? Plus : on ? Check : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={add ? 'Agregar contacto' : label}
      accessibilityState={add ? undefined : { selected: !!on }}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: on ? c.ink : c.white, borderWidth: 1.5, borderColor: on ? c.ink : c.line, opacity: pressed ? 0.75 : 1 })}
    >
      {Icon ? <Icon size={14} color={fg} /> : null}
      <T w={500} color={fg} style={{ fontSize: 14 }}>
        {label}
      </T>
    </Pressable>
  );
}

/** 8.15–8.17 Crear agente en 3 pasos: para qué, cuánto decide solo y listo → PUT /rules + POST /agents. */
export default function NuevoAgente() {
  const s = useSettings();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [kind, setKind] = useState<AgentKind>('equipo');
  const [mode, setMode] = useState<ProfileKey>('equilibrado');
  const [profiles, setProfiles] = useState<Record<ProfileKey, Rules>>(PROFILES as Record<ProfileKey, Rules>);
  const [askFrom, setAskFrom] = useState(PROFILES.equilibrado.autoPayMaxCop);
  const [contacts, setContacts] = useState<{ name: string; on: boolean }[]>(SEED_CONTACTS.map((n) => ({ name: n, on: true })));
  const [adding, setAdding] = useState(false);
  const [newContact, setNewContact] = useState('');
  const [name, setName] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [notify, setNotify] = useState(s.notify);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    void api
      .profiles()
      .then((p) => {
        setProfiles(p);
        setAskFrom(p.equilibrado.autoPayMaxCop);
      })
      .catch(() => {});
  }, []);

  const card = PURPOSE_CARDS.find((p) => p.kind === kind)!;
  const finalName = name.trim() || card.name;
  const rules: Rules = { ...profiles[mode], autoPayMaxCop: Math.min(askFrom, profiles[mode].dailyMaxCop), profile: askFrom === profiles[mode].autoPayMaxCop ? mode : 'personal' };
  const on = contacts.filter((x) => x.on).map((x) => x.name);
  const K = AGENT_KINDS[kind];

  function pickMode(m: ProfileKey) {
    setMode(m);
    setAskFrom(profiles[m].autoPayMaxCop);
  }

  async function create() {
    setBusy(true);
    setErr('');
    try {
      await api.putRules(rules);
      const a = await api.createAgent({ name: finalName, purpose: K.purpose });
      router.replace(`/agente/${a.id}`);
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }

  async function toggleNotify(v: boolean) {
    if (!v) {
      setNotify(false);
      void setSettings({ notify: false });
      return;
    }
    const ok = await askNotifPermission();
    setNotify(ok);
    void setSettings({ notify: ok });
    if (!ok) setErr('Activa las notificaciones de Servipagos en Ajustes para que te avise.');
  }

  const footer = (label: string, onPress: () => void, icon?: typeof Sparkles) => (
    <View style={{ padding: 20, paddingTop: 8 }}>
      <Button label={label} icon={icon} loading={busy} onPress={onPress} />
    </View>
  );

  if (step === 1)
    return (
      <Screen footer={footer('Seguir', () => setStep(2))}>
        <Header n={1} close onBack={() => (router.canGoBack() ? router.back() : router.replace('/agentes'))} />
        <T v="l">¿Para qué es tu agente?</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {PURPOSE_CARDS.map((p) => {
            const sel = p.kind === kind;
            const k = AGENT_KINDS[p.kind];
            return (
              <Pressable
                key={p.kind}
                accessibilityRole="radio"
                accessibilityState={{ checked: sel }}
                accessibilityLabel={`${p.title}. ${p.sub}`}
                onPress={() => setKind(p.kind)}
                style={({ pressed }) => ({
                  flexBasis: '47%',
                  flexGrow: 1,
                  gap: 10,
                  padding: 16,
                  borderRadius: 18,
                  borderWidth: sel ? 2 : 1,
                  borderColor: sel ? c.g600 : c.line,
                  backgroundColor: sel ? c.g50 : c.white,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                {sel ? (
                  <View style={{ position: 'absolute', top: 10, right: 10, width: 22, height: 22, borderRadius: 11, backgroundColor: c.g600, alignItems: 'center', justifyContent: 'center' }}>
                    <Check size={14} color="#fff" />
                  </View>
                ) : null}
                <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: k.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <k.icon size={24} color={k.fg} />
                </View>
                <T w={700}>{p.title}</T>
                <T v="s" color={c.muted}>
                  {p.sub}
                </T>
              </Pressable>
            );
          })}
        </View>
      </Screen>
    );

  if (step === 2)
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
        <Screen footer={footer('Seguir', () => setStep(3))}>
          <Header n={2} onBack={() => setStep(1)} />
          <T v="l">¿Cuánto decide solo?</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {MODES.map((m) => (
              <ModeChip key={m.key} label={m.label} icon={m.icon} on={mode === m.key} onPress={() => pickMode(m.key)} />
            ))}
          </View>
          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Fingerprint size={18} color={c.text} />
              <T v="s" style={{ flex: 1 }}>
                Te pregunta desde
              </T>
              <T w={700} num>
                {formatCop(askFrom)}
              </T>
            </View>
            <AmountSlider value={askFrom} onChange={setAskFrom} />
            <Hr />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ShieldX size={18} color={c.r700} />
              <T v="s" style={{ flex: 1 }}>
                Tope por día
              </T>
              <T w={700} num color={c.r700}>
                {formatCop(profiles[mode].dailyMaxCop)}
              </T>
            </View>
          </Card>
          <T v="xs" color={c.muted}>
            Paga solo a
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {contacts.map((x, i) => (
              <ContactChip key={x.name} label={x.name} on={x.on} onPress={() => setContacts(contacts.map((y, j) => (j === i ? { ...y, on: !y.on } : y)))} />
            ))}
            {!adding ? <ContactChip label="Agregar" add onPress={() => setAdding(true)} /> : null}
          </View>
          {adding ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                maxFontSizeMultiplier={1.3}
                autoFocus
                value={newContact}
                onChangeText={(t) => setNewContact(t.slice(0, 20))}
                placeholder="Nombre del contacto"
                placeholderTextColor={c.faint}
                accessibilityLabel="Nombre del contacto"
                onSubmitEditing={() => {
                  const n = newContact.trim();
                  if (n && !contacts.some((x) => x.name.toLowerCase() === n.toLowerCase())) setContacts([...contacts, { name: n, on: true }]);
                  setNewContact('');
                  setAdding(false);
                }}
                returnKeyType="done"
                style={{ flex: 1, minHeight: 48, borderRadius: 12, backgroundColor: c.white, borderWidth: 1.5, borderColor: '#C9D3CE', paddingHorizontal: 12, fontSize: 15, fontFamily: fonts.body[400], color: c.text }}
              />
              <IconBtn icon={X} label="Cancelar" onPress={() => setAdding(false)} />
            </View>
          ) : null}
          <Card kind="ok" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <LockKeyhole size={18} color={c.g700} />
            <T v="s">Impuestos: intocables</T>
          </Card>
        </Screen>
      </KeyboardAvoidingView>
    );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
      <Screen footer={footer('Crear agente', () => void create(), Sparkles)}>
        <Header n={3} onBack={() => setStep(2)} />
        <View style={{ alignItems: 'center', gap: 10, paddingTop: 6 }}>
          <View style={{ padding: 10, borderRadius: 40, backgroundColor: c.v50 }}>
            <Gradient from={c.v500} to={c.g600} radius={30} style={{ width: 96, height: 96, alignItems: 'center', justifyContent: 'center' }}>
              <K.icon size={44} color="#fff" />
            </Gradient>
          </View>
          {editingName ? (
            <TextInput
              maxFontSizeMultiplier={1.3}
              autoFocus
              value={name || card.name}
              onChangeText={(t) => setName(t.slice(0, 30))}
              onBlur={() => setEditingName(false)}
              onSubmitEditing={() => setEditingName(false)}
              accessibilityLabel="Nombre del agente"
              returnKeyType="done"
              style={{ minWidth: 220, minHeight: 48, borderRadius: 14, backgroundColor: c.white, borderWidth: 1.5, borderColor: c.g600, paddingHorizontal: 16, fontSize: 16, fontFamily: fonts.body[600], color: c.text, textAlign: 'center' }}
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Nombre: ${finalName}. Editar`}
              onPress={() => setEditingName(true)}
              style={{ minWidth: 220, minHeight: 48, borderRadius: 14, backgroundColor: c.white, borderWidth: 1.5, borderColor: '#C9D3CE', paddingHorizontal: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}
            >
              <T w={600}>{finalName}</T>
              <Pencil size={16} color={c.muted} />
            </Pressable>
          )}
        </View>

        <Card style={{ paddingVertical: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
            <IconTile icon={Zap} tone="g" />
            <T v="s" style={{ flex: 1 }}>
              <T v="s" w={700}>
                Solo:{' '}
              </T>
              {on.length ? on.join(' y ') : 'contactos conocidos'} {'< '}
              <T v="s" num>
                {formatCop(rules.autoPayMaxCop)}
              </T>
            </T>
          </View>
          <Hr />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
            <IconTile icon={Fingerprint} tone="a" />
            <T v="s" style={{ flex: 1 }}>
              <T v="s" w={700}>
                Pregunta:{' '}
              </T>
              nuevos o más
            </T>
          </View>
          <Hr />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
            <IconTile icon={ShieldX} tone="r" />
            <T v="s" style={{ flex: 1 }}>
              <T v="s" w={700}>
                Nunca:{' '}
              </T>
              impuestos · {'> '}
              <T v="s" num>
                {formatCop(rules.dailyMaxCop)}
              </T>
              /día
            </T>
          </View>
        </Card>

        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconTile icon={Bell} tone="v" />
          <View style={{ flex: 1 }}>
            <T v="s" w={700}>
              Avisarme para aprobar
            </T>
            <T v="s" color={c.muted}>
              Notificación con botones
            </T>
          </View>
          <Toggle label="Avisarme para aprobar" value={notify} onChange={(v) => void toggleNotify(v)} />
        </Card>

        {err ? (
          <Card kind="danger">
            <T v="s" w={600} color={c.r700} accessibilityLiveRegion="assertive">
              {err}
            </T>
          </Card>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
