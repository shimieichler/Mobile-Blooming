/** A record's stage: where it is, and only the moves the platform allows from there. */
import { ChevronDown, Pause, RotateCcw } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Pressable } from 'react-native';
import { action, HttpError } from '@/src/api/live';
import { Divider, Sheet, SheetOption, T, useToast } from '@/src/components/ui';
import { dateShort } from '@/src/i18n/format';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius } from '@/src/theme/tokens';
import { newId } from '@/src/utils/newId';
import { fetchOptions, type Column, type Moves, type Option, type Page, type PlatformRow, type RowCtx } from './api';
import { editorOf } from './EditField';
import { canEditType, DaySheet, FieldEditor, Labelled, PickerField, type FormValue } from './fields';
import { afterSheet, FormModal } from './FormModal';
import { useOpenRow } from './open';
import { missingIn, useCellWrite, useRefreshRecords, useRefusalWords, type Missing } from './writes';

/** The platform's name for the group a lost move sits in. */
const CLOSING = 'always';
const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function StageMove({ page, row, ctx, column }: { page: Page; row: PlatformRow; ctx: RowCtx; column: Column }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const toast = useToast();
  const write = useCellWrite(page, ctx);
  const refresh = useRefreshRecords();
  const words = useRefusalWords();
  const openRow = useOpenRow();
  const [open, setOpen] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fill, setFill] = useState<{ to: string; missing: Missing[] } | null>(null);

  const cell = row.cells[column.field] as { key?: string; label?: string } | null;
  const allowed = row.editable?.[column.field] as Moves | true | undefined;
  const moves = allowed && allowed !== true ? allowed : null;
  const may = new Set([...(moves?.options ?? []), ...(moves?.groups ?? []).flatMap((g) => g.options)]);
  const lost = new Set(moves?.groups?.find((g) => g.key === CLOSING)?.options ?? []);
  const shown = (column.options ?? []).filter((o) => o.key === cell?.key || may.has(o.key));
  const closing = (o: Option) => o.key !== cell?.key && (lost.has(o.key) || !!o.final);
  const offered = (name: string) => !!page.view.list?.actions?.single?.includes(name) && !row.refused?.[name];
  const notNow = may.size > 0 && offered('park_record') ? column.moveMenu?.notNow : undefined;
  const again = may.size === 0 && offered('start_again') ? column.moveMenu?.startAgain : undefined;
  const final = may.size === 0 && column.options?.find((o) => o.key === cell?.key)?.final ? column.moveMenu?.final : undefined;

  const failed = (e: unknown) => {
    const stale = e instanceof HttpError && e.code === 'version_conflict';
    if (stale) refresh();
    toast.show(stale ? t('m.form.changedElsewhere') : words(e), 'error');
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      failed(e);
    } finally {
      setBusy(false);
    }
  };
  const move = (to: string) =>
    run(async () => {
      try {
        await write(row, column.field, to);
      } catch (e) {
        const missing = missingIn(e);
        if (!missing.length) throw e;
        setFill({ to, missing });
      }
    });
  const pick = (o: Option) => {
    setOpen(false);
    if (o.key === cell?.key) return;
    afterSheet(() => {
      if (!o.final) return void move(o.key);
      // The last stage cannot be left again, and a tap on a phone is easily a slip.
      Alert.alert(`${t('m.form.moveTo')}: ${o.label}`, o.warning, [
        { text: t('common.cancel'), style: 'cancel' },
        { text: o.label, onPress: () => void move(o.key) },
      ]);
    });
  };
  const pause = (until: string) =>
    run(async () => {
      await action('park_record', { recordId: row.id, until, version: row.version });
      refresh();
      toast.show(t('m.form.paused', { until: dateShort(until + 'T12:00:00', lang) }), 'success');
    });
  const restart = () => {
    setOpen(false);
    const id = newId();
    void run(async () => {
      await action('start_again', { id, recordId: row.id });
      refresh();
      const show = openRow({ type: 'record', id });
      toast.show(t('m.form.startedAgain'), 'success', show ? { label: t('m.common.open'), onPress: show } : undefined);
    });
  };
  const option = (o: Option) => <SheetOption key={o.key} label={o.label} sub={o.key === cell?.key ? undefined : o.warning} selected={o.key === cell?.key} onPress={() => pick(o)} />;
  const locked = busy || (may.size === 0 && !again);
  const close = shown.filter(closing);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={locked}
        accessibilityRole="button"
        accessibilityLabel={`${column.label}: ${cell?.label ?? ''}`}
        style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 8, alignSelf: rtl.alignStart, minHeight: 40, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: c.primarySoft, opacity: pressed ? 0.7 : 1 })}
      >
        <T variant="bodyStrong" color={c.primary}>
          {cell?.label ?? '—'}
        </T>
        {busy ? <ActivityIndicator size="small" color={c.primary} /> : locked ? null : <ChevronDown size={18} color={c.primary} />}
      </Pressable>
      {final ? (
        <T variant="small" muted>
          {final}
        </T>
      ) : null}

      <Sheet visible={open} onClose={() => setOpen(false)} title={column.label}>
        {shown.filter((o) => !closing(o)).map(option)}
        {close.length ? <Divider style={{ marginVertical: 6 }} /> : null}
        {close.map(option)}
        {notNow || again ? <Divider style={{ marginVertical: 6 }} /> : null}
        {notNow ? (
          <SheetOption
            label={notNow}
            icon={<Pause size={18} color={c.textMuted} />}
            onPress={() => {
              setOpen(false);
              afterSheet(() => setPausing(true));
            }}
          />
        ) : null}
        {again ? <SheetOption label={again} icon={<RotateCcw size={18} color={c.textMuted} />} onPress={restart} /> : null}
      </Sheet>
      <DaySheet visible={pausing} title={t('m.form.notNowTitle')} value={null} from={tomorrow()} onPick={(day) => void pause(day)} onClose={() => setPausing(false)} />
      {fill ? <FillAndMove page={page} ctx={ctx} missing={fill.missing} onClose={() => setFill(null)} move={(fields) => write(row, column.field, fill.to, fields)} /> : null}
    </>
  );
}

