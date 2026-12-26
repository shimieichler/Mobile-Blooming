import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { taskTypeIcon } from '@/src/components/domain';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Button, ErrorState, HScroll, Input, ListSkeleton, Pill, Screen, T, useToast } from '@/src/components/ui';
import type { TaskEdit } from '@/src/api/endpoints';
import { useTask, useTaskMutations } from '@/src/features/hooks';
import { dateShort, dateTime, time } from '@/src/i18n/format';
import { useChoices } from '@/src/platform/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import type { Task } from '@/src/types';
import { dayChoices, timeChoices } from '@/src/utils/dueChoices';
import { errorKey } from '@/src/utils/errorKey';

export default function EditTaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const q = useTask(id);
  if (q.data) return <EditForm task={q.data.task} />;
  return (
    <Screen>
      <ScreenHeader close title={t('m.task.editTitle')} />
      {q.isError ? <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void q.refetch()} /> : <ListSkeleton rows={3} />}
    </Screen>
  );
}

function EditForm({ task }: { task: Task }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { update } = useTaskMutations();
  const taskTypes = useChoices('taskTypes');
  const priorities = useChoices('taskPriorities');
  // The saved task the form started from, kept even if the task refreshes behind it.
  const [saved] = useState(task);
  const [base] = useState<TaskEdit>({ type: task.type, title: task.title, description: task.description, dueAt: task.dueAt, priorityBand: task.priorityBand });
  const [draft, setDraft] = useState(base);
  const set = (patch: Partial<TaskEdit>) => setDraft((d) => ({ ...d, ...patch }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(base);
  // Without a due date nothing is chosen, and the choices start from tomorrow at 10.
  const [start] = useState(() => new Date(new Date().setHours(34, 0, 0, 0)).toISOString());
  const choices = (of: typeof dayChoices | typeof timeChoices) => of(draft.dueAt ?? start, base.dueAt ?? start).map((d) => ({ ...d, selected: !!draft.dueAt && d.selected }));
  const days = choices(dayChoices);
  const times = choices(timeChoices);

  const save = () =>
    update.mutate(
      { base: saved, edit: { ...draft, title: draft.title.trim(), description: draft.description?.trim() || null } },
      {
        onSuccess: () => {
          toast.show(t('m.task.updated'), 'success');
          router.back();
        },
        onError: (e) => toast.show(t(errorKey(e)), 'error'),
      },
    );

  const label = (text: string) => (
    <T variant="label" muted style={{ marginBottom: 8 }}>
      {text}
    </T>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader close title={t('m.task.editTitle')} />
      <KeyboardAwareScrollViewCompat contentContainerStyle={{ padding: spacing.lg, gap: 16, paddingBottom: 24 }} bottomOffset={24} style={{ flex: 1 }}>
        <View>
          {label(t('common.type'))}
          <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
            {taskTypes.map(({ key: ty, label: name }) => (
              <Pill key={ty} label={name} icon={taskTypeIcon(ty, draft.type === ty ? c.onPrimary : c.textMuted, 14)} selected={draft.type === ty} onPress={() => set({ type: ty })} />
            ))}
          </View>
        </View>
        <View>
          {label(t('common.title'))}
          <Input value={draft.title} onChangeText={(title) => set({ title })} accessibilityLabel={t('common.title')} />
        </View>
        <View>
          {label(t('common.description'))}
          <Input value={draft.description ?? ''} onChangeText={(description) => set({ description: description || null })} multiline accessibilityLabel={t('common.description')} />
        </View>
        <View>
          {label(`${t('m.task.due')} · ${draft.dueAt ? dateTime(draft.dueAt, lang) : t('m.task.noDue')}`)}
          <HScroll contentContainerStyle={{ gap: 8 }}>
            {days.map((d) => (
              <Pill key={d.iso} label={dateShort(d.iso, lang, false)} selected={d.selected} onPress={() => set({ dueAt: d.iso })} />
            ))}
          </HScroll>
          <HScroll contentContainerStyle={{ gap: 8 }} style={{ marginTop: 8 }}>
            {times.map((d) => (
              <Pill key={d.iso} label={time(d.iso, lang)} selected={d.selected} onPress={() => set({ dueAt: d.iso })} />
            ))}
          </HScroll>
        </View>
        <View>
          {label(t('common.priority'))}
          <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
            {priorities.map(({ key: b, label: name }) => (
              <Pill key={b} label={name} selected={draft.priorityBand === b} onPress={() => set({ priorityBand: b })} />
            ))}
          </View>
        </View>
      </KeyboardAwareScrollViewCompat>
      <View style={{ padding: spacing.lg, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: c.border }}>
        <Button title={t('common.save')} fullWidth size="lg" disabled={!dirty || !draft.title.trim()} loading={update.isPending} onPress={save} />
      </View>
    </View>
  );
}
