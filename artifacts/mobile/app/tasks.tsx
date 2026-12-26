import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckSquare, ListTree, Plus, Search, SlidersHorizontal } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TaskCard } from '@/src/components/domain';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Button, EmptyState, ErrorState, IconButton, Input, ListSkeleton, Pill, Screen, SegmentedControl, Sheet, T } from '@/src/components/ui';
import { useDirectory, useTasks } from '@/src/features/hooks';
import { useTaskActions } from '@/src/features/useTaskActions';
import { useDebounced } from '@/src/features/useDebounced';
import { useChoices } from '@/src/platform/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import type { PriorityBand, Task, TaskType } from '@/src/types';
import { segmentOf, sortTasks, type TaskSegment } from '@/src/utils/priority';

const SEGMENTS: TaskSegment[] = ['overdue', 'today', 'upcoming', 'snoozed', 'done'];

export default function TasksScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { c, rtl } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ segment?: string }>();
  const tasks = useTasks();
  const directory = useDirectory();
  const actions = useTaskActions();
  const taskTypes = useChoices('taskTypes');
  const priorities = useChoices('taskPriorities');

  const [segment, setSegment] = useState<TaskSegment>('today');
  const [query, setQuery] = useState('');
  const q = useDebounced(query, 250).trim().toLowerCase();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [types, setTypes] = useState<Set<TaskType>>(new Set());
  const [bands, setBands] = useState<Set<PriorityBand>>(new Set());

  useEffect(() => {
    if (params.segment && (SEGMENTS as string[]).includes(params.segment)) setSegment(params.segment as TaskSegment);
  }, [params.segment]);

  const now = Date.now();
  const nameOf = (id: string | null) => directory.data?.contacts.find((x) => x.id === id)?.name ?? null;
  const streetOf = (id: string | null) => directory.data?.properties.find((x) => x.id === id)?.street ?? null;

  const filtered = useMemo(() => {
    const all = tasks.data ?? [];
    return all.filter((x) => {
      if (types.size && !types.has(x.type)) return false;
      if (bands.size && !bands.has(x.priorityBand)) return false;
      if (q) {
        const hay = `${x.title} ${x.description ?? ''} ${nameOf(x.relatedContactId) ?? x.relatedTitle ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks.data, types, bands, q, directory.data]);

  const counts = useMemo(() => {
    const m: Record<TaskSegment, number> = { overdue: 0, today: 0, upcoming: 0, snoozed: 0, done: 0 };
    for (const x of filtered) m[segmentOf(x, now)]++;
    return m;
  }, [filtered, now]);

  const list = useMemo(() => {
    const seg = filtered.filter((x) => segmentOf(x, now) === segment);
    if (segment === 'done') return [...seg].sort((a, b) => new Date(b.completedAt ?? 0).getTime() - new Date(a.completedAt ?? 0).getTime());
    if (segment === 'snoozed') return [...seg].sort((a, b) => new Date(a.snoozedUntil ?? 0).getTime() - new Date(b.snoozedUntil ?? 0).getTime());
    return sortTasks(seg, now);
  }, [filtered, segment, now]);

  const activeFilters = types.size + bands.size;
  const toggle = <V,>(set: Set<V>, v: V, setter: (s: Set<V>) => void) => {
    const n = new Set(set);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    setter(n);
  };

  const renderItem = ({ item }: { item: Task }) => (
    <TaskCard
      task={item}
      contactName={nameOf(item.relatedContactId)}
      propertyStreet={streetOf(item.relatedPropertyId)}
      onComplete={segment === 'done' ? undefined : actions.doComplete}
      onSnooze={segment === 'done' ? undefined : actions.openSnooze}
      onClaim={actions.doClaim}
    />
  );

  // Scrolls away with the tasks; only the page's own header stays.
  const top = (
    <View style={{ paddingHorizontal: spacing.lg, gap: 10, paddingBottom: 2 }}>
      <View style={{ ...rtl.row, gap: 8, alignItems: 'center' }}>
        <Input
          compact
          value={query}
          onChangeText={setQuery}
          onClear={() => setQuery('')}
          placeholder={t('m.common.search')}
          leading={<Search size={16} color={c.textMuted} />}
          containerStyle={{ flex: 1 }}
          returnKeyType="search"
        />
        <IconButton
          size={36}
          label={t('m.tasks.filters')}
          icon={<SlidersHorizontal size={17} color={activeFilters ? c.onPrimary : c.text} />}
          variant={activeFilters ? 'primary' : 'soft'}
          onPress={() => setFiltersOpen(true)}
          badge={activeFilters || undefined}
        />
        <IconButton size={36} label={t('m.list.lists')} icon={<ListTree size={17} color={c.text} />} variant="soft" onPress={() => router.push('/list/tasks')} />
      </View>
      <SegmentedControl
        scrollable
        value={segment}
        onChange={setSegment}
        options={SEGMENTS.map((s) => ({ value: s, label: t(`tasks.state.${s}`), count: counts[s], tone: s === 'overdue' ? 'danger' : undefined }))}
      />
    </View>
  );

  return (
    <Screen>
      <ScreenHeader
        title={t('tasks.title')}
        right={<IconButton label={t('tasks.newTask')} icon={<Plus size={24} color={c.text} />} onPress={() => router.push('/task/new')} />}
      />
      <FlatList
        data={tasks.isSuccess ? list : []}
        ListHeaderComponent={top}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(x) => x.id}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24, gap: 10 }}
        refreshControl={<RefreshControl refreshing={tasks.isRefetching} onRefresh={() => void tasks.refetch()} tintColor={c.primary} />}
        ListEmptyComponent={
          tasks.isLoading ? (
            <ListSkeleton />
          ) : tasks.isError ? (
            <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void tasks.refetch()} />
          ) : activeFilters || q ? (
            <EmptyState
              icon={<CheckSquare size={24} color={c.primary} />}
              title={t('m.tasks.noMatch')}
              body={t('m.tasks.noMatchBody')}
              action={
                activeFilters ? (
                  <Button
                    title={t('m.tasks.clearFilters')}
                    variant="secondary"
                    onPress={() => {
                      setTypes(new Set());
                      setBands(new Set());
                    }}
                  />
                ) : undefined
              }
            />
          ) : (
            <EmptyState icon={<CheckSquare size={24} color={c.primary} />} title={t('tasks.empty')} body={t('tasks.emptyBody')} action={<Button title={t('tasks.newTask')} variant="secondary" onPress={() => router.push('/task/new')} />} />
          )
        }
      />

      <Sheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t('m.tasks.filters')}
        footer={
          <View style={{ ...rtl.row, gap: 10 }}>
            <Button
              title={t('m.tasks.clearFilters')}
              variant="outline"
              style={{ flex: 1 }}
              onPress={() => {
                setTypes(new Set());
                setBands(new Set());
              }}
            />
            <Button title={t('m.tasks.apply')} style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} />
          </View>
        }
      >
        <T variant="label" muted style={{ marginBottom: 8 }}>
          {t('m.tasks.type')}
        </T>
        <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {taskTypes.map(({ key: ty, label }) => (
            <Pill key={ty} label={label} selected={types.has(ty)} onPress={() => toggle(types, ty, setTypes)} size="sm" />
          ))}
        </View>
        <T variant="label" muted style={{ marginBottom: 8 }}>
          {t('m.tasks.priority')}
        </T>
        <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {priorities.map(({ key: b, label }) => (
            <Pill key={b} label={label} selected={bands.has(b)} onPress={() => toggle(bands, b, setBands)} size="sm" />
          ))}
        </View>
      </Sheet>
      {actions.snoozeSheet}
    </Screen>
  );
}
