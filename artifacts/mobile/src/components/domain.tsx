/**
 * Domain components: TaskCard, PriorityBadge, TimelineItem, SnoozeSheet.
 */
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import {
  AlarmClock,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ClipboardList,
  FileSignature,
  Home,
  Mail,
  MessageCircle,
  MessageSquare,
  Paperclip,
  Phone,
  PhoneMissed,
  UserCircle,
} from 'lucide-react-native';
import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { dateShort, dayHeader, dueLabel, durationMin, relative, time } from '@/src/i18n/format';
import { DataIcon } from '@/src/platform/DataIcon';
import { useChoices, useWord } from '@/src/platform/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import type { Communication, Task, TaskType } from '@/src/types';
import { REACHED } from '@/src/utils/callResults';
import { isOverdue } from '@/src/utils/priority';
import { Badge, Button, Card, Row, Sheet, SheetOption, T, useToast, type Tone } from './ui';

// ---------- icons ----------
function TaskTypeIcon({ type, color, size }: { type: TaskType; color: string; size: number }) {
  const types = useChoices('taskTypes');
  return <DataIcon name={types.find((x) => x.key === type)?.icon ?? 'clipboard-list'} size={size} color={color} />;
}
/** The platform's icon for a task type. */
export function taskTypeIcon(type: TaskType, color: string, size = 18) {
  return <TaskTypeIcon type={type} color={color} size={size} />;
}

// ---------- Priority badge ----------
export function PriorityBadge({ band, urgency, size }: { band: Task['priorityBand']; urgency?: Task['urgency']; size?: 'sm' }) {
  const word = useWord();
  const tone: Tone = band === 'high' ? 'primary' : band === 'normal' ? 'warning' : 'neutral';
  void size;
  return <Badge label={word('taskPriorities', band)} tone={tone} solid={band === 'high'} dot={urgency === 'critical'} />;
}