/** The fields a stage needs first: filled and moved in one step, or neither. */
function FillAndMove({ page, ctx, missing, move, onClose }: { page: Page; ctx: RowCtx; missing: Missing[]; move: (fields: Record<string, FormValue>) => Promise<void>; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const words = useRefusalWords();
  const answer = page.rows!.answer;
  const [values, setValues] = useState<Record<string, FormValue>>({});
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: string, v: FormValue) => setValues((s) => ({ ...s, [key]: v }));
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await move(values);
      onClose();
      toast.show(t('m.form.saved'), 'success');
    } catch (e) {
      setError(e instanceof HttpError && e.code === 'version_conflict' ? t('m.form.changedElsewhere') : words(e));
    } finally {
      setSaving(false);
    }
  };
  const filled = missing.every((m) => values[m.key] !== undefined && values[m.key] !== null && values[m.key] !== '' && !bad[m.key]);
  return (
    <FormModal visible title={t('m.form.fillTitle')} hint={t('m.form.fillHint')} error={error} saveLabel={t('m.form.fillSave')} saving={saving} disabled={!filled} onSave={() => void save()} onClose={onClose}>
      {missing.map((m) => {
        const column = answer.columns.find((x) => x.field === m.key);
        const type = column ? editorOf(column) : 'text';
        if (type === 'ref' || (type === 'choice' && !column?.options?.length)) {
          return (
            <Labelled key={m.key} label={m.label}>
              <PickerField
                label={m.label}
                value={(values[m.key] as string | undefined) ?? null}
                valueLabel={labels[m.key]}
                name={[answer.view.id, m.key]}
                load={(s) => fetchOptions({ list: answer.view.id ?? page.rows!.request.list, entity: answer.view.entity, ctx }, m.key, s)}
                onPick={(o) => {
                  set(m.key, o?.key ?? null);
                  setLabels((s) => ({ ...s, [m.key]: o?.label ?? '' }));
                }}
              />
            </Labelled>
          );
        }
        if (!canEditType(type)) {
          return (
            <Labelled key={m.key} label={m.label}>
              <T muted>{t('m.form.notHere')}</T>
            </Labelled>
          );
        }
        return <FieldEditor key={m.key} label={m.label} type={type} options={column?.options} value={values[m.key] ?? null} onChange={(v) => set(m.key, v)} onInvalid={(b) => setBad((s) => ({ ...s, [m.key]: b }))} />;
      })}
    </FormModal>
  );
}
