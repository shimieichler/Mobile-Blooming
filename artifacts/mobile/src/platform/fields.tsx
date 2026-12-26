/** The editors of a form: one per field type, giving the value the platform takes (null when empty). */
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Search, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Modal, Pressable, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Button, Divider, IconButton, Input, Pill, Screen, Sheet, SheetOption, T } from '@/src/components/ui';
import { useDebounced } from '@/src/features/useDebounced';
import { dateShort } from '@/src/i18n/format';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import type { Option } from './api';

export type FormValue = string | number | boolean | null;
const EDITABLE = new Set(['text', 'choice', 'number', 'money', 'percent', 'date', 'boolean', 'phone']);
export const canEditType = (type: string) => EDITABLE.has(type);
const PILLS = 12;

export function Labelled({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <T variant="label" muted>
        {label}
      </T>
      {children}
      {error ? (
        <T variant="small" color={c.danger}>
          {error}
        </T>
      ) : null}
    </View>
  );
}

/** Typed digits as the platform takes them ("$675,000" is 675000); undefined when it is not a number. */
export function parseAmount(text: string): string | null | undefined {
  const typed = text.replace(/[\s,$%]/g, '');
  if (!typed) return null;
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(typed)) return undefined;
  return typed.startsWith('.') ? '0' + typed : typed.endsWith('.') ? typed.slice(0, -1) : typed;
}
const asTyped = (value: FormValue) => (value === null ? '' : String(value).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''));

function AmountInput({ label, type, value, onChange, onInvalid }: { label: string; type: string; value: FormValue; onChange: (v: FormValue) => void; onInvalid?: (bad: boolean) => void }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const [typed, setTyped] = useState(() => asTyped(value));
  const bad = parseAmount(typed) === undefined;
  return (
    <>
      <Input
        value={typed}
        keyboardType="decimal-pad"
        accessibilityLabel={label}
        leading={type === 'money' ? <T muted>$</T> : undefined}
        trailing={type === 'percent' ? <T muted>%</T> : undefined}
        onChangeText={(text) => {
          setTyped(text);
          const amount = parseAmount(text);
          onInvalid?.(amount === undefined);
          if (amount !== undefined) onChange(amount !== null && type === 'number' ? Number(amount) : amount);
        }}
      />
      {bad ? (
        <T variant="small" color={c.danger}>
          {t('m.form.notANumber')}
        </T>
      ) : null}
    </>
  );
}

type EditorProps = { label: string; type: string; value: FormValue; onChange: (v: FormValue) => void; onInvalid?: (bad: boolean) => void; options?: Option[]; error?: string; maxLength?: number; multiline?: boolean };
export function FieldEditor({ label, type, value, onChange, onInvalid, options = [], error, maxLength, multiline }: EditorProps) {
  const { c, rtl } = useTheme();
  const editor = (() => {
    switch (type) {
      case 'choice':
        return options.length > PILLS ? (
          <PickerField label={label} value={typeof value === 'string' ? value : null} valueLabel={options.find((o) => o.key === value)?.label} name={['fixed', label]} load={async (s) => options.filter((o) => o.label.toLowerCase().includes(s.toLowerCase()))} onPick={(o) => onChange(o?.key ?? null)} />
        ) : (
          <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
            {options.map((o) => (
              <Pill key={o.key} label={o.label} selected={o.key === value} onPress={() => onChange(o.key === value ? null : o.key)} />
            ))}
          </View>
        );
      case 'number':
      case 'money':
      case 'percent':
        return <AmountInput label={label} type={type} value={value} onChange={onChange} onInvalid={onInvalid} />;
      case 'date':
        return <DateField label={label} value={typeof value === 'string' ? value : null} onChange={onChange} />;
      case 'boolean':
        return <Switch value={value === true} onValueChange={onChange} trackColor={{ true: c.primaryFill }} thumbColor="#fff" accessibilityLabel={label} />;
      default:
        return <Input value={typeof value === 'string' ? value : ''} onChangeText={(s) => onChange(s || null)} multiline={multiline} maxLength={maxLength} keyboardType={type === 'phone' ? 'phone-pad' : 'default'} accessibilityLabel={label} />;
    }
  })();
  return (
    <Labelled label={label} error={error}>
      {editor}
    </Labelled>
  );
}

