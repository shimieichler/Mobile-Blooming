import { useRouter } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, MessageCircle, MessageSquare, Phone, PhoneMissed } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { USE_MOCK } from '@/src/api';
import type { InboxThread } from '@/src/api/endpoints';
import { SoonScreen } from '@/src/components/SoonScreen';
import { TabHeader } from '@/src/components/TabHeader';
import { Avatar, Badge, Divider, EmptyState, ErrorState, ListSkeleton, Row, Screen, SegmentedControl, T } from '@/src/components/ui';
import { useCalls } from '@/src/features/calls';
import { useContacts, useDirectory, useInbox } from '@/src/features/hooks';
import { durationMin, relative } from '@/src/i18n/format';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import type { Communication } from '@/src/types';
import { useTabContentInset } from '@/src/features/tabBar';

type Seg = 'all' | 'calls' | 'messages';
type Item = { kind: 'call'; call: Communication; at: number; urgent: boolean } | { kind: 'thread'; thread: InboxThread; at: number; urgent: boolean };

export default function InboxRoute() {
  const { t } = useTranslation();
  return USE_MOCK ? <InboxScreen /> : <SoonScreen header={<TabHeader title={t('m.inbox.title')} />} />;
}

function InboxScreen() {
  const { t } = useTranslation();
  const tabInset = useTabContentInset();
  const { c, lang, mirror, rtl } = useTheme();
  const router = useRouter();
  const { startCall } = useCalls();
  const inbox = useInbox();
  const directory = useDirectory();
  const contacts = useContacts('', 'all');
  const [seg, setSeg] = useState<Seg>('all');

  const nameOf = (id: string) => directory.data?.contacts.find((x) => x.id === id)?.name ?? '';

  const items = useMemo<Item[]>(() => {
    const calls: Item[] = (inbox.data?.calls ?? []).map((call) => ({ kind: 'call', call, at: new Date(call.at).getTime(), urgent: call.missed && !call.returnedAt }));
    const threads: Item[] = (inbox.data?.threads ?? []).map((thread) => ({ kind: 'thread', thread, at: new Date(thread.lastMessage.at).getTime(), urgent: thread.unreadCount > 0 }));
    const all = seg === 'calls' ? calls : seg === 'messages' ? threads : [...calls, ...threads];
    return all.sort((a, b) => (a.urgent !== b.urgent ? (a.urgent ? -1 : 1) : b.at - a.at));
  }, [inbox.data, seg]);

  const missedCount = (inbox.data?.calls ?? []).filter((x) => x.missed && !x.returnedAt).length;
  const unreadCount = (inbox.data?.threads ?? []).reduce((a, x) => a + x.unreadCount, 0);

  const renderItem = ({ item }: { item: Item }) => {
    if (item.kind === 'call') {
      const call = item.call;
      const name = nameOf(call.contactId);
      const contact = contacts.data?.find((x) => x.id === call.contactId);
      const missed = call.missed && !call.returnedAt;
      return (
        <Pressable
          onPress={() => router.push(`/contact/${call.contactId}?tab=timeline`)}
          style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 12, paddingHorizontal: spacing.lg, paddingVertical: 12, backgroundColor: pressed ? c.primarySoft : missed ? c.card : 'transparent' })}
        >
          <Avatar name={name} size={44} />
          <View style={{ flex: 1, gap: 3 }}>
            <T variant={missed ? 'bodyStrong' : 'body'} numberOfLines={1}>
              {name}
            </T>
            <Row gap={6}>
              {missed ? (
                <PhoneMissed size={14} color={c.danger} />
              ) : call.direction === 'in' ? (
                <ArrowDownLeft size={14} color={c.textMuted} style={mirror} />
              ) : (
                <ArrowUpRight size={14} color={c.textMuted} style={mirror} />
              )}
              <T variant="small" color={missed ? c.danger : c.textMuted}>
                {missed ? t('m.inbox.missedCall') : call.direction === 'in' ? t('m.inbox.incoming') : t('m.inbox.outgoing')}
                {!missed && call.durationSec ? ` · ${t('m.timeline.duration', { minutes: durationMin(call.durationSec) })}` : ''}
                {call.missed && call.returnedAt ? ` · ${t('m.timeline.returned')}` : ''}
              </T>
              <T variant="small" muted>
                · {relative(call.at, lang)}
              </T>
            </Row>
          </View>
          {missed && contact ? (
            <Pressable
              onPress={() => startCall(contact, { returnsCommunicationId: call.id })}
              accessibilityLabel={t('m.today.callBack')}
              style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 })}
            >
              <Phone size={14} color={c.onPrimary} />
              <T variant="small" color={c.onPrimary}>
                {t('m.today.callBack')}
              </T>
            </Pressable>
          ) : null}
        </Pressable>
      );
    }
    const th = item.thread;
    const name = nameOf(th.contactId);
    const unread = th.unreadCount > 0;
    return (
      <Pressable
        onPress={() => router.push(`/contact/${th.contactId}/sms`)}
        style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 12, paddingHorizontal: spacing.lg, paddingVertical: 12, backgroundColor: pressed ? c.primarySoft : unread ? c.card : 'transparent' })}
      >
        <Avatar name={name} size={44} />
        <View style={{ flex: 1, gap: 3 }}>
          <Row gap={6}>
            <T variant={unread ? 'bodyStrong' : 'body'} numberOfLines={1} style={{ flexShrink: 1 }}>
              {name}
            </T>
            <MessageSquare size={13} color={c.textMuted} />
          </Row>
          <T variant="small" muted numberOfLines={1}>
            {th.lastMessage.direction === 'out' ? `${t('contact.dir.out')}: ` : ''}
            {th.lastMessage.body}
          </T>
        </View>
        <View style={{ alignItems: rtl.alignEnd, gap: 6 }}>
          <T variant="caption" muted>
            {relative(th.lastMessage.at, lang)}
          </T>
          {unread ? <Badge label={String(th.unreadCount)} tone="primary" solid /> : th.lastMessage.status === 'failed' ? <Badge label={t('m.sms.failed')} tone="danger" /> : null}
        </View>
      </Pressable>
    );
  };

  return (
    <Screen>
      <TabHeader title={t('m.inbox.title')} />
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: 8 }}>
        <SegmentedControl
          value={seg}
          onChange={setSeg}
          options={[
            { value: 'all', label: t('m.inbox.all'), count: missedCount + unreadCount, tone: missedCount ? 'danger' : undefined },
            { value: 'calls', label: t('m.inbox.calls'), count: missedCount, tone: 'danger' },
            { value: 'messages', label: t('m.inbox.messages'), count: unreadCount },
          ]}
        />
      </View>
      {inbox.isLoading ? (
        <ListSkeleton />
      ) : inbox.isError ? (
        <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void inbox.refetch()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(x) => (x.kind === 'call' ? `c_${x.call.id}` : `t_${x.thread.contactId}`)}
          renderItem={renderItem}
          ItemSeparatorComponent={() => <Divider style={rtl.margin({ start: 72 })} />}
          contentContainerStyle={{ paddingBottom: tabInset + 24 }}
          refreshControl={<RefreshControl refreshing={inbox.isRefetching} onRefresh={() => void inbox.refetch()} tintColor={c.primary} />}
          ListEmptyComponent={<EmptyState icon={<MessageCircle size={24} color={c.primary} />} title={t('m.inbox.empty')} body={t('m.inbox.emptyBody')} />}
        />
      )}
    </Screen>
  );
}
