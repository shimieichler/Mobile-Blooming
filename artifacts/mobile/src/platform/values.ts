/** Served cells as words. Mirrors how the web draws each field type; nothing here knows a field by name. */
import type { TFunction } from 'i18next';
import type { Lang } from '@/src/i18n';
import { dateShort, dateTime, money, number, relative } from '@/src/i18n/format';
import { formatPhone } from '@/src/utils/phone';
import type { Column, Page, PlatformRow, RowsAnswer } from './api';

export type Ref = { type: string; id: string; title: string };
type Words = { t: TFunction; lang: Lang };
type Obj = Record<string, unknown>;
const EMPTY = '—';
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);

/** Some fields are served in words beside the cell (an automation's steps, what happened in an event); those win. */
export function cellOf(row: PlatformRow, field: string): unknown {
  const part = obj(obj(row.extras?.parts)?.[field]);
  return row.extras?.[field] ?? (typeof part?.label === 'string' ? part : row.cells[field]);
}
export const isBlank = (v: unknown): boolean => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

/** The columns a list shows, in the order it was set to. */
export function shownColumns(answer: RowsAnswer): Column[] {
  const saved = answer.display.settings.columns ?? [];
  const setting = (field: string) => saved.find((s) => s.field === field);
  const ordered = answer.columns.filter((c) => c.inView || setting(c.field)?.visible === true);
  for (const { field, position } of saved) {
    const at = ordered.findIndex((c) => c.field === field);
    if (position === undefined || at < 0) continue;
    const [column] = ordered.splice(at, 1);
    ordered.splice(Math.min(position, ordered.length), 0, column!);
  }
  return ordered.filter((c) => !(setting(c.field)?.visible === undefined ? c.hidden : !setting(c.field)!.visible)).map((c) => ({ ...c, label: setting(c.field)?.label || c.label }));
}

/** The opened record in its page's answer: a small list may answer with all of its rows. */
export const rowOf = (page: Page | undefined, id: string): PlatformRow | undefined => page?.rows?.answer.rows.find((r) => r.id === id);

/** The records a cell points at. */
export function refsOf(value: unknown): Ref[] {
  return (Array.isArray(value) ? value : [value]).flatMap((v) => {
    const o = obj(v);
    const target = obj(o?.other) ?? o;
    const type = target?.type ?? target?.kind;
    return target && typeof type === 'string' && typeof target.id === 'string' && typeof target.title === 'string' && target.title ? [{ type, id: target.id, title: target.title }] : [];
  });
}

/** Words served in both languages ({en, yi}), or already in the reader's. */
const said = (v: unknown, lang: Lang): string => {
  if (typeof v === 'string') return v;
  const o = obj(v);
  const own = lang === 'yi' ? o?.yi : undefined;
  return typeof own === 'string' ? own : typeof o?.en === 'string' ? o.en : '';
};

function plain(value: unknown, w: Words): string {
  if (isBlank(value)) return EMPTY;
  if (typeof value === 'boolean') return w.t(value ? 'common.yes' : 'common.no');
  if (typeof value === 'string') return ID.test(value) ? EMPTY : value;
  if (typeof value === 'number') return number(value);
  if (Array.isArray(value)) return value.map((v) => plain(v, w)).join(', ');
  const o = obj(value)!;
  for (const words of [o.text, o.label, o.title, obj(o.other)?.title]) if (words && said(words, w.lang)) return said(words, w.lang);
  return typeof o.key === 'string' && !ID.test(o.key) ? o.key : EMPTY;
}

/** An automation's steps in one line. */
function steps(value: unknown): string {
  const o = obj(value);
  const trigger = obj(o?.trigger);
  const actions = (Array.isArray(o?.actions) ? o.actions : []).map((a) => [obj(a)?.action, obj(a)?.what, obj(a)?.title, obj(a)?.to].filter((x) => typeof x === 'string' && x).join(' · '));
  const when = typeof trigger?.text === 'string' ? trigger.text : [trigger?.kind, trigger?.names].filter((x) => typeof x === 'string' && x).join(' ');
  return [when, actions.join(', ')].filter(Boolean).join(' → ') || EMPTY;
}

/** Computed times come as "2026-10-27 14:00:00+00", which phones cannot read. */
export const readable = (value: string) => value.replace(/^(\d{4}-\d{2}-\d{2}) /, '$1T').replace(/([+-]\d{2})$/, (zone, _z, at: number) => (at > 10 ? zone + ':00' : zone));
const day = (value: string, lang: Lang) => dateShort(DAY.test(value) ? value + 'T12:00:00' : value, lang);

/** A cell as the reader sees it. */
export function wordsOf({ type, unit, dateStyle }: Pick<Column, 'type' | 'unit' | 'dateStyle'>, value: unknown, w: Words): string {
  if (isBlank(value)) return EMPTY;
  const text = typeof value !== 'string' ? null : type === 'date' || type === 'datetime' ? readable(value) : value;
  const n = typeof value === 'number' ? value : text !== null && text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) : null;
  const withUnit = (s: string) => (unit ? s + ' ' + unit : s);
  switch (type) {
    case 'money':
      return money(n);
    case 'percent':
      return n === null ? EMPTY : n + '%';
    case 'number':
      return n === null ? plain(value, w) : withUnit(number(n));
    case 'date':
      return text ? (dateStyle === 'ago' ? relative(text, w.lang) : day(text, w.lang)) : EMPTY;
    case 'datetime':
      return text ? (dateStyle === 'ago' ? relative(text, w.lang) : dateTime(text, w.lang)) : EMPTY;
    case 'phone':
      return (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string').map(formatPhone).join(', ') || EMPTY;
    case 'address': {
      const a = obj(value);
      return a ? [a.street, a.city, [a.state, a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ') || EMPTY : plain(value, w);
    }
    case 'parts':
      return steps(value);
    case 'chips': {
      const level = levelOf(value, w.lang);
      return level?.words || EMPTY;
    }
    default:
      return withUnit(plain(value, w));
  }
}

/** The importance a row is served with: its number, its tone and its word. */
export function levelOf(value: unknown, lang: Lang): { score: number | null; tone: string; words: string } | null {
  const level = (Array.isArray(value) ? value : []).map(obj).find((i) => i?.kind === 'level');
  return level ? { score: typeof level.score === 'number' ? level.score : null, tone: typeof level.tone === 'string' ? level.tone : 'neutral', words: said(level.label, lang) } : null;
}

/** Why a row matters now: the strongest reasons it is served with, in words. */
export function reasonsOf(value: unknown, lang: Lang, max: number): string[] {
  return (Array.isArray(value) ? value : []).map(obj).filter((i) => i?.kind === 'term').slice(0, max).map((i) => {
    const v = obj(i!.value);
    const amount = typeof v?.number === 'number' ? (v.unit === 'money' ? money(v.number) : [number(v.number), said(v.unit_label, lang)].filter(Boolean).join(' ')) : said(i!.value, lang);
    return [said(i!.label, lang), amount].filter(Boolean).join(': ');
  });
}

/** A choice cell that carries a colour (a stage, a status). */
export function tonedOf(value: unknown): { label: string; tone: string } | null {
  const o = obj(value);
  return o && typeof o.tone === 'string' && typeof o.label === 'string' ? { label: o.label, tone: o.tone } : null;
}
