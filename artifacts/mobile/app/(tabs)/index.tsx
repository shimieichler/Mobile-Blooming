import { useRouter } from 'expo-router';
import { AlertTriangle, CalendarClock } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { TaskCard } from '@/src/components/domain';
import { TabHeader } from '@/src/components/TabHeader';
import { EmptyState, ErrorState, HScroll, ListSkeleton, Screen, SectionHeader, T } from '@/src/components/ui';
import { useDirectory, useTasks } from '@/src/features/hooks';
import { useTaskActions } from '@/src/features/useTaskActions';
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
  const { c } = useTheme();
  const router = useRouter();
  const tasks = useTasks();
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

  const nameOf = (id: string | null) => directory.data?.contacts.find((x) => x.id === id)?.name ?? null;
  const streetOf = (id: string | null) => directory.data?.properties.find((x) => x.id === id)?.street ?? null;

  const refreshing = tasks.isRefetching;
  const onRefresh = () => {
    void tasks.refetch();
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
