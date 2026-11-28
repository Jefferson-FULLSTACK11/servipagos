import { formatCop, formatUsdc } from '@servipagos/guardian';
import { router } from 'expo-router';
import { ArrowDownLeft, Bell, CalendarClock, DollarSign, Home, Lock, Plus, Receipt as ReceiptIcon, TrendingDown } from 'lucide-react-native';
import { Pressable, RefreshControl, View } from 'react-native';
import { api } from '../../api/client';
import { Async, Badge, Button, Card, Chip, IconBtn, IconTile, ListItem, Row, Screen, T } from '../../components/ui';
import { AGENT_KINDS, AgentAvatar, Gradient } from '../../components/visual';
import { useApi } from '../../hooks/useApi';
import { formatPrice, isOpen, lines } from '../../lib/proposal';
import { whenLabel } from '../../lib/validate';
import { useSettings } from '../../store/settings';
import { c, shadow1 } from '../../theme';

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || 'CR'
  );
}

/** Quita del último mensaje del agente el título de sus propuestas pendientes (ya está en la tarjeta amarilla). */
function withoutTitles(msg: string | null, titles: string[]): string | null {
  if (!msg) return msg;
  let out = msg;
  for (const t of titles) {
    const i = out.toLowerCase().indexOf(t.toLowerCase());
    if (i >= 0) out = out.slice(0, i) + out.slice(i + t.length);
  }
  if (out === msg) return msg;
  out = out.replace(/\s+([.,;:!?])/g, '$1').replace(/([:,;])\s*([.!?])/g, '$2').replace(/^[\s.,;:!?¿¡-]+/, '').replace(/\s{2,}/g, ' ').trim();
  return /[\p{L}\p{N}]/u.test(out) ? out : 'Espera tu OK';
}

