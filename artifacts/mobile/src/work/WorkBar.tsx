import { useRouter } from 'expo-router';
import { AudioLines, Play, Sparkles, X } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { Button, HScroll, IconButton, Pill } from '@/src/components/ui';
import type { RowsAnswer, RowsRequest } from '@/src/platform/api';
import { useCanWork, usePage } from '@/src/platform/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';
import { colors, radius, raisedPill, raisedPillDark, spacing } from '@/src/theme/tokens';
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
    go: (guided: boolean) => {
      start({ request, answer, name, known, selected, total, guided });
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
          <Button title={`${t('m.work.standard')} · ${total}`} accessibilityLabel={label} variant="raised" size="lg" icon={<Play size={18} color={ink} />} onPress={() => go(false)} style={{ flex: 1, paddingHorizontal: 12 }} haptic />
          {canGuide(props.answer.view.entity) ? <Button title={t('m.work.agent')} variant="raisedLight" size="lg" icon={<AudioLines size={18} color={ink} />} onPress={() => go(true)} style={{ flex: 1, paddingHorizontal: 12 }} haptic /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** The round floating buttons' size, and the space around them. */
export const ROUND = 54;
export const GAP = 12;
/** The room the floating buttons take over the end of a list. */
export const WORK_BUTTONS_HEIGHT = 3 * ROUND + 3 * GAP;
/** The same for Home's two. */
export const HOME_BUTTONS_HEIGHT = 2 * ROUND + 2 * GAP;

/** One raised round button, for floating over a page; `color` sets one apart from the main one. */
export function RoundButton({ label, color, onPress, children }: { label: string; color?: string; onPress: () => void; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: ROUND, height: ROUND, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: color ?? (c.isDark ? c.primarySoftBorder : colors.plum200), boxShadow: c.isDark ? raisedPillDark : raisedPill, transform: [{ scale: pressed ? 0.95 : 1 }] })}
    >
      {children}
    </Pressable>
  );
}

/** Home's way to the Work Mode page, in the same place as that page's own buttons, under the Live Agent over that page's first list. */
export function WorkPageButtons({ label, bottomInset }: { label: string; bottomInset: number }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const router = useRouter();
  const { start } = useWork();
  const canWork = useCanWork();
  const ink = c.isDark ? c.primary : c.primaryPressed;
  const page = usePage({ path: '/today' }).data;
  const served = page?.rows;
  const list = page?.view.children.find((n) => typeof n.settings.list === 'string' && n.settings.list === served?.request.list && n.display.renderer !== 'count') ?? page?.view;
  const known = served?.answer.rows.map((r) => r.id) ?? [];
  const total = served?.answer.total ?? known.length;
  const guided = !!served && total > 0 && canWork(list) && canGuide(served.answer.view.entity);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', bottom: bottomInset + GAP, ...rtl.position({ end: spacing.lg }), gap: GAP }}>
      {guided ? (
        <RoundButton label={t('m.work.agent')} color={c.primarySoft} onPress={() => start({ ...served, name: list?.label ?? served.answer.view.label, known, selected: [], total, guided: true })}>
          <AudioLines size={24} color={ink} />
        </RoundButton>
      ) : null}
      <RoundButton label={label} onPress={() => router.navigate('/work')}>
        <Play size={24} color={ink} />
      </RoundButton>
    </View>
  );
}

/** The way into work mode on a list page: round buttons floating over it, the Assistant above the Live Agent above Work Through. */
export function WorkButtons({ bottomInset, ...props }: Props & { bottomInset: number }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const router = useRouter();
  const { total, label, go } = useStart(props);
  const ink = c.isDark ? c.primary : c.primaryPressed;
  const picked = props.selected?.length ?? 0;
  if (!total) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', bottom: bottomInset + GAP, ...rtl.position({ end: spacing.lg }), alignItems: 'center', gap: GAP }}>
      {picked ? <Pill size="sm" label={String(picked)} icon={<X size={14} color={c.text} />} onPress={props.onClear} accessibilityLabel={t('m.work.unpick', { n: picked })} /> : null}
      <RoundButton label={t('m.tabs.assistant')} color={c.card} onPress={() => router.push('/ask' as never)}>
        <Sparkles size={23} color={ink} />
      </RoundButton>
      {canGuide(props.answer.view.entity) ? (
        <RoundButton label={t('m.work.agent')} color={c.primarySoft} onPress={() => go(true)}>
          <AudioLines size={24} color={ink} />
        </RoundButton>
      ) : null}
      <RoundButton label={label} onPress={() => go(false)}>
        <Play size={24} color={ink} />
      </RoundButton>
    </View>
  );
}