// ---------- Task card ----------
export function TaskCard({
  task,
  contactName,
  propertyStreet,
  onComplete,
  onSnooze,
  onClaim,
  compact,
}: {
  task: Task;
  contactName?: string | null;
  propertyStreet?: string | null;
  onComplete?: (task: Task) => void;
  onSnooze?: (task: Task) => void;
  onClaim?: (task: Task) => void;
  compact?: boolean;
}) {
  const { c, lang, isRTL } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const ref = useRef<SwipeableMethods>(null);
  const overdue = isOverdue(task);
  const done = task.status === 'done';
  const snoozed = task.status === 'snoozed';

  const dueText = done
    ? t('m.tasks.completedAt', { when: task.completedAt ? relative(task.completedAt, lang) : '' })
    : snoozed && task.snoozedUntil
      ? t('m.tasks.snoozedUntilWhen', { when: dueLabel(task.snoozedUntil, lang, { today: t('common.today'), tomorrow: t('tasks.snooze.tomorrow'), yesterday: t('m.timeline.yesterday') }) })
      : !task.dueAt
        ? t('m.task.noDue')
        : overdue
        ? t('m.tasks.overdueBy', { when: relative(task.dueAt, lang) })
        : dueLabel(task.dueAt, lang, { today: t('common.today'), tomorrow: t('tasks.snooze.tomorrow'), yesterday: t('m.timeline.yesterday') });

  const body = (
    <Card onPress={() => router.push(`/task/${task.id}`)} style={{ opacity: done ? 0.72 : 1 }}>
      <Row style={{ alignItems: 'flex-start' }} gap={12}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            ...(done ? { backgroundColor: c.successSoft } : c.depth.pill),
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 2,
          }}
        >
          {done ? <Check size={18} color={c.success} /> : taskTypeIcon(task.type, c.isDark ? c.primary : c.primaryPressed)}
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <T variant="bodyStrong" numberOfLines={2} style={done ? { textDecorationLine: 'line-through' } : null}>
            {task.title}
          </T>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <PriorityBadge band={task.priorityBand} urgency={task.urgency} />
            <T variant="small" color={overdue && !done ? c.danger : c.textMuted} tabular>
              {dueText}
            </T>
          </Row>
          {!compact && (contactName || task.relatedTitle || propertyStreet || task.attachments.length || task.signatureStatus !== 'none') ? (
            <Row gap={6} style={{ flexWrap: 'wrap', marginTop: 2 }}>
              {contactName ? <Badge label={contactName} icon={<UserCircle size={12} color={c.textMuted} />} /> : null}
              {!contactName && task.relatedTitle ? <Badge label={task.relatedTitle} icon={<ClipboardList size={12} color={c.textMuted} />} /> : null}
              {propertyStreet ? <Badge label={propertyStreet} icon={<Home size={12} color={c.textMuted} />} /> : null}
              {task.attachments.length ? (
                <Badge label={String(task.attachments.length)} icon={<Paperclip size={12} color={c.textMuted} />} />
              ) : null}
              {task.signatureStatus === 'pending' ? (
                <Badge label={t('enum.signature.pending')} tone="warning" icon={<FileSignature size={12} color={c.warning} />} />
              ) : task.signatureStatus === 'signed' ? (
                <Badge label={t('enum.signature.signed')} tone="success" icon={<FileSignature size={12} color={c.success} />} />
              ) : null}
            </Row>
          ) : null}
          {onClaim && !done && !task.assigneeId && task.can?.claim !== false ? <Button title={t('m.task.claim')} variant="secondary" size="sm" onPress={() => onClaim(task)} /> : null}
        </View>
      </Row>
    </Card>
  );

  if (done || (!onComplete && !onSnooze) || task.can?.complete === false || task.can?.snooze === false) return <View style={{ paddingHorizontal: spacing.lg }}>{body}</View>;

  const completeAction = (
    <View style={{ justifyContent: 'center', alignItems: 'center', width: 96, paddingHorizontal: 8 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center' }}>
        <Check size={26} color="#fff" />
      </View>
      <T variant="caption" color={c.success} style={{ marginTop: 4 }}>
        {t('tasks.complete')}
      </T>
    </View>
  );
  const snoozeAction = (
    <View style={{ justifyContent: 'center', alignItems: 'center', width: 96, paddingHorizontal: 8 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.warning, alignItems: 'center', justifyContent: 'center' }}>
        <AlarmClock size={24} color="#fff" />
      </View>
      <T variant="caption" color={c.warning} style={{ marginTop: 4 }}>
        {t('tasks.snoozeAction')}
      </T>
    </View>
  );

  // end-to-start = complete, start-to-end = snooze (physical left/right flip in RTL)
  const leftIsSnooze = !isRTL;
  return (
    <View style={{ paddingHorizontal: spacing.lg - 6, marginTop: -2, marginBottom: -12 }}>
      {/* The swipe cuts off what stands past it, so the card's shadow gets its room inside; the space between cards is the list's own. */}
      <ReanimatedSwipeable
        ref={ref}
        childrenContainerStyle={{ paddingHorizontal: 6, paddingTop: 2, paddingBottom: 12 }}
        friction={2}
        leftThreshold={70}
        rightThreshold={70}
        overshootLeft={false}
        overshootRight={false}
        renderLeftActions={() => (leftIsSnooze ? snoozeAction : completeAction)}
        renderRightActions={() => (leftIsSnooze ? completeAction : snoozeAction)}
        onSwipeableOpen={(direction) => {
          const isSnooze = (direction === 'left') === leftIsSnooze;
          ref.current?.close();
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          if (isSnooze) onSnooze?.(task);
          else onComplete?.(task);
        }}
      >
        {body}
      </ReanimatedSwipeable>
    </View>
  );
}

// ---------- Snooze sheet ----------
export function snoozePresets(now = Date.now()) {
  const laterToday = new Date(now + 3 * 3600 * 1000);
  const tomorrow = new Date(now + 86400000);
  tomorrow.setHours(9, 0, 0, 0);
  const in3 = new Date(now + 3 * 86400000);
  in3.setHours(9, 0, 0, 0);
  const nextWeek = new Date(now + 7 * 86400000);
  nextWeek.setHours(9, 0, 0, 0);
  return { laterToday, tomorrow, in3days: in3, nextWeek };
}

export function SnoozeSheet({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (until: Date) => void;
}) {
  const { t } = useTranslation();
  const { lang, c, rtl } = useTheme();
  const [picking, setPicking] = React.useState(false);
  const p = snoozePresets();
  const pick = (d: Date) => {
    onPick(d);
    setPicking(false);
    onClose();
  };
  const days = Array.from({ length: 14 }).map((_, i) => {
    const d = new Date(Date.now() + (i + 1) * 86400000);
    d.setHours(9, 0, 0, 0);
    return d;
  });
  return (
    <Sheet visible={visible} onClose={() => { setPicking(false); onClose(); }} title={t('m.tasks.snoozeTitle')}>
      {!picking ? (
        <View>
          <SheetOption label={t('tasks.snooze.laterToday')} sub={time(p.laterToday, lang)} onPress={() => pick(p.laterToday)} icon={<AlarmClock size={20} color={c.textMuted} />} />
          <SheetOption label={t('tasks.snooze.tomorrow')} sub={`${dateShort(p.tomorrow, lang, false)}, ${time(p.tomorrow, lang)}`} onPress={() => pick(p.tomorrow)} icon={<AlarmClock size={20} color={c.textMuted} />} />
          <SheetOption label={t('tasks.snooze.in3days')} sub={`${dateShort(p.in3days, lang, false)}, ${time(p.in3days, lang)}`} onPress={() => pick(p.in3days)} icon={<AlarmClock size={20} color={c.textMuted} />} />
          <SheetOption label={t('tasks.snooze.nextWeek')} sub={`${dateShort(p.nextWeek, lang, false)}, ${time(p.nextWeek, lang)}`} onPress={() => pick(p.nextWeek)} icon={<AlarmClock size={20} color={c.textMuted} />} />
          <SheetOption label={t('m.tasks.pickDate')} onPress={() => setPicking(true)} icon={<ClipboardList size={20} color={c.textMuted} />} />
        </View>
      ) : (
        <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8, paddingBottom: 8 }}>
          {days.map((d) => (
            <Pressable
              key={d.toISOString()}
              onPress={() => pick(d)}
              style={({ pressed }) => ({
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: radius.pill,
                ...c.depth.pill,
                opacity: pressed ? 0.7 : 1,
                justifyContent: 'center',
              })}
            >
              <T variant="small">{dateShort(d, lang, false)}</T>
            </Pressable>
          ))}
        </View>
      )}
    </Sheet>
  );
}

