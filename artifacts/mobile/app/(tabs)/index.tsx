import { useRouter } from 'expo-router';
import { AlertTriangle, CalendarClock, Home, PhoneMissed, Sparkles, TrendingDown, UserPlus } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { USE_MOCK } from '@/src/api';
import { TaskCard } from '@/src/components/domain';
import { TabHeader } from '@/src/components/TabHeader';
import { Card, EmptyState, ErrorState, HScroll, ListSkeleton, Row, Screen, SectionHeader, T } from '@/src/components/ui';
import { useCalls } from '@/src/features/calls';
import { useContacts, useDirectory, useInbox, useTasks } from '@/src/features/hooks';
import { useTaskActions } from '@/src/features/useTaskActions';
import { dayDiff, relative } from '@/src/i18n/format';
import { useMe } from '@/src/store/auth';
import { ENDED_STAGES, NOT_CONTACTED } from '@/src/types';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, shadow, spacing } from '@/src/theme/tokens';
import { effectiveStatus, isDueToday, isOverdue, sortTasks } from '@/src/utils/priority';
import { useTabContentInset } from '@/src/features/tabBar';

function Kpi({ label, value, tone, onPress, icon }: { label: string; value: number; tone?: 'danger'; onPress: () => void; icon: React.ReactNode }) {
  const { c, rtl } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          ...rtl.row,
          alignItems: 'center',
          gap: 10,
          paddingVertical: 10,
          ...rtl.padding({ start: 12, end: 16 }),
          borderRadius: radius.pill,
          backgroundColor: c.card,
          borderWidth: c.isDark ? 1 : 0,
          borderColor: c.border,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        shadow.raised,
      ]}
    >
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: tone === 'danger' ? c.dangerSoft : c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </View>
      <View>
        <T variant="heading" tabular color={tone === 'danger' && value > 0 ? c.danger : undefined}>
          {value}
        </T>
        <T variant="caption" muted>
          {label}
        </T>
      </View>
    </Pressable>
  );
}

