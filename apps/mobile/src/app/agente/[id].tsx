import { classifyTool } from '@servipagos/guardian';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowUp, FileText, Paperclip, RefreshCw, ShieldCheck, SlidersHorizontal, Wrench, X } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGutter } from '../../lib/layout';
import { api, errorText } from '../../api/client';
import type { Agent, ChatDocument, Message, Proposal, State } from '../../api/types';
import { ApproveSheet } from '../../components/ApproveSheet';
import { ProposalCard, openResult } from '../../components/ProposalCard';
import { BackBtn, Chip, ErrorView, IconBtn, LoadingView, T } from '../../components/ui';
import { AgentAvatar } from '../../components/visual';
import { useApi } from '../../hooks/useApi';
import { markRead } from '../../lib/reads';
import { DEMO_INVOICE, INVOICE_PHRASE, SUGGESTIONS, TOOL_LABEL } from '../../lib/demo';
import { dayLabel, timeLabel } from '../../lib/validate';
import { c, fonts } from '../../theme';

type Item = (Message & { pending?: boolean; failed?: boolean }) | { id: '__typing'; role: 'typing' };

const PROFILE_LABEL: Record<string, string> = { prudente: 'Prudente', equilibrado: 'Equilibrado', agil: 'Ágil', personal: 'Personal' };