// ---------- Timeline ----------
export function channelIcon(channel: Communication['channel'], color: string, size = 18) {
  switch (channel) {
    case 'call':
      return <Phone size={size} color={color} />;
    case 'sms':
      return <MessageSquare size={size} color={color} />;
    case 'email':
      return <Mail size={size} color={color} />;
    default:
      return <MessageCircle size={size} color={color} />;
  }
}

export function DayHeader({ at }: { at: string }) {
  const { lang } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: 16, paddingBottom: 6 }}>
      <T variant="label" muted>
        {dayHeader(at, lang, { today: t('m.timeline.today'), yesterday: t('m.timeline.yesterday') })}
      </T>
    </View>
  );
}

export function TimelineItem({
  item,
  onCallBack,
}: {
  item: Communication;
  onCallBack?: () => void;
}) {
  const { c, lang, mirror } = useTheme();
  const { t } = useTranslation();
  const word = useWord();
  const [showTranscript, setShowTranscript] = React.useState(false);
  const toast = useToast();
  const missed = item.channel === 'call' && item.missed;
  const dirIcon = item.direction === 'in' ? <ArrowDownLeft size={14} color={c.textMuted} style={mirror} /> : <ArrowUpRight size={14} color={c.textMuted} style={mirror} />;

  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingVertical: 6 }}>
      <Card>
        <Row gap={12} style={{ alignItems: 'flex-start' }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: missed ? c.dangerSoft : c.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {missed ? <PhoneMissed size={17} color={c.danger} /> : channelIcon(item.channel, c.isDark ? c.primary : c.primaryPressed, 17)}
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              <T variant="bodyStrong">{t(`contact.channel.${item.channel}`)}</T>
              {dirIcon}
              <T variant="small" muted>
                {t(`contact.dir.${item.direction}`)}
              </T>
              <T variant="small" muted>
                · {time(item.at, lang)}
              </T>
            </Row>
            {item.channel === 'call' ? (
              <Row gap={6} style={{ flexWrap: 'wrap' }}>
                {missed ? (
                  <Badge label={item.returnedAt ? t('m.timeline.returned') : t('contact.missed')} tone={item.returnedAt ? 'success' : 'danger'} />
                ) : item.outcome && item.outcome !== REACHED ? (
                  <Badge label={word('callResults', item.outcome)} tone={item.outcome === 'do_not_call' ? 'danger' : 'warning'} />
                ) : item.durationSec ? (
                  <Badge label={t('m.timeline.duration', { minutes: durationMin(item.durationSec) })} />
                ) : null}
                {item.recordingAvailable ? (
                  <Pressable onPress={() => toast.show(t('m.timeline.recordingLater'))} hitSlop={6}>
                    <Badge label={t('m.timeline.play')} tone="info" />
                  </Pressable>
                ) : null}
              </Row>
            ) : null}
            {item.subject ? <T variant="bodyStrong">{item.subject}</T> : null}
            {item.body ? (
              <T variant="small" numberOfLines={item.channel === 'sms' ? 2 : 3}>
                {item.body}
              </T>
            ) : null}
            {item.summary ? (
              <T variant="small" muted>
                {item.summary}
              </T>
            ) : null}
            {item.transcript ? (
              <View>
                <Pressable onPress={() => setShowTranscript((v) => !v)} hitSlop={6}>
                  <T variant="small" color={c.isDark ? c.primary : c.primaryPressed}>
                    {showTranscript ? t('contact.hideTranscript') : t('contact.showTranscript')}
                  </T>
                </Pressable>
                {showTranscript ? (
                  <T variant="small" style={{ marginTop: 6, fontStyle: 'italic' }}>
                    {item.transcript}
                  </T>
                ) : null}
              </View>
            ) : null}
            {missed && !item.returnedAt && onCallBack ? (
              <Row gap={8} style={{ marginTop: 4 }}>
                <Pressable onPress={onCallBack} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
                  <Badge label={t('m.timeline.callBack')} tone="primary" solid icon={<Phone size={12} color={c.onPrimary} />} />
                </Pressable>
              </Row>
            ) : null}
          </View>
        </Row>
      </Card>
    </View>
  );
}
