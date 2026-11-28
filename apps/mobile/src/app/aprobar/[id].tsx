import { formatCop } from '@servipagos/guardian';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, Clock, Fingerprint, LockKeyhole, ReceiptText, RefreshCw, ShieldAlert, Users, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, errorText } from '../../api/client';
import type { Proposal, Receipt } from '../../api/types';
import { confirmIdentity } from '../../auth/biometric';
import { Keypad, PinDots } from '../../components/Keypad';
import { useNow } from '../../components/ProposalCard';
import { Badge, Button, Card, IconBtn, Row, T } from '../../components/ui';
import { useColumn } from '../../lib/layout';
import { delayNextNotification, dismissFor } from '../../lib/notify';
import { verifyPin } from '../../lib/pin';
import { expiresAt, mmss } from '../../lib/proposal';
import { c, shadow2 } from '../../theme';

type Phase = 'loading' | 'ask' | 'pin' | 'working' | 'done' | 'gone' | 'error';

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/inicio');
}

/** 8.19 Hoja compacta al tocar «Aprobar» en la notificación: huella, o «Usar mi clave» de respaldo. */
export default function AprobarPush() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const col = useColumn();
  const now = useNow();
  const [p, setP] = useState<Proposal | null>(null);
  const [agentName, setAgentName] = useState('');
  const [phase, setPhase] = useState<Phase>('loading');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [pin, setPin] = useState('');
  const [fails, setFails] = useState(0);
  const [receipt, setReceipt] = useState<Receipt | undefined>();
  const [requoting, setRequoting] = useState(false);
  const asked = useRef(false);

  const approve = useCallback(
    async (prop: Proposal) => {
      setPhase('working');
      setErr('');
      try {
        const r = await api.approve(prop.id);
        if (prop.needsOtp || r.otpSent) {
          // El código por SMS se escribe en la hoja completa del chat.
          router.replace(`/agente/${prop.agentId}`);
          return;
        }
        const x = await api.execute(prop.id, { approvalToken: r.approvalToken });
        dismissFor(prop.id);
        setP(x.proposal);
        setReceipt(x.receipt);
        setPhase(x.proposal.status === 'executed' ? 'done' : 'gone');
      } catch (e) {
        setErr(errorText(e));
        setPhase('ask');
      }
    },
    [],
  );

  const askFinger = useCallback(
    async (prop: Proposal) => {
      setErr('');
      const r = await confirmIdentity('Aprueba el pago');
      if (r === 'ok') return approve(prop);
      if (r === 'unavailable') {
        setNote('Este equipo no tiene huella: usa tu clave');
        setPhase('pin');
        return;
      }
      setErr('No se confirmó tu identidad. No moví nada.');
    },
    [approve],
  );

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [prop, agents] = await Promise.all([api.proposal(id), api.agents().catch(() => [])]);
        if (!alive) return;
        setP(prop);
        setAgentName(agents.find((a) => a.id === prop.agentId)?.name ?? 'Tu agente');
        if (prop.status === 'price_changed') {
          router.replace(`/precio/${prop.id}`);
          return;
        }
        if (prop.status !== 'awaiting_approval' || expiresAt(prop) <= Date.now()) {
          dismissFor(prop.id);
          setPhase(prop.status === 'executed' ? 'done' : 'gone');
          return;
        }
        setPhase('ask');
        if (!asked.current) {
          asked.current = true;
          void askFinger(prop);
        }
      } catch (e) {
        if (!alive) return;
        setErr(errorText(e));
        setPhase('error');
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, askFinger]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => phase === 'working');
    return () => sub.remove();
  }, [phase]);

  /** Propuesta vencida (p. ej. desde el recordatorio): se pide de nuevo y la API recotiza. */
  async function requote() {
    if (!p || p.action.kind !== 'pay') return;
    setRequoting(true);
    setErr('');
    try {
      const a = p.action;
      const miles = a.amountCop % 1000 === 0 ? `${a.amountCop / 1000} mil` : String(a.amountCop);
      delayNextNotification(-1);
      const r = await api.chat(p.agentId, { text: `Págale ${miles} a ${a.destination.name}` });
      dismissFor(p.id);
      const np = r.proposals.find((x) => x.status === 'awaiting_approval');
      if (np) router.replace(`/aprobar/${np.id}`);
      else {
        delayNextNotification(0);
        const last = r.messages.filter((m) => m.role === 'agent').pop();
        setErr(last?.text ?? 'Tu agente no dejó un pago nuevo por aprobar.');
      }
    } catch (e) {
      delayNextNotification(0);
      setErr(errorText(e));
    } finally {
      setRequoting(false);
    }
  }

  async function reject() {
    if (!p) return close();
    try {
      await api.reject(p.id);
    } catch {
      // Si falla, vence sola a los 10 min.
    }
    dismissFor(p.id);
    close();
  }

  async function digit(d: string) {
    if (!p || phase === 'working') return;
    setErr('');
    const next = (pin + d).slice(0, 6);
    setPin(next);
    if (next.length < 6) return;
    if (await verifyPin(next)) {
      setPin('');
      void approve(p);
      return;
    }
    const f = fails + 1;
    setFails(f);
    setPin('');
    if (f >= 3) {
      setErr('3 intentos fallidos. No moví nada.');
      setPhase('gone');
    } else setErr('Clave incorrecta. Escríbela otra vez.');
  }

  const left = p ? expiresAt(p) - now : 0;
  const pay = p?.action.kind === 'pay' ? p.action : null;
  const amount = p ? ('amountCop' in p.action ? p.action.amountCop : 0) : 0;
  const headline = p ? (pay ? `${formatCop(amount)} a ${pay.destination.name}` : p.title) : '';
  const fee = p?.quote?.feeCop ?? 0;

  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(11,31,23,.55)' }}>
      <Pressable accessibilityLabel="Cerrar" onPress={phase === 'working' ? undefined : close} style={{ flex: 1 }} />
      <View style={[{ backgroundColor: c.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 24, maxHeight: '94%', ...shadow2 }, col]}>
        <View style={{ width: 44, height: 5, borderRadius: 9, backgroundColor: '#C9D3CE', alignSelf: 'center', marginBottom: 6 }} />
        <ScrollView contentContainerStyle={{ gap: 14, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
          <Row style={{ alignSelf: 'stretch' }}>
            <View style={{ width: 44 }} />
            {p ? <Badge label={agentName || 'Tu agente'} kind="ask" /> : <View />}
            <IconBtn icon={X} label="Cerrar" onPress={close} />
          </Row>

          {phase === 'loading' ? (
            <View style={{ paddingVertical: 40, alignItems: 'center', gap: 10 }}>
              <ActivityIndicator color={c.g600} />
              <T v="s" color={c.muted}>
                Abriendo el pedido…
              </T>
            </View>
          ) : phase === 'error' ? (
            <View style={{ alignSelf: 'stretch', gap: 12 }}>
              <Card kind="danger">
                <T v="s" w={600} color={c.r700}>
                  {err || 'No pude abrir el pedido.'}
                </T>
              </Card>
              <Button kind="s" label="Cerrar" onPress={close} />
            </View>
          ) : p ? (
            <>
              <T v="l" num center>
                {headline}
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14 }}>
                {pay ? (
                  <Row gap={6}>
                    <Users size={16} color={pay.destination.known ? c.muted : c.a800} />
                    <T v="s" color={pay.destination.known ? c.muted : c.a800}>
                      {pay.destination.known ? 'Conocido' : 'Nuevo'}
                    </T>
                  </Row>
                ) : null}
                <Row gap={6}>
                  <ReceiptText size={16} color={c.muted} />
                  <T v="s" color={c.muted} num>
                    Costo {formatCop(fee)}
                  </T>
                </Row>
                <Row gap={6}>
                  <LockKeyhole size={16} color={c.g700} />
                  <T v="s" color={c.g700}>
                    Impuestos ok
                  </T>
                </Row>
              </View>

              {phase === 'done' ? (
                <View style={{ alignSelf: 'stretch', gap: 12, alignItems: 'center' }}>
                  <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.g600, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
                    <Check size={42} color="#fff" />
                  </View>
                  <Card kind="ok" style={{ alignSelf: 'stretch', flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }}>
                    <Check size={18} color={c.g700} />
                    <T v="s" w={700} color={c.g700} accessibilityLiveRegion="polite">
                      Aprobado · belo confirma el pago
                    </T>
                  </Card>
                  <Badge label="Simulado" kind="ai" style={{ alignSelf: 'center' }} />
                  {receipt?.id || p.receiptId ? (
                    <Button kind="s" label="Ver comprobante" style={{ alignSelf: 'stretch' }} onPress={() => router.replace(`/recibo/${receipt?.id ?? p.receiptId}`)} />
                  ) : null}
                  <Button label="Listo" style={{ alignSelf: 'stretch' }} onPress={close} />
                </View>
              ) : phase === 'gone' ? (
                <View style={{ alignSelf: 'stretch', gap: 12 }}>
                  <Card kind="flat" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <ShieldAlert size={18} color={c.muted} />
                    <T v="s" style={{ flex: 1 }}>
                      {err ||
                        (p.status === 'rejected'
                          ? 'Lo rechazaste. No se pagó nada.'
                          : p.status === 'blocked'
                            ? 'El guardián lo bloqueó. No se pagó nada.'
                            : 'Venció sin respuesta. No se pagó nada.')}
                    </T>
                  </Card>
                  {pay && p.status !== 'rejected' && p.status !== 'blocked' && !err ? (
                    <>
                      <T v="s" color={c.muted} center>
                        El precio se actualiza al aprobar: tu agente vuelve a cotizar y te pregunta otra vez.
                      </T>
                      <Button label="Volver a cotizar" icon={RefreshCw} loading={requoting} onPress={() => void requote()} />
                    </>
                  ) : null}
                  <Button kind="s" label="Cerrar" onPress={close} />
                </View>
              ) : phase === 'pin' ? (
                <View style={{ alignSelf: 'stretch', gap: 12 }}>
                  <T w={600} center>
                    Escribe tu clave
                  </T>
                  {note ? (
                    <T v="s" color={c.muted} center>
                      {note}
                    </T>
                  ) : null}
                  <PinDots n={pin.length} error={!!err} />
                  {err ? (
                    <T v="s" w={600} color={c.r700} center accessibilityLiveRegion="assertive">
                      {err}
                    </T>
                  ) : null}
                  <Keypad onDigit={(d) => void digit(d)} onDelete={() => setPin(pin.slice(0, -1))} />
                  <Pressable accessibilityRole="button" onPress={() => void askFinger(p)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <T v="s" w={600} color={c.g700}>
                      Usar mi huella
                    </T>
                  </Pressable>
                </View>
              ) : (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Aprobar con huella"
                    disabled={phase === 'working'}
                    onPress={() => void askFinger(p)}
                    style={({ pressed }) => ({ width: 84, height: 84, borderRadius: 42, marginTop: 6, backgroundColor: pressed ? c.g100 : c.g50, borderWidth: 2, borderColor: c.g300, alignItems: 'center', justifyContent: 'center' })}
                  >
                    {phase === 'working' ? <ActivityIndicator color={c.g700} /> : <Fingerprint size={42} color={c.g700} />}
                  </Pressable>
                  <T v="s">{phase === 'working' ? 'Aprobando…' : 'Toca el sensor para aprobar'}</T>
                  {err ? (
                    <T v="s" w={600} color={c.r700} center accessibilityLiveRegion="assertive">
                      {err}
                    </T>
                  ) : null}
                  <Pressable accessibilityRole="button" disabled={phase === 'working'} onPress={() => setPhase('pin')} style={{ minHeight: 44, justifyContent: 'center' }}>
                    <T v="s" color={c.muted} style={{ textDecorationLine: 'underline' }}>
                      Usar mi clave
                    </T>
                  </Pressable>
                </>
              )}

              {phase === 'ask' || phase === 'pin' || phase === 'working' ? (
                <>
                  <Row gap={6}>
                    <Clock size={14} color={left > 60_000 ? c.muted : c.r700} />
                    <T v="s" num color={left > 60_000 ? c.muted : c.r700}>
                      {left > 0 ? `Vence en ${mmss(left)} · si no respondes, no se paga` : 'Venció · no se pagó'}
                    </T>
                  </Row>
                  <Button kind="g" label="Rechazar" disabled={phase === 'working'} onPress={() => void reject()} style={{ minHeight: 44, alignSelf: 'stretch' }} />
                  <T v="s" color={c.faint} center style={{ fontSize: 12 }}>
                    Sin respuesta en 1 h → te lo recordamos · el precio se actualiza al aprobar
                  </T>
                </>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      </View>
    </View>
  );
}
