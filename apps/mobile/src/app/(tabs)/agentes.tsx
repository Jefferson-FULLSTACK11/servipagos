import { router } from 'expo-router';
import { Bot, Clock, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { api } from '../../api/client';
import { Async, Badge, Button, Card, Chip, EmptyView, Hr, IconBtn, Row, Screen, T } from '../../components/ui';
import { AgentAvatar } from '../../components/visual';
import { useApi } from '../../hooks/useApi';
import { isOpen } from '../../lib/proposal';
import { whenLabel } from '../../lib/validate';
import { c } from '../../theme';

export default function Agentes() {
  const [filter, setFilter] = useState<'recent' | 'pending'>('recent');
  const r = useApi(async () => {
    const [agents, proposals] = await Promise.all([api.agents(), api.proposals()]);
    const pendingBy = new Map<string, number>();
    for (const p of proposals.filter(isOpen)) pendingBy.set(p.agentId, (pendingBy.get(p.agentId) ?? 0) + 1);
    // 8.13: ordenados por el último chat (la API ya los ordena; se reasegura aquí).
    agents.sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''));
    return { agents, pendingBy };
  });

  return (
    <Screen
      refresh={<RefreshControl refreshing={r.loading && !r.initial} onRefresh={r.reload} colors={[c.g600]} />}
      footer={
        <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
          <Button kind="s" label="Crear agente" icon={Plus} onPress={() => router.push('/agente/nuevo')} />
        </View>
      }
    >
      <Row>
        <T v="l">Tus agentes</T>
        <IconBtn icon={Plus} label="Crear agente" filled onPress={() => router.push('/agente/nuevo')} />
      </Row>
      <Async r={r} loadingLabel="Cargando agentes…">
        {({ agents, pendingBy }) => {
          const total = [...pendingBy.values()].reduce((a, b) => a + b, 0);
          const list = filter === 'pending' ? agents.filter((a) => pendingBy.has(a.id)) : agents;
          return (
            <>
              <Row gap={8} style={{ justifyContent: 'flex-start' }}>
                <Chip small label="Recientes" on={filter === 'recent'} onPress={() => setFilter('recent')} />
                <Chip small icon={Clock} label={`Por aprobar · ${total}`} on={filter === 'pending'} onPress={() => setFilter('pending')} />
              </Row>
              {list.length === 0 ? (
                <EmptyView
                  icon={Bot}
                  title={filter === 'pending' ? 'Nada por aprobar' : 'Crea tu primer agente'}
                  hint={filter === 'pending' ? 'Tus agentes no esperan nada de ti' : 'Uno para cada meta: cobros, pagos, ahorro'}
                  action={filter === 'pending' ? undefined : <Button label="Crear agente" icon={Plus} onPress={() => router.push('/agente/nuevo')} />}
                />
              ) : (
                <Card kind="flat" style={{ paddingVertical: 2, paddingHorizontal: 14 }}>
                  {list.map((a, i) => (
                    <View key={a.id}>
                      {i > 0 ? <Hr /> : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${a.name}${pendingBy.has(a.id) ? ', espera tu OK' : ''}`}
                        onPress={() => router.push(`/agente/${a.id}`)}
                        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, opacity: pressed ? 0.6 : 1 }]}
                      >
                        <AgentAvatar emoji={a.emoji} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Row>
                            <T w={700} numberOfLines={1} style={{ flex: 1 }}>
                              {a.name}
                            </T>
                            <T v="s" color={c.faint}>
                              {whenLabel(a.lastMessageAt)}
                            </T>
                          </Row>
                          <Row>
                            <T v="s" color={c.muted} numberOfLines={1} style={{ flex: 1 }}>
                              {a.lastMessage ?? 'Sin mensajes'}
                            </T>
                            {pendingBy.has(a.id) ? <Badge label="Tu OK" kind="ask" /> : null}
                          </Row>
                        </View>
                      </Pressable>
                    </View>
                  ))}
                </Card>
              )}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
