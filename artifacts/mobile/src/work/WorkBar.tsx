import { useRouter } from 'expo-router';
import { Play, Sparkles, X } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { Button, HScroll, Pill } from '@/src/components/ui';
import type { RowsAnswer, RowsRequest } from '@/src/platform/api';
import { useTabsShown } from '@/src/features/SideTabs';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import { canGuide, useWork, type WorkRun } from './run';

type Props = { request: RowsRequest; answer: RowsAnswer; name: string; items?: string; known: string[]; selected?: string[]; onClear?: () => void };

/** What both ways in need: how many rows, what to call them, and the start itself. */
function useStart({ request, answer, name, items, known, selected = [], onClear }: Props) {
  const { t } = useTranslation();
  const { start } = useWork();
  const total = answer.total ?? known.length;
  const words = answer.view.entityLabel;
  const what = items?.toLocaleLowerCase() ?? (total === 1 ? words?.singular : words?.plural) ?? '';
  return {
    total,
    label: selected.length ? t('m.work.throughSelected', { n: selected.length }) : t('m.work.through', { count: total, items: what }),
    // A task list opens beside the voice helper, any other list goes row by row, as on the web.
    go: () => {
      start({ request, answer, name, known, selected, total, guided: canGuide(answer.view.entity) });
      onClear?.();
    },
  };
}

/** Runs left earlier, to carry on with. */
export function OpenRuns() {
  const { t } = useTranslation();
  const router = useRouter();
  const { runs } = useWork();
  const position = (r: WorkRun) => t('m.work.position', { n: Math.min(r.at + 1, r.items.length), total: r.items.length });
  if (!runs.length) return null;
  return (
    <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 6 }}>
      {runs.map((r) => (
        <Pill key={r.id} size="sm" label={t('m.work.resume', { name: r.name, position: position(r) })} onPress={() => router.push(`/work/${r.id}` as never)} />
      ))}
    </HScroll>
  );
}

/** The way into work mode from a list inside a record. */
export function WorkBar(props: Props) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const { runs } = useWork();
  const { total, label, go } = useStart(props);
  const ink = c.isDark ? c.primary : c.primaryPressed;
  if (!total && !runs.length) return null;
  return (
    <View style={{ paddingVertical: 10, gap: 8, backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.border }}>
      <OpenRuns />
      {total ? (
        <View style={{ ...rtl.row, alignItems: 'center', gap: 10, paddingHorizontal: spacing.lg }}>
          <Button title={`${t('m.work.agent')} · ${total}`} accessibilityLabel={label} variant="raised" size="lg" icon={<Play size={18} color={ink} />} onPress={go} style={{ flex: 1, paddingHorizontal: 12 }} haptic />
        </View>
      ) : null}
    </View>
  );
}

/** The round floating buttons' size, and the space around them. */
export const ROUND = 54;
export const GAP = 12;
/** The room the floating buttons take over the end of a page. */
export const useWorkButtonsHeight = () => (useTabsShown() ? 1 : 2) * (ROUND + GAP);

/** One raised round button, for floating over a page; `color` sets one apart from the main one. */
export function RoundButton({ label, color, onPress, children }: { label: string; color?: string; onPress: () => void; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: ROUND, height: ROUND, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', ...(color ? c.depth.pill : c.depth.main), transform: pressed ? [{ translateY: 2 }, { scale: 0.96 }] : [] })}
    >
      {children}
    </Pressable>
  );
}

/** The buttons floating over a page: Work Mode, under the Assistant where the tabs, which have it, are not on the screen. */
function FloatingPair({ label, onWork, bottomInset, children }: { label: string; onWork?: () => void; bottomInset: number; children?: React.ReactNode }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const router = useRouter();
  const tabs = useTabsShown();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', bottom: bottomInset + GAP, ...rtl.position({ end: spacing.lg }), alignItems: 'center', gap: GAP }}>
      {children}
      {tabs ? null : (
        <RoundButton label={t('m.tabs.assistant')} color={c.card} onPress={() => router.push('/ask' as never)}>
          <Sparkles size={23} color={c.isDark ? c.primary : c.primaryPressed} />
        </RoundButton>
      )}
      {onWork ? (
        <RoundButton label={label} onPress={onWork}>
          <Play size={24} color="#FFFFFF" />
        </RoundButton>
      ) : null}
    </View>
  );
}

/** On Home, Work Mode carries on with the tasks left open, or starts on today's own, as the web's button does from any page. */
export function HomeButtons({ canWork, bottomInset }: { canWork: boolean; bottomInset: number }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { runs, ready, start, patch } = useWork();
  const work = () => {
    const left = [...runs].reverse().find((r) => canGuide(r.entity) && r.at < r.items.length);
    if (!left) return start({ request: { list: 'tasks.today.mine' }, answer: { entity: 'task', columns: [], primary: null }, name: t('m.work.myTasks'), known: [], selected: [], total: 0, guided: true });
    patch(left.id, (r) => ({ ...r, guided: true }));
    router.push(`/work/${left.id}` as never);
  };
  return <FloatingPair label={t('m.work.agent')} onWork={canWork ? () => ready && work() : undefined} bottomInset={bottomInset} />;
}

/** On a list, Work Mode goes through that list, or the rows picked from it. */
export function WorkButtons({ bottomInset, ...props }: Props & { bottomInset: number }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { total, label, go } = useStart(props);
  const picked = props.selected?.length ?? 0;
  if (!total) return null;
  return (
    <FloatingPair label={label} onWork={go} bottomInset={bottomInset}>
      {picked ? <Pill size="sm" label={String(picked)} icon={<X size={14} color={c.text} />} onPress={props.onClear} accessibilityLabel={t('m.work.unpick', { n: picked })} /> : null}
    </FloatingPair>
  );
}
