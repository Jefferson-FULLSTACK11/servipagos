import { Clock, Fingerprint, ShieldCheck, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, errorText } from '../api/client';
import type { Proposal, Receipt, Rules } from '../api/types';
import { confirmIdentity } from '../auth/biometric';
import { costText, destinationText, expiresAt, formatPrice, lines, mmss, priceLimit, TEN_MIN } from '../lib/proposal';
import { useColumn } from '../lib/layout';
import { dismissFor } from '../lib/notify';
import { c, fonts, shadow2 } from '../theme';
import { useNow } from './ProposalCard';
import { Badge, Button, Card, IconBtn, Row, T } from './ui';

type Phase = 'review' | 'fallback' | 'otp' | 'working';

/** 8.3 Aprobar: monto, destino, costo, precio límite y vencimiento a 10 min (QA-08). */
export function ApproveSheet({
  proposal,
  rules,
  onClose,
  onResult,
}: {
  proposal: Proposal | null;
  rules?: Rules;
  onClose: () => void;
  onResult: (r: { proposal: Proposal; receipt?: Receipt }) => void;
}) {
  const insets = useSafeAreaInsets();
  const col = useColumn();
  const now = useNow();
  const [phase, setPhase] = useState<Phase>('review');
  const [err, setErr] = useState('');
  const [token, setToken] = useState('');
  const [otp, setOtp] = useState('');
  const [tokenExp, setTokenExp] = useState(0);
  const [openedAt, setOpenedAt] = useState(Date.now());

  useEffect(() => {
    setOpenedAt(Date.now());
    setPhase('review');
    setErr('');
    setOtp('');
    setToken('');
    setTokenExp(0);
  }, [proposal?.id]);

  if (!proposal) return null;
  const p = proposal;
  const deadline = tokenExp || (p.status === 'price_changed' ? openedAt + TEN_MIN : expiresAt(p));
  const left = deadline - now;
  const limit = priceLimit(p, rules);

  async function execute(approvalToken: string, code?: string) {
    setPhase('working');
    try {
      const r = await api.execute(p.id, { approvalToken, otp: code });
      dismissFor(p.id);
      onResult(r);
    } catch (e) {
      setErr(errorText(e));
      setPhase(code !== undefined ? 'otp' : 'review');
    }
  }

  async function approveNow() {
    setPhase('working');
    setErr('');
    try {
      const r = await api.approve(p.id);
      setToken(r.approvalToken);
      setTokenExp(new Date(r.expiresAt).getTime());
      if (p.needsOtp || r.otpSent) {
        setPhase('otp');
        return;
      }
      await execute(r.approvalToken);
    } catch (e) {
      setErr(errorText(e));
      setPhase('review');
    }
  }

  async function start() {
    setErr('');
    const res = await confirmIdentity('Aprueba este movimiento');
    if (res === 'ok') return approveNow();
    if (res === 'unavailable') return setPhase('fallback');
    setErr('No se confirmó tu identidad. No moví nada.');
  }

  async function reject() {
    try {
      await api.reject(p.id);
    } catch {
      // Si falla, la propuesta igual vence sola.
    }
    dismissFor(p.id);
    onClose();
  }

  const working = phase === 'working';

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* El velo va en el contenedor: en tablet cubre también los lados de la hoja centrada. */}
      <View style={{ flex: 1, backgroundColor: 'rgba(11,31,23,.5)' }}>
        <Pressable accessibilityLabel="Cerrar" onPress={working ? undefined : onClose} style={{ flex: 1 }} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ maxHeight: '94%' }}>
          <View style={[{ backgroundColor: c.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 20, flexShrink: 1, ...shadow2 }, col]}>
            <View style={{ width: 44, height: 5, borderRadius: 9, backgroundColor: '#C9D3CE', alignSelf: 'center', marginBottom: 8 }} />
            <ScrollView contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled">
              <Row>
                <Badge label="Necesita tu aprobación" kind="ask" />
                <IconBtn icon={X} label="Cerrar" onPress={onClose} />
              </Row>
              <T v="l">{p.title}</T>

              <View style={{ gap: 10 }}>
                {lines(p).map((l, i) => (
                  <Row key={i}>
                    <T style={{ flex: 1 }}>{l.label}</T>
                    <T w={700} num color={l.kind === 'in' ? c.g700 : c.text}>
                      {l.value}
                    </T>
                  </Row>
                ))}
                {destinationText(p) ? (
                  <Row>
                    <T v="s" color={c.muted}>
                      Destino
                    </T>
                    <T v="s" w={600} color={p.action.kind === 'pay' && !p.action.destination.known ? c.a800 : c.g700}>
                      {destinationText(p)}
                    </T>
                  </Row>
                ) : null}
              </View>

              <Card kind="flat" style={{ gap: 6, backgroundColor: c.bg, borderWidth: 0 }}>
                <Row>
                  <T>Te cuesta</T>
                  <T w={700} num>
                    {costText(p)}
                  </T>
                </Row>
                {limit ? (
                  <Row>
                    <T>Precio límite</T>
                    <T w={700} num>
                      {formatPrice(limit)}
                    </T>
                  </Row>
                ) : null}
                <Row>
                  <T>Impuestos</T>
                  <T w={600} color={c.g700}>
                    Intactos
                  </T>
                </Row>
                <Row>
                  <Row gap={4}>
                    <Clock size={14} color={c.muted} />
                    <T>Vence</T>
                  </Row>
                  <T w={700} num color={left > 0 ? c.text : c.r700}>
                    {left > 0 ? `en ${mmss(left)}` : 'venció'}
                  </T>
                </Row>
              </Card>

              <Card kind="warn" style={{ gap: 4 }}>
                <T v="s">
                  <T v="s" w={700}>
                    ¿Por qué te pregunto?{' '}
                  </T>
                  {p.decision.reasons.map((r) => r.text).join(' ')}
                </T>
                <T v="s" color={c.muted}>
                  {limit ? `Si el precio baja de ${formatPrice(limit)}, no ejecuto. ` : ''}Sirve una sola vez.
                </T>
              </Card>

              {err ? (
                <Card kind="danger">
                  <T v="s" w={600} color={c.r700} accessibilityLiveRegion="assertive">
                    {err}
                  </T>
                </Card>
              ) : null}

              {phase === 'otp' ? (
                <View style={{ gap: 10 }}>
                  <T w={600}>Escribe el código que te enviamos</T>
                  <TextInput
                    maxFontSizeMultiplier={1.3}
                    value={otp}
                    onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
                    keyboardType="number-pad"
                    maxLength={6}
                    autoFocus
                    accessibilityLabel="Código de 6 dígitos"
                    style={{ minHeight: 56, borderRadius: 14, borderWidth: 1.5, borderColor: c.g600, paddingHorizontal: 16, fontSize: 24, letterSpacing: 8, fontFamily: fonts.display[700], textAlign: 'center', color: c.text }}
                  />
                  <Button label="Confirmar código" disabled={otp.length !== 6} onPress={() => void execute(token, otp)} />
                </View>
              ) : phase === 'fallback' ? (
                <View style={{ gap: 8 }}>
                  <T v="s" color={c.muted} center>
                    Este equipo no tiene huella ni bloqueo de pantalla.
                  </T>
                  <Button label="Confirmar aprobación" icon={ShieldCheck} onPress={() => void approveNow()} />
                </View>
              ) : (
                <Button label={working ? 'Aprobando…' : 'Aprobar con huella'} icon={Fingerprint} loading={working} onPress={() => void start()} />
              )}
              <Button kind="g" label="No, gracias" disabled={working} onPress={() => void reject()} style={{ minHeight: 44 }} />
              <T v="s" color={c.faint} center style={{ fontSize: 12 }}>
                Sin respuesta en 1 h → te lo recordamos · el precio se actualiza al aprobar
              </T>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
