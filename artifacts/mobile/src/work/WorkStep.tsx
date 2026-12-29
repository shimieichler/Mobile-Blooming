/** One row in work mode: its page as the platform lays it out, and for a task what can be done with it here. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { AlarmClock, Check, Pencil, Phone, SkipForward } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { action, HttpError, request } from '@/src/api/live';
import { Button, Card, ErrorState, Input, ListSkeleton, Pill, Sheet, T, useToast } from '@/src/components/ui';
import { refreshAfterTask, useContact } from '@/src/features/hooks';
import { dateTime } from '@/src/i18n/format';
import type { Column, PlatformRow, ViewNode } from '@/src/platform/api';
import { usePage, useRows, useShell } from '@/src/platform/hooks';
import { LinkedLists, RecordCards, RecordHeading, RecordInsets, RecordList, recordTabs } from '@/src/platform/RecordParts';
import { isBlank, refsOf, rowOf, wordsOf } from '@/src/platform/values';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { errorKey } from '@/src/utils/errorKey';
import { formatPhone, openUrl, telUrl } from '@/src/utils/phone';
import { WhenPicker, type Preset } from './WhenPicker';

export type WorkTask = {
  id: string;
  version: number;
  title: string;
  type: { key: string; label: string };
  status: string;
  paused?: boolean;
  overdue?: boolean;
  dueAt?: string | null;
  description?: string | null;
  priority?: { label?: string };
  parent?: { type: string; id: string; title: string } | null;
  /** The group a shared task waits for; null once it is someone's. */
  assignedRole?: { key: string; label?: string } | null;
  checklist?: { open?: number } | null;
  actions: Record<string, boolean | undefined>;
  /** The action that logs a result on this task; null for a kind without results. */
  logAction: string | null;
  presets?: Preset[];
};
type Bottom = (main: React.ReactNode) => React.ReactNode;

/** The platform's words about a refused field when it sends them; else the app's own words for the error. */
function useRefusal() {
  const { t } = useTranslation();
  const toast = useToast();
  return (e: unknown) => {
    const said = e instanceof HttpError && !['needs_confirm', 'needs_approval'].includes(e.code) ? Object.values(e.fields).join(' ') : '';
    toast.show(said || t(errorKey(e)), 'error');
  };
}

/** `onHold`: keep showing this row though its list may drop it (it was just taken from a shared queue), until it is finished. */
export function WorkStep({ entity, id, guided = false, onSkip, onHold }: { entity: string; id: string; /** Beside the Live Agent, which asks before it takes a shared task. */ guided?: boolean; onSkip: () => void; onHold: (held: boolean) => void }) {
  const { t } = useTranslation();
  const { c, mirror, rtl } = useTheme();
  const ctx = { type: entity, id };
  const page = usePage({ ctx });
  const row = rowOf(page.data, id);
  const { task, claiming } = useWorkTask(entity, id, onHold, guided);
  const bottom: Bottom = (main) => (
    <View style={{ ...rtl.row, gap: 10, paddingHorizontal: spacing.lg, paddingTop: 10, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.border }}>
      <View style={{ flex: 1 }}>{main}</View>
      <Button title={t('m.work.skip')} variant="secondary" icon={<SkipForward size={18} color={c.isDark ? c.primary : c.primaryPressed} style={mirror} />} onPress={onSkip} />
    </View>
  );
  const body = (top: React.ReactNode) =>
    page.data && row ? (
      <KeyboardAwareScrollViewCompat style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 32, gap: 12 }} bottomOffset={24} keyboardShouldPersistTaps="handled">
        <RecordHeading page={page.data} id={id} />
        {top}
        <RecordInsets page={page.data} ctx={ctx} />
        <RecordCards page={page.data} id={id} />
        <LinkedLists page={page.data} ctx={ctx} />
        {recordTabs(page.data).flatMap((tab) => tab.lists.map((n) => <RecordList key={n.id} node={n} ctx={ctx} titled />))}
      </KeyboardAwareScrollViewCompat>
    ) : page.isLoading ? (
      <View style={{ flex: 1 }}>
        <ListSkeleton rows={3} />
      </View>
    ) : (
      <View style={{ flex: 1 }}>
        <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void page.refetch()} />
      </View>
    );
  if (!task || !page.data || !row) {
    return (
      <>
        {body(null)}
        {bottom(null)}
      </>
    );
  }
  return <TaskActions task={task} held={claiming} onHold={onHold} parts={page.data.view.children} row={row} body={body} bottom={bottom} />;
}