function Opener({ label, words, empty, icon, onPress, onClear }: { label: string; words: string; empty: boolean; icon: React.ReactNode; onPress: () => void; onClear?: () => void }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  return (
    <View style={{ ...rtl.row, alignItems: 'center', minHeight: 46, borderRadius: 23, paddingHorizontal: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, gap: 8 }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${words}`} style={{ ...rtl.row, flex: 1, alignItems: 'center', gap: 8, minHeight: 44 }}>
        <T muted={empty} numberOfLines={1} style={{ flex: 1 }}>
          {words}
        </T>
        {icon}
      </Pressable>
      {!empty && onClear ? <IconButton size={32} label={t('m.form.clear')} icon={<X size={16} color={c.textMuted} />} onPress={onClear} /> : null}
    </View>
  );
}

export type Picked = Option & { cells?: Record<string, unknown> };
/** One row or choice out of a long list, searched where the list is kept. */
export function PickerField({ label, value, valueLabel, name, load, onPick, makeNew }: { label: string; value: string | null; valueLabel?: string; name: unknown[]; load: (search: string) => Promise<Picked[]>; onPick: (option: Picked | null) => void; makeNew?: { label: string; onPress: () => void } }) {
  const { t } = useTranslation();
  const { c, lang } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const search = useDebounced(typed, 250).trim();
  const found = useQuery({ queryKey: ['options', lang, ...name, search], queryFn: () => load(search), enabled: open, staleTime: 30_000, placeholderData: (was) => was });
  const close = () => {
    setOpen(false);
    setTyped('');
  };
  return (
    <>
      <Opener label={label} words={value ? (valueLabel ?? '…') : t('m.form.choose')} empty={!value} icon={<ChevronDown size={18} color={c.textMuted} />} onPress={() => setOpen(true)} onClear={() => onPick(null)} />
      {makeNew ? <Button title={makeNew.label} variant="ghost" size="sm" onPress={makeNew.onPress} /> : null}
      <Modal visible={open} animationType="slide" onRequestClose={close} backdropColor={c.bg} statusBarTranslucent navigationBarTranslucent>
        <Screen>
          <ScreenHeader title={label} onBack={close} />
          <View style={{ paddingHorizontal: spacing.lg, paddingBottom: 8 }}>
            <Input value={typed} onChangeText={setTyped} onClear={() => setTyped('')} placeholder={t('m.common.search')} leading={<Search size={18} color={c.textMuted} />} autoCorrect={false} />
          </View>
          <FlatList
            data={found.data ?? []}
            keyExtractor={(o) => o.key}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: spacing.sm, paddingBottom: insets.bottom + 24 }}
            ItemSeparatorComponent={() => <Divider style={{ marginHorizontal: 14 }} />}
            renderItem={({ item }) => (
              <SheetOption
                label={item.label}
                selected={item.key === value}
                onPress={() => {
                  onPick(item);
                  close();
                }}
              />
            )}
            ListEmptyComponent={
              found.isLoading ? (
                <ActivityIndicator color={c.primary} style={{ margin: 24 }} />
              ) : found.isError ? (
                <Button title={t('common.retry')} variant="secondary" onPress={() => void found.refetch()} style={{ margin: 16 }} />
              ) : (
                <T muted style={{ padding: 16 }}>
                  {t('m.form.nothingFound')}
                </T>
              )
            }
          />
        </Screen>
      </Modal>
    </>
  );
}

const two = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${two(m + 1)}-${two(d)}`;
/** A day out of a month, any year. Days are plain "2026-12-26" words, so no timezone can move them. */
export function DaySheet({ visible, title, value, onPick, onClose, from }: { visible: boolean; title: string; value: string | null; onPick: (day: string) => void; onClose: () => void; /** The first day that may be picked. */ from?: string }) {
  const { t } = useTranslation();
  const { c, lang, mirror, rtl } = useTheme();
  const [shown, setShown] = useState<{ y: number; m: number } | null>(null);
  const now = new Date();
  const start = value ? { y: Number(value.slice(0, 4)), m: Number(value.slice(5, 7)) - 1 } : { y: now.getFullYear(), m: now.getMonth() };
  const { y, m } = shown ?? start;
  const move = (months: number) => {
    const d = new Date(y, m + months, 1);
    setShown({ y: d.getFullYear(), m: d.getMonth() });
  };
  const blanks = new Date(y, m, 1).getDay();
  const cells = [...Array.from({ length: blanks }, () => 0), ...Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const heads = lang === 'yi' ? ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const today = ymd(now.getFullYear(), now.getMonth(), now.getDate());
  const close = () => {
    setShown(null);
    onClose();
  };
  const jump = (label: string, Icon: typeof ChevronLeft, months: number) => <IconButton label={label} icon={<Icon size={20} color={c.text} style={mirror} />} onPress={() => move(months)} />;
  return (
    <Sheet visible={visible} onClose={close} title={title}>
      <View style={{ ...rtl.row, alignItems: 'center' }}>
        {jump(t('m.form.yearBack'), ChevronsLeft, -12)}
        {jump(t('m.form.monthBack'), ChevronLeft, -1)}
        <T variant="bodyStrong" style={{ flex: 1, textAlign: 'center' }}>
          {dateShort(new Date(y, m, 1, 12), lang).replace(/\b1(,)? /, '')}
        </T>
        {jump(t('m.form.monthNext'), ChevronRight, 1)}
        {jump(t('m.form.yearNext'), ChevronsRight, 12)}
      </View>
      <View style={rtl.row}>
        {heads.map((h, i) => (
          <T key={i} variant="caption" muted style={{ flex: 1, textAlign: 'center' }}>
            {h}
          </T>
        ))}
      </View>
      {weeks.map((week, w) => (
        <View key={w} style={rtl.row}>
          {week.map((d, i) => {
            const day = d ? ymd(y, m, d) : '';
            const off = !d || (!!from && day < from);
            const on = !!d && day === value;
            return (
              <Pressable
                key={i}
                disabled={off}
                accessibilityRole="button"
                accessibilityLabel={d ? dateShort(day + 'T12:00:00', lang) : undefined}
                accessibilityState={{ selected: on, disabled: off }}
                onPress={() => {
                  onPick(day);
                  close();
                }}
                style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.primaryFill : 'transparent', borderWidth: day === today ? 1 : 0, borderColor: c.primary, opacity: off ? 0.35 : 1 }}>
                  <T tabular color={on ? c.onPrimary : undefined}>
                    {d || ''}
                  </T>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </Sheet>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string | null; onChange: (day: string | null) => void }) {
  const { t } = useTranslation();
  const { c, lang } = useTheme();
  const [open, setOpen] = useState(false);
  const day = value?.slice(0, 10) ?? null;
  return (
    <>
      <Opener label={label} words={day ? dateShort(day + 'T12:00:00', lang) : t('m.form.pickDay')} empty={!day} icon={<CalendarDays size={18} color={c.textMuted} />} onPress={() => setOpen(true)} onClear={() => onChange(null)} />
      <DaySheet visible={open} title={label} value={day} onPick={onChange} onClose={() => setOpen(false)} />
    </>
  );
}
