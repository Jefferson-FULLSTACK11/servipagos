import { PROFILES, evaluate, formatCop, formatPct, formatUsdc, validateRules, type Action, type Rules } from '@servipagos/guardian';
import { Fingerprint, Pencil, ShieldCheck, ShieldX } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, TextInput, View } from 'react-native';
import { api, errorText } from '../api/client';
import type { State } from '../api/types';
import { confirmIdentity } from '../auth/biometric';
import { Async, BackBtn, Badge, Button, Card, Chip, Hr, Row, Screen, T, TopBar, verdictBadge } from './ui';
import { useApi } from '../hooks/useApi';
import { useColumn } from '../lib/layout';
import { c, fonts } from '../theme';

type Key = 'taxPct' | 'autoSwapMaxCop' | 'autoPayMaxCop' | 'maxPriceWorsenPct' | 'dailyMaxCop' | 'maxSwapCostPct';
const COP_KEYS: Key[] = ['autoSwapMaxCop', 'autoPayMaxCop', 'dailyMaxCop'];
const LABEL: Record<Key, string> = {
  taxPct: 'Apartar para impuestos',
  autoSwapMaxCop: 'Cambiar solo lo que falta, hasta',
  autoPayMaxCop: 'Pagos conocidos menores a',
  maxPriceWorsenPct: 'Si el precio empeora más de',
  dailyMaxCop: 'Pagar más al día de',
  maxSwapCostPct: 'Cambiar con costo mayor a',
};
const PROFILE_NAMES = { prudente: 'Prudente', equilibrado: 'Equilibrado', agil: 'Ágil' } as const;

const fmt = (k: Key, v: number) => (COP_KEYS.includes(k) ? formatCop(v) : formatPct(v));

function same(a: Rules, b: Rules) {
  return (Object.keys(LABEL) as Key[]).every((k) => a[k] === b[k]);
}

function examples(state: State): { label: string; action: Action }[] {
  const price = state.refPrice;
  const usd = 300;
  const gross = Math.round(usd * price);
  const fee = Math.round(gross * 0.002);
  return [
    { label: 'Pagar $150.000 a Juan', action: { kind: 'pay', amountCop: 150_000, destination: { id: 'juan.belo', name: 'Juan Sebastián', known: true } } },
    { label: 'Pagar $250.000 a Laura (nueva)', action: { kind: 'pay', amountCop: 250_000, destination: { id: 'laura.nuevo', name: 'Laura', known: false } } },
    { label: `Cambiar ${formatUsdc(usd)}`, action: { kind: 'swap', amountCop: gross - fee, refPrice: price, quotedPrice: price, feeCop: fee } },
    { label: 'Pagar desde impuestos', action: { kind: 'pay', amountCop: 100_000, destination: { id: 'mama.belo', name: 'Mamá', known: true }, fromEnvelope: 'impuestos' } },
  ];
}

