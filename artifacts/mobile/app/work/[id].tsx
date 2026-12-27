import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { AudioLines, Check, CheckCircle2, ListChecks, Pause, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Button, EmptyState, IconButton, Screen, Sheet, SheetOption, T } from '@/src/components/ui';
import { dateTime } from '@/src/i18n/format';
import type { PlatformRow } from '@/src/platform/api';
import { afterSheet } from '@/src/platform/FormModal';
import { cellOf, refsOf, wordsOf } from '@/src/platform/values';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { AgentSession } from '@/src/live/AgentSession';
import { canGuide, onlyIds, readAll, useWork, type WorkRun } from '@/src/work/run';
import { WorkStep } from '@/src/work/WorkStep';

/** Work mode: one row of a list at a time. Going back keeps the place; Exit ends it. */
export default function WorkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { runs, ready, exit } = useWork();
  const focused = useIsFocused();
  const run = runs.find((r) => r.id === id);
  const gone = ready && !run;
  useEffect(() => {
    // One closed while another page is over it leaves when it is reached, not the page on top.
    if (!gone || !focused) return;
    if (router.canGoBack()) router.back();
    else router.replace('/work');
  }, [gone, focused, router]);
  // Only one Live Agent at a time: the one on screen closes the others.
  useEffect(() => {
    if (focused && run?.guided) runs.forEach((r) => r.guided && r.id !== run.id && exit(r.id));
  }, [focused, run, runs, exit]);
  return <Screen>{run ? <Run run={run} /> : null}</Screen>;
}

