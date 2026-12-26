import { useRouter } from 'expo-router';
import { AlertTriangle, CalendarClock } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { TaskCard } from '@/src/components/domain';
import { TabHeader } from '@/src/components/TabHeader';
import { EmptyState, ErrorState, ListSkeleton, Screen, SectionHeader, T } from '@/src/components/ui';
import { useDirectory, useTasks } from '@/src/features/hooks';
import { useTaskActions } from '@/src/features/useTaskActions';
import { useShell } from '@/src/platform/hooks';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, shadow, spacing } from '@/src/theme/tokens';
import { effectiveStatus, isDueToday, isOverdue, sortTasks } from '@/src/utils/priority';
import { useTabContentInset } from '@/src/features/tabBar';
import { WORK_PAGE_BUTTON_HEIGHT, WorkPageButton } from '@/src/work/WorkBar';

function Kpi({ label, value, tone, onPress, icon }: { label: string; value: number; tone?: 'danger'; onPress: () => void; icon: React.ReactNode }) {
  const { c, rtl } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => [
        {
          ...rtl.row,
          flex: 1,
          alignItems: 'center',
          gap: 8,
          paddingVertical: 8,
          ...rtl.padding({ start: 8, end: 14 }),
          borderRadius: radius.pill,
          backgroundColor: c.card,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        shadow.raised,
      ]}
    >
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: tone === 'danger' ? c.dangerSoft : c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </View>
      <T variant="small" numberOfLines={1} style={{ flex: 1 }}>
        {label}
      </T>
      <T variant="heading" tabular color={tone === 'danger' && value > 0 ? c.danger : undefined}>
        {value}
      </T>
    </Pressable>
  );
}

function greetingKey(d = new Date()) {
  const h = d.getHours();
  if (h < 12) return 'dashboard.greet.morning';
  if (h < 18) return 'dashboard.greet.afternoon';
  return 'dashboard.greet.evening';
}

export default function TodayScreen() {
  const { t } = useTranslation();
  const tabInset = useTabContentInset();
  const { c, rtl } = useTheme();
  const router = useRouter();
  const tasks = useTasks();
  const directory = useDirectory();
  const actions = useTaskActions();
  const { user } = useMe();
  const workPage = useShell().data?.nav.sidebar.sections.flatMap((s) => s.items).find((i) => i.path === '/today');
  const canWork = !!workPage && !workPage.soon;

  const now = Date.now();
  const open = useMemo(() => (tasks.data ?? []).filter((x) => effectiveStatus(x, now) === 'open'), [tasks.data, now]);
  const sorted = useMemo(() => sortTasks(open, now), [open, now]);
  const top = sorted.slice(0, 5);
  const topIds = new Set(top.map((x) => x.id));
  const todayRest = sorted.filter((x) => isDueToday(x, now) && !topIds.has(x.id));
  const overdueCount = open.filter((x) => isOverdue(x, now)).length;
  const todayCount = open.filter((x) => isDueToday(x, now)).length;

  const nameOf = (id: string | null) => directory.data?.contacts.find((x) => x.id === id)?.name ?? null;
  const streetOf = (id: string | null) => directory.data?.properties.find((x) => x.id === id)?.street ?? null;

  const refreshing = tasks.isRefetching;
  const onRefresh = () => {
    void tasks.refetch();
    void directory.refetch();
  };

  return (
    <Screen>
      <TabHeader title={t('m.today.title')} />
      {tasks.isLoading ? (
        <ListSkeleton rows={4} />
      ) : tasks.isError ? (
        <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void tasks.refetch()} />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: tabInset + 24 + (canWork ? WORK_PAGE_BUTTON_HEIGHT : 0) }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />}
        >
          <T variant="heading" style={{ paddingHorizontal: spacing.lg, paddingTop: 4, paddingBottom: 6 }}>
            {t(greetingKey(), { name: user.name.split(' ')[0] ?? user.name })}
          </T>
          <View style={{ ...rtl.row, paddingHorizontal: spacing.lg, gap: 10, paddingVertical: 6 }}>
            <Kpi label={t('dashboard.kpi.overdue')} value={overdueCount} tone="danger" icon={<AlertTriangle size={16} color={c.danger} />} onPress={() => router.push({ pathname: '/tasks', params: { segment: 'overdue' } })} />
            <Kpi label={t('dashboard.kpi.today')} value={todayCount} icon={<CalendarClock size={16} color={c.primary} />} onPress={() => router.push({ pathname: '/tasks', params: { segment: 'today' } })} />
          </View>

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
      {canWork ? <WorkPageButton label={workPage.label} bottomInset={tabInset} /> : null}
      {actions.snoozeSheet}
    </Screen>
  );
}
