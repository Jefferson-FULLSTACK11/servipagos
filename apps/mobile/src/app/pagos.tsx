import { formatCop } from '@servipagos/guardian';
import { router } from 'expo-router';
import { CalendarClock, Check, Send } from 'lucide-react-native';
import { View } from 'react-native';
import { api } from '../api/client';
import { PaymentsStrip } from '../components/PaymentsStrip';
import { DEMO_SCHEDULED, dayChip, ruleFor } from '../lib/scheduled';
import { Async, BackBtn, Badge, Card, EmptyView, Hr, ListItem, Screen, T, TopBar } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { isOpen } from '../lib/proposal';
import { whenLabel } from '../lib/validate';
import { c } from '../theme';

/** 8.9 Pagos, solo lectura: los que esperan tu OK y los ya hechos. */
export default function Pagos() {
  const r = useApi(async () => {
    const [proposals, history, state] = await Promise.all([api.proposals(), api.history(), api.state()]);
    return {
      rules: state.rules,
      pending: proposals.filter((p) => isOpen(p) && p.action.kind === 'pay'),
      done: history.filter((h) => h.kind === 'pay' && !!h.receiptId).sort((a, b) => b.at.localeCompare(a.at)),
    };
  });
  return (
    <Screen>
      <TopBar left={<BackBtn />} title="Pagos" />
      <Async r={r} loadingLabel="Cargando pagos…">
        {({ pending, done, rules }) => {
          return (
            <>
              <PaymentsStrip pending={pending} rules={rules} onChanged={() => void r.reload()} />
              <T v="xs" color={c.muted}>
                Pagos programados
              </T>
              <Card style={{ paddingVertical: 4 }}>
                {DEMO_SCHEDULED.map((sp, i) => {
                  const rule = ruleFor(sp, rules);
                  const d = dayChip(sp.inDays);
                  return (
                    <View key={sp.id}>
                      {i > 0 ? <Hr /> : null}
                      <ListItem
                        icon={CalendarClock}
                        tone={rule.solo ? 'g' : 'a'}
                        title={`${sp.title} · ${sp.to}`}
                        subtitle={`${d.top} ${d.date} · ${rule.solo ? 'lo paga solo' : 'te pregunta'}`}
                        right={
                          <T w={700} num>
                            {formatCop(sp.amountCop)}
                          </T>
                        }
                      />
                    </View>
                  );
                })}
              </Card>
              {!pending.length && !done.length ? <EmptyView icon={Send} title="Sin pagos todavía" hint="Pídele a un agente: «Págale 150 mil a Juan»" /> : null}
              {pending.length ? (
                <View style={{ gap: 8 }}>
                  <T v="xs" color={c.a800}>
                    ● Esperan tu OK
                  </T>
                  <Card style={{ paddingVertical: 4 }}>
                    {pending.map((p, i) => (
                      <View key={p.id}>
                        {i > 0 ? <Hr /> : null}
                        <ListItem
                          icon={CalendarClock}
                          tone="a"
                          title={p.action.kind === 'pay' ? p.action.destination.name : p.title}
                          subtitle={whenLabel(p.createdAt)}
                          onPress={() => router.push(`/agente/${p.agentId}`)}
                          right={
                            <View style={{ alignItems: 'flex-end', gap: 2 }}>
                              <T w={700} num>
                                {p.action.kind === 'pay' ? formatCop(p.action.amountCop) : ''}
                              </T>
                              <Badge label="Tu OK" kind="ask" />
                            </View>
                          }
                        />
                      </View>
                    ))}
                  </Card>
                </View>
              ) : null}
              {done.length ? (
                <View style={{ gap: 8 }}>
                  <T v="xs" color={c.g700}>
                    ● Hechos
                  </T>
                  <Card style={{ paddingVertical: 4 }}>
                    {done.map((h, i) => (
                      <View key={h.id}>
                        {i > 0 ? <Hr /> : null}
                        <ListItem
                          icon={Check}
                          tone="g"
                          title={h.title}
                          subtitle={`${whenLabel(h.at)}${h.verdict === 'PREGUNTA' ? ' · lo aprobaste' : ' · lo hizo solo'}`}
                          onPress={h.receiptId ? () => router.push(`/recibo/${h.receiptId}`) : undefined}
                          right={
                            <T w={700} num>
                              −{formatCop(h.amountCop ?? 0)}
                            </T>
                          }
                        />
                      </View>
                    ))}
                  </Card>
                </View>
              ) : null}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