export default function Inicio() {
  const s = useSettings();
  const r = useApi(async () => {
    const [state, agents, proposals, history] = await Promise.all([api.state(), api.agents(), api.proposals(), api.history()]);
    const pending = proposals.filter(isOpen);
    // La propuesta pendiente vive SOLO en la tarjeta amarilla: la actividad reciente muestra lo ya resuelto.
    const open = new Set(pending.map((p) => p.id));
    return { state, agents, pending, last: history.find((h) => !h.proposalId || !open.has(h.proposalId)) };
  });
  const first = (s.name || 'Camila').split(' ')[0];

  return (
    <Screen refresh={<RefreshControl refreshing={r.loading && !r.initial} onRefresh={r.reload} colors={[c.g600]} />}>
      <Row>
        <Row gap={10} style={{ justifyContent: 'flex-start' }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.g100, alignItems: 'center', justifyContent: 'center' }}>
            <T w={700} color={c.g700}>
              {initials(s.name || 'Camila Ríos')}
            </T>
          </View>
          <T v="m">Hola, {first}</T>
        </Row>
        <IconBtn icon={Bell} label={`Actividad${r.data?.pending.length ? `, ${r.data.pending.length} por aprobar` : ''}`} onPress={() => router.push('/historial')}>
          {r.data?.pending.length ? <View style={{ position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: c.r600, borderWidth: 2, borderColor: '#fff' }} /> : null}
        </IconBtn>
      </Row>

      <Async r={r} loadingLabel="Cargando tu plata…">
        {({ state, agents, pending, last }) => {
          const tax = state.envelopes.find((e) => e.id === 'impuestos');
          const others = state.envelopes.filter((e) => e.id !== 'impuestos').reduce((a, e) => a + e.balanceCop, 0);
          const top = agents[0];
          return (
            <>
              <Gradient from="#0D5A37" to={c.g900} angle={155} radius={20} style={{ gap: 4, padding: 18 }}>
                <Row>
                  <T v="s" color="#A9DCC2">
                    Libre para gastar
                  </T>
                  {state.paused ? <Badge label="Agente pausado" kind="no" /> : null}
                </Row>
                <T v="xl" num color="#fff" accessibilityLabel={`Libre para gastar ${formatCop(state.freeCop)}`}>
                  {formatCop(state.freeCop)}
                </T>
                <T v="s" num color="#A9DCC2">
                  Total en pesos {formatCop(state.balances.cop)} − sobres
                </T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                  <Chip small icon={DollarSign} label={formatUsdc(state.balances.usdc)} a11y={`Saldo en dólares ${formatUsdc(state.balances.usdc)}`} style={{ backgroundColor: 'rgba(125,219,168,.18)', borderWidth: 0 }} color={c.g300} />
                  <Chip small icon={Lock} label={formatCop(tax?.balanceCop ?? 0)} a11y="Apartado para impuestos" style={{ backgroundColor: 'rgba(255,255,255,.1)', borderWidth: 0 }} color="#fff" />
                  <Chip small icon={TrendingDown} label={formatPrice(state.refPrice)} a11y={`Precio del dólar ${formatPrice(state.refPrice)} pesos`} style={{ backgroundColor: 'rgba(255,255,255,.1)', borderWidth: 0 }} color="#fff" />
                </View>
              </Gradient>

              {pending.length ? (
                <View style={{ gap: 8 }}>
                  {pending.slice(0, 2).map((p) => (
                    <Pressable
                      key={p.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Por aprobar: ${p.title}`}
                      onPress={() => router.push(`/agente/${p.agentId}`)}
                      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: c.a50, borderWidth: 1, borderColor: c.a100, opacity: pressed ? 0.7 : 1 }]}
                    >
                      <IconTile icon={CalendarClock} tone="a" />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <T w={600} numberOfLines={1}>
                          {p.title}
                        </T>
                        <T v="s" color={c.muted} num numberOfLines={1}>
                          {lines(p).map((l) => l.value).join(' → ')}
                        </T>
                      </View>
                      <Badge label={p.status === 'price_changed' ? 'Precio' : 'Tu OK'} kind="ask" />
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {top ? (
                <>
                  <Row>
                    <T v="m">Tus agentes</T>
                    <Pressable accessibilityRole="link" onPress={() => router.push('/agentes')} style={{ minHeight: 44, justifyContent: 'center' }}>
                      <T v="s" w={600} color={c.g700}>
                        Ver todos
                      </T>
                    </Pressable>
                  </Row>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir ${top.name}`}
                    onPress={() => router.push(`/agente/${top.id}`)}
                    style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingLeft: 10, paddingRight: 14, borderRadius: 999, backgroundColor: c.white, borderWidth: 1, borderColor: c.v100, opacity: pressed ? 0.7 : 1 }, shadow1]}
                  >
                    <AgentAvatar agent={top} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T w={700} numberOfLines={1}>
                        {top.name}
                      </T>
                      <T v="s" color={c.muted} numberOfLines={1}>
                        {withoutTitles(top.lastMessage, pending.filter((p) => p.agentId === top.id).map((p) => p.title)) ?? 'Sin mensajes'}
                      </T>
                    </View>
                    {pending.some((p) => p.agentId === top.id) ? <Badge label="Tu OK" kind="ask" /> : <T v="s" color={c.faint}>{whenLabel(top.lastMessageAt)}</T>}
                  </Pressable>
                </>
              ) : (
                <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 28, borderStyle: 'dashed', borderWidth: 1.5, borderColor: c.v100, backgroundColor: c.v50, elevation: 0 }}>
                  <AgentAvatar kind="equipo" size={64} />
                  <View style={{ gap: 4, alignItems: 'center' }}>
                    <T v="m">Sin agentes aún</T>
                    <T v="s" color={c.muted}>
                      Uno para cada meta
                    </T>
                  </View>
                  <Row gap={8} style={{ justifyContent: 'center' }}>
                    <Chip small icon={AGENT_KINDS.cobros.icon} label="Cobros" />
                    <Chip small icon={AGENT_KINDS.pagos.icon} label="Pagos" />
                    <Chip small icon={AGENT_KINDS.ahorro.icon} label="Ahorro" />
                  </Row>
                  <Button label="Crea tu primer agente" icon={Plus} onPress={() => router.push('/agente/nuevo')} style={{ alignSelf: 'stretch' }} />
                </Card>
              )}

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Sobre de impuestos ${formatCop(tax?.balanceCop ?? 0)}`} onPress={() => router.push('/sobres')} style={tile}>
                  <IconTile icon={Lock} tone="g" size={34} />
                  <T w={700} num>
                    {formatCop(tax?.balanceCop ?? 0)}
                  </T>
                  <T v="s" color={c.muted}>
                    Impuestos
                  </T>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Otros sobres ${formatCop(others)}`} onPress={() => router.push('/sobres')} style={tile}>
                  <IconTile icon={Home} tone="a" size={34} />
                  <T w={700} num>
                    {formatCop(others)}
                  </T>
                  <T v="s" color={c.muted}>
                    Sobres
                  </T>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Pagos" onPress={() => router.push('/pagos')} style={tile}>
                  <IconTile icon={ReceiptIcon} tone="v" size={34} />
                  <T w={700} num>
                    {pending.filter((p) => p.action.kind === 'pay').length} {pending.filter((p) => p.action.kind === 'pay').length === 1 ? 'pago' : 'pagos'}
                  </T>
                  <T v="s" color={c.muted}>
                    Por aprobar
                  </T>
                </Pressable>
              </View>

              {last ? (
                <Card kind="flat" style={{ paddingVertical: 4 }}>
                  <ListItem
                    icon={last.kind === 'income' ? ArrowDownLeft : last.kind === 'blocked' ? Lock : ReceiptIcon}
                    tone={last.kind === 'blocked' ? 'r' : last.kind === 'income' ? 'g' : 'n'}
                    title={last.title}
                    subtitle={whenLabel(last.at)}
                    onPress={() => router.push('/historial')}
                    a11y={`Último movimiento: ${last.title}`}
                    right={
                      last.amountCop !== undefined ? (
                        <T w={700} num color={last.kind === 'income' ? c.g700 : last.kind === 'blocked' ? c.r700 : c.text}>
                          {last.kind === 'income' ? '+' : (last.kind === 'pay' || last.kind === 'swap') && last.receiptId ? '−' : ''}
                          {formatCop(last.amountCop)}
                        </T>
                      ) : null
                    }
                  />
                </Card>
              ) : null}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}

const tile = { flex: 1, borderRadius: 14, padding: 12, gap: 4, backgroundColor: c.white, borderWidth: 1, borderColor: c.line, minHeight: 44 } as const;