/** One task as the platform has it now. */
export function useTaskRow(id: string | null) {
  const { lang } = useTheme();
  return useQuery({ queryKey: ['rows', lang, 'workTask', id], queryFn: () => request<WorkTask>('GET', `/tasks/${id}`), enabled: !!id });
}

/** The task itself. One waiting for my role becomes mine when it opens here, if the platform is set to do that. */
function useWorkTask(entity: string, id: string, onHold: (held: boolean) => void, guided: boolean) {
  const qc = useQueryClient();
  const refused = useRefusal();
  const onOpen = useShell().data?.openers?.openers.focus?.[entity]?.on_open?.action;
  const task = useTaskRow(entity === 'task' ? id : null).data;
  const [claiming, setClaiming] = useState(false);
  const ran = useRef(false);
  useEffect(() => {
    if (guided || !task || !onOpen || ran.current || !task.actions[onOpen]) return;
    ran.current = true;
    setClaiming(true);
    onHold(true);
    void action(onOpen, { taskId: task.id, version: task.version })
      .catch((e) => {
        onHold(false);
        refused(e);
      })
      .finally(() => {
        setClaiming(false);
        refreshAfterTask(qc);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task, onOpen]);
  return { task, claiming };
}

function TaskActions({ task, held, onHold, parts, row, body, bottom }: { task: WorkTask; held: boolean; onHold: (held: boolean) => void; parts: ViewNode[]; row: PlatformRow; body: (top: React.ReactNode) => React.ReactNode; bottom: Bottom }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const refused = useRefusal();
  const [sheet, setSheet] = useState<'complete' | 'snooze' | null>(null);
  const [when, setWhen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Record<string, unknown> | null>(null);
  /** The number dialled from here, or true once the person says they called another way. */
  const [called, setCalled] = useState<string | true | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);

  const can = (name: string) => task.status === 'open' && task.actions[name] === true;
  const dialer = parts.find((n) => n.display.renderer === 'dialer');
  const outcome = parts.find((n) => n.settings.panel === 'outcome');
  const results = useShell().data?.catalogue.options.taskOutcomes.find((o) => o.taskType === task.type.key)?.items ?? [];
  const logs = !!outcome && !!task.logAction && can(task.logAction) && results.length > 0;

  const people = dialer && Array.isArray(row.cells.call_contact) ? row.cells.call_contact.filter((x): x is string => typeof x === 'string') : [];
  const person = contactId && people.includes(contactId) ? contactId : (people[0] ?? null);
  const names = new Map(refsOf(row.cells.links).map((r) => [r.id, r.title]));
  const numbers = useNumbers(task.id, dialer, person, person === people[0]);
  // A call placed on the web and not logged yet: its result belongs to that call.
  const placed = useRows(logs ? { list: 'calls.task', ctx: { type: 'task', id: task.id }, limit: 1 } : null).data?.pages[0]?.rows[0];

  const finish = async (name: string, inputs: Record<string, unknown>, said: (answer: { followUp?: { title: string } | null }) => string): Promise<boolean> => {
    setBusy(true);
    try {
      const answer = await action<{ followUp?: { title: string } | null }>(name, inputs);
      onHold(false);
      setSheet(null);
      toast.show(said(answer), 'success');
      return true;
    } catch (e) {
      if ((e as { code?: string }).code === 'needs_confirm') setConfirm(inputs);
      else refused(e);
      return false;
    } finally {
      setBusy(false);
      refreshAfterTask(qc);
      void qc.invalidateQueries({ queryKey: ['comms'] });
    }
  };
  const openSheet = (which: 'complete' | 'snooze') => {
    setWhen(null);
    setConfirm(null);
    setSheet(which);
  };
  const complete = (withDate: boolean) =>
    void finish('complete_task', { taskId: task.id, version: task.version, ...(withDate && when ? { followUpAt: when, followUpTaskId: randomUUID() } : {}) }, (r) => (r.followUp ? t('m.work.followUpMade', { title: r.followUp.title }) : t('tasks.completedToast')));
  const snooze = () => void finish('snooze_task', { taskId: task.id, version: task.version, until: when }, () => t('tasks.snoozedToast'));
  const dial = async (n: Dialable) => {
    if (await openUrl(telUrl(n.number))) setCalled(n.id);
    else toast.show(t('m.call.dialerFailed'), 'error');
  };

  const off = busy || held;
  const main = numbers.list[0];
  const completeButton = (primary: boolean) =>
    can('complete_task') ? <Button title={t('tasks.complete')} disabled={off} variant={primary ? 'primary' : 'outline'} fullWidth={primary} size={primary ? 'md' : 'sm'} icon={<Check size={primary ? 18 : 16} color={primary ? c.onPrimary : c.text} />} onPress={() => openSheet('complete')} /> : null;

  const top = (
    <>
      <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
        {dialer && main ? completeButton(false) : null}
        {can('snooze_task') ? <Button title={t('tasks.snoozeAction')} disabled={off} variant="outline" size="sm" icon={<AlarmClock size={16} color={c.text} />} onPress={() => openSheet('snooze')} /> : null}
        {can('update_task') ? <Button title={t('m.task.edit')} disabled={off} variant="outline" size="sm" icon={<Pencil size={16} color={c.text} />} onPress={() => router.push(`/task/${task.id}/edit`)} /> : null}
      </View>
      {people.length > 1 ? (
        <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
          {people.map((p) => (
            <Pill key={p} label={names.get(p) ?? '…'} selected={p === person} onPress={() => setContactId(p)} />
          ))}
        </View>
      ) : null}
      {numbers.refused ? <T color={c.danger}>{t('m.contact.dncHint')}</T> : null}
      {numbers.list.length ? (
        <Card style={{ gap: 12 }}>
          {numbers.list.map((n) => (
            <View key={n.id} style={{ ...rtl.row, alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <T variant="bodyStrong">{formatPhone(n.number)}</T>
                {n.note ? (
                  <T variant="small" muted>
                    {n.note}
                  </T>
                ) : null}
              </View>
              <Button title={t('contact.call')} accessibilityLabel={`${t('contact.call')} ${formatPhone(n.number)}`} size="sm" variant="secondary" disabled={off} icon={<Phone size={16} color={c.isDark ? c.primary : c.primaryPressed} />} onPress={() => void dial(n)} />
            </View>
          ))}
        </Card>
      ) : null}
      {!logs ? null : outcome.settings.after_call === true && !called && !placed ? (
        <Button title={t('m.work.withoutCall')} variant="ghost" size="sm" disabled={off} onPress={() => setCalled(true)} />
      ) : (
        <OutcomeForm
          results={results}
          presets={(Array.isArray(outcome.settings.next_presets) ? outcome.settings.next_presets : []).flatMap((k) => task.presets?.find((p) => p.key === k) ?? [])}
          busy={busy}
          disabled={held}
          onSave={(d) =>
            finish(
              task.logAction!,
              {
                taskId: task.id,
                ...(placed ? { callId: placed.id, ...(typeof placed.cells.phone === 'string' ? { phoneId: placed.cells.phone } : {}) } : typeof called === 'string' ? { phoneId: called } : main ? { phoneId: main.id } : {}),
                resultKey: d.result,
                finish: true,
                ...(d.note.trim() ? { notes: d.note.trim() } : {}),
                ...(d.next ? { next: { due: d.next } } : {}),
              },
              () => (d.next ? t('m.work.loggedNext', { task: task.title, when: dateTime(d.next, lang) }) : t('m.work.logged', { task: task.title })),
            )
          }
        />
      )}
    </>
  );

  return (
    <>
      {body(top)}
      {bottom(dialer && main ? <Button title={t('contact.call')} fullWidth disabled={off} icon={<Phone size={18} color={c.onPrimary} />} onPress={() => void dial(main)} haptic /> : completeButton(true))}

      <Sheet
        visible={sheet === 'complete'}
        onClose={() => setSheet(null)}
        title={t('tasks.complete')}
        footer={
          confirm ? (
            <Button title={t('m.task.completeAll')} fullWidth loading={busy} onPress={() => void finish('complete_task', { ...confirm, confirm: true }, () => t('tasks.completedToast'))} />
          ) : (
            <View style={{ gap: 8 }}>
              {when ? <Button title={t('m.work.completeWith')} fullWidth loading={busy} onPress={() => complete(true)} /> : null}
              <Button title={t('m.work.completeOnly')} variant={when ? 'outline' : 'primary'} fullWidth disabled={busy} loading={busy && !when} onPress={() => complete(false)} />
            </View>
          )
        }
      >
        {confirm ? <T>{t('m.task.completeAllBody')}</T> : <WhenPicker label={t('m.work.followUp')} value={when} onChange={setWhen} presets={task.presets ?? []} />}
      </Sheet>
      <Sheet visible={sheet === 'snooze'} onClose={() => setSheet(null)} title={t('tasks.snoozeAction')} footer={<Button title={t('tasks.snoozeAction')} fullWidth disabled={!when} loading={busy} onPress={snooze} />}>
        <WhenPicker label={t('tasks.snoozedUntil')} value={when} onChange={setWhen} presets={task.presets ?? []} />
      </Sheet>
    </>
  );
}

export type Dialable = { id: string; number: string; note: string };
/** Who this call is to: the platform's own order of numbers for the first person, else that person's numbers. */
export function useNumbers(taskId: string, dialer: ViewNode | undefined, contactId: string | null, first: boolean): { list: Dialable[]; refused: boolean } {
  const { t } = useTranslation();
  const { lang } = useTheme();
  const contact = useContact(contactId ?? '').data?.contact;
  const list = first && typeof dialer?.settings.numbers === 'string' ? dialer.settings.numbers : null;
  const answer = useRows(list && contactId ? { list, ctx: { type: 'task', id: taskId } } : null).data?.pages[0];
  // Never offered before the platform says this person may be called.
  if (!contact) return { list: [], refused: false };
  if (contact.preferences.doNotContact) return { list: [], refused: true };
  if (!list) return { list: contact.phones.flatMap((p) => (p.id ? [{ id: p.id, number: p.number, note: p.label ?? '' }] : [])), refused: false };
  const [number, ...facts] = (answer?.columns ?? []).filter((x) => x.inView) as [Column, ...Column[]];
  return {
    list: (answer?.rows ?? []).flatMap((r) => {
      const e164 = number && r.cells[number.field];
      return typeof e164 === 'string' && e164 ? [{ id: r.id, number: e164, note: facts.filter((x) => !isBlank(r.cells[x.field])).map((x) => wordsOf(x, r.cells[x.field], { t, lang })).join(' · ') }] : [];
    }),
    refused: false,
  };
}

const RESULTS_SHOWN = 4;
/** What came of the call. Saving logs it and finishes the task; left without a date, the result sets the next call. */
function OutcomeForm({ results, presets, busy, disabled, onSave }: { results: { key: string; label: string }[]; presets: Preset[]; busy: boolean; disabled: boolean; onSave: (d: { result: string; note: string; next: string | null }) => Promise<boolean> }) {
  const { t } = useTranslation();
  const { rtl } = useTheme();
  const [result, setResult] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [note, setNote] = useState('');
  const [next, setNext] = useState<string | null>(null);
  const save = async () => {
    if (!result) return;
    // A refused result is picked again, so a second tap never logs the call twice.
    await onSave({ result, note, next });
    setResult(null);
  };
  return (
    <Card style={{ gap: 14 }}>
      <T variant="label" muted>
        {t('m.work.outcome')}
      </T>
      <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
        {results.filter((o, i) => all || i < RESULTS_SHOWN || o.key === result).map((o) => (
          <Pill key={o.key} label={o.label} selected={o.key === result} onPress={() => setResult(o.key)} />
        ))}
        {!all && results.length > RESULTS_SHOWN ? <Button title={t('m.list.more')} variant="ghost" size="sm" onPress={() => setAll(true)} /> : null}
      </View>
      <Input value={note} onChangeText={setNote} multiline placeholder={t('m.work.note')} accessibilityLabel={t('m.work.note')} maxLength={10000} />
      <WhenPicker label={t('m.work.nextCall')} value={next} onChange={setNext} presets={presets} none={t('m.work.automatic')} />
      <Button title={t('m.work.finish')} fullWidth disabled={!result || disabled} loading={busy} onPress={() => void save()} haptic />
    </Card>
  );
}
