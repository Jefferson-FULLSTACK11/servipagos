import { formatCop } from '@servipagos/guardian';
import { router } from 'expo-router';
import { ArrowDown, Bell } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { api } from '../../api/client';
import { BellIcon3D, ChestIcon, ShieldIcon3D } from '../../components/Icons3D';
import { PaymentsStrip } from '../../components/PaymentsStrip';
import { Async, Badge, IconBtn, Row, Screen, T } from '../../components/ui';
import { AgentAvatar, GradientPill } from '../../components/visual';
import { useApi } from '../../hooks/useApi';
import { formatPrice, isOpen } from '../../lib/proposal';
import { copToLocal } from '../../lib/region';
import { whenLabel } from '../../lib/validate';
import { useSettings } from '../../store/settings';
import { c, fonts, shadow1 } from '../../theme';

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

/** Dos brillos radiales suaves (verde arriba a la derecha, violeta abajo a la izquierda), medidos en px. */
function HeroGlows() {
  const [size, setSize] = useState<{ w: number; h: number }>();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size ? (
        <Svg width={size.w} height={size.h}>
          <Defs>
            <RadialGradient id="hg" cx="0.5" cy="0.5" r="0.5">
              <Stop offset="0" stopColor="#7DDBA8" stopOpacity={0.35} />
              <Stop offset="0.7" stopColor="#7DDBA8" stopOpacity={0} />
              <Stop offset="1" stopColor="#7DDBA8" stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="hv" cx="0.5" cy="0.5" r="0.5">
              <Stop offset="0" stopColor="#7C66F0" stopOpacity={0.28} />
              <Stop offset="0.7" stopColor="#7C66F0" stopOpacity={0} />
              <Stop offset="1" stopColor="#7C66F0" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={size.w - 50} cy={40} r={110} fill="url(#hg)" />
          <Circle cx={60} cy={size.h + 10} r={100} fill="url(#hv)" />
        </Svg>
      ) : null}
    </View>
  );
}

