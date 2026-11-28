import { formatCop } from '@servipagos/guardian';
import { router } from 'expo-router';
import { CalendarClock, Fingerprint, Zap } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { errorText } from '../api/errors';
import type { Proposal, Rules } from '../api/types';
import { simulatePaymentRequest } from '../lib/demoFlows';
import { DEMO_SCHEDULED, dayChip, ruleFor, type ScheduledPay } from '../lib/scheduled';
import { c, shadow1 } from '../theme';
import { Sheet } from './Sheet';
import { Badge, Button, Card, Hr, Row, T } from './ui';

interface Item {
  key: string;
  inDays: number;
  title: string;
  to: string;
  amountCop: number;
  solo: boolean;
  proposal?: Proposal;
  scheduled?: ScheduledPay;
}

function VerdictChip({ solo }: { solo: boolean }) {
  const Icon = solo ? Zap : Fingerprint;
  const fg = solo ? c.g700 : c.a800;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: solo ? c.g100 : c.a100 }}>
      <Icon size={12} color={fg} />
      <T w={600} color={fg} style={{ fontSize: 12, lineHeight: 16 }}>
        {solo ? 'Solo' : 'Te pregunta'}
      </T>
    </View>
  );
}

/** Franja horizontal de próximos pagos (Inicio y Pagos): hoy sale de la propuesta real; el resto es demo. */
export function PaymentsStrip({ pending, rules, onChanged }: { pending: Proposal[]; rules?: Rules; onChanged?: () => void }) {
  const [sheet, setSheet] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const todayP = pending.find((p) => p.action.kind === 'pay' && (p.status === 'awaiting_approval' || p.status === 'price_changed'));
  const todayPay = todayP?.action.kind === 'pay' ? todayP.action : null;
  const items: Item[] = [
    todayP && todayPay
      ? { key: todayP.id, inDays: 0, title: todayPay.destination.name, to: todayPay.destination.known ? 'Contacto conocido' : 'Contacto nuevo', amountCop: todayPay.amountCop, solo: false, proposal: todayP }
      : { key: 'demo-laura', inDays: 0, title: 'Laura', to: 'Contacto nuevo', amountCop: 250_000, solo: false },
    ...DEMO_SCHEDULED.map((s) => ({ key: s.id, inDays: s.inDays, title: s.title, to: s.to, amountCop: s.amountCop, solo: ruleFor(s, rules).solo, scheduled: s })),
  ];

  async function tap(it: Item) {
    setMsg('');
    if (it.proposal) return router.push(it.proposal.status === 'price_changed' ? `/precio/${it.proposal.id}` : `/aprobar/${it.proposal.id}`);
    if (it.scheduled) return setSheet(it);
    setBusy(true);
    try {
      await simulatePaymentRequest(10);
      setMsg('Tu agente le pidió el pago a Laura: el aviso llega en 10 s.');
      onChanged?.();
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const rule = sheet?.scheduled ? ruleFor(sheet.scheduled, rules) : null;

  return (
    <View style={{ gap: 8 }}>
      <Row gap={6} style={{ justifyContent: 'flex-start' }}>
        <CalendarClock size={16} color={c.muted} />
        <T v="xs" color={c.muted}>
          Próximos pagos
        </T>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4, paddingRight: 4 }} style={{ marginHorizontal: -2 }}>
        {items.map((it) => {
          const d = dayChip(it.inDays);
          const today = it.inDays === 0;
          return (
            <Pressable
              key={it.key}
              accessibilityRole="button"
              accessibilityLabel={`${d.top} ${d.date}: ${it.title} ${formatCop(it.amountCop)}, ${it.solo ? 'lo paga solo' : 'te pregunta'}`}
              onPress={() => void tap(it)}
              style={({ pressed }) => [
                { width: 150, gap: 6, padding: 12, borderRadius: 18, backgroundColor: today ? c.a50 : c.white, borderWidth: 1, borderColor: today ? c.a100 : c.line, opacity: pressed ? 0.75 : 1 },
                shadow1,
              ]}
            >
              <Row gap={6}>
                <T w={700} color={today ? c.a800 : c.text} style={{ fontSize: 13 }}>
                  {d.top}
                </T>
                <T v="s" num color={c.muted} style={{ fontSize: 12 }}>
                  {d.date}
                </T>
              </Row>
              <View>
                <T w={700} numberOfLines={1}>
                  {it.title}
                </T>
                <T v="s" color={c.muted} numberOfLines={1} style={{ fontSize: 12 }}>
                  {it.to}
                </T>
              </View>
              <T w={700} num>
                {formatCop(it.amountCop)}
              </T>
              {today && busy ? <ActivityIndicator size="small" color={c.a800} style={{ alignSelf: 'flex-start' }} /> : <VerdictChip solo={it.solo} />}
            </Pressable>
          );
        })}
      </ScrollView>
      {msg ? (
        <T v="s" color={c.muted} accessibilityLiveRegion="polite">
          {msg}
        </T>
      ) : null}

      <Sheet visible={!!sheet} title={sheet ? sheet.title : ''} onClose={() => setSheet(null)}>
        {sheet && rule ? (
          <>
            <Card kind="flat" style={{ gap: 8, backgroundColor: c.bg, borderWidth: 0 }}>
              <Row>
                <T>Fecha</T>
                <T w={700}>
                  {dayChip(sheet.inDays).top} · {dayChip(sheet.inDays).date}
                </T>
              </Row>
              <Hr />
              <Row>
                <T>A</T>
                <T w={700}>{sheet.to}</T>
              </Row>
              <Hr />
              <Row>
                <T>Monto</T>
                <T w={700} num>
                  {formatCop(sheet.amountCop)}
                </T>
              </Row>
            </Card>
            <Card kind={rule.solo ? 'ok' : 'warn'} style={{ gap: 6 }}>
              <VerdictChip solo={rule.solo} />
              <T v="s">
                <T v="s" w={700}>
                  Regla que aplicará:{' '}
                </T>
                {rule.text}
              </T>
            </Card>
            <Row gap={6} style={{ justifyContent: 'flex-start' }}>
              <Badge label="Pago programado de demo" kind="muted" />
            </Row>
            <Button label="Entendido" onPress={() => setSheet(null)} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
