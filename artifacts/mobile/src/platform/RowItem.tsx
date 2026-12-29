import { CheckCircle2, Circle } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { Badge, Row, T, type Tone } from '@/src/components/ui';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import type { PlatformRow, RowsAnswer } from './api';
import { DataIcon } from './DataIcon';
import { cellOf, isBlank, levelOf, shownColumns, tonedOf, wordsOf } from './values';

const TONES: Record<string, Tone> = { info: 'info', success: 'success', warning: 'warning', danger: 'danger' };
export const toneOf = (tone: string): Tone => TONES[tone] ?? 'neutral';
const SUB_COLUMNS = 2;

/** The importance number in its level's colour. */
function Level({ value }: { value: unknown }) {
  const { c, font, lang } = useTheme();
  const level = levelOf(value, lang);
  if (!level) return null;
  const [bg, fg] = level.tone === 'danger' ? [c.dangerSoft, c.danger] : level.tone === 'warning' ? [c.warningSoft, c.warning] : [c.neutralSoft, c.textMuted];
  return (
    <View accessibilityLabel={level.words} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <T variant="small" tabular color={fg} style={font('700')}>
        {level.score ?? '·'}
      </T>
    </View>
  );
}

/** One row of any list, from the list's own columns: importance, icon, title, the next two columns, and its status. */
export function RowItem({ row, answer, onPress, onLongPress, picked, flat }: { row: PlatformRow; answer: RowsAnswer; onPress?: (() => void) | null; onLongPress?: () => void; /** While rows are being picked: whether this one is. */ picked?: boolean; /** Inside a card: a line of it, not a slab of its own. */ flat?: boolean }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const shown = shownColumns(answer);
  const { primary, leading } = answer.display.settings;
  const chips = shown.find((x) => x.type === 'chips');
  const rest = shown.filter((x) => x.type !== 'chips');
  const title = rest.find((x) => x.field === primary?.field) ?? rest[0];
  const status = rest.find((x) => x !== title && tonedOf(cellOf(row, x.field)));
  const badge = status && tonedOf(cellOf(row, status.field));
  const sub = rest.filter((x) => x !== title && x !== status && !isBlank(cellOf(row, x.field))).slice(0, SUB_COLUMNS);
  const lead = leading && (cellOf(row, leading.field) as { key?: string } | null)?.key;
  return (
    <Pressable
      onPress={onPress ?? undefined}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ selected: picked === true }}
      style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: flat ? spacing.lg : 14, paddingVertical: 10, ...(flat ? { backgroundColor: pressed ? c.primarySoft : 'transparent' } : { ...c.depth.row, borderRadius: 16, marginHorizontal: spacing.md, marginBottom: 8, transform: pressed ? [{ translateY: 1 }] : [] }), ...(picked ? { backgroundImage: undefined, backgroundColor: c.primarySoftBorder } : {}) })}
    >
      {picked === undefined ? null : picked ? <CheckCircle2 size={22} color={c.primary} /> : <Circle size={22} color={c.border} />}
      {chips ? <Level value={cellOf(row, chips.field)} /> : null}
      {lead ? <DataIcon name={leading?.icons?.[lead]} size={18} color={c.textMuted} /> : null}
      <View style={{ flex: 1, gap: 3 }}>
        <T variant="bodyStrong" numberOfLines={2}>
          {title ? wordsOf(title, cellOf(row, title.field), { t, lang }) : ''}
        </T>
        {sub.length ? (
          <T variant="small" muted numberOfLines={1}>
            {sub.map((x) => (x.type === 'boolean' ? x.label + ': ' : '') + wordsOf(x, cellOf(row, x.field), { t, lang })).join(' · ')}
          </T>
        ) : null}
        {badge ? (
          <Row>
            <Badge label={badge.label} tone={toneOf(badge.tone)} />
          </Row>
        ) : null}
      </View>
    </Pressable>
  );
}
