import { formatCop } from '@servipagos/guardian';
import { router } from 'expo-router';
import { CalendarClock, Lock, Wallet } from 'lucide-react-native';
import { View } from 'react-native';
import { api } from '../api/client';
import { Async, BackBtn, Badge, Bar, Button, Card, EmptyView, Row, Screen, T, TopBar } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { c } from '../theme';

/** 8.8 Sobres, solo lectura. QA-13: el de impuestos lleva candado y el agente no lo toca. */
export default function Sobres() {
  const r = useApi(() => api.state());
  return (
    <Screen>
      <TopBar left={<BackBtn />} title="Tus sobres" />
      <T v="s" color={c.muted}>
        Plata con destino. El agente nunca la usa para otra cosa.
      </T>
      <Async r={r} loadingLabel="Cargando sobres…">
        {(state) => {
          const total = state.envelopes.reduce((a, e) => a + e.balanceCop, 0);
          if (!state.envelopes.length) return <EmptyView icon={Wallet} title="Sin sobres" />;
          return (
            <>
              {state.envelopes.map((e) => {
                const tax = e.locked || e.id === 'impuestos';
                return (
                  <Card key={e.id} style={{ gap: 8, borderColor: tax ? c.g100 : c.line }}>
                    <Row>
                      <Row gap={8} style={{ justifyContent: 'flex-start' }}>
                        {tax ? <Lock size={18} color={c.g700} accessibilityLabel="Con candado" /> : <Wallet size={18} color={c.muted} />}
                        <T w={700}>{e.name}</T>
                      </Row>
                      {tax ? <Badge label="Intocable" kind="ok" /> : <Badge label="Reservado" kind="muted" />}
                    </Row>
                    <T v="l" num>
                      {formatCop(e.balanceCop)}
                    </T>
                    <Bar pct={total ? (e.balanceCop / total) * 100 : 0} />
                    <T v="s" color={c.muted}>
                      {tax ? `${state.rules.taxPct} % de cada cobro · solo tú lo mueves` : 'Apartado de tu saldo en pesos'}
                    </T>
                  </Card>
                );
              })}
              <Card kind="flat" style={{ gap: 6, backgroundColor: c.bg }}>
                <Row>
                  <T color={c.muted}>Saldo en pesos</T>
                  <T w={700} num>
                    {formatCop(state.balances.cop)}
                  </T>
                </Row>
                <Row>
                  <T color={c.muted}>En sobres</T>
                  <T w={700} num>
                    − {formatCop(total)}
                  </T>
                </Row>
                <Row>
                  <T w={600}>Libre</T>
                  <T w={700} num color={c.g700}>
                    {formatCop(state.freeCop)}
                  </T>
                </Row>
              </Card>
              <View style={{ marginTop: 'auto' }}>
                <Button kind="s" label="Ver pagos" icon={CalendarClock} onPress={() => router.push('/pagos')} />
              </View>
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
