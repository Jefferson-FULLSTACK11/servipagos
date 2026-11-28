import { formatCop, type Verdict } from '@servipagos/guardian';
import { router } from 'expo-router';
import { ArrowDownLeft, ArrowLeftRight, History, Lock, Pause, Send, ShieldX, SlidersHorizontal, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { api } from '../../api/client';
import type { HistoryEvent } from '../../api/types';
import { Async, Card, Chip, EmptyView, Hr, ListItem, Screen, T, type Tone } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import { dayLabel, timeLabel } from '../../lib/validate';
import { c } from '../../theme';

const FILTERS: { v?: Verdict; label: string }[] = [
  { label: 'Todo' },
  { v: 'PERMITE', label: 'Hecho solo' },
  { v: 'PREGUNTA', label: 'Preguntó' },
  { v: 'BLOQUEA', label: 'Bloqueado' },
];

const KIND: Record<HistoryEvent['kind'], { icon: LucideIcon; tone: Tone }> = {
  income: { icon: ArrowDownLeft, tone: 'g' },
  tax: { icon: Lock, tone: 'g' },
  swap: { icon: ArrowLeftRight, tone: 'n' },
  pay: { icon: Send, tone: 'n' },
  blocked: { icon: ShieldX, tone: 'r' },
  rules: { icon: SlidersHorizontal, tone: 'v' },
  pause: { icon: Pause, tone: 'a' },
};

const VERDICT_TEXT: Record<Verdict, string> = { PERMITE: 'Hecho solo', PREGUNTA: 'Te preguntó', BLOQUEA: 'Bloqueado' };

function Amount({ e }: { e: HistoryEvent }) {
  if (e.amountCop === undefined) return null;
  const blocked = e.verdict === 'BLOQUEA' || e.kind === 'blocked';
  // Un PREGUNTA sin recibo todavía no movió plata: sin signo y en ámbar.
  const waiting = e.verdict === 'PREGUNTA' && !e.receiptId;
  const color = e.kind === 'income' ? c.g700 : blocked ? c.r700 : waiting ? c.a800 : c.text;
  const sign = e.kind === 'income' ? '+' : !waiting && (e.kind === 'pay' || e.kind === 'swap') ? '−' : '';
  return (
    <T w={700} num color={color} style={blocked ? { textDecorationLine: 'line-through' } : undefined}>
      {sign}
      {formatCop(e.amountCop)}
    </T>
  );
}

/** QA-12: filtros por veredicto, del más reciente al más antiguo; ingresos en verde y bloqueos en rojo, con texto. */
export default function Historial() {
  const [verdict, setVerdict] = useState<Verdict>();
  const r = useApi(async () => {
    const list = await api.history(verdict);
    return [...list].sort((a, b) => b.at.localeCompare(a.at));
  }, [verdict]);

  return (
    <Screen refresh={<RefreshControl refreshing={r.loading && !r.initial} onRefresh={r.reload} colors={[c.g600]} />}>
      <T v="l">Historial</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
        {FILTERS.map((f) => (
          <Chip key={f.label} label={f.label} on={verdict === f.v} onPress={() => setVerdict(f.v)} />
        ))}
      </ScrollView>
      <Async r={r} loadingLabel="Cargando historial…">
        {(events) => {
          if (!events.length) return <EmptyView icon={History} title="Nada por aquí" hint={verdict ? 'Prueba con otro filtro' : 'Cuando tu agente haga algo, lo verás aquí'} />;
          const groups: [string, HistoryEvent[]][] = [];
          for (const e of events) {
            const d = dayLabel(e.at);
            const g = groups[groups.length - 1];
            if (g && g[0] === d) g[1].push(e);
            else groups.push([d, [e]]);
          }
          return groups.map(([day, list]) => (
            <View key={day} style={{ gap: 8 }}>
              <T v="xs" color={c.muted}>
                {day}
              </T>
              <Card style={{ paddingVertical: 4 }}>
                {list.map((e, i) => {
                  const k = KIND[e.kind] ?? KIND.pay;
                  const blocked = e.verdict === 'BLOQUEA' || e.kind === 'blocked';
                  const status = e.verdict ? VERDICT_TEXT[e.verdict] : e.kind === 'income' ? 'Pago recibido' : '';
                  const sub = [status, e.detail && !blocked ? e.detail : null, timeLabel(e.at)].filter(Boolean).join(' · ');
                  const onPress = e.receiptId
                    ? () => router.push(`/recibo/${e.receiptId}`)
                    : blocked && e.proposalId
                      ? () => router.push({ pathname: '/bloqueado/[id]', params: { id: e.proposalId!, detail: e.detail ?? '' } })
                      : undefined;
                  return (
                    <View key={e.id}>
                      {i > 0 ? <Hr /> : null}
                      <ListItem
                        icon={k.icon}
                        tone={blocked ? 'r' : e.verdict === 'PREGUNTA' ? 'a' : k.tone}
                        title={e.title}
                        subtitle={sub}
                        subtitleColor={blocked ? c.r700 : undefined}
                        right={<Amount e={e} />}
                        onPress={onPress}
                        a11y={`${e.title}. ${sub}${e.amountCop !== undefined ? `. ${formatCop(e.amountCop)}` : ''}`}
                      />
                    </View>
                  );
                })}
              </Card>
            </View>
          ));
        }}
      </Async>
    </Screen>
  );
}
