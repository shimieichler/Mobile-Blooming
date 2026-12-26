/** Changes to any record, sent to the platform's own actions. The platform checks every one; nothing here decides what is allowed. */
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { HttpError, request } from '@/src/api/live';
import { refreshAfterTask } from '@/src/features/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';
import { errorKey } from '@/src/utils/errorKey';
import type { Page, PlatformRow, RowCtx } from './api';

/** Everything on the phone that may show a record that was just made, changed or deleted. */
export function useRefreshRecords(): () => void {
  const qc = useQueryClient();
  return useCallback(() => {
    refreshAfterTask(qc);
    for (const queryKey of [['contacts'], ['directory'], ['options']]) void qc.invalidateQueries({ queryKey });
  }, [qc]);
}

export type Missing = { key: string; label: string };
type Detail = { from?: { label: string } | null; to?: { label: string } | null; missing?: Missing[] };
/** The fields a stage needs filled before a record can move there. */
export const missingIn = (e: unknown): Missing[] => (e instanceof HttpError ? ((e.detail as Detail | undefined)?.missing ?? []) : []);

const CODE = /^[a-z]+(_[a-z]+)*$/;
/** A refused change in words: the platform's sentence for the field, else the app's own for the kind of refusal. */
export function useRefusalWords(): (e: unknown) => string {
  const { t } = useTranslation();
  return useCallback(
    (e) => {
      if (!(e instanceof HttpError)) return t('m.form.network');
      const { from, to, missing } = (e.detail ?? {}) as Detail;
      if (missing?.length) return t('m.form.fillFirst', { fields: missing.map((m) => m.label).join(', ') });
      if (from && to) return t('m.form.notAllowed', { from: from.label, to: to.label });
      const said = Object.values(e.fields).filter((w) => !CODE.test(w));
      if (e.status === 422 && said.length) return said.join(' ');
      if (e.code === 'duplicate') return e.message;
      return t(errorKey(e, 'm.form.failed'));
    },
    [t],
  );
}
/** What was refused, by the form's own field: `paths` says which field each place in the sent body came from. */
export function useFieldErrors(): (e: unknown, fieldOf: (path: string) => string | undefined) => Record<string, string> {
  const { t } = useTranslation();
  return useCallback(
    (e, fieldOf) => {
      const out: Record<string, string> = {};
      if (!(e instanceof HttpError)) return out;
      for (const [path, words] of Object.entries(e.fields)) {
        const field = fieldOf(path.replace(/^(values|fields)\./, ''));
        if (field) out[field] = words === 'required' ? t('m.form.required') : CODE.test(words) ? t('m.form.failed') : words;
      }
      return out;
    },
    [t],
  );
}

type Saved = { row: PlatformRow };
/** Writes one field of an opened record through the list it is served by, as the web does; the served row replaces it here at once. */
export function useCellWrite(page: Page, ctx: RowCtx): (row: PlatformRow, field: string, value: unknown, fields?: Record<string, unknown>) => Promise<void> {
  const qc = useQueryClient();
  const { lang } = useTheme();
  const refresh = useRefreshRecords();
  const served = page.rows?.request;
  const list = page.rows?.answer.view.id ?? served?.list;
  return async (row, field, value, fields) => {
    try {
      const saved = await request<Saved>('POST', '/views/cell', { list, id: row.id, field, value, version: row.version, ...(fields ? { fields } : {}), ...(served?.ctx ? { ctx: served.ctx } : {}) });
      qc.setQueryData<Page>(['page', lang, { ctx }], (was) => (was?.rows ? { ...was, rows: { ...was.rows, answer: { ...was.rows.answer, rows: was.rows.answer.rows.map((r) => (r.id === saved.row.id ? saved.row : r)) } } } : was));
      refresh();
    } catch (e) {
      // Someone else changed it first: show what is there now.
      if (e instanceof HttpError && e.status === 409) refresh();
      throw e;
    }
  };
}
