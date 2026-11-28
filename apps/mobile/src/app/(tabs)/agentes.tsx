import { router, useLocalSearchParams } from 'expo-router';
import { Bot, ChevronLeft, ListFilter, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { api } from '../../api/client';
import type { Proposal } from '../../api/types';
import { Async, Button, Chip, EmptyView, IconBtn, Row, Screen, T } from '../../components/ui';
import { AgentAvatar, GradientPill } from '../../components/visual';
import { useApi } from '../../hooks/useApi';
import { expiresAt, isOpen } from '../../lib/proposal';
import { lastReads } from '../../lib/reads';
import { whenLabel } from '../../lib/validate';
import { c, fonts } from '../../theme';

type Filter = 'all' | 'unread' | 'pending';
const HOUR = 3_600_000;

function Counter({ n, label, bg, bd, fg }: { n: number; label: string; bg: string; bd: string; fg: string }) {
  return (
    <View accessible accessibilityLabel={`${n} ${label}`} style={{ flex: 1, gap: 2, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: bg, borderWidth: 1, borderColor: bd }}>
      <T num color={fg} style={{ fontFamily: fonts.display[700], fontSize: 22, lineHeight: 26 }}>
        {n}
      </T>
      <T v="s" color={fg === c.text ? c.muted : fg} style={{ fontSize: 12 }}>
        {label}
      </T>
    </View>
  );
}

/** Pendiente urgente: espera hace más de 1 h o le quedan menos de 5 min. */
function urgentLabel(p: Proposal, now: number): string | null {
  const age = now - new Date(p.createdAt).getTime();
  if (age >= HOUR) return `Urgente · ${Math.floor(age / HOUR)} h`;
  const left = expiresAt(p) - now;
  if (left > 0 && left < 5 * 60_000) return `Urgente · ${Math.max(1, Math.ceil(left / 60_000))} min`;
  return null;
}

/** 8.13 Agentes, estilo lista de chats: contadores, filtros, no leídos y aprobaciones urgentes. */
export default function Agentes() {
  const params = useLocalSearchParams<{ f?: string }>();
  const [filter, setFilter] = useState<Filter>(params.f === 'pending' ? 'pending' : 'all');
  useEffect(() => {
    if (params.f === 'pending') setFilter('pending');
  }, [params.f]);

  const r = useApi(async () => {
    const [agents, proposals, reads] = await Promise.all([api.agents(), api.proposals(), lastReads()]);
    const open = proposals.filter(isOpen);
    const msgs = await Promise.all(agents.map((a) => api.messages(a.id).catch(() => [])));
    const unread = new Map<string, number>();
    agents.forEach((a, i) => {
      const since = reads[a.id] ?? '';
      const n = msgs[i]!.filter((m) => m.role === 'agent' && m.createdAt > since).length;
      if (n) unread.set(a.id, n);
    });
    agents.sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''));
    return { agents, open, unread };
  });

  return (
    <Screen
      refresh={<RefreshControl refreshing={r.loading && !r.initial} onRefresh={r.reload} colors={[c.g600]} />}
      footer={
        <View style={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 14 }}>
          <GradientPill label="Crear agente" icon={Plus} onPress={() => router.push('/agente/nuevo')} style={{ alignSelf: 'stretch' }} />
        </View>
      }
    >
      <Row>
        <IconBtn icon={ChevronLeft} label="Volver" onPress={() => router.navigate('/inicio')} />
        <T v="m">Agentes</T>
        <IconBtn icon={ListFilter} label="Filtrar" onPress={() => setFilter(filter === 'all' ? 'unread' : filter === 'unread' ? 'pending' : 'all')} />
      </Row>
      <Async r={r} loadingLabel="Cargando agentes…">
        {({ agents, open, unread }) => {
          const now = Date.now();
          const pendingOf = (id: string) => open.filter((p) => p.agentId === id);
          const unreadTotal = [...unread.values()].reduce((a, b) => a + b, 0);
          const list = agents.filter((a) => (filter === 'unread' ? unread.has(a.id) : filter === 'pending' ? pendingOf(a.id).length > 0 : true));
          return (
            <>
              <Row gap={8}>
                <Counter n={agents.length} label={agents.length === 1 ? 'agente' : 'agentes'} bg={c.white} bd={c.line} fg={c.text} />
                <Counter n={open.length} label="por aprobar" bg={c.a50} bd={c.a100} fg={c.a800} />
                <Counter n={unreadTotal} label="sin leer" bg={c.g50} bd={c.g100} fg={c.g700} />
              </Row>
              <Row gap={8} style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
                <Chip small label="Todos" on={filter === 'all'} onPress={() => setFilter('all')} />
                <Chip small label={`No leídos · ${unreadTotal}`} on={filter === 'unread'} onPress={() => setFilter('unread')} />
                <Chip small label={`Por aprobar · ${open.length}`} on={filter === 'pending'} onPress={() => setFilter('pending')} />
              </Row>
              {list.length === 0 ? (
                <EmptyView
                  icon={Bot}
                  title={filter === 'pending' ? 'Nada por aprobar' : filter === 'unread' ? 'Todo leído' : 'Aún no tienes ningún agente'}
                  hint={filter === 'all' ? 'Uno para cada meta: cobros, pagos, equipo, ahorro' : undefined}
                  action={filter === 'all' ? <Button label="Crear agente" icon={Plus} onPress={() => router.push('/agente/nuevo')} /> : undefined}
                />
              ) : (
                <View>
                  {list.map((a) => {
                    const pend = pendingOf(a.id);
                    const p = pend[0];
                    const n = unread.get(a.id) ?? 0;
                    const urgent = p ? urgentLabel(p, now) : null;
                    const when = p ? p.createdAt : a.lastMessageAt;
                    return (
                      <Pressable
                        key={a.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${a.name}${n ? `, ${n} sin leer` : ''}${p ? ', espera tu OK' : ''}`}
                        onPress={() => router.push(`/agente/${a.id}`)}
                        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, opacity: pressed ? 0.6 : 1 }]}
                      >
                        <AgentAvatar agent={a} size={52} />
                        <View style={{ flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center', gap: 3, borderBottomWidth: 1, borderBottomColor: c.line }}>
                          <Row gap={8}>
                            <T w={700} numberOfLines={1} style={{ flex: 1 }}>
                              {a.name}
                            </T>
                            <T v="s" num color={p ? c.a800 : n ? c.g600 : c.faint} style={{ fontSize: 12 }}>
                              {whenLabel(when)}
                            </T>
                          </Row>
                          <Row gap={8}>
                            <T v="s" w={p ? 700 : 400} color={p ? c.a800 : c.muted} numberOfLines={1} style={{ flex: 1 }}>
                              {p ? `¿${p.title}?` : a.lastMessage ?? 'Escríbele o toca una frase'}
                            </T>
                            {urgent ? (
                              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: c.r100 }}>
                                <T w={600} color={c.r700} style={{ fontSize: 12, lineHeight: 16 }}>
                                  {urgent}
                                </T>
                              </View>
                            ) : p ? (
                              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: c.a100 }}>
                                <T w={600} color={c.a800} style={{ fontSize: 12, lineHeight: 16 }}>
                                  Tu OK
                                </T>
                              </View>
                            ) : null}
                            {n ? (
                              <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: c.g600, alignItems: 'center', justifyContent: 'center' }}>
                                <T w={700} color="#fff" num style={{ fontSize: 12, lineHeight: 16 }}>
                                  {n}
                                </T>
                              </View>
                            ) : null}
                          </Row>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
