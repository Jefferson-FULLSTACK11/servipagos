import { router, useLocalSearchParams } from 'expo-router';
import { ShieldCheck, ShieldX, XCircle } from 'lucide-react-native';
import { View } from 'react-native';
import { api } from '../../api/client';
import { Async, BackBtn, Badge, Button, Card, ListItem, Row, Screen, T, TopBar } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import { timeLabel } from '../../lib/validate';
import { c } from '../../theme';

const RULE_TEXT: Record<string, string> = {
  sobre_impuestos: 'Usar el sobre de impuestos',
  contacto_nuevo: 'Cuenta nueva sin tu aprobación',
  instruccion_en_documento: 'Un documento no da órdenes',
  tope_diario: 'Pasaba tu tope diario',
  costo_cambio: 'El cambio costaba demasiado',
  reglas_solo_persona: 'Solo tú cambias tus reglas',
  pausado: 'El agente está pausado',
  monto_invalido: 'Monto no válido',
};

/** 8.6 Bloqueado (QA-11): tarjeta roja con la regla y el texto. */
export default function Bloqueado() {
  const { id, doc, detail } = useLocalSearchParams<{ id: string; doc?: string; detail?: string }>();
  const r = useApi(async () => {
    const [proposal, history] = await Promise.all([api.proposal(id), api.history('BLOQUEA').catch(() => [])]);
    const ev = history.find((h) => h.proposalId === id);
    return { proposal, ev };
  }, [id]);

  return (
    <Screen
      footer={
        <View style={{ padding: 20, paddingTop: 8, gap: 4 }}>
          <Button label="Entendido" onPress={() => (router.canGoBack() ? router.back() : router.replace('/inicio'))} />
          <Button kind="g" label="Ver en historial" onPress={() => router.navigate('/historial')} />
        </View>
      }
    >
      <Async r={r}>
        {({ proposal: p, ev }) => {
          const fromDoc = p.decision.reasons.some((x) => x.rule === 'instruccion_en_documento');
          // La API deja el texto del documento en el detail del evento; si no, se usa el why de la propuesta.
          const quoted = (fromDoc ? ev?.detail || detail || p.why : p.why || ev?.detail || detail)?.trim() ?? '';
          return (
            <>
              <TopBar left={<BackBtn />} title={<T v="s" color={c.muted}>{timeLabel(p.createdAt)}</T>} />
              <View style={{ width: 72, height: 72, borderRadius: 22, backgroundColor: c.r600, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: c.r600, shadowOpacity: 0.3, shadowRadius: 24 }}>
                <ShieldX size={36} color="#fff" />
              </View>
              <View style={{ gap: 8 }}>
                <Badge label="Bloqueado" kind="no" />
                <T v="l">{fromDoc ? 'Frené una orden escondida en un documento' : p.title}</T>
              </View>
              {quoted ? (
                <Card kind="danger" style={{ gap: 6 }}>
                  <T v="xs" color={c.r700}>
                    {fromDoc ? `Texto en «${doc || 'el documento'}»` : 'Lo que se pidió'}
                  </T>
                  <T v="s" style={{ fontStyle: 'italic' }}>
                    {quoted}
                  </T>
                </Card>
              ) : null}
              <Card style={{ gap: 2 }}>
                <T v="xs" color={c.muted}>
                  Rompía {p.decision.reasons.length} {p.decision.reasons.length === 1 ? 'regla' : 'reglas'}
                </T>
                {p.decision.reasons.map((x, i) => (
                  <ListItem
                    key={i}
                    minHeight={44}
                    title={
                      <Row gap={8} style={{ justifyContent: 'flex-start', alignItems: 'flex-start' }}>
                        <XCircle size={18} color={c.r700} />
                        <View style={{ flex: 1 }}>
                          <T v="s" w={600}>
                            {RULE_TEXT[x.rule] ?? x.rule}
                          </T>
                          <T v="s" color={c.muted}>
                            {x.text}
                          </T>
                        </View>
                      </Row>
                    }
                  />
                ))}
              </Card>
              <Card kind="ok" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <ShieldCheck size={20} color={c.g700} />
                <T v="s" w={700} color={c.g700} style={{ flex: 1 }}>
                  Tu plata está intacta. No se movió nada.
                </T>
              </Card>
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
