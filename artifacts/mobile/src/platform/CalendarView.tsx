/**
 * Any list the platform shows as a calendar. The platform says which days to show, where each row sits and what may be
 * changed; times are the office's. A day is a grid to move tasks on, and a week is a list of its days.
 */
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, Clock, ExternalLink, MoreHorizontal, Sparkles, UserRound } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, View, type ScrollViewInstance } from 'react-native';
import { Gesture, GestureDetector, LegacyScrollView as ScrollView } from 'react-native-gesture-handler';
import { action } from '@/src/api/live';
import { Button, Card, Divider, ErrorState, HScroll, IconButton, ListSkeleton, Pill, SegmentedControl, Sheet, SheetOption, T, useToast } from '@/src/components/ui';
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

const HOUR = 68;
const STEP = 15;
const GUTTER = 58;
/** A short task still needs room for its words and a finger. */
const SHORTEST = 40;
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

type Placed = Event & { at: number; lane: number; lanes: number };
/** Side by side when they would cover each other. */
function sideBySide(events: Event[]): Placed[] {
  const sorted = events.filter((e): e is Event & { at: number } => e.at !== null).sort((a, b) => a.at - b.at);
  const out: Placed[] = [];
  let group: Placed[] = [];
  let ends: number[] = [];
  const close = () => {
    for (const e of group) e.lanes = ends.length;
    out.push(...group);
    group = [];
    ends = [];
  };
  for (const e of sorted) {
    if (group.length && ends.every((x) => x <= e.at)) close();
    const free = ends.findIndex((x) => x <= e.at);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = e.at + Math.max(e.length ?? 0, SHORTEST);
    group.push({ ...e, lane, lanes: 1 });
  }
  close();
  return out;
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
  /** A task just dropped, drawn at its new time while it is saved. */
  const [dropped, setDropped] = useState<{ id: string; at: number } | null>(null);
  const rows = useRows({ ...request, ...asked }, undefined, { keep: true });
  const answer = rows.data?.pages[0];

  const { hasNextPage, isFetchingNextPage, isPlaceholderData, fetchNextPage } = rows;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isPlaceholderData) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isPlaceholderData, fetchNextPage]);

  const failed = zone.isError && !zone.data ? zone : rows.isError && !answer ? rows : null;
  if (failed) return <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void failed.refetch()} />;
  if (!answer?.range || !zone.data) return <ListSkeleton rows={4} />;

  const office = zone.data;
  const { range, resources } = answer;
  const s = answer.display.settings;
  const entity = answer.view.entity;
  const full = s.modes ? undefined : answer.displays?.find((d) => d.renderer === 'calendar' && d.key !== answer.display.key)?.key;
  const modes: CalendarMode[] = s.modes ?? (full ? ['day', 'week'] : [range.mode]);
  const go = (date: string) => setAsked((a) => ({ ...a, range: { date, mode: range.mode } }));
  // A week is served by the calendar's full display, and going back to a day by the one that suggests times.
  const show = (mode: CalendarMode, date = range.date) => setAsked((a) => ({ range: { date, mode }, display: mode === 'week' ? (full ?? a.display) : undefined }));

  const all = eventsOf(answer, rows.data!.pages.flatMap((p) => p.rows), office);
  const events = all.filter((e) => who === undefined || e.resource === who).map((e) => (dropped?.id === e.id ? { ...e, at: dropped.at } : e));
  const whose = (e: Event) => (e.suggested ? undefined : resources?.find((r) => r.value === e.resource)?.label);
  const now = instantToWall(new Date().toISOString(), office);
  const today = now.slice(0, 10);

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
    setDropped(null);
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
  const drop = (e: Event, at: number) => {
    const start = wallToInstant(wallOf(e.day, at), office);
    if (!start) return;
    setDropped({ id: e.id, at });
    save(e, start);
  };
  const add = canCreate && canMove ? (at: number) => {
    const start = wallToInstant(wallOf(range.date, at), office);
    if (start) router.push({ pathname: '/task/new', params: { at: start } });
  } : undefined;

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
  const title = range.mode === 'day' ? dateLong(noon(range.date), lang) : `${dateShort(noon(range.days[0]!), lang, false)} – ${dateShort(noon(range.days[range.days.length - 1]!), lang, false)}`;
  const picked = menu && taskOf(menu);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: spacing.lg, gap: 10, paddingBottom: 10 }}>
        <View style={{ ...rtl.row, alignItems: 'center', gap: 6 }}>
          <IconButton label={t('calendar.previous')} icon={<ChevronLeft size={22} color={c.text} style={mirror} />} variant="soft" onPress={() => go(range.prev)} />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <T variant="bodyStrong" numberOfLines={1}>
              {title}
            </T>
          </View>
          <IconButton label={t('calendar.next')} icon={<ChevronRight size={22} color={c.text} style={mirror} />} variant="soft" onPress={() => go(range.next)} />
        </View>
        <View style={{ ...rtl.row, alignItems: 'center', gap: 10 }}>
          <Button title={t('calendar.today')} size="sm" variant={range.days.includes(today) ? 'secondary' : 'raised'} onPress={() => go(today)} />
          {modes.length > 1 ? (
            <View style={{ flex: 1 }}>
              <SegmentedControl value={range.mode} onChange={(m) => show(m)} options={(['day', 'week'] as const).filter((m) => modes.includes(m)).map((m) => ({ value: m, label: t(`calendar.${m}`) }))} />
            </View>
          ) : null}
        </View>
      </View>
      {resources && resources.length > 1 ? (
        <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 8, paddingBottom: 10 }} style={{ flexGrow: 0 }}>
          <Pill label={t('common.everyone')} size="sm" selected={who === undefined} onPress={() => setWho(undefined)} />
          {resources.map((r) => (
            <Pill key={r.value ?? ''} label={r.label} size="sm" selected={who === r.value} onPress={() => setWho(r.value)} />
          ))}
        </HScroll>
      ) : null}

      <View style={{ flex: 1, opacity: isPlaceholderData ? 0.5 : 1 }}>
        {range.mode === 'day' ? (
          <Day
            key={range.date}
            events={events}
            hours={s.hours}
            opensAt={answer.scrollTo}
            now={range.date === today ? minutes(now) : null}
            empty={events.length ? null : (answer.empty?.replace('{date}', dateShort(noon(answer.emptyDate ?? range.date), lang)) ?? null)}
            hint={!!add}
            onAdd={add}
            onDrop={canMove && !dropped ? drop : undefined}
            block={block}
            bottomInset={bottomInset}
            refreshing={rows.isRefetching && !dropped}
            onRefresh={() => void rows.refetch()}
          />
        ) : (
          <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: bottomInset + 24, gap: 14 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void rows.refetch()} tintColor={c.primary} />}>
            {range.days.map((day) => {
              const own = events.filter((e) => e.day === day).sort((a, b) => (a.at ?? -1) - (b.at ?? -1));
              return (
                <View key={day} style={{ gap: 8 }}>
                  <Pressable onPress={modes.includes('day') ? () => show('day', day) : undefined} accessibilityRole="button" style={{ ...rtl.row, alignItems: 'center', gap: 8, minHeight: 36 }}>
                    <T variant="bodyStrong" color={day === today ? c.primary : undefined}>
                      {weekday(noon(day), lang)}
                    </T>
                    <T variant="small" muted style={{ flex: 1 }}>
                      {dateShort(noon(day), lang, false)}
                    </T>
                    {own.length ? (
                      <T variant="small" muted tabular>
                        {own.length}
                      </T>
                    ) : null}
                  </Pressable>
                  {own.length ? (
                    <Card padded={false}>
                      {own.map((e, i) => (
                        <View key={e.id}>
                          {i ? <Divider style={{ marginHorizontal: 14 }} /> : null}
                          <WeekRow event={e} block={block} />
                        </View>
                      ))}
                    </Card>
                  ) : (
                    <T variant="small" muted>
                      {t('m.calendar.nothing')}
                    </T>
                  )}
                </View>
              );
            })}
          </ScrollView>
        )}
      </View>

      <Sheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.title}>
        {menu ? (
          <>
            <SheetOption label={t('m.common.open')} icon={<ExternalLink size={20} color={c.textMuted} />} onPress={fromMenu(() => block.onOpen(menu))} />
            {menu.suggested ? <SheetOption label={t('calendar.confirm')} icon={<Check size={20} color={c.textMuted} />} onPress={fromMenu(() => save(menu, menu.start))} /> : null}
            {picked && offered(menu, 'claim_task') ? <SheetOption label={offered(menu, 'claim_task')!} icon={<UserRound size={20} color={c.textMuted} />} onPress={fromMenu(() => taskActions.doClaim(picked))} /> : null}
            {complete(menu) ? <SheetOption label={offered(menu, 'complete_task')!} icon={<Check size={20} color={c.textMuted} />} onPress={fromMenu(complete(menu)!)} /> : null}
            {canMove ? <SheetOption label={t('m.calendar.move')} icon={<Clock size={20} color={c.textMuted} />} onPress={fromMenu(() => setMoving(menu))} /> : null}
            {picked && offered(menu, 'snooze_task') ? <SheetOption label={offered(menu, 'snooze_task')!} icon={<Clock size={20} color={c.textMuted} />} onPress={fromMenu(() => taskActions.openSnooze(picked))} /> : null}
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

function WeekRow({ event, block }: { event: Event; block: Block }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const detail = [event.detail, block.whose(event)].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={() => block.onOpen(event)} accessibilityRole="button" style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 10, minHeight: 56, ...rtl.padding({ start: 14, end: 4 }), paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
      <T variant="small" tabular color={c.primary} style={{ width: 66 }}>
        {event.at === null ? t('calendar.anytime') : clock(event.at, lang)}
      </T>
      <View style={{ flex: 1 }}>
        <T variant="bodyStrong" numberOfLines={1}>
          {event.title}
        </T>
        {detail ? (
          <T variant="small" muted numberOfLines={1}>
            {detail}
          </T>
        ) : null}
      </View>
      <IconButton label={t('m.form.more')} icon={<MoreHorizontal size={20} color={c.textMuted} />} onPress={() => block.onMenu(event)} />
    </Pressable>
  );
}

function Day({ events, hours, opensAt, now, empty, hint, onAdd, onDrop, block, bottomInset, refreshing, onRefresh }: { events: Event[]; hours?: { from: string; to: string }; opensAt?: string; now: number | null; empty: string | null; hint: boolean; onAdd?: (at: number) => void; onDrop?: (e: Event, at: number) => void; block: Block; bottomInset: number; refreshing: boolean; onRefresh: () => void }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const [width, setWidth] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const placed = sideBySide(events);
  const anytime = events.filter((e) => e.at === null);
  const hourOf = (s: string | undefined, otherwise: number) => (s ? Number(s.slice(0, 2)) : otherwise);
  // Nothing is hidden: a task before or after the office's hours makes the day longer.
  const first = Math.min(hourOf(hours?.from, 0), ...placed.map((e) => Math.floor(e.at / 60)));
  const last = Math.min(24, Math.max(hourOf(hours?.to, 24), ...placed.map((e) => Math.ceil((e.at + Math.max(e.length ?? 0, SHORTEST)) / 60))));
  const y = (at: number) => ((at - first * 60) / 60) * HOUR;
  const opened = useRef(false);
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    if (opened.current || top === null) return;
    opened.current = true;
    const from = now !== null ? now - 60 : hourOf(opensAt, 8) * 60;
    scroller.current?.scrollTo({ y: Math.max(0, top + y(Math.max(from, first * 60))), animated: false });
  });
  const lane = Math.max(0, width - GUTTER - spacing.lg);
  return (
    // The gesture library types this ref as empty under React Native's strict types; it is the scroll view.
    <ScrollView ref={scroller as never} contentContainerStyle={{ paddingBottom: bottomInset + 24 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />}>
      {empty || hint ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: 10, gap: 2 }}>
          {empty ? <T muted>{empty}</T> : null}
          {hint ? (
            <T variant="small" muted>
              {t('m.calendar.dragHint')}
            </T>
          ) : null}
        </View>
      ) : null}
      {anytime.length ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: 14, gap: 6 }}>
          <T variant="label" muted>
            {t('calendar.anytime')}
          </T>
          <Card padded={false}>
            {anytime.map((e, i) => (
              <View key={e.id}>
                {i ? <Divider style={{ marginHorizontal: 14 }} /> : null}
                <WeekRow event={e} block={block} />
              </View>
            ))}
          </Card>
        </View>
      ) : null}
      <View onLayout={(e) => setTop(e.nativeEvent.layout.y)} style={{ height: (last - first) * HOUR + 12 }}>
        {Array.from({ length: last - first + 1 }, (_, i) => (
          <View key={i} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: i * HOUR, ...rtl.row }}>
            <T variant="caption" muted tabular style={{ width: GUTTER, marginTop: i ? -7 : 0, textAlign: 'center' }}>
              {first + i < 24 ? clock((first + i) * 60, lang).replace(':00 ', ' ') : ''}
            </T>
            <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
          </View>
        ))}
        {onAdd ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('tasks.newTask')}
            onPress={(e) => onAdd(Math.min(first * 60 + Math.floor(e.nativeEvent.locationY / (HOUR / 2)) * 30, last * 60 - 30))}
            style={{ position: 'absolute', top: 0, bottom: 12, ...rtl.position({ start: GUTTER, end: 0 }) }}
          />
        ) : null}
        {now !== null && now >= first * 60 && now <= last * 60 ? <View pointerEvents="none" style={{ position: 'absolute', top: y(now), height: 2, backgroundColor: c.danger, ...rtl.position({ start: GUTTER, end: 0 }) }} /> : null}
        {width
          ? placed.map((e) => {
              const w = lane / e.lanes;
              return (
                <TimedEvent
                  key={e.id}
                  event={e}
                  first={first * 60}
                  last={last * 60}
                  style={{ top: y(e.at), height: (Math.max(e.length ?? 0, SHORTEST) / 60) * HOUR - 2, width: w - 3, ...rtl.position({ start: GUTTER + e.lane * w }) }}
                  narrow={e.lanes > 2}
                  onDrop={onDrop}
                  block={block}
                />
              );
            })
          : null}
      </View>
    </ScrollView>
  );
}