export default function TodayScreen() {
  const { t } = useTranslation();
  const tabInset = useTabContentInset();
  const { c, lang } = useTheme();
  const router = useRouter();
  const { settings } = useMe();
  const { startCall } = useCalls();
  const tasks = useTasks();
  const inbox = useInbox();
  const contacts = useContacts('', 'all');
  const directory = useDirectory();
  const actions = useTaskActions();

  const now = Date.now();
  const open = useMemo(() => (tasks.data ?? []).filter((x) => effectiveStatus(x, now) === 'open'), [tasks.data, now]);
  const sorted = useMemo(() => sortTasks(open, now), [open, now]);
  const top = sorted.slice(0, 5);
  const topIds = new Set(top.map((x) => x.id));
  const todayRest = sorted.filter((x) => isDueToday(x, now) && !topIds.has(x.id));
  const overdueCount = open.filter((x) => isOverdue(x, now)).length;
  const todayCount = open.filter((x) => isDueToday(x, now)).length;
  const notContacted = (contacts.data ?? []).filter((x) => !x.lastContactedAt).length;
  const openDeals = (directory.data?.myDeals ?? []).filter((d) => !ENDED_STAGES.includes(d.stage)).length;

  const nameOf = (id: string | null) => directory.data?.contacts.find((x) => x.id === id)?.name ?? null;
  const streetOf = (id: string | null) => directory.data?.properties.find((x) => x.id === id)?.street ?? null;

  const missed = (inbox.data?.calls ?? []).filter((x) => x.missed && !x.returnedAt);
  const warnDays = settings.followUpTimeframes.exclusivityWarningDays;
  const exclusivity = (directory.data?.myDealProperties ?? []).filter((p) => {
    if (!p.exclusivityEndsAt) return false;
    const d = dayDiff(p.exclusivityEndsAt, now);
    return d >= 0 && d <= warnDays;
  });
  const lowAttention = (directory.data?.myDealProperties ?? []).filter((p) => p.status === 'active' && p.attentionScore < 30);
  const attentionCount = missed.length + exclusivity.length + lowAttention.length;

  const refreshing = tasks.isRefetching || inbox.isRefetching;
  const onRefresh = () => {
    void tasks.refetch();
    void inbox.refetch();
    void contacts.refetch();
    void directory.refetch();
  };

  return (
    <Screen>
      <TabHeader greeting title={t('m.today.title')} />
      {tasks.isLoading ? (
        <ListSkeleton rows={4} />
      ) : tasks.isError ? (
        <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void tasks.refetch()} />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: tabInset + 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />}
        >
          <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 10, paddingVertical: 6 }}>
            <Kpi label={t('dashboard.kpi.overdue')} value={overdueCount} tone="danger" icon={<AlertTriangle size={16} color={c.danger} />} onPress={() => router.push({ pathname: '/(tabs)/tasks', params: { segment: 'overdue' } })} />
            <Kpi label={t('dashboard.kpi.today')} value={todayCount} icon={<CalendarClock size={16} color={c.primary} />} onPress={() => router.push({ pathname: '/(tabs)/tasks', params: { segment: 'today' } })} />
            {USE_MOCK ? <Kpi label={t('m.contacts.notContacted')} value={notContacted} icon={<UserPlus size={16} color={c.primary} />} onPress={() => router.push({ pathname: '/(tabs)/contacts', params: { role: NOT_CONTACTED } })} /> : null}
            {USE_MOCK ? <Kpi label={t('m.contact.openDeals')} value={openDeals} icon={<Sparkles size={16} color={c.primary} />} onPress={() => router.push('/(tabs)/contacts')} /> : null}
          </HScroll>

          <SectionHeader title={t('dashboard.priorities')} />
          {top.length === 0 ? (
            <EmptyState title={t('tasks.empty')} body={t('m.today.emptyPriorities')} />
          ) : (
            <View style={{ gap: 10 }}>
              {top.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  contactName={nameOf(task.relatedContactId)}
                  propertyStreet={streetOf(task.relatedPropertyId)}
                  onComplete={actions.doComplete}
                  onSnooze={actions.openSnooze}
                />
              ))}
            </View>
          )}

          {attentionCount > 0 ? (
            <>
              <SectionHeader title={t('dashboard.attention')} />
              <View style={{ paddingHorizontal: spacing.lg, gap: 10 }}>
                {missed.map((m) => {
                  const contact = contacts.data?.find((x) => x.id === m.contactId);
                  const name = nameOf(m.contactId) ?? '';
                  return (
                    <Card key={m.id} onPress={() => router.push(`/contact/${m.contactId}?tab=timeline`)}>
                      <Row gap={12}>
                        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.dangerSoft, alignItems: 'center', justifyContent: 'center' }}>
                          <PhoneMissed size={18} color={c.danger} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <T variant="bodyStrong">{t('dashboard.missedFrom', { name })}</T>
                          <T variant="small" muted>
                            {t('m.today.missedNotReturned')} · {relative(m.at, lang)}
                          </T>
                        </View>
                        {contact ? (
                          <Pressable
                            onPress={() => startCall(contact, { returnsCommunicationId: m.id })}
                            style={{ paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: c.primary, justifyContent: 'center' }}
                          >
                            <T variant="small" color={c.onPrimary}>
                              {t('m.today.callBack')}
                            </T>
                          </Pressable>
                        ) : null}
                      </Row>
                    </Card>
                  );
                })}
                {exclusivity.map((p) => (
                  <Card key={p.id} onPress={() => router.push(`/property/${p.id}`)}>
                    <Row gap={12}>
                      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.warningSoft, alignItems: 'center', justifyContent: 'center' }}>
                        <Home size={18} color={c.warning} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <T variant="bodyStrong">{t('dashboard.exclusivityEnds', { street: p.address.street })}</T>
                        <T variant="small" muted>
                          {t('m.today.exclusivityIn', { count: dayDiff(p.exclusivityEndsAt!, now) })}
                        </T>
                      </View>
                    </Row>
                  </Card>
                ))}
                {lowAttention.map((p) => (
                  <Card key={p.id} onPress={() => router.push(`/property/${p.id}`)}>
                    <Row gap={12}>
                      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.infoSoft, alignItems: 'center', justifyContent: 'center' }}>
                        <TrendingDown size={18} color={c.info} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <T variant="bodyStrong">{t('dashboard.lowAttention', { street: p.address.street })}</T>
                        <T variant="small" muted>
                          {t('m.today.lowAttention')}
                        </T>
                      </View>
                    </Row>
                  </Card>
                ))}
              </View>
            </>
          ) : null}

          {todayRest.length > 0 ? (
            <>
              <SectionHeader title={t('dashboard.todayFollowups')} />
              <View style={{ gap: 10 }}>
                {todayRest.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    contactName={nameOf(task.relatedContactId)}
                    propertyStreet={streetOf(task.relatedPropertyId)}
                    onComplete={actions.doComplete}
                    onSnooze={actions.openSnooze}
                  />
                ))}
              </View>
            </>
          ) : null}
        </ScrollView>
      )}
      {actions.snoozeSheet}
    </Screen>
  );
}