function Run({ run }: { run: WorkRun }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const { patch, exit, next: nextPart } = useWork();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [queue, setQueue] = useState(false);
  const [reading, setReading] = useState(false);
  const { items, at } = run;
  const item = items[at];

  // The same list read again over the queue at every step: a row it no longer holds is done, snoozed or gone.
  const live = useQuery({
    queryKey: ['rows', lang, 'workLive', run.id, run.offset, items.length, at],
    queryFn: async () => (await readAll(onlyIds(run.request, items))).rows.map((r) => r.id),
    enabled: !run.filling && items.length > 0,
    staleTime: 0,
    gcTime: 60_000,
    placeholderData: keepPreviousData,
  });
  // The words of every row in the queue, whatever has become of it.
  const words = useQuery({
    queryKey: ['rows', lang, 'workWords', run.id, run.offset, items.length],
    queryFn: async () => (await readAll({ view: { entity: run.entity, filters: [{ field: 'self', op: 'in', value: items }], sort: [], columns: run.columns } })).rows,
    enabled: !run.filling && items.length > 0,
  });
  const rows = useMemo(() => new Map((words.data ?? []).map((r) => [r.id, r])), [words.data]);
  const open = useMemo(() => new Set(live.data ?? items), [live.data, items]);
  const settled = !run.filling && live.isSuccess && !live.isFetching && !live.isPlaceholderData;

  const seen = useRef<string | null>(null);
  const held = useRef<string | null>(null);
  const hold = (on: boolean) => {
    held.current = on ? (item ?? null) : null;
    if (on) seen.current = item ?? null;
  };
  useEffect(() => {
    if (!settled || !item || held.current === item) return;
    if (open.has(item)) {
      seen.current = item;
      return;
    }
    // Finished from here it moves on quietly; one already finished when reached is counted as passed over.
    const own = seen.current === item;
    patch(run.id, (r) => {
      if (r.items[r.at] !== item) return r;
      const following = r.items.findIndex((x, i) => i > r.at && open.has(x));
      return { ...r, at: following < 0 ? r.items.length : following, passed: r.passed + (own ? 0 : 1) };
    });
  }, [settled, item, open, patch, run.id]);

  const titleOf = (row: PlatformRow | undefined) => (row ? wordsOf({ type: 'text' }, cellOf(row, run.primary ?? 'title'), { t, lang }) : '…');
  const about = (row: PlatformRow | undefined) =>
    row ? [...run.columns.flatMap((f) => (f === run.primary ? [] : refsOf(row.cells[f]).slice(0, 1).map((r) => r.title))), typeof row.cells.due_at === 'string' ? dateTime(row.cells.due_at, lang) : ''].filter(Boolean).join(' · ') : '';
  const go = (n: number) => {
    setQueue(false);
    patch(run.id, (r) => ({ ...r, at: n }));
  };
  const skip = () => patch(run.id, (r) => ({ ...r, skipped: item && !r.skipped.includes(item) ? [...r.skipped, item] : r.skipped, at: Math.min(r.at + 1, r.items.length) }));
  const more = async () => {
    setReading(true);
    await nextPart(run);
    setReading(false);
  };

  const position = t('m.work.position', { n: Math.min(at + 1, items.length), total: items.length });
  const left = items.filter((x) => open.has(x));
  const following = items[at + 1];
  const long = run.more || run.offset > 0 || (run.total !== null && run.total > items.length && !run.filling);
  return (
    <>
      <ScreenHeader
        title={run.name}
        subtitle={run.filling ? t('m.work.loading') : long ? t(run.offset ? 'm.work.chunkNext' : 'm.work.chunkFirst', { from: run.offset + 1, to: run.offset + items.length, n: items.length, total: run.total ?? '?' }) : undefined}
        right={
          <>
            {canGuide(run.entity) ? <IconButton label={t(run.guided ? 'm.work.standard' : 'm.work.agent')} icon={run.guided ? <ListChecks size={21} color={c.text} /> : <AudioLines size={22} color={c.primary} />} onPress={() => patch(run.id, (r) => ({ ...r, guided: !r.guided }))} /> : null}
            <IconButton label={t('m.work.exit')} icon={<X size={22} color={c.text} />} onPress={() => (run.guided && item ? setLeaving(true) : exit(run.id))} />
          </>
        }
      />
      <View style={{ height: 3, backgroundColor: c.neutralSoft }}>
        <View style={{ height: 3, alignSelf: lang === 'yi' ? 'flex-end' : 'flex-start', width: `${items.length ? (Math.min(at + 1, items.length) / items.length) * 100 : 0}%`, backgroundColor: c.primaryFill }} />
      </View>
      {run.passed ? (
        <T variant="caption" muted style={{ paddingHorizontal: spacing.lg, paddingTop: 6 }}>
          {t('m.work.passed', { count: run.passed })}
        </T>
      ) : null}
      <View style={{ ...rtl.row, alignItems: 'center', gap: 10, paddingHorizontal: spacing.lg, paddingVertical: 6 }}>
        <Button title={position} variant="secondary" size="sm" accessibilityLabel={`${t('m.work.queue')}: ${position}`} onPress={() => setQueue(true)} />
        {following && rows.has(following) ? (
          <T variant="caption" muted numberOfLines={1} style={{ flex: 1 }}>
            {t('m.work.next')}: {titleOf(rows.get(following))}
          </T>
        ) : null}
      </View>
      <View style={{ flex: 1, paddingBottom: item && run.guided ? 0 : insets.bottom + 10 }}>
        {/* The Live Agent's own bar goes down to the edge of the screen. */}
        {item && run.guided ? (
          <AgentSession id={item} fromSelection={run.total === null} onSkip={skip} onHold={hold} />
        ) : item ? (
          <WorkStep key={item} entity={run.entity} id={item} onSkip={skip} onHold={hold} />
        ) : run.filling ? (
          <ActivityIndicator color={c.primary} style={{ flex: 1 }} />
        ) : (
          <EmptyState
            icon={<CheckCircle2 size={24} color={c.primary} />}
            title={t(left.length ? 'm.work.end' : 'm.work.allDone')}
            body={left.length ? t('m.work.stillOpen', { count: left.length }) : undefined}
            action={
              <View style={{ gap: 10, alignItems: 'center' }}>
                {run.more ? <Button title={t('m.work.continue')} loading={reading} onPress={() => void more()} style={{ alignSelf: 'center' }} /> : null}
                {left.length ? <Button title={t('m.work.backToSkipped')} variant="secondary" onPress={() => go(items.indexOf(left[0]!))} style={{ alignSelf: 'center' }} /> : null}
                <Button title={t('m.work.exitShort')} variant="outline" onPress={() => exit(run.id)} style={{ alignSelf: 'center' }} />
              </View>
            }
          />
        )}
      </View>

      <Sheet visible={leaving} onClose={() => setLeaving(false)} title={t('m.live.leaveTitle')}>
        <SheetOption
          label={t('m.live.leavePause')}
          sub={t('m.live.leavePauseHint')}
          icon={<Pause size={20} color={c.textMuted} />}
          onPress={() => {
            setLeaving(false);
            afterSheet(() => (router.canGoBack() ? router.back() : router.replace('/work')));
          }}
        />
        <SheetOption
          label={t('m.live.leaveClose')}
          sub={t('m.live.leaveCloseHint')}
          tone="danger"
          icon={<X size={20} color={c.danger} />}
          onPress={() => {
            setLeaving(false);
            afterSheet(() => exit(run.id));
          }}
        />
        <Button title={t('common.cancel')} variant="ghost" fullWidth onPress={() => setLeaving(false)} />
      </Sheet>

      <Sheet visible={queue} onClose={() => setQueue(false)} title={t('m.work.queue')}>
        {items.map((x, n) => {
          const done = !open.has(x);
          const state = done ? t('m.work.done') : run.skipped.includes(x) ? t('m.work.skipped') : '';
          return (
            <SheetOption
              key={x}
              label={`${n + 1}. ${titleOf(rows.get(x))}`}
              sub={[state, about(rows.get(x))].filter(Boolean).join(' · ')}
              icon={done ? <Check size={18} color={c.success} /> : undefined}
              selected={n === at}
              onPress={() => (done ? undefined : go(n))}
            />
          );
        })}
      </Sheet>
    </>
  );
}
