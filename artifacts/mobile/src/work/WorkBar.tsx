import { useRouter } from 'expo-router';
import { AudioLines, Play, Sparkles, X } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { Button, HScroll, IconButton, Pill } from '@/src/components/ui';
import type { RowsAnswer, RowsRequest } from '@/src/platform/api';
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

const ROUND = 54;
const GAP = 12;
/** The room the floating buttons take over the end of a list. */
export const WORK_BUTTONS_HEIGHT = 3 * ROUND + 3 * GAP;

/** The way into work mode on a list page: round buttons floating over it, the Assistant above the Live Agent above Work Through. */
export function WorkButtons({ bottomInset, ...props }: Props & { bottomInset: number }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const router = useRouter();
  const { total, label, go } = useStart(props);
  const ink = c.isDark ? c.primary : c.primaryPressed;
  const picked = props.selected?.length ?? 0;
  if (!total) return null;
  const round = (name: string, icon: React.ReactNode, fill: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={({ pressed }) => ({ width: ROUND, height: ROUND, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: fill, boxShadow: c.isDark ? raisedPillDark : raisedPill, transform: [{ scale: pressed ? 0.95 : 1 }] })}
    >
      {icon}
    </Pressable>
  );
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', bottom: bottomInset + GAP, ...rtl.position({ end: spacing.lg }), alignItems: 'center', gap: GAP }}>
      {picked ? <Pill size="sm" label={String(picked)} icon={<X size={14} color={c.text} />} onPress={props.onClear} accessibilityLabel={t('m.work.unpick', { n: picked })} /> : null}
      {round(t('m.tabs.assistant'), <Sparkles size={23} color={ink} />, c.card, () => router.push('/ask' as never))}
      {canGuide(props.answer.view.entity) ? round(t('m.work.agent'), <AudioLines size={24} color={ink} />, c.primarySoft, () => go(true)) : null}
      {round(label, <Play size={24} color={ink} />, c.isDark ? c.primarySoftBorder : colors.plum200, () => go(false))}
    </View>
  );
}