function TimedEvent({ event, first, last, style, narrow, onDrop, block }: { event: Placed; first: number; last: number; style: object; narrow: boolean; onDrop?: (e: Event, at: number) => void; block: Block }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const [shift, setShift] = useState<number | null>(null);
  const target = (dy: number) => Math.min(Math.max(Math.round((event.at + (dy / HOUR) * 60) / STEP) * STEP, first), last - STEP);
  const drag = Gesture.Pan()
    .runOnJS(true)
    .enabled(!!onDrop)
    .activateAfterLongPress(350)
    .onStart(() => {
      void Haptics.selectionAsync();
      setShift(0);
    })
    .onUpdate((e) => setShift(e.translationY))
    .onEnd((e) => {
      const to = target(e.translationY);
      if (to !== event.at) onDrop?.(event, to);
    })
    .onFinalize(() => setShift(null));
  const at = shift === null ? event.at : target(shift);
  const complete = block.complete(event);
  const detail = [clock(at, lang), event.detail, block.whose(event)].filter(Boolean).join(' · ');
  return (
    <GestureDetector gesture={drag}>
      <View style={[{ position: 'absolute', transform: [{ translateY: ((at - event.at) / 60) * HOUR }], zIndex: shift === null ? 1 : 10, opacity: shift === null ? 1 : 0.9 }, style]}>
        <Pressable
          onPress={() => block.onOpen(event)}
          accessibilityRole="button"
          accessibilityLabel={`${event.title}, ${detail}`}
          style={{
            ...rtl.row,
            flex: 1,
            overflow: 'hidden',
            borderRadius: 12,
            backgroundColor: event.suggested ? c.card : c.primarySoft,
            borderWidth: 1,
            borderStyle: event.suggested ? 'dashed' : 'solid',
            borderColor: event.suggested || shift !== null ? c.primary : c.primarySoftBorder,
            ...rtl.padding({ start: 10, end: 2 }),
          }}
        >
          <View style={{ flex: 1, paddingVertical: 4, justifyContent: 'flex-start' }}>
            <View style={{ ...rtl.row, alignItems: 'center', gap: 4 }}>
              {event.suggested ? <Sparkles size={13} color={c.primary} accessibilityLabel={t('m.calendar.suggested')} /> : null}
              <T variant="small" numberOfLines={1} color={c.isDark ? c.text : c.primary} style={{ flex: 1, fontWeight: '600' }}>
                {event.title}
              </T>
            </View>
            <T variant="caption" muted numberOfLines={1}>
              {detail}
            </T>
          </View>
          {narrow ? null : event.suggested ? (
            <Button title={t('calendar.confirm')} size="sm" variant="raisedLight" onPress={() => block.onConfirm(event)} style={{ alignSelf: 'center' }} />
          ) : complete ? (
            <IconButton label={t('m.calendar.done')} size={36} icon={<Check size={18} color={c.primary} />} onPress={complete} />
          ) : null}
          <IconButton label={t('m.form.more')} size={36} icon={<MoreHorizontal size={18} color={c.textMuted} />} onPress={() => block.onMenu(event)} />
        </Pressable>
      </View>
    </GestureDetector>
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
