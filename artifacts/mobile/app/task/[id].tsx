import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlarmClock, Building2, Check, ExternalLink, FileSignature, Link2, MoreHorizontal, Paperclip, Pencil, RotateCcw, User } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { originIcon, PriorityBadge, taskTypeIcon } from '@/src/components/domain';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Badge, Button, Card, EmptyState, ErrorState, IconButton, KV, ListSkeleton, Screen, SectionHeader, Sheet, SheetOption, T, useToast } from '@/src/components/ui';
import { useCalls } from '@/src/features/calls';
import { useTask } from '@/src/features/hooks';
import { useTaskActions } from '@/src/features/useTaskActions';
import { dateTime, dueLabel, money, relative } from '@/src/i18n/format';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import { commissionFor } from '@/src/utils/priority';
import { effectiveStatus, isOverdue } from '@/src/utils/priority';
import { openUrl } from '@/src/utils/phone';

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { settings } = useMe();
  const { startCall } = useCalls();
  const q = useTask(id);
  const actions = useTaskActions();
  const [more, setMore] = useState(false);

  const webUrl = `${settings.webUrl}/tasks/${id}`;

  if (q.isLoading) {
    return (
      <Screen>
        <ScreenHeader />
        <ListSkeleton rows={3} />
      </Screen>
    );
  }
  if (q.isError || !q.data) {
    const notFound = (q.error as { code?: string } | null)?.code === 'not_found';
    return (
      <Screen>
        <ScreenHeader />
        {notFound ? <EmptyState title={t('m.task.notFound')} /> : <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void q.refetch()} />}
      </Screen>
    );
  }

  const { task, contact, property, deal, rule } = q.data;
  const status = effectiveStatus(task);
  const overdue = isOverdue(task);
  const due = dueLabel(task.dueAt, lang, { today: t('common.today'), tomorrow: t('m.newTask.tomorrow'), yesterday: t('m.timeline.yesterday') });
  const commission = commissionFor(deal, property);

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

  const copyLink = async () => {
    await Clipboard.setStringAsync(webUrl);
    setMore(false);
    toast.show(t('m.task.linkCopied'), 'success');
  };

  return (
    <Screen>
      <ScreenHeader right={<IconButton label={t('m.task.more')} icon={<MoreHorizontal size={22} color={c.text} />} onPress={() => setMore(true)} />} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 120, gap: 14 }}>
        <View style={{ ...rtl.row, alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <PriorityBadge band={task.priorityBand} urgency={task.urgency} />
          <Badge label={t(`enum.taskType.${task.type}`)} icon={taskTypeIcon(task.type, c.textMuted, 13)} />
          {status === 'done' ? <Badge label={t('tasks.state.done')} tone="success" /> : status === 'snoozed' ? <Badge label={t('tasks.state.snoozed')} tone="info" /> : overdue ? <Badge label={t('tasks.state.overdue')} tone="danger" /> : null}
          {task.signatureStatus !== 'none' ? <Badge label={t(`enum.signature.${task.signatureStatus}`)} tone={task.signatureStatus === 'signed' ? 'success' : 'warning'} icon={<FileSignature size={13} color={c.textMuted} />} /> : null}
        </View>
        <T variant="title">{task.title}</T>

        <Card>
          <KV label={t('m.task.due')} value={`${due} · ${dateTime(task.dueAt, lang)}`} />
          {status === 'snoozed' && task.snoozedUntil ? <KV label={t('tasks.snoozedUntil')} value={dateTime(task.snoozedUntil, lang)} /> : null}
          {status === 'done' && task.completedAt ? <KV label={t('m.tasks.completedAt', { when: relative(task.completedAt, lang) })} value="" /> : null}
          <KV label={t('common.assignee')} value={task.assigneeId ? actions.whoFor(task) : t('m.task.assignedToRole', { role: task.assignedRole ? t(`enum.role.${task.assignedRole}`) : '' })} />
          {status !== 'done' && !task.assigneeId ? <Button title={t('m.task.claim')} variant="secondary" size="sm" loading={actions.claiming} onPress={() => actions.doClaim(task)} /> : null}
          {commission > 0 ? <KV label={t('m.deal.commission')} value={money(commission)} /> : null}
          <View style={{ ...rtl.row, alignItems: 'center', gap: 6, marginTop: 8 }}>
            {originIcon(task.origin, c.textMuted)}
            <T variant="small" muted>
              {task.origin === 'rule' ? t('m.task.origin.rule', { name: rule?.name ?? '' }) : task.origin === 'ai' ? t('m.task.origin.ai') : t('m.task.origin.user')}
            </T>
          </View>
        </Card>

        {task.description ? (
          <View>
            <T variant="label" muted style={{ marginBottom: 6 }}>
              {t('m.task.description')}
            </T>
            <T>{task.description}</T>
          </View>
        ) : null}
        {task.summary ? (
          <Card style={{ backgroundColor: c.primarySoft }}>
            <T variant="small">{task.summary}</T>
          </Card>
        ) : null}

        {(contact || property || deal) && (
          <View style={{ gap: 8 }}>
            <SectionHeader title={t('m.tasks.related')} style={{ paddingHorizontal: 0 }} />
            {contact ? (
              <Card onPress={() => router.push(`/contact/${contact.id}`)}>
                <View style={{ ...rtl.row, alignItems: 'center', gap: 12 }}>
                  <User size={20} color={c.primary} />
                  <View style={{ flex: 1 }}>
                    <T variant="bodyStrong">
                      {contact.firstName} {contact.lastName}
                    </T>
                    <T variant="small" muted>
                      {contact.roles.map((r) => t(`enum.contactRole.${r}`)).join(' · ')}
                    </T>
                  </View>
                  <Pressable onPress={() => startCall(contact)} style={{ paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: c.primary, justifyContent: 'center' }}>
                    <T variant="small" color={c.onPrimary}>
                      {t('contact.call')}
                    </T>
                  </Pressable>
                </View>
              </Card>
            ) : null}
            {property ? (
              <Card onPress={() => router.push(`/property/${property.id}`)}>
                <View style={{ ...rtl.row, alignItems: 'center', gap: 12 }}>
                  <Building2 size={20} color={c.primary} />
                  <View style={{ flex: 1 }}>
                    <T variant="bodyStrong">{property.address.street}</T>
                    <T variant="small" muted>
                      {property.address.city}
                      {property.status ? ` · ${t(`enum.propertyStatus.${property.status}`)}` : ''}
                    </T>
                  </View>
                </View>
              </Card>
            ) : null}
            {deal ? (
              <Card onPress={() => void openUrl(`${settings.webUrl}/deals/${deal.id}`)}>
                <View style={{ ...rtl.row, alignItems: 'center', gap: 12 }}>
                  <ExternalLink size={20} color={c.primary} />
                  <View style={{ flex: 1 }}>
                    <T variant="bodyStrong">
                      {t('m.task.deal')} · {t(`stages.${deal.stage}`)} · {money(deal.price)}
                    </T>
                    <T variant="small" muted>
                      {t('m.deal.openWeb')}
                    </T>
                  </View>
                </View>
              </Card>
            ) : null}
          </View>
        )}

        <View>
          <SectionHeader title={t('tasks.attachments')} style={{ paddingHorizontal: 0 }} />
          {task.attachments.length === 0 ? (
            <T variant="small" muted>
              {t('m.task.noAttachments')}
            </T>
          ) : (
            <View style={{ gap: 8 }}>
              {task.attachments.map((a, i) => (
                <Pressable key={i} onPress={() => toast.show(t('m.task.attachmentsMock'), 'hint')} style={{ ...rtl.row, alignItems: 'center', gap: 10, padding: 12, backgroundColor: c.card, borderRadius: radius.card, borderWidth: 1, borderColor: c.border }}>
                  <Paperclip size={16} color={c.textMuted} />
                  <T variant="small" style={{ flex: 1 }}>
                    {a.name}
                  </T>
                  <T variant="caption" muted>
                    {a.type.toUpperCase()}
                  </T>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: spacing.lg, paddingBottom: insets.bottom + 12, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border, ...rtl.row, gap: 10 }}>
        {status === 'done' ? (
          <Button title={t('tasks.reopen')} variant="secondary" fullWidth icon={<RotateCcw size={18} color={c.primary} />} onPress={() => actions.reopen.mutate(task.id, { onSuccess: () => toast.show(t('m.task.reopened'), 'success') })} />
        ) : (
          <>
            <Button title={t('tasks.snoozeAction')} variant="outline" icon={<AlarmClock size={18} color={c.text} />} style={{ flex: 1 }} onPress={() => actions.openSnooze(task)} />
            <Button title={t('tasks.complete')} icon={<Check size={18} color={c.onPrimary} />} style={{ flex: 2 }} onPress={confirmComplete} haptic />
          </>
        )}
      </View>

      <Sheet visible={more} onClose={() => setMore(false)}>
        {status !== 'done' ? (
          <SheetOption
            label={t('m.task.edit')}
            icon={<Pencil size={20} color={c.textMuted} />}
            onPress={() => {
              setMore(false);
              router.push(`/task/${task.id}/edit`);
            }}
          />
        ) : null}
        <SheetOption label={t('m.task.copyLink')} icon={<Link2 size={20} color={c.textMuted} />} onPress={() => void copyLink()} />
        <SheetOption
          label={t('m.task.openWeb')}
          icon={<ExternalLink size={20} color={c.textMuted} />}
          onPress={() => {
            setMore(false);
            void openUrl(webUrl);
          }}
        />
      </Sheet>
      {actions.snoozeSheet}
    </Screen>
  );
}
