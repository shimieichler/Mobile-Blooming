import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform } from 'react-native';
import { SnoozeSheet } from '@/src/components/domain';
import { useToast } from '@/src/components/ui';
import { useDirectory, useTaskMutations } from '@/src/features/hooks';
import type { Task } from '@/src/types';
import { errorKey } from '@/src/utils/errorKey';

/** Shared complete/snooze behaviour for task lists: toasts, chained-task notice, snooze sheet. */
export function useTaskActions() {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const { complete, snooze, reopen, claim } = useTaskMutations();
  const directory = useDirectory();
  const [snoozing, setSnoozing] = useState<Task | null>(null);

  const whoFor = useCallback(
    (task: Task) => {
      if (task.assigneeName) return task.assigneeName;
      if (task.assigneeId) return directory.data?.users.find((u) => u.id === task.assigneeId)?.name ?? t('m.common.me');
      return task.assignedRole ? t(`enum.role.${task.assignedRole}`) : '';
    },
    [directory.data, t],
  );

  const doComplete = useCallback(
    function completeTask(task: Task, withChildren?: boolean) {
      complete.mutate({ task, withChildren: withChildren === true }, {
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
              onPress: () => reopen.mutate(task.id, { onError: (e) => toast.show(t(errorKey(e)), 'error') }),
            });
          }
        },
        onError: (e) => {
          if ((e as { code?: string }).code !== 'needs_confirm') return toast.show(t(errorKey(e)), 'error');
          const all = () => completeTask(task, true);
          if (Platform.OS === 'web') {
            // eslint-disable-next-line no-alert
            if (window.confirm(t('m.task.completeAllBody'))) all();
            return;
          }
          Alert.alert(t('m.task.completeAllTitle'), t('m.task.completeAllBody'), [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('m.task.completeAll'), onPress: all },
          ]);
        },
      });
    },
    [complete, reopen, router, t, toast, whoFor],
  );

  const doSnooze = useCallback(
    (task: Task, until: Date) => {
      snooze.mutate(
        { task, until: until.toISOString() },
        {
          onSuccess: () => toast.show(t('tasks.snoozedToast'), 'success'),
          onError: (e) => toast.show(t(errorKey(e)), 'error'),
        },
      );
    },
    [snooze, t, toast],
  );

  const doClaim = useCallback(
    (task: Task) => {
      claim.mutate(task.id, {
        onSuccess: () => toast.show(t('m.task.claimed'), 'success'),
        onError: (e) => toast.show(t(errorKey(e)), 'error'),
      });
    },
    [claim, t, toast],
  );

  const sheet = (
    <SnoozeSheet visible={!!snoozing} onClose={() => setSnoozing(null)} onPick={(d) => snoozing && doSnooze(snoozing, d)} />
  );

  return { doComplete, doClaim, claiming: claim.isPending, openSnooze: setSnoozing, doSnooze, reopen, snoozeSheet: sheet, whoFor };
}
