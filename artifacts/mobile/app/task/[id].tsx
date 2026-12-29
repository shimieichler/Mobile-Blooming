import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlarmClock, Check, FileSignature, Pencil, Phone, RotateCcw } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PriorityBadge, taskTypeIcon } from '@/src/components/domain';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, KV, ListSkeleton, Screen, T, useToast } from '@/src/components/ui';
import { useCalls } from '@/src/features/calls';
import { useTask } from '@/src/features/hooks';
import { useTaskActions } from '@/src/features/useTaskActions';
import { dateTime, dueLabel, relative } from '@/src/i18n/format';
import { usePage, useWord } from '@/src/platform/hooks';
import { TaskActivity, TaskNotes, TaskRelated } from '@/src/platform/TaskParts';
import { rowOf } from '@/src/platform/values';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { errorKey } from '@/src/utils/errorKey';
import { effectiveStatus, isOverdue } from '@/src/utils/priority';

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { startCall } = useCalls();
  const q = useTask(id);
  const actions = useTaskActions();
  const word = useWord();
  const ctx = { type: 'task', id };
  const page = usePage({ ctx });
  const row = rowOf(page.data, id);

  if (q.isLoading) {
    return (
      <Screen>
        <ScreenHeader />
        <ListSkeleton rows={3} />
      </Screen>
    );
  }
  if (q.isError || !q.data) {
    const code = (q.error as { code?: string } | null)?.code;
    const notFound = code === 'not_found' || code === 'forbidden';
    return (
      <Screen>
        <ScreenHeader />
        {notFound ? <EmptyState title={t('m.task.notFound')} /> : <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void q.refetch()} />}
      </Screen>
    );
  }

  const { task, contact } = q.data;
  const status = effectiveStatus(task);
  const overdue = isOverdue(task);
  const due = task.dueAt && dueLabel(task.dueAt, lang, { today: t('common.today'), tomorrow: t('m.newTask.tomorrow'), yesterday: t('m.timeline.yesterday') });

  const confirmComplete = () => {
    if (task.signatureStatus === 'pending') {
      Alert.alert(t('m.task.completeAnywayTitle'), t('m.task.completeAnywayBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('m.task.completeAnyway'), style: 'destructive', onPress: () => actions.doComplete(task) },
      ]);
      return;
    }
    actions.doComplete(task);
  };

  return (
    <Screen>
      <ScreenHeader right={status !== 'done' && task.can?.edit !== false ? <IconButton label={t('m.task.edit')} icon={<Pencil size={20} color={c.text} />} onPress={() => router.push(`/task/${task.id}/edit`)} /> : undefined} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 120, gap: 14 }}>
        <View style={{ ...rtl.row, alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <PriorityBadge band={task.priorityBand} urgency={task.urgency} />
          <Badge label={word('taskTypes', task.type)} icon={taskTypeIcon(task.type, c.textMuted, 13)} />
          {status === 'done' ? <Badge label={t('tasks.state.done')} tone="success" /> : status === 'snoozed' ? <Badge label={t('tasks.state.snoozed')} tone="info" /> : overdue ? <Badge label={t('tasks.state.overdue')} tone="danger" /> : null}
          {task.signatureStatus !== 'none' ? <Badge label={t(`enum.signature.${task.signatureStatus}`)} tone={task.signatureStatus === 'signed' ? 'success' : 'warning'} icon={<FileSignature size={13} color={c.textMuted} />} /> : null}
        </View>
        <T variant="title">{task.title}</T>

        <Card>
          <KV label={t('m.task.due')} value={task.dueAt ? `${due} · ${dateTime(task.dueAt, lang)}` : t('m.task.noDue')} />
          {status === 'snoozed' && task.snoozedUntil ? <KV label={t('tasks.snoozedUntil')} value={dateTime(task.snoozedUntil, lang)} /> : null}
          {status === 'done' && task.completedAt ? <KV label={t('m.tasks.completedAt', { when: relative(task.completedAt, lang) })} value="" /> : null}
          <KV label={t('common.assignee')} value={task.assigneeId ? actions.whoFor(task) : t('m.task.assignedToRole', { role: task.assignedRole ? t(`enum.role.${task.assignedRole}`) : '' })} />
          {status !== 'done' && !task.assigneeId && task.can?.claim !== false ? <Button title={t('m.task.claim')} variant="secondary" size="sm" loading={actions.claiming} onPress={() => actions.doClaim(task)} /> : null}
          <View style={{ ...rtl.row, alignItems: 'center', gap: 6, marginTop: 8 }}>
            <T variant="small" muted>
              {task.createdByName ? t('m.task.createdBy', { name: task.createdByName }) : t('m.task.createdAuto')}
            </T>
          </View>
        </Card>

        {task.summary ? (
          <Card style={{ backgroundColor: c.primarySoft }}>
            <T variant="small">{task.summary}</T>
          </Card>
        ) : null}

        {contact && !contact.preferences.doNotContact && contact.phones.length ? (
          <Button title={`${t('contact.call')} · ${contact.firstName} ${contact.lastName}`} variant="secondary" fullWidth icon={<Phone size={17} color={c.primary} />} onPress={() => startCall(contact, { task })} />
        ) : null}
        {page.data && row ? (
          <>
            <TaskRelated page={page.data} row={row} ctx={ctx} />
            <TaskNotes page={page.data} row={row} ctx={ctx} />
            <TaskActivity page={page.data} ctx={ctx} />
          </>
        ) : page.isError ? (
          <Button title={t('common.retry')} variant="secondary" fullWidth onPress={() => void page.refetch()} />
        ) : (
          <ListSkeleton rows={2} />
        )}
      </ScrollView>

      <View style={{ position: 'absolute', left: spacing.md, right: spacing.md, bottom: insets.bottom + 10, padding: 9, borderRadius: 30, ...c.depth.bar, ...rtl.row, gap: 10 }}>
        {status === 'done' && task.can?.reopen === false ? null : status === 'done' ? (
          <Button title={t('tasks.reopen')} variant="secondary" fullWidth icon={<RotateCcw size={18} color={c.primary} />} onPress={() => actions.reopen.mutate(task.id, { onSuccess: () => toast.show(t('m.task.reopened'), 'success'), onError: (e) => toast.show(t(errorKey(e)), 'error') })} />
        ) : (
          <>
            <Button title={t('tasks.snoozeAction')} variant="outline" disabled={task.can?.snooze === false} icon={<AlarmClock size={18} color={c.text} />} style={{ flex: 1 }} onPress={() => actions.openSnooze(task)} />
            <Button title={t('tasks.complete')} disabled={task.can?.complete === false} icon={<Check size={18} color={c.onPrimary} />} style={{ flex: 2 }} onPress={confirmComplete} haptic />
          </>
        )}
      </View>

      {actions.snoozeSheet}
    </Screen>
  );
}