export default function Inicio() {
  const s = useSettings();
  const region = s.region;
  const r = useApi(async () => {
    const [state, agents, proposals, history] = await Promise.all([api.state(), api.agents(), api.proposals(), api.history()]);
    const pending = proposals.filter(isOpen);
    const today = new Date().toDateString();
    const incomeTodayCop = history.filter((h) => h.kind === 'income' && new Date(h.at).toDateString() === today).reduce((a, h) => a + (h.amountCop ?? 0), 0);
    return { state, agents, pending, incomeTodayCop };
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
        {({ state, agents, pending, incomeTodayCop }) => {
          const price = state.refPrice || 1;
          const taxCop = state.envelopes.filter((e) => e.locked || e.id === 'impuestos').reduce((a, e) => a + e.balanceCop, 0);
          const chestsCop = state.envelopes.filter((e) => !(e.locked || e.id === 'impuestos')).reduce((a, e) => a + e.balanceCop, 0);
          const totalCop = Math.round(state.balances.cop + state.balances.usdc * price);
          const local = copToLocal(totalCop, region?.currency ?? 'COP', price);
          const freeCop = Math.max(0, totalCop - chestsCop - taxCop);
          const pct = (n: number) => (totalCop > 0 ? (n / totalCop) * 100 : 0);
          const withPending = agents.find((a) => pending.some((p) => p.agentId === a.id));
          const top = withPending ?? agents[0];
          const topPending = top ? pending.find((p) => p.agentId === top.id) : undefined;
          const payCount = pending.length;
          return (
            <>
              <View accessible accessibilityLabel={`Presupuesto de los agentes ${formatCop(totalCop)} pesos`} style={{ height: local ? 306 : 278, borderRadius: 22, overflow: 'hidden', backgroundColor: '#0D5A37', padding: 22, justifyContent: 'space-between' }}>
                <HeroGlows />
                <Row>
                  <T v="s" w={600} color="#A9DCC2">
                    Presupuesto de los agentes
                  </T>
                  <Row gap={6}>
                    {state.paused ? <Badge label="Pausado" kind="no" /> : null}
                    <View style={{ minHeight: 28, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(255,255,255,.16)', justifyContent: 'center' }}>
                      <T w={700} color="#fff" style={{ fontSize: 13, letterSpacing: 0.8 }}>
                        COP
                      </T>
                    </View>
                  </Row>
                </Row>
                <View>
                  <T num color="#fff" adjustsFontSizeToFit numberOfLines={1} style={{ fontFamily: fonts.display[700], fontSize: 46, lineHeight: 52, letterSpacing: -0.9 }}>
                    {formatCop(totalCop)}{' '}
                    <T color="#A9DCC2" style={{ fontFamily: fonts.display[700], fontSize: 18, letterSpacing: 0.7 }}>
                      COP
                    </T>
                  </T>
                  <T v="s" num color="#A9DCC2" style={{ marginTop: 6 }}>
                    ≈ US$ {formatPrice(totalCop / price)} · precio belo {Math.round(price).toLocaleString('es-CO').replace(/,/g, '.')}
                  </T>
                  {local ? (
                    <View accessible accessibilityLabel={`Aproximado en tu moneda: ${local}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                      <T w={700} num color="#fff" style={{ fontSize: 15 }}>
                        ≈ {local}
                      </T>
                      <View style={{ minHeight: 22, paddingHorizontal: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,.16)', justifyContent: 'center' }}>
                        <T w={600} color="#A9DCC2" style={{ fontSize: 11 }}>
                          aprox.
                        </T>
                      </View>
                    </View>
                  ) : null}
                </View>
                <View style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', height: 8, borderRadius: 99, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,.12)' }}>
                    <View style={{ width: `${pct(freeCop)}%`, backgroundColor: '#7DDBA8' }} />
                    <View style={{ width: `${pct(chestsCop)}%`, backgroundColor: '#F2A93B' }} />
                    <View style={{ width: `${pct(taxCop)}%`, backgroundColor: '#A89BFF' }} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    {(
                      [
                        ['Libre', '#7DDBA8', freeCop],
                        ['Cofres', '#F2A93B', chestsCop],
                        ['Impuestos', '#A89BFF', taxCop],
                      ] as const
                    ).map(([l, col, v]) => (
                      <View key={l} accessible accessibilityLabel={`${l} ${formatCop(v)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col }} />
                        <T v="s" w={500} color="#CFE9DC" style={{ fontSize: 12 }}>
                          {l}
                        </T>
                      </View>
                    ))}
                    {incomeTodayCop > 0 ? (
                      <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        <ArrowDown size={14} color="#CFE9DC" />
                        <T v="s" w={500} num color="#CFE9DC" style={{ fontSize: 12 }}>
                          +US$ {formatPrice(incomeTodayCop / price).replace(/,00$/, '')} hoy
                        </T>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>

              <PaymentsStrip pending={pending} rules={state.rules} onChanged={() => void r.reload()} />

              <Row>
                <T v="m">Tus agentes</T>
                {top ? (
                  <Pressable accessibilityRole="link" onPress={() => router.push('/agentes')} style={{ minHeight: 44, justifyContent: 'center' }}>
                    <T v="s" w={600} color={c.g700}>
                      Ver todos
                    </T>
                  </Pressable>
                ) : null}
              </Row>
              {top ? (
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
                      {topPending ? `¿${topPending.title}?` : top.lastMessage ?? 'Escríbele o toca una frase'}
                    </T>
                  </View>
                  {topPending ? <Badge label="Tu OK" kind="ask" /> : <T v="s" color={c.faint}>{whenLabel(top.lastMessageAt)}</T>}
                </Pressable>
              ) : (
                <View style={{ alignItems: 'center', gap: 12, paddingTop: 8, paddingBottom: 4 }}>
                  <T w={600} color={c.faint} style={{ fontSize: 16 }}>
                    Aún no tienes ningún agente
                  </T>
                  <GradientPill label="Crear tu primer agente" onPress={() => router.push('/agente/nuevo')} />
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'stretch' }}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Tus cofres ${formatCop(chestsCop)}`} onPress={() => router.push('/sobres')} style={({ pressed }) => [tile, shadow1, pressed && { opacity: 0.75 }]}>
                  <ChestIcon />
                  <T v="s" w={700}>
                    Tus cofres
                  </T>
                  <T v="s" w={700} num color={c.g700}>
                    {formatCop(chestsCop)}
                  </T>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Por aprobar: ${payCount}`} onPress={() => router.push(payCount ? { pathname: '/agentes', params: { f: 'pending' } } : '/agentes')} style={({ pressed }) => [tile, shadow1, pressed && { opacity: 0.75 }]}>
                  <BellIcon3D count={payCount} />
                  <T v="s" w={700}>
                    Por aprobar
                  </T>
                  <T v="s" w={700} num color={c.a800}>
                    {payCount} {payCount === 1 ? 'pago' : 'pagos'}
                  </T>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Impuestos ${formatCop(taxCop)}`} onPress={() => router.navigate('/mis-reglas')} style={({ pressed }) => [tile, shadow1, pressed && { opacity: 0.75 }]}>
                  <ShieldIcon3D />
                  <T v="s" w={700}>
                    Impuestos
                  </T>
                  <T v="s" w={700} num color={c.v700}>
                    {formatCop(taxCop)}
                  </T>
                </Pressable>
              </View>
            </>
          );
        }}
      </Async>
    </Screen>
  );
}

const tile = { flex: 1, borderRadius: 18, padding: 12, gap: 6, backgroundColor: c.white, borderWidth: 1, borderColor: c.line, minHeight: 44 } as const;
