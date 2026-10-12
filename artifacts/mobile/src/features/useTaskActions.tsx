import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SnoozeSheet } from '@/src/components/domain';
import { useToast } from '@/src/components/ui';
import { useDirectory, useTaskMutations } from '@/src/features/hooks';
import type { Task } from '@/src/types';

/** Shared complete/snooze behaviour for task lists: toasts, chained-task notice, snooze sheet. */
export function useTaskActions() {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const { complete, snooze, reopen } = useTaskMutations();
  const directory = useDirectory();
  const [snoozing, setSnoozing] = useState<Task | null>(null);

  const whoFor = useCallback(
    (task: Task) => {
      if (task.assigneeId) return directory.data?.users.find((u) => u.id === task.assigneeId)?.name ?? t('m.common.me');
      return task.assignedRole ? t(`enum.role.${task.assignedRole}`) : '';
    },
    [directory.data, t],
  );

  const doComplete = useCallback(
    (task: Task) => {
      complete.mutate(task.id, {
        onSuccess: (res) => {
          if (res.nextTask) {
            const next = res.nextTask;
            toast.show(t('tasks.nextCreated', { title: next.title, who: whoFor(next) }), 'success', {
              label: t('m.task.openNext'),
              onPress: () => router.push(`/task/${next.id}`),
            });
          } else {
            toast.show(t('tasks.completedToast'), 'success', {
              label: t('common.undo'),
              onPress: () => reopen.mutate(task.id),
            });
          }
        },
        onError: () => toast.show(t('common.error'), 'error'),
      });
    },
    [complete, reopen, router, t, toast, whoFor],
  );

  const doSnooze = useCallback(
    (task: Task, until: Date) => {
      snooze.mutate(
        { id: task.id, until: until.toISOString() },
        {
          onSuccess: () => toast.show(t('tasks.snoozedToast'), 'success'),
          onError: () => toast.show(t('common.error'), 'error'),
        },
      );
    },
    [snooze, t, toast],
  );

  const sheet = (
    <SnoozeSheet visible={!!snoozing} onClose={() => setSnoozing(null)} onPick={(d) => snoozing && doSnooze(snoozing, d)} />
  );

  return { doComplete, openSnooze: setSnoozing, doSnooze, reopen, snoozeSheet: sheet, whoFor };
}