function Value({ k, v, onEdit, tone }: { k: Key; v: number; onEdit: (k: Key) => void; tone?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${LABEL[k]} ${fmt(k, v)}. Editar`}
      onPress={() => onEdit(k)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, opacity: pressed ? 0.6 : 1 })}
    >
      <T style={{ flex: 1 }}>{LABEL[k]}</T>
      <T w={700} num color={tone}>
        {fmt(k, v)}
      </T>
      <Pencil size={16} color={c.muted} />
    </Pressable>
  );
}

/** 8.10 Reglas (QA-05/14): perfiles, edición con huella y PUT /rules; veredicto previo con el guardián. La usan la pestaña «Reglas» y la ruta /reglas. */
export function ReglasScreen({ tab }: { tab?: boolean }) {
  const r = useApi(async () => {
    const [state, profiles] = await Promise.all([api.state(), api.profiles().catch(() => PROFILES)]);
    return { state, profiles };
  });
  const col = useColumn();
  const [draft, setDraft] = useState<Rules>();
  const [editing, setEditing] = useState<Key>();
  const [input, setInput] = useState('');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [saving, setSaving] = useState(false);
  const [needConfirm, setNeedConfirm] = useState(false);

  // Al volver a la pestaña se recargan las reglas: si no había cambios sin guardar, el borrador las sigue.
  const base = useRef<Rules>(undefined);
  useEffect(() => {
    if (!r.data) return;
    const fresh = r.data.state.rules;
    setDraft((d) => (!d || (base.current && same(d, base.current)) ? fresh : d));
    base.current = fresh;
  }, [r.data]);

  async function save(skipAuth = false) {
    if (!draft) return;
    setErr('');
    setOk('');
    try {
      validateRules(draft);
    } catch (e) {
      setErr((e as Error).message);
      return;
    }
    if (!skipAuth) {
      const a = await confirmIdentity('Confirma el cambio de tus reglas');
      if (a === 'cancel') {
        setErr('No se confirmó tu identidad. No cambié nada.');
        return;
      }
      if (a === 'unavailable') {
        setNeedConfirm(true);
        return;
      }
    }
    setNeedConfirm(false);
    setSaving(true);
    try {
      const saved = await api.putRules(draft);
      setDraft(saved);
      r.setData((d) => (d ? { ...d, state: { ...d.state, rules: saved } } : d!));
      setOk('Guardado. El guardián ya usa estas reglas.');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  function startEdit(k: Key) {
    if (!draft) return;
    setEditing(k);
    setInput(String(draft[k]).replace('.', ','));
  }

  function applyEdit() {
    if (!draft || !editing) return;
    const n = COP_KEYS.includes(editing) ? Number(input.replace(/\D/g, '')) : Number(input.replace(',', '.'));
    if (!Number.isFinite(n)) return;
    setDraft({ ...draft, [editing]: n, profile: 'personal' });
    setEditing(undefined);
    setOk('');
  }

  return (
    <Screen>
      <TopBar left={tab ? undefined : <BackBtn />} title="Mis reglas" />
      <Async r={r} loadingLabel="Cargando reglas…">
        {({ state, profiles }) => {
          if (!draft) return null;
          const dirty = !same(draft, state.rules);
          return (
            <>
              <Row gap={8} style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
                {(Object.keys(PROFILE_NAMES) as (keyof typeof PROFILE_NAMES)[]).map((p) => (
                  <Chip
                    key={p}
                    label={PROFILE_NAMES[p]}
                    on={draft.profile === p}
                    onPress={() => {
                      setDraft({ ...profiles[p] });
                      setErr('');
                      setOk('');
                    }}
                  />
                ))}
                {draft.profile === 'personal' ? <Chip label="Personal" on /> : null}
              </Row>
              <Row gap={8} style={{ justifyContent: 'flex-start' }}>
                <ShieldCheck size={18} color={c.g700} />
                <T v="s" style={{ flex: 1 }}>
                  Solo tú las cambias, con tu huella. El agente nunca.
                </T>
              </Row>

              <T v="xs" color={c.g700}>
                ● Hace solo
              </T>
              <Card style={{ paddingVertical: 2 }}>
                <Value k="taxPct" v={draft.taxPct} onEdit={startEdit} />
                <Hr />
                <Value k="autoSwapMaxCop" v={draft.autoSwapMaxCop} onEdit={startEdit} />
                <Hr />
                <Value k="autoPayMaxCop" v={draft.autoPayMaxCop} onEdit={startEdit} />
              </Card>

              <T v="xs" color={c.a800}>
                ● Te pregunta
              </T>
              <Card style={{ paddingVertical: 2 }}>
                <Row style={{ minHeight: 52 }}>
                  <T style={{ flex: 1 }}>Cuentas nuevas</T>
                  <Badge label="Siempre" kind="ask" />
                </Row>
                <Hr />
                <Value k="maxPriceWorsenPct" v={draft.maxPriceWorsenPct} onEdit={startEdit} />
              </Card>

              <T v="xs" color={c.r700}>
                ● Nunca hace
              </T>
              <Card kind="danger" style={{ paddingVertical: 2 }}>
                <Value k="dailyMaxCop" v={draft.dailyMaxCop} onEdit={startEdit} tone={c.r700} />
                <Hr />
                <Value k="maxSwapCostPct" v={draft.maxSwapCostPct} onEdit={startEdit} tone={c.r700} />
                <Hr />
                <Row style={{ minHeight: 52 }} gap={10}>
                  <ShieldX size={18} color={c.r700} />
                  <T style={{ flex: 1 }}>Usar el cofre de impuestos</T>
                </Row>
              </Card>

              <T v="xs" color={c.v700}>
                ● Así decidiría hoy
              </T>
              <Card kind="ai" style={{ gap: 8 }}>
                {examples(state).map((ex) => {
                  const d = evaluate(ex.action, { rules: draft, spentTodayCop: state.spentTodayCop, paused: state.paused });
                  const b = verdictBadge[d.verdict];
                  return (
                    <Row key={ex.label}>
                      <T v="s" style={{ flex: 1 }}>
                        {ex.label}
                      </T>
                      <Badge label={b.label} kind={b.kind} />
                    </Row>
                  );
                })}
              </Card>

              {err ? (
                <Card kind="danger">
                  <T v="s" w={600} color={c.r700} accessibilityLiveRegion="assertive">
                    {err}
                  </T>
                </Card>
              ) : null}
              {ok ? (
                <Card kind="ok">
                  <T v="s" w={600} color={c.g700} accessibilityLiveRegion="polite">
                    {ok}
                  </T>
                </Card>
              ) : null}
              {dirty ? (
                needConfirm ? (
                  <Button label="Confirmar cambio (equipo sin huella)" icon={ShieldCheck} loading={saving} onPress={() => void save(true)} />
                ) : (
                  <Button label="Guardar con huella" icon={Fingerprint} loading={saving} onPress={() => void save()} />
                )
              ) : null}
              {dirty ? <Button kind="g" label="Descartar cambios" onPress={() => { setDraft(state.rules); setErr(''); setNeedConfirm(false); }} /> : null}
            </>
          );
        }}
      </Async>

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(undefined)}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(11,31,23,.5)', justifyContent: 'center', padding: 24 }}>
          {editing ? (
            <Card style={[{ gap: 12 }, col]}>
              <T w={700}>{LABEL[editing]}</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, borderRadius: 14, borderWidth: 1.5, borderColor: c.g600, paddingHorizontal: 16 }}>
                {COP_KEYS.includes(editing) ? <T v="m">$</T> : null}
                <TextInput
                  maxFontSizeMultiplier={1.3}
                  value={COP_KEYS.includes(editing) ? (input.replace(/\D/g, '') ? Number(input.replace(/\D/g, '')).toLocaleString('es-CO').replace(/,/g, '.') : '') : input}
                  onChangeText={(t) => setInput(COP_KEYS.includes(editing) ? t.replace(/\D/g, '') : t.replace(/[^\d,.]/g, ''))}
                  keyboardType={COP_KEYS.includes(editing) ? 'number-pad' : 'decimal-pad'}
                  autoFocus
                  accessibilityLabel={LABEL[editing]}
                  style={{ flex: 1, fontSize: 24, fontFamily: fonts.display[700], color: c.text, fontVariant: ['tabular-nums'] }}
                  onSubmitEditing={applyEdit}
                />
                {!COP_KEYS.includes(editing) ? <T v="m">%</T> : null}
              </View>
              <Row gap={8}>
                <Button kind="s" sm label="Cancelar" style={{ flex: 1 }} onPress={() => setEditing(undefined)} />
                <Button sm label="Listo" style={{ flex: 1 }} onPress={applyEdit} />
              </Row>
            </Card>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

