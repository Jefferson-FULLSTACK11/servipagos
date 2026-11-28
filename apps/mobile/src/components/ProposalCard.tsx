import { router } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, Clock, Lock, ShieldX } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Proposal } from '../api/types';
import { costText, expiresAt, isOpen, lines, mmss, statusBadge } from '../lib/proposal';
import { c } from '../theme';
import { Badge, Button, Card, Hr, Row, T } from './ui';

export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function openResult(p: Proposal, receiptId?: string, doc?: string) {
  if (p.status === 'executed' && (receiptId ?? p.receiptId)) router.push(`/recibo/${receiptId ?? p.receiptId}`);
  else if (p.status === 'price_changed') router.push(`/precio/${p.id}`);
  else if (p.status === 'blocked') router.push({ pathname: '/bloqueado/[id]', params: { id: p.id, doc: doc ?? '' } });
}

/** QA-07: cada propuesta es una tarjeta con montos y veredicto. */
export function ProposalCard({ p, onReview, onReject, doc }: { p: Proposal; onReview?: (p: Proposal) => void; onReject?: (p: Proposal) => void; doc?: string }) {
  const now = useNow();
  const badge = statusBadge(p);
  const open = isOpen(p);
  const left = expiresAt(p) - now;
  const border = p.status === 'blocked' ? c.r100 : open ? c.a100 : p.status === 'executed' ? c.g100 : c.line;
  const approved = p.status === 'executed' && p.decision.verdict === 'PREGUNTA';
  const reason = approved ? { rule: 'dentro_de_reglas' as const, text: 'Lo aprobaste tú.' } : p.status === 'rejected' ? { rule: 'dentro_de_reglas' as const, text: 'No la aprobaste. No se movió nada.' } : p.decision.reasons[0];
  const reasonColor = approved ? c.g700 : p.status === 'rejected' ? c.muted : p.decision.verdict === 'BLOQUEA' ? c.r700 : p.decision.verdict === 'PREGUNTA' ? c.a800 : c.g700;

  return (
    <Card style={{ alignSelf: 'stretch', gap: 8, borderColor: border, borderWidth: 1.5 }}>
      <Row>
        <Badge label={badge.label} kind={badge.kind} />
        {p.status === 'awaiting_approval' ? (
          <Row gap={4}>
            <Clock size={13} color={c.muted} />
            <T v="s" color={left > 0 ? c.muted : c.r700} num>
              {left > 0 ? `vence en ${mmss(left)}` : 'venció'}
            </T>
          </Row>
        ) : null}
      </Row>
      <T w={700} style={{ fontSize: 16 }}>
        {p.title}
      </T>
      {lines(p).map((l, i) => (
        <Row key={i}>
          <Row gap={6} style={{ flex: 1, justifyContent: 'flex-start' }}>
            {l.kind === 'out' ? <ArrowUpRight size={16} color={c.muted} /> : l.kind === 'in' ? <ArrowDownLeft size={16} color={c.g700} /> : <Lock size={15} color={c.muted} />}
            <T style={{ flexShrink: 1 }} numberOfLines={1}>
              {l.label}
            </T>
          </Row>
          <T w={700} num color={l.kind === 'in' ? c.g700 : c.text}>
            {l.value}
          </T>
        </Row>
      ))}
      {p.action.kind === 'swap' ? (
        <Row>
          <T v="s" color={c.muted}>
            Costo del cambio
          </T>
          <T v="s" w={700} num>
            {costText(p)}
          </T>
        </Row>
      ) : null}
      {reason ? (
        <>
          <Hr />
          <Row gap={6} style={{ justifyContent: 'flex-start', alignItems: 'flex-start' }}>
            {p.decision.verdict === 'BLOQUEA' ? <ShieldX size={15} color={reasonColor} /> : null}
            <T v="s" color={reasonColor} style={{ flex: 1 }}>
              {reason.text}
              {!approved && p.status !== 'rejected' && p.decision.reasons.length > 1 ? ` (+${p.decision.reasons.length - 1})` : ''}
            </T>
          </Row>
        </>
      ) : null}
      {open && onReview ? (
        <Row gap={8}>
          <Button sm label={p.status === 'price_changed' ? 'Ver precio nuevo' : 'Revisar y aprobar'} style={{ flex: 1 }} onPress={() => (p.status === 'price_changed' ? openResult(p) : onReview(p))} />
          {onReject ? <Button sm kind="s" label="Ahora no" onPress={() => onReject(p)} /> : null}
        </Row>
      ) : null}
      {p.status === 'executed' && p.receiptId ? <Button sm kind="s" label="Ver recibo" onPress={() => openResult(p)} /> : null}
      {p.status === 'blocked' ? <Button sm kind="s" label="Ver por qué" onPress={() => openResult(p, undefined, doc)} style={{ borderColor: c.r100 }} /> : null}
    </Card>
  );
}
