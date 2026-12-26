import { useRouter } from 'expo-router';
import { AudioLines, Play, X } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button, HScroll, IconButton, Pill, T } from '@/src/components/ui';
import type { RowsAnswer, RowsRequest } from '@/src/platform/api';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { canGuide, useWork, type WorkRun } from './run';

/** The way into work mode, on the list it runs over: its picked rows, else all of it. Runs left earlier wait above it. */
export function WorkBar({ request, answer, name, items, known, selected = [], onClear, bottomInset = 0 }: { request: RowsRequest; answer: RowsAnswer; name: string; items?: string; known: string[]; selected?: string[]; onClear?: () => void; bottomInset?: number }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const router = useRouter();
  const { runs, start } = useWork();
  const total = answer.total ?? known.length;
  const position = (r: WorkRun) => t('m.work.position', { n: Math.min(r.at + 1, r.items.length), total: r.items.length });
  if (!total && !runs.length) return null;
  const words = answer.view.entityLabel;
  const what = items?.toLocaleLowerCase() ?? (total === 1 ? words?.singular : words?.plural) ?? '';
  const count = selected.length || total;
  const ink = c.isDark ? c.primary : c.primaryPressed;
  const go = (guided: boolean) => {
    start({ request, answer, name, known, selected, total, guided });
    onClear?.();
  };
  return (
    <View style={{ paddingTop: 10, paddingBottom: bottomInset + 10, gap: 8, backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.border }}>
      {runs.length ? (
        <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 8 }} style={{ flexGrow: 0 }}>
          {runs.map((r) => (
            <Pill key={r.id} label={t('m.work.resume', { name: r.name, position: position(r) })} onPress={() => router.push(`/work/${r.id}` as never)} />
          ))}
        </HScroll>
      ) : null}
      {total ? (
        <View style={{ paddingHorizontal: spacing.lg, gap: 8 }}>
          <View style={{ ...rtl.row, alignItems: 'center', gap: 10 }}>
            <Button title={`${t('m.work.standard')} · ${count}`} accessibilityLabel={selected.length ? t('m.work.throughSelected', { n: selected.length }) : t('m.work.through', { count: total, items: what })} variant="raised" size="lg" icon={<Play size={18} color={ink} />} onPress={() => go(false)} style={{ flex: 1, paddingHorizontal: 12 }} haptic />
            {canGuide(answer.view.entity) ? <Button title={t('m.work.agent')} variant="raisedLight" size="lg" icon={<AudioLines size={18} color={ink} />} onPress={() => go(true)} style={{ flex: 1, paddingHorizontal: 12 }} haptic /> : null}
            {selected.length && onClear ? <IconButton label={t('common.cancel')} icon={<X size={20} color={c.text} />} variant="soft" onPress={onClear} /> : null}
          </View>
          {onClear && !selected.length ? (
            <T variant="caption" muted style={{ textAlign: 'center' }}>
              {t('m.work.hint')}
            </T>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
