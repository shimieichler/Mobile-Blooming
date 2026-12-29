/**
 * Any list the platform shows as a calendar. The platform says which days to show, where each row sits and what may be
 * changed; times are the office's. As on the web it is a week at a time, never a grid of empty hours: seven days in a
 * strip, and the picked day's tasks from morning to evening.
 */
import { useRouter } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, Clock, ExternalLink, MoreHorizontal, Plus, Sparkles, UserRound } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { action } from '@/src/api/live';
import { Button, ErrorState, HScroll, IconButton, ListSkeleton, Pill, Sheet, SheetOption, T, useToast } from '@/src/components/ui';
import { useTasks } from '@/src/features/hooks';
import { useTaskActions } from '@/src/features/useTaskActions';
import { dateLong, dateShort, time, weekday } from '@/src/i18n/format';
import { instantToWall, wallToInstant } from '@/src/live/zone';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import { WhenPicker } from '@/src/work/WhenPicker';
import type { CalendarMode, PlatformRow, RowsAnswer, RowsRequest, ViewNode } from './api';
import { afterSheet, FormModal } from './FormModal';
import { useOfficeZone, useRows, useShell } from './hooks';
import { useOpenRow } from './open';
import { cellOf, readable } from './values';
import { useRefreshRecords, useRefusalWords } from './writes';

/** The hour a task put on a day starts with, in minutes. */
const MORNING = 9 * 60;
const LENGTHS = [15, 30, 45, 60, 90, 120];
const MIN = 60_000;
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;

type Event = {
  id: string;
  row: PlatformRow | null;
  version: number;
  title: string;
  detail: string;
  /** The office day it is on. */
  day: string;
  /** Minutes into that day; null when it only belongs to the day. */
  at: number | null;
  /** How long it takes, when it has an end. */
  length: number | null;
  start: string;
  resource: string | null;
  suggested: boolean;
};
const noon = (day: string) => day + 'T12:00:00';
const minutes = (wall: string) => Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16));
const two = (n: number) => String(n).padStart(2, '0');
const wallOf = (day: string, at: number) => `${day}T${two(Math.floor(at / 60))}:${two(at % 60)}`;
/** The words of a time in the office's own zone, whatever zone the phone is in. */
const clock = (at: number, lang: 'en' | 'yi') => time(new Date(2000, 0, 1, Math.floor(at / 60), at % 60), lang);

function eventsOf(answer: RowsAnswer, rows: PlatformRow[], zone: string): Event[] {
  const { end } = answer.display.settings;
  const place = (start: string, until: string | null) => {
    if (DAY_ONLY.test(start)) return { day: start, at: null, length: null };
    const wall = instantToWall(start, zone);
    return { day: wall.slice(0, 10), at: minutes(wall), length: until && Date.parse(until) > Date.parse(start) ? Math.round((Date.parse(until) - Date.parse(start)) / MIN) : null };
  };
  const words = (parts: PlatformRow['parts']) => [parts?.leading, parts?.primary].filter(Boolean).join(' · ');
  const own = rows.flatMap((row): Event[] => {
    const raw = row.slot ?? row.lane;
    if (!raw) return [];
    const start = DAY_ONLY.test(raw) ? raw : readable(raw);
    const until = end && row.slot ? cellOf(row, end) : null;
    const spot = place(start, typeof until === 'string' ? readable(until) : null);
    const title = words(row.parts) || row.parts?.secondary || '—';
    const base = { id: row.id, row, version: row.version, title, detail: title === row.parts?.secondary ? '' : (row.parts?.secondary ?? ''), start, resource: row.resource ?? null, suggested: false };
    return [row.slot ? { ...base, ...spot } : { ...base, day: spot.day, at: null, length: null }];
  });
  const offered = (answer.suggested ?? []).map((s): Event => ({ id: s.id, row: null, version: s.version ?? 1, title: words(s.parts) || s.parts.secondary || '—', detail: words(s.parts) ? (s.parts.secondary ?? '') : '', ...place(s.start, s.end), start: s.start, resource: null, suggested: true }));
  return [...own, ...offered];
}

