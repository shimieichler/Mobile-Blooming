import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { HScroll, Pill, T } from '@/src/components/ui';
import { dateShort, dateTime, time } from '@/src/i18n/format';
import { useTheme } from '@/src/theme/ThemeProvider';
import { dayChoices, timeChoices } from '@/src/utils/dueChoices';

export type Preset = { key: string; label: string; at: string | null };

/** A day and a time, with the platform's quick picks. Tapping the picked one again clears it. */
export function WhenPicker({ label, value, onChange, presets, none }: { label: string; value: string | null; onChange: (iso: string | null) => void; presets: Preset[]; none?: string }) {
  const { t } = useTranslation();
  const { lang, rtl } = useTheme();
  // Nothing is picked until the person picks; the choices then start from 10 in the morning.
  const [start] = React.useState(() => new Date(new Date().setHours(10, 0, 0, 0)).toISOString());
  const of = (choices: typeof dayChoices) => choices(value ?? start, value ?? start).map((d) => ({ ...d, selected: !!value && d.selected }));
  const quick = presets.filter((p) => p.at && Date.parse(p.at) > Date.now());
  return (
    <View style={{ gap: 8 }}>
      <T variant="label" muted>
        {label} · {value ? dateTime(value, lang) : (none ?? t('m.work.noDate'))}
      </T>
      {quick.length ? (
        <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
          {quick.map((p) => {
            const on = !!value && Date.parse(p.at!) === Date.parse(value);
            return <Pill key={p.key} label={p.label} selected={on} onPress={() => onChange(on ? null : p.at)} />;
          })}
        </View>
      ) : null}
      <HScroll contentContainerStyle={{ gap: 8 }}>
        {of(dayChoices).map((d) => (
          <Pill key={d.iso} size="sm" label={dateShort(d.iso, lang, false)} selected={d.selected} onPress={() => onChange(d.selected ? null : d.iso)} />
        ))}
      </HScroll>
      {value ? (
        <HScroll contentContainerStyle={{ gap: 8 }}>
          {of(timeChoices).map((d) => (
            <Pill key={d.iso} size="sm" label={time(d.iso, lang)} selected={d.selected} onPress={() => onChange(d.iso)} />
          ))}
        </HScroll>
      ) : null}
    </View>
  );
}