function ToolChip({ name }: { name: string }) {
  const cls = classifyTool(name);
  const tone = cls === 'quote' ? { fg: c.a800, bg: c.a50, bd: c.a100 } : cls === 'sensitive' ? { fg: c.r700, bg: c.r50, bd: c.r100 } : { fg: c.v700, bg: c.v50, bd: c.v100 };
  const Icon = name.startsWith('guardian') ? ShieldCheck : Wrench;
  return (
    <View
      accessible
      accessibilityLabel={`Herramienta usada: ${TOOL_LABEL[name] ?? name}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: tone.bd, backgroundColor: tone.bg }}
    >
      <Icon size={12} color={tone.fg} />
      <T color={tone.fg} style={{ fontSize: 12, lineHeight: 15, fontFamily: 'monospace' }}>
        {TOOL_LABEL[name] ?? name}
      </T>
    </View>
  );
}

export default function AgentChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const listRef = useRef<FlatList<Item>>(null);
  const gx = useGutter(16);
  const gc = useGutter(14);
  const [extra, setExtra] = useState<Item[]>([]);
  const [props, setProps] = useState<Record<string, Proposal>>({});
  const [text, setText] = useState('');
  const [doc, setDoc] = useState<ChatDocument | null>(null);
  const [sending, setSending] = useState(false);
  const [sheet, setSheet] = useState<Proposal | null>(null);
  const [sendErr, setSendErr] = useState('');

  // No leídos (8.13): al entrar y al salir del chat todo queda leído.
  useFocusEffect(
    useCallback(() => {
      void markRead(id);
      return () => void markRead(id);
    }, [id]),
  );

  const base = useApi(async () => {
    const [agents, messages, proposals, state] = await Promise.all([api.agents(), api.messages(id), api.proposals(), api.state()]);
    setProps(Object.fromEntries(proposals.map((p) => [p.id, p])));
    setExtra([]);
    return { agent: agents.find((a) => a.id === id) as Agent | undefined, messages, state: state as State };
  }, [id]);

  // Lista invertida (lo más nuevo abajo, sin depender de scrollToEnd): el índice 0 es el último mensaje.
  const items: Item[] = useMemo(() => {
    const ms = [...(base.data?.messages ?? []), ...extra];
    const all = sending ? [...ms, { id: '__typing', role: 'typing' } as Item] : ms;
    return all.reverse();
  }, [base.data, extra, sending]);

  const docNameFor = useCallback(
    (proposalId: string) => {
      const all = [...(base.data?.messages ?? []), ...extra] as Message[];
      const i = all.findIndex((m) => m.proposalId === proposalId);
      for (let j = i; j >= 0; j--) if (all[j]?.document) return all[j]!.document!.name;
      return undefined;
    },
    [base.data, extra],
  );

  async function send(raw: string, attach?: ChatDocument | null) {
    const t = raw.trim();
    if (!t || sending) return;
    const document = attach ?? doc ?? undefined;
    const tmp: Message & { pending: boolean } = {
      id: `tmp_${Date.now()}`,
      agentId: id,
      role: 'user',
      text: t,
      createdAt: new Date().toISOString(),
      pending: true,
      ...(document ? { document: { name: document.name } } : {}),
    };
    setExtra((e) => [...e, tmp]);
    setText('');
    setDoc(null);
    setSending(true);
    setSendErr('');
    try {
      const r = await api.chat(id, { text: t, document });
      const hasUser = r.messages.some((m) => m.role === 'user');
      setExtra((e) => [...e.filter((m) => m.id !== tmp.id), ...(hasUser ? [] : [{ ...tmp, pending: false }]), ...r.messages]);
      setProps((p) => ({ ...p, ...Object.fromEntries(r.proposals.map((x) => [x.id, x])) }));
    } catch (e) {
      setExtra((ex) => ex.map((m) => (m.id === tmp.id ? { ...tmp, pending: false, failed: true } : m)));
      setSendErr(errorText(e));
      if (document) setDoc(document);
    } finally {
      setSending(false);
    }
  }

  async function reject(p: Proposal) {
    try {
      const np = await api.reject(p.id);
      setProps((x) => ({ ...x, [np.id]: np }));
    } catch (e) {
      setSendErr(errorText(e));
    }
  }

  const state = base.data?.state;
  const agent = base.data?.agent;

  const renderItem = ({ item, index }: { item: Item; index: number }) => {
    if (item.role === 'typing')
      return (
        <View style={{ alignSelf: 'flex-start', flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: c.v50, borderColor: c.v100, borderWidth: 1, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 10 }} accessibilityLabel="El agente está pensando">
          <ActivityIndicator size="small" color={c.v700} />
          <T v="s" color={c.v700}>
            Revisando con el guardián…
          </T>
        </View>
      );
    const m = item as Message & { pending?: boolean; failed?: boolean };
    const prev = items[index + 1] as Message | undefined;
    const showDay = !prev || (prev.createdAt && dayLabel(prev.createdAt) !== dayLabel(m.createdAt));
    const p = m.proposalId ? props[m.proposalId] : undefined;
    return (
      <View style={{ gap: 6 }}>
        {showDay ? (
          <T v="xs" color={c.muted} center style={{ marginVertical: 6 }}>
            {dayLabel(m.createdAt)} · {timeLabel(m.createdAt)}
          </T>
        ) : null}
        {m.role === 'system' ? (
          <T v="s" color={c.muted} center>
            {m.text}
          </T>
        ) : m.role === 'user' ? (
          <View style={{ alignSelf: 'flex-end', maxWidth: '86%', gap: 4, alignItems: 'flex-end' }}>
            <View style={{ backgroundColor: c.ink, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 11, opacity: m.pending ? 0.6 : 1, gap: 8 }}>
              {m.document ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,.1)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6 }}>
                  <FileText size={16} color="#fff" />
                  <T v="s" color="#fff">
                    {m.document.name}
                  </T>
                </View>
              ) : null}
              <T color="#fff">{m.text}</T>
            </View>
            {m.failed ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Reintentar envío" onPress={() => { setExtra((e) => e.filter((x) => x.id !== m.id)); void send(m.text); }} style={{ flexDirection: 'row', gap: 4, alignItems: 'center', minHeight: 32 }}>
                <RefreshCw size={13} color={c.r700} />
                <T v="s" color={c.r700}>
                  No se envió · Reintentar
                </T>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={{ gap: 6 }}>
            <View accessibilityLabel={`El agente dice: ${m.text}`} style={{ alignSelf: 'flex-start', maxWidth: '86%', backgroundColor: c.v50, borderColor: c.v100, borderWidth: 1, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 11 }}>
              <T>{m.text}</T>
            </View>
            {m.tools?.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {m.tools.map((t, i) => (
                  <ToolChip key={i} name={t} />
                ))}
              </View>
            ) : null}
            {p ? <ProposalCard p={p} onReview={setSheet} onReject={reject} doc={docNameFor(p.id)} /> : null}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.white }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: gx, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: c.line }}>
        <BackBtn />
        <AgentAvatar agent={agent} size={40} />
        <View style={{ flex: 1 }}>
          <T w={700} numberOfLines={1}>
            {agent?.name ?? 'Agente'}
          </T>
          {state ? (
            <T v="s" color={state.paused ? c.r700 : c.g700} numberOfLines={1}>
              ● {state.paused ? 'Pausado' : 'Activo'} · modo {PROFILE_LABEL[state.rules.profile] ?? state.rules.profile}
            </T>
          ) : null}
        </View>
        <IconBtn icon={SlidersHorizontal} label="Mis reglas" onPress={() => router.push('/reglas')} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={{ flex: 1, backgroundColor: c.bg }}>
          {base.data ? (
            <FlatList
              ref={listRef}
              data={items}
              keyExtractor={(m) => m.id}
              renderItem={renderItem}
              inverted
              contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: gx, gap: 10, flexGrow: 1 }}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 60, transform: [{ scaleX: -1 }, { scaleY: -1 }] }}>
                  <AgentAvatar agent={agent} size={64} />
                  <T w={600}>Escríbele o toca una frase</T>
                </View>
              }
            />
          ) : base.error ? (
            <ErrorView error={base.error} onRetry={base.reload} />
          ) : (
            <LoadingView label="Abriendo el chat…" />
          )}
        </View>

        <View style={{ backgroundColor: c.white, borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: gc, paddingTop: 10, paddingBottom: 10, gap: 10 }}>
          {sendErr ? (
            <T v="s" color={c.r700} accessibilityLiveRegion="assertive">
              {sendErr}
            </T>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
            {SUGGESTIONS.map((s) => (
              <Chip
                key={s}
                label={s}
                icon={s === INVOICE_PHRASE ? FileText : undefined}
                onPress={() => void send(s, s === INVOICE_PHRASE ? DEMO_INVOICE : null)}
              />
            ))}
          </ScrollView>
          {doc ? (
            <View style={{ flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 6, backgroundColor: c.bg, borderRadius: 12, paddingLeft: 10, borderWidth: 1, borderColor: c.line }}>
              <FileText size={16} color={c.muted} />
              <T v="s">{doc.name}</T>
              <Pressable accessibilityRole="button" accessibilityLabel="Quitar documento" onPress={() => setDoc(null)} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <X size={16} color={c.muted} />
              </Pressable>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 52, borderRadius: 26, borderWidth: 1.5, borderColor: '#C9D3CE', paddingLeft: 4, paddingRight: 6 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Adjuntar factura de demo" onPress={() => setDoc(doc ? null : DEMO_INVOICE)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Paperclip size={20} color={doc ? c.g700 : c.muted} />
            </Pressable>
            <TextInput
              maxFontSizeMultiplier={1.3}
              value={text}
              onChangeText={setText}
              placeholder="Pregúntale a tu agente…"
              placeholderTextColor={c.faint}
              accessibilityLabel="Mensaje para tu agente"
              style={{ flex: 1, fontSize: 15, fontFamily: fonts.body[400], color: c.text, minHeight: 44 }}
              onSubmitEditing={() => void send(text)}
              returnKeyType="send"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enviar"
              disabled={!text.trim() || sending}
              onPress={() => void send(text)}
              style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.g600, alignItems: 'center', justifyContent: 'center', opacity: !text.trim() || sending ? 0.4 : 1 }}
            >
              <ArrowUp size={20} color="#fff" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      {sheet ? (
        <ApproveSheet
          proposal={sheet}
          rules={state?.rules}
          onClose={() => {
            setSheet(null);
            void base.reload();
          }}
          onResult={(r) => {
            setSheet(null);
            setProps((x) => ({ ...x, [r.proposal.id]: r.proposal }));
            openResult(r.proposal, r.receipt?.id, docNameFor(r.proposal.id));
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}