export function CalendarView({ request, node, canCreate, bottomInset }: { request: RowsRequest; /** The list, which says what may be done to its rows. */ node: ViewNode | undefined; canCreate: boolean; bottomInset: number }) {
  const { t } = useTranslation();
  const { c, lang, mirror, rtl } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const openRow = useOpenRow();
  const refresh = useRefreshRecords();
  const refusal = useRefusalWords();
  const catalogue = useShell().data?.catalogue.actions;
  const zone = useOfficeZone();
  const tasks = useTasks().data;
  const taskActions = useTaskActions();
  const [asked, setAsked] = useState<{ range?: { date: string; mode: CalendarMode }; display?: string }>({});
  const [who, setWho] = useState<string | null | undefined>(undefined);
  const [menu, setMenu] = useState<Event | null>(null);
  const [assigning, setAssigning] = useState<Event | null>(null);
  const [moving, setMoving] = useState<Event | null>(null);
  /** The day shown, of the served week. */
  const [picked, setPicked] = useState<string | null>(null);
  const rows = useRows({ ...request, ...asked }, undefined, { keep: true });
  const answer = rows.data?.pages[0];

  const { hasNextPage, isFetchingNextPage, isPlaceholderData, fetchNextPage } = rows;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isPlaceholderData) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isPlaceholderData, fetchNextPage]);

  // A calendar that has a week opens on it.
  const served = answer?.display.settings.modes;
  const fullKey = served ? undefined : answer?.displays?.find((d) => d.renderer === 'calendar' && d.key !== answer.display.key)?.key;
  const weekly = served ? served.includes('week') : !!fullKey;
  const lone = answer?.range?.mode === 'day' && weekly && !asked.range ? answer.range.date : null;
  useEffect(() => {
    if (lone) setAsked({ range: { date: lone, mode: 'week' }, display: fullKey });
  }, [lone, fullKey]);

  const failed = zone.isError && !zone.data ? zone : rows.isError && !answer ? rows : null;
  if (failed) return <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void failed.refetch()} />;
  if (!answer?.range || !zone.data || lone) return <ListSkeleton rows={4} />;

  const office = zone.data;
  const { range, resources } = answer;
  const s = answer.display.settings;
  const entity = answer.view.entity;
  const full = fullKey;
  const show = (date: string) => setAsked((a) => ({ range: { date, mode: weekly ? 'week' : range.mode }, display: weekly ? (full ?? a.display) : undefined }));

  const all = eventsOf(answer, rows.data!.pages.flatMap((p) => p.rows), office);
  const events = all.filter((e) => who === undefined || e.resource === who);
  const whose = (e: Event) => (e.suggested ? undefined : resources?.find((r) => r.value === e.resource)?.label);
  const now = instantToWall(new Date().toISOString(), office);
  const today = now.slice(0, 10);
  const day = picked && range.days.includes(picked) ? picked : range.days.includes(today) ? today : range.days[0]!;
  const shownDay = events.filter((e) => e.day === day).sort((a, b) => (a.at ?? -1) - (b.at ?? -1));

  const canMove = !!s.move && !!s.moveAction;
  const run = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      toast.show(done, 'success');
    } catch (e) {
      toast.show(refusal(e), 'error');
    }
    refresh();
    await rows.refetch();
  };
  /** The start, the end and the due time move together, as on the web; a suggested time leaves the due time alone. */
  const save = (e: Event, start: string, length = e.length) => {
    const { move, moveAction } = s;
    if (!move || !moveAction) return;
    const fields: Record<string, string> = { [move.start]: start };
    if (move.end && length) fields[move.end] = new Date(Date.parse(start) + length * MIN).toISOString();
    if (move.due && !e.suggested) {
      const due = e.row && cellOf(e.row, move.due);
      const from = Date.parse(typeof due === 'string' ? readable(due) : e.start);
      fields[move.due] = e.at === null ? start : new Date(from + Date.parse(start) - Date.parse(e.start)).toISOString();
    }
    void run(() => action(moveAction, { entity, id: e.id, version: e.version, fields }), t('m.calendar.moved'));
  };
  const canAdd = canCreate && canMove;
  const add = () => {
    const start = wallToInstant(wallOf(day, MORNING), office);
    if (start) router.push({ pathname: '/task/new', params: { at: start } });
  };

  const single = node?.list?.actions?.single ?? [];
  const offered = (e: Event, key: string) => (e.row && single.includes(key) && !e.row.refused?.[key] ? (catalogue?.[key]?.label ?? null) : null);
  const taskOf = (e: Event) => (entity === 'task' ? tasks?.find((x) => x.id === e.id) : undefined);
  const complete = (e: Event) => {
    const task = taskOf(e);
    return task && offered(e, 'complete_task') ? () => taskActions.doComplete(task) : undefined;
  };
  const targets = (e: Event) => (e.row && s.resourceAction ? (resources ?? []).filter((r) => r.droppable && r.value && r.value !== e.resource && r.kind && s.resourceInput?.[r.kind]) : []);
  const fromMenu = (then: () => void) => () => {
    setMenu(null);
    afterSheet(then);
  };
  const block = { onOpen: (e: Event) => openRow({ type: entity, id: e.id })?.(), onMenu: setMenu, onConfirm: (e: Event) => save(e, e.start), complete, whose };
  const title = range.days.length < 2 ? dateShort(noon(range.date), lang, false) : `${dateShort(noon(range.days[0]!), lang, false)} – ${dateShort(noon(range.days[range.days.length - 1]!), lang, false)}`;
  const chosen = menu && taskOf(menu);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ ...rtl.row, alignItems: 'center', gap: 8, paddingHorizontal: spacing.lg, paddingBottom: 10 }}>
        <IconButton size={36} label={t('calendar.previous')} icon={<ChevronLeft size={20} color={c.text} style={mirror} />} variant="soft" onPress={() => show(range.prev)} />
        <Button title={t('calendar.today')} size="sm" variant="secondary" onPress={() => { setPicked(null); show(today); }} style={{ alignSelf: 'center' }} />
        <IconButton size={36} label={t('calendar.next')} icon={<ChevronRight size={20} color={c.text} style={mirror} />} variant="soft" onPress={() => show(range.next)} />
        <T variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, textAlign: rtl.textEnd }}>
          {title}
        </T>
      </View>
      {range.days.length > 1 ? (
        <View style={{ ...rtl.row, gap: 5, marginHorizontal: spacing.md, marginBottom: 12, padding: 5, borderRadius: 20, ...c.depth.well }}>
          {range.days.map((d) => {
            const on = d === day;
            const count = events.filter((e) => e.day === d).length;
            return (
              <Pressable key={d} onPress={() => setPicked(d)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${weekday(noon(d), lang)} ${dateShort(noon(d), lang, false)}, ${count}`} style={{ flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 15, gap: 1, ...(on ? c.depth.main : {}) }}>
                <T variant="caption" color={on ? '#FFFFFF' : c.textMuted} numberOfLines={1}>
                  {lang === 'yi' ? weekday(noon(d), lang).split(' ').pop()!.slice(0, 3) : weekday(noon(d), lang).slice(0, 3)}
                </T>
                <T variant="bodyStrong" tabular color={on ? '#FFFFFF' : d === today ? c.primary : c.text}>
                  {Number(d.slice(8))}
                </T>
                <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: count ? (on ? '#FFFFFF' : c.primary) : 'transparent' }} />
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {resources && resources.length > 1 ? (
        <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 8, paddingBottom: 10 }} style={{ flexGrow: 0 }}>
          <Pill label={t('common.everyone')} size="sm" selected={who === undefined} onPress={() => setWho(undefined)} />
          {resources.map((r) => (
            <Pill key={r.value ?? ''} label={r.label} size="sm" selected={who === r.value} onPress={() => setWho(r.value)} />
          ))}
        </HScroll>
      ) : null}

      <View style={{ flex: 1, opacity: isPlaceholderData ? 0.5 : 1 }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: bottomInset + 24, gap: 9 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void rows.refetch()} tintColor={c.primary} />}>
          <View style={{ ...rtl.row, alignItems: 'center', minHeight: 38 }}>
            <T variant="heading" style={{ flex: 1 }}>
              {dateLong(noon(day), lang)}
            </T>
            {canAdd ? <IconButton size={34} label={t('m.calendar.addOn')} icon={<Plus size={18} color={c.text} />} variant="soft" onPress={add} /> : null}
          </View>
          {shownDay.length ? shownDay.map((e) => <DayCard key={e.id + (e.suggested ? '-s' : '')} event={e} block={block} />) : (
            <T muted style={{ textAlign: 'center', paddingVertical: 48 }}>
              {t('m.calendar.nothing')}
            </T>
          )}
        </ScrollView>
      </View>

      <Sheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.title}>
        {menu ? (
          <>
            <SheetOption label={t('m.common.open')} icon={<ExternalLink size={20} color={c.textMuted} />} onPress={fromMenu(() => block.onOpen(menu))} />
            {menu.suggested ? <SheetOption label={t('calendar.confirm')} icon={<Check size={20} color={c.textMuted} />} onPress={fromMenu(() => save(menu, menu.start))} /> : null}
            {chosen && offered(menu, 'claim_task') ? <SheetOption label={offered(menu, 'claim_task')!} icon={<UserRound size={20} color={c.textMuted} />} onPress={fromMenu(() => taskActions.doClaim(chosen))} /> : null}
            {complete(menu) ? <SheetOption label={offered(menu, 'complete_task')!} icon={<Check size={20} color={c.textMuted} />} onPress={fromMenu(complete(menu)!)} /> : null}
            {canMove ? <SheetOption label={t('m.calendar.move')} icon={<Clock size={20} color={c.textMuted} />} onPress={fromMenu(() => setMoving(menu))} /> : null}
            {chosen && offered(menu, 'snooze_task') ? <SheetOption label={offered(menu, 'snooze_task')!} icon={<Clock size={20} color={c.textMuted} />} onPress={fromMenu(() => taskActions.openSnooze(chosen))} /> : null}
            {targets(menu).length ? <SheetOption label={t('common.assignTo')} icon={<UserRound size={20} color={c.textMuted} />} onPress={fromMenu(() => setAssigning(menu))} /> : null}
          </>
        ) : null}
      </Sheet>
      <Sheet visible={!!assigning} onClose={() => setAssigning(null)} title={t('common.assignTo')}>
        {(assigning ? targets(assigning) : []).map((r) => (
          <SheetOption
            key={r.value}
            label={r.label}
            onPress={() => {
              const e = assigning!;
              setAssigning(null);
              void run(() => action(s.resourceAction!, { entity, id: e.id, values: { [s.resourceInput![r.kind!]!]: r.value } }), t('m.calendar.assigned'));
            }}
          />
        ))}
      </Sheet>
      {moving ? (
        <MoveForm
          event={moving}
          withEnd={!!s.move?.end}
          onClose={() => setMoving(null)}
          onSave={(start, length) => {
            save(moving, start, length);
            setMoving(null);
          }}
        />
      ) : null}
      {taskActions.snoozeSheet}
    </View>
  );
}

type Block = { onOpen: (e: Event) => void; onMenu: (e: Event) => void; onConfirm: (e: Event) => void; complete: (e: Event) => (() => void) | undefined; whose: (e: Event) => string | undefined };

/** One task of the day, raised: its time, its words, and what may be done with it. */
function DayCard({ event, block }: { event: Event; block: Block }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const detail = [event.detail, block.whose(event)].filter(Boolean).join(' · ');
  const late = event.row?.extras?.overdue === true;
  const complete = block.complete(event);
  return (
    <Pressable onPress={() => block.onOpen(event)} accessibilityRole="button" style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 10, ...c.depth.row, borderRadius: 18, ...(event.suggested ? { borderWidth: 1, borderStyle: 'dashed', borderColor: c.primary } : {}), ...rtl.padding({ start: 14, end: 6 }), paddingVertical: 10, transform: pressed ? [{ translateY: 1 }] : [] })}>
      <View style={{ width: 66 }}>
        <T variant="small" tabular color={late ? c.danger : c.primary} style={{ fontWeight: '600' }}>
          {event.at === null ? t('calendar.anytime') : clock(event.at, lang)}
        </T>
        {event.at !== null && event.length ? (
          <T variant="caption" muted tabular>
            {t('m.calendar.minutes', { count: event.length })}
          </T>
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ ...rtl.row, alignItems: 'center', gap: 5 }}>
          {event.suggested ? <Sparkles size={13} color={c.primary} accessibilityLabel={t('m.calendar.suggested')} /> : null}
          <T variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>
            {event.title}
          </T>
        </View>
        {detail ? (
          <T variant="small" muted numberOfLines={1}>
            {detail}
          </T>
        ) : null}
      </View>
      {event.suggested ? <Button title={t('calendar.confirm')} size="sm" variant="secondary" onPress={() => block.onConfirm(event)} style={{ alignSelf: 'center' }} /> : complete ? <IconButton label={t('m.calendar.done')} size={34} icon={<Check size={18} color={c.primary} />} onPress={complete} /> : null}
      <IconButton label={t('m.form.more')} size={34} icon={<MoreHorizontal size={19} color={c.textMuted} />} onPress={() => block.onMenu(event)} />
    </Pressable>
  );
}

function MoveForm({ event, withEnd, onSave, onClose }: { event: Event; withEnd: boolean; onSave: (start: string, length: number | null) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { rtl } = useTheme();
  const [at, setAt] = useState<string | null>(DAY_ONLY.test(event.start) ? null : event.start);
  const [length, setLength] = useState(event.length);
  const lengths = length && !LENGTHS.includes(length) ? [...LENGTHS, length].sort((a, b) => a - b) : LENGTHS;
  return (
    <FormModal visible title={t('m.calendar.move')} hint={[event.title, event.detail].filter(Boolean).join(' · ')} saving={false} disabled={!at} onSave={() => at && onSave(at, length)} onClose={onClose}>
      <WhenPicker label={t('m.calendar.move')} value={at} onChange={setAt} presets={[]} />
      {withEnd ? (
        <View style={{ gap: 8 }}>
          <T variant="label" muted>
            {t('m.calendar.length')}
          </T>
          <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8, borderRadius: radius.card }}>
            {lengths.map((n) => (
              <Pill key={n} size="sm" label={t('m.calendar.minutes', { count: n })} selected={n === length} onPress={() => setLength(n)} />
            ))}
          </View>
        </View>
      ) : null}
    </FormModal>
  );
}
