import { formatPct } from '@servipagos/guardian';
import { router, useLocalSearchParams } from 'expo-router';
import { TrendingDown } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorText } from '../../api/client';
import type { Proposal } from '../../api/types';
import { ApproveSheet } from '../../components/ApproveSheet';
import { openResult } from '../../components/ProposalCard';
import { Async, BackBtn, Badge, Button, Card, Hr, Row, Screen, T, TopBar } from '../../components/ui';
import { AgentAvatar } from '../../components/visual';
import { useApi } from '../../hooks/useApi';
import { costText, formatPrice, lines } from '../../lib/proposal';
import { c } from '../../theme';

/** Precio de antes y de ahora. Si la API ya reemplazó el quotedPrice, se reconstruye con priceWorsenPct. */
function prices(p: Proposal) {
  const a = p.action;
  if (a.kind !== 'swap') return null;
  const now = a.currentPrice ?? p.quote?.price ?? a.quotedPrice;
  const worsen = p.decision.metrics?.priceWorsenPct ?? 0;
  let before = a.quotedPrice;
  if (Math.abs(before - now) < 0.005 && worsen > 0) before = now / (1 - worsen / 100);
  const pct = before > 0 ? ((now - before) / before) * 100 : 0;
  return { before, now, pct };
}

/** 8.5 Precio cambió (QA-10): no ejecutó; vuelve a preguntar. */
export default function Precio() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const r = useApi(async () => {
    const [proposal, state] = await Promise.all([api.proposal(id), api.state()]);
    return { proposal, state };
  }, [id]);
  const [sheet, setSheet] = useState<Proposal | null>(null);
  const [err, setErr] = useState('');

  return (
    <Screen>
      <TopBar left={<BackBtn />} />
      <Async r={r}>
        {({ proposal: p, state }) => {
          const pr = prices(p);
          const still = p.status === 'price_changed' || p.status === 'awaiting_approval';
          return (
            <>
              <View style={{ width: 72, height: 72, borderRadius: 22, backgroundColor: c.a100, alignItems: 'center', justifyContent: 'center' }}>
                <TrendingDown size={34} color={c.a800} />
              </View>
              <View style={{ gap: 8 }}>
                <Badge label="No ejecuté nada" kind="ask" />
                <T v="l">El precio se movió mientras decidías</T>
              </View>
              <Card style={{ gap: 10 }}>
                {pr ? (
                  <>
                    <Row>
                      <T color={c.muted}>Aprobaste a</T>
                      <T w={700} num>
                        {formatPrice(pr.before)}
                      </T>
                    </Row>
                    <Row>
                      <T color={c.muted}>Ahora está en</T>
                      <T w={700} num color={c.r700}>
                        {formatPrice(pr.now)} · {formatPct(pr.pct)}
                      </T>
                    </Row>
                    <Hr />
                  </>
                ) : null}
                {lines(p).map((l, i) => (
                  <Row key={i}>
                    <T style={{ flex: 1 }}>{l.label}</T>
                    <T w={700} num>
                      {l.value}
                    </T>
                  </Row>
                ))}
                <Row>
                  <T>El cambio costaría</T>
                  <T w={700} num>
                    {costText(p)}
                  </T>
                </Row>
              </Card>
              <Card kind="ai" style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <AgentAvatar kind="cobros" size={32} />
                <T v="s" style={{ flex: 1 }}>
                  Tu regla: si empeora más de {formatPct(state.rules.maxPriceWorsenPct)} te vuelvo a preguntar. Por encima de {formatPct(state.rules.maxSwapCostPct)} de costo, lo bloqueo.
                </T>
              </Card>
              {err ? (
                <T v="s" color={c.r700}>
                  {err}
                </T>
              ) : null}
              <View style={{ marginTop: 'auto', gap: 8 }}>
                {still ? (
                  <>
                    <Button label="Aprobar con el precio nuevo" onPress={() => setSheet(p)} />
                    <Button
                      kind="s"
                      label="Esperar y avisarme"
                      onPress={() => {
                        api.reject(p.id).catch((e) => setErr(errorText(e)));
                        router.navigate('/inicio');
                      }}
                    />
                  </>
                ) : (
                  <Button label="Volver" onPress={() => router.back()} />
                )}
              </View>
              {sheet ? (
                <ApproveSheet
                  proposal={sheet}
                  rules={state.rules}
                  onClose={() => {
                    setSheet(null);
                    void r.reload();
                  }}
                  onResult={(res) => {
                    setSheet(null);
                    if (res.proposal.status === 'price_changed') {
                      void r.reload();
                      return;
                    }
                    router.back();
                    openResult(res.proposal, res.receipt?.id);
                  }}
                />
              ) : null}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
