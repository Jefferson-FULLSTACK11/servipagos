import { formatCop } from '@servipagos/guardian';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, FlaskConical, X } from 'lucide-react-native';
import { View } from 'react-native';
import { api } from '../../api/client';
import { Async, Badge, Button, Card, Hr, IconBtn, Row, Screen, T, TopBar } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import { timeLabel } from '../../lib/validate';
import { c } from '../../theme';

function Line({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <Row style={{ alignItems: 'flex-start' }}>
      <T v="s" color={c.muted}>
        {k}
      </T>
      <T v="s" w={bold ? 700 : 400} num style={{ flex: 1, textAlign: 'right' }}>
        {v}
      </T>
    </Row>
  );
}

/** 8.4 Recibo (QA-09): qué, por qué, costo y regla, con chip «simulado». */
export default function Recibo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const r = useApi(async () => {
    const receipt = await api.receipt(id);
    const [proposal, state] = await Promise.all([api.proposal(receipt.proposalId).catch(() => undefined), api.state().catch(() => undefined)]);
    return { receipt, proposal, state };
  }, [id]);

  return (
    <Screen
      footer={
        <View style={{ padding: 20, paddingTop: 8, gap: 4 }}>
          <Button label="Listo" onPress={() => (router.canGoBack() ? router.back() : router.replace('/inicio'))} />
          <Button kind="g" label="Ver en historial" onPress={() => router.navigate('/historial')} />
        </View>
      }
    >
      <TopBar title={<T v="s" color={c.muted}>Comprobante</T>} right={<IconBtn icon={X} label="Cerrar" onPress={() => router.navigate('/inicio')} />} />
      <Async r={r} loadingLabel="Cargando comprobante…">
        {({ receipt, proposal, state }) => {
          const ok = receipt.status === 'success';
          const amount = proposal ? (proposal.action.kind === 'swap' ? proposal.quote?.toCop ?? proposal.action.amountCop : 'amountCop' in proposal.action ? proposal.action.amountCop : undefined) : undefined;
          const tax = state?.envelopes.find((e) => e.id === 'impuestos');
          return (
            <>
              <View style={{ width: 108, height: 108, borderRadius: 54, backgroundColor: ok ? c.g100 : c.r100, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: ok ? c.g600 : c.r600, alignItems: 'center', justifyContent: 'center' }}>
                  {ok ? <Check size={42} color="#fff" /> : <X size={42} color="#fff" />}
                </View>
              </View>
              <View style={{ alignItems: 'center', gap: 6 }}>
                <T color={c.muted} center>
                  {proposal?.title ?? 'Operación'}
                </T>
                {amount !== undefined ? (
                  <T v="xl" num>
                    {formatCop(amount)}
                  </T>
                ) : null}
                <Row gap={8} style={{ justifyContent: 'center' }}>
                  <Badge label={`${ok ? 'Hecho' : 'Falló'} · ${timeLabel(receipt.createdAt)}`} kind={ok ? 'ok' : 'no'} />
                  {receipt.simulated ? (
                    <View accessible accessibilityLabel="Operación simulada" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: c.v100 }}>
                      <FlaskConical size={12} color={c.v700} />
                      <T w={600} color={c.v700} style={{ fontSize: 12, lineHeight: 16 }}>
                        Simulado
                      </T>
                    </View>
                  ) : null}
                </Row>
              </View>
              <Card style={{ gap: 10 }}>
                <Line k="Qué hice" v={receipt.what} />
                <Hr />
                <Line k="Por qué" v={receipt.why} />
                <Hr />
                <Line k="Costo" v={formatCop(receipt.costCop)} bold />
                <Hr />
                <Line k="Regla" v={receipt.rule} />
                <Hr />
                <Line k="Operación" v={receipt.beloTransactionId.length > 18 ? `${receipt.beloTransactionId.slice(0, 8)}…${receipt.beloTransactionId.slice(-6)}` : receipt.beloTransactionId} />
              </Card>
              {state ? (
                <Row gap={8}>
                  <View style={{ flex: 1, borderRadius: 14, padding: 12, gap: 4, backgroundColor: c.g50 }}>
                    <T v="s" color={c.muted}>
                      Libre
                    </T>
                    <T w={700} num color={c.g700}>
                      {formatCop(state.freeCop)}
                    </T>
                  </View>
                  <View style={{ flex: 1, borderRadius: 14, padding: 12, gap: 4, backgroundColor: c.white, borderWidth: 1, borderColor: c.line }}>
                    <T v="s" color={c.muted}>
                      Impuestos
                    </T>
                    <T w={700} num>
                      {formatCop(tax?.balanceCop ?? 0)}
                    </T>
                  </View>
                </Row>
              ) : null}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
