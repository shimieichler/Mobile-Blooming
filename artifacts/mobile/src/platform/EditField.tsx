/** Changing one field of an opened record, or its address. The platform says which fields this person may change. */
import { Pencil } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { action, HttpError } from '@/src/api/live';
import { IconButton, Input, useToast } from '@/src/components/ui';
import { useTheme } from '@/src/theme/ThemeProvider';
import { AddressEditor, type Address } from './AddressEditor';
import type { Column, Page, PlatformRow, RowCtx } from './api';
import { canEditType, FieldEditor, Labelled, type FormValue } from './fields';
import { FormModal } from './FormModal';
import { useCellWrite, useRefreshRecords, useRefusalWords } from './writes';

/** How a field is typed in: one with a short list of choices is picked from it. */
export const editorOf = (column: Pick<Column, 'type' | 'options'>) => (column.type !== 'multi_choice' && column.options?.length ? 'choice' : column.type);
export const canEdit = (column: Column, row: PlatformRow) => row.editable?.[column.field] === true && (column.type === 'label' || canEditType(editorOf(column)));

const part = (cell: unknown, key: 'key' | 'id' | 'en' | 'yi' | 'text'): string | null => {
  const v = cell && typeof cell === 'object' ? (cell as Record<string, unknown>)[key] : cell;
  return typeof v === 'string' && v ? v : null;
};
const formValue = (cell: unknown): FormValue => (typeof cell === 'object' ? part(cell, 'key') : ((cell as FormValue | undefined) ?? null));

function OneField({ page, row, ctx, column, onClose }: { page: Page; row: PlatformRow; ctx: RowCtx; column: Column; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const write = useCellWrite(page, ctx);
  const words = useRefusalWords();
  const was = formValue(row.cells[column.field]);
  const [value, setValue] = useState(was);
  const [bad, setBad] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await write(row, column.field, value);
      onClose();
      toast.show(t('m.form.saved'), 'success');
    } catch (e) {
      setError(e instanceof HttpError && e.code === 'version_conflict' ? t('m.form.changedElsewhere') : words(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <FormModal visible title={column.label} error={error} saving={saving} disabled={bad || value === was} onSave={() => void save()} onClose={onClose}>
      <FieldEditor label={column.label} type={editorOf(column)} options={column.options} value={value} onChange={setValue} onInvalid={setBad} multiline={column.type === 'text'} />
    </FormModal>
  );
}
const LANGUAGES = [
  { key: 'en', name: 'English' },
  { key: 'yi', name: 'ייִדיש' },
] as const;
/** A name kept in each language: English is needed, Yiddish may be empty. */
function OneName({ page, row, ctx, column, onClose }: { page: Page; row: PlatformRow; ctx: RowCtx; column: Column; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const write = useCellWrite(page, ctx);
  const words = useRefusalWords();
  const [was] = useState(() => ({ en: part(row.cells[column.field], 'en') ?? part(row.cells[column.field], 'text') ?? '', yi: part(row.cells[column.field], 'yi') ?? '' }));
  const [value, setValue] = useState(was);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await write(row, column.field, { en: value.en.trim(), ...(value.yi.trim() ? { yi: value.yi.trim() } : {}) });
      onClose();
      toast.show(t('m.form.saved'), 'success');
    } catch (e) {
      setError(e instanceof HttpError && e.code === 'version_conflict' ? t('m.form.changedElsewhere') : words(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <FormModal visible title={column.label} error={error} saving={saving} disabled={!value.en.trim() || (value.en === was.en && value.yi === was.yi)} onSave={() => void save()} onClose={onClose}>
      {LANGUAGES.map(({ key, name }) => (
        <Labelled key={key} label={name}>
          <Input value={value[key]} onChangeText={(s) => setValue((v) => ({ ...v, [key]: s }))} accessibilityLabel={`${column.label}: ${name}`} style={{ writingDirection: key === 'yi' ? 'rtl' : 'ltr', textAlign: key === 'yi' ? 'right' : 'left' }} />
        </Labelled>
      ))}
    </FormModal>
  );
}

export const EditField = ({ column, ...rest }: { page: Page; row: PlatformRow; ctx: RowCtx; column: Column | null; onClose: () => void }) => {
  if (!column) return null;
  return column.type === 'label' ? <OneName key={column.field} column={column} {...rest} /> : <OneField key={column.field} column={column} {...rest} />;
};

const PARTS = ['street', 'city', 'state', 'zip'] as const;
function EditAddress({ row, onClose }: { row: PlatformRow; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const refresh = useRefreshRecords();
  const words = useRefusalWords();
  const [was] = useState<Address>(() => ({ street: part(row.cells.street, 'key'), city: part(row.cells.city, 'key'), state: part(row.cells.state, 'key'), zip: part(row.cells.zip, 'key'), area: part(row.cells.area, 'id') }));
  const [value, setValue] = useState(was);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fields = Object.fromEntries(Object.entries(value).filter(([k, v]) => v !== was[k as keyof Address]));
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await action('update_fields', { entity: 'property', id: row.id, version: row.version, fields });
      refresh();
      onClose();
      toast.show(t('m.form.saved'), 'success');
    } catch (e) {
      const stale = e instanceof HttpError && e.code === 'version_conflict';
      if (stale) refresh();
      setError(stale ? t('m.form.changedElsewhere') : words(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <FormModal visible title={t('m.form.editAddress')} error={error} saving={saving} disabled={!Object.keys(fields).length} onSave={() => void save()} onClose={onClose}>
      <AddressEditor entity="property" value={value} onChange={setValue} />
    </FormModal>
  );
}

/** The pencil beside a record's name: its title, or a property's whole address. Shown only to those who may change it. */
export function HeadingEdit({ page, row, type, onEdit }: { page: Page; row: PlatformRow; type: string; onEdit: (column: Column) => void }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const [address, setAddress] = useState(false);
  const named = page.view.settings.title;
  const title = Array.isArray(named) && named.length === 1 ? page.rows?.answer.columns.find((x) => x.field === named[0]) : undefined;
  const whole = type === 'property' && title?.field === 'street';
  if (whole ? !PARTS.every((p) => row.editable?.[p] === true) : !title || !canEdit(title, row)) return null;
  return (
    <>
      <IconButton label={whole ? t('m.form.editAddress') : `${t('m.form.edit')}: ${title!.label}`} icon={<Pencil size={18} color={c.textMuted} />} onPress={() => (whole ? setAddress(true) : onEdit(title!))} />
      {address ? <EditAddress row={row} onClose={() => setAddress(false)} /> : null}
    </>
  );
}
