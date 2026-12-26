import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlertCircle, Check, CheckCheck, MessageSquareText, Phone, Send } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { USE_MOCK } from '@/src/api';
import { DayHeader } from '@/src/components/domain';
import { SoonScreen } from '@/src/components/SoonScreen';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { EmptyState, HScroll, IconButton, Input, ListSkeleton, Pill, Screen, T } from '@/src/components/ui';
import { useCalls } from '@/src/features/calls';
import { useCommunications, useContact, useSmsMutations } from '@/src/features/hooks';
import { dayKey, time } from '@/src/i18n/format';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import type { Communication } from '@/src/types';

type Row = { kind: 'day'; key: string; at: string } | { kind: 'msg'; key: string; msg: Communication };

export default function SmsThreadRoute() {
  const { t } = useTranslation();
  return USE_MOCK ? <SmsThreadScreen /> : <SoonScreen header={<ScreenHeader title={t('m.sms.title')} />} />;
}

function SmsThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { c, lang, font, rtl, mirror } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { startCall } = useCalls();
  const contactQ = useContact(id);
  const comms = useCommunications(id);
  const { send, retry, markRead } = useSmsMutations(id);
  const [draft, setDraft] = useState('');

  const contact = contactQ.data?.contact;
  const sms = useMemo(() => (comms.data ?? []).filter((x) => x.channel === 'sms'), [comms.data]);

  useEffect(() => {
    if (sms.some((m) => m.direction === 'in' && !m.read)) markRead.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sms.length]);

  // Inverted list: newest first, day headers placed after (visually above) each day's messages.
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (let i = 0; i < sms.length; i++) {
      const m = sms[i]!;
      out.push({ kind: 'msg', key: m.id, msg: m });
      const next = sms[i + 1];
      if (!next || dayKey(next.at) !== dayKey(m.at)) out.push({ kind: 'day', key: `d_${dayKey(m.at)}`, at: m.at });
    }
    return out;
  }, [sms]);

  const optedOut = contact?.preferences.doNotContact || (contact && !contact.preferences.channels.includes('sms'));
  const canSend = !!draft.trim() && !optedOut && !!contact?.phones.length;

  const doSend = (text: string) => {
    const body = text.trim();
    if (!body || optedOut) return;
    setDraft('');
    send.mutate({ body, localId: `local_${Date.now()}` });
  };

  const templates = ['m.sms.tpl1', 'm.sms.tpl2', 'm.sms.tpl3', 'm.sms.tpl4', 'm.sms.tpl5'];
  const name = contact ? `${contact.firstName} ${contact.lastName}` : '';

  const renderRow = ({ item }: { item: Row }) => {
    if (item.kind === 'day') return <DayHeader at={item.at} />;
    const m = item.msg;
    const out = m.direction === 'out';
    return (
      <View style={{ alignItems: out ? rtl.alignEnd : rtl.alignStart, paddingHorizontal: spacing.lg, marginVertical: 3 }}>
        <Pressable
          onPress={m.status === 'failed' ? () => retry.mutate(m) : undefined}
          style={{
            maxWidth: '80%',
            paddingHorizontal: 14,
            paddingVertical: 9,
            borderRadius: 20,
            backgroundColor: out ? (m.status === 'failed' ? c.dangerSoft : c.primary) : c.card,
            ...rtl.radius({ bottomEnd: out ? 6 : 20, bottomStart: out ? 20 : 6 }),
            borderWidth: out ? 0 : 1,
            borderColor: c.border,
          }}
        >
          <T color={out ? (m.status === 'failed' ? c.danger : c.onPrimary) : c.text}>{m.body}</T>
          <View style={{ ...rtl.row, alignItems: 'center', gap: 4, justifyContent: 'flex-end', marginTop: 3 }}>
            <T variant="caption" color={out ? (m.status === 'failed' ? c.danger : 'rgba(255,255,255,0.75)') : c.textMuted}>
              {time(m.at, lang)}
            </T>
            {out ? (
              m.status === 'pending' ? (
                <ActivityIndicator size={10} color="rgba(255,255,255,0.8)" />
              ) : m.status === 'failed' ? (
                <AlertCircle size={12} color={c.danger} />
              ) : m.status === 'delivered' ? (
                <CheckCheck size={12} color="rgba(255,255,255,0.85)" />
              ) : (
                <Check size={12} color="rgba(255,255,255,0.85)" />
              )
            ) : null}
          </View>
          {m.status === 'failed' ? (
            <T variant="caption" color={c.danger} style={[font('600'), { marginTop: 2 }]}>
              {t('m.sms.failed')} · {t('m.sms.retry')}
            </T>
          ) : null}
        </Pressable>
      </View>
    );
  };

  return (
    <Screen>
      <ScreenHeader
        title={name || t('m.sms.title')}
        subtitle={contact?.phones.find((p) => p.primary)?.number ?? contact?.phones[0]?.number}
        onBack={() => (router.canGoBack() ? router.back() : router.replace(`/contact/${id}`))}
        right={contact ? <IconButton label={t('contact.call')} icon={<Phone size={22} color={c.text} />} onPress={() => startCall(contact)} /> : undefined}
      />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {comms.isLoading ? (
          <ListSkeleton rows={4} />
        ) : (
          <FlatList
            inverted
            data={rows}
            keyExtractor={(r) => r.key}
            renderItem={renderRow}
            contentContainerStyle={{ paddingVertical: 10, flexGrow: 1, justifyContent: 'flex-end' }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={{ transform: [{ scaleY: -1 }] }}>
                <EmptyState icon={<MessageSquareText size={24} color={c.primary} />} title={t('m.sms.empty')} body={t('m.sms.emptyBody')} />
              </View>
            }
          />
        )}

        {optedOut ? (
          <View style={{ margin: spacing.lg, padding: 12, borderRadius: radius.card, backgroundColor: c.dangerSoft }}>
            <T variant="small" color={c.danger}>
              {t('m.sms.optOut')}
            </T>
          </View>
        ) : (
          <View style={{ borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.bg, paddingBottom: Math.max(insets.bottom, 8) }}>
            <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 8, paddingVertical: 8 }} keyboardShouldPersistTaps="handled">
              {templates.map((k) => (
                <Pill key={k} label={t(k, { name: contact?.firstName ?? '' })} size="sm" onPress={() => setDraft(t(k, { name: contact?.firstName ?? '' }))} />
              ))}
            </HScroll>
            <View style={{ ...rtl.row, gap: 8, alignItems: 'flex-end', paddingHorizontal: spacing.lg }}>
              <Input value={draft} onChangeText={setDraft} placeholder={t('m.sms.placeholder')} multiline containerStyle={{ flex: 1, maxHeight: 120 }} />
              <IconButton label={t('m.sms.send')} icon={<Send size={20} color={c.onPrimary} style={mirror} />} variant="primary" disabled={!canSend} onPress={() => doSend(draft)} />
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}
