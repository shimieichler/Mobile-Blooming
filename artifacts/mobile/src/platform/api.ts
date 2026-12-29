/**
 * What the web platform serves every screen from: its menu, its choice lists, and each page's lists, rows and fields.
 * The phone draws what these answers name; it keeps no list, field or label of its own.
 */
import { request } from '@/src/api/live';

export type Option = { key: string; label: string; icon?: string; tone?: string; group?: string; /** No move leads out of it. */ final?: boolean; warning?: string };
export type NavItem = { key: string; label: string; icon?: string; path: string; soon?: boolean; /** The list it opens, when it is one. */ view?: { id: string; entity: string } };
export type NavSection = { key: string; label: string; items: NavItem[] };
export type Shell = {
  nav: { sidebar: { sections: NavSection[] }; settings?: { sections: NavSection[] } };
  catalogue: {
    options: {
      contactTypes: Option[];
      sources: Option[];
      contactLanguages: Option[];
      taskTypes: Option[];
      taskPriorities: Option[];
      taskOutcomes: { taskType: string; items: Option[] }[];
    };
    actions: Record<string, { label: string; runs?: string; confirm?: string } | null>;
    kinds: Record<string, { opens: boolean; icon?: string }>;
  };
  /** How a kind opens in work mode, and the action run on a row when it is shown there. */
  openers?: { openers: { focus?: Record<string, { on_open?: { action: string } }> } };
};

export type FilterRow = { field: string; op: string; value?: unknown };
export type RowCtx = { type: string; id: string };
export type CalendarMode = 'day' | 'week';
/** Where a calendar display puts its rows, and what may be changed on it. */
export type CalendarSettings = {
  modes?: CalendarMode[];
  start?: string;
  end?: string;
  move?: { start: string; end?: string; due?: string };
  moveAction?: string;
  resource?: string;
  resourceAction?: string;
  resourceInput?: Record<string, string>;
  hours?: { from: string; to: string };
};
type Parts = { leading?: string; primary?: string; secondary?: string };
export type Suggested = { id: string; start: string; end: string; version?: number; parts: Parts };
export type RowsRequest = { list?: string; view?: { entity: string; filters: FilterRow[]; sort: { field: string; dir: 'asc' | 'desc' }[]; columns: string[] }; path?: string; display?: string; range?: { date: string; mode: CalendarMode }; optionsFor?: { field: string }; ctx?: RowCtx; search?: string; filters?: FilterRow[]; sort?: { field: string; dir: 'asc' | 'desc' }[]; limit?: number };
export type Column = {
  field: string;
  label: string;
  type: string;
  unit?: string;
  dateStyle?: 'ago';
  hidden: boolean;
  inView: boolean;
  filterable: boolean;
  operators: { op: string }[];
  options?: Option[];
  /** Words for a field that moves through steps (a stage). */
  moveMenu?: { final?: string; notNow?: string; startAgain?: string };
};
/** The moves a row may make from here. */
export type Moves = { options: string[]; groups?: { key: string; options: string[] }[] };
export type PlatformRow = {
  id: string;
  version: number;
  cells: Record<string, unknown>;
  extras?: Record<string, unknown>;
  /** The fields this person may change on this row; a stage says where it may go. */
  editable?: Record<string, boolean | Moves>;
  /** Actions this row does not take. */
  refused?: Record<string, string>;
  /** On a calendar: when it starts, or the day it only belongs to, its words, and whose column it is in. */
  slot?: string | null;
  lane?: string | null;
  parts?: Parts;
  resource?: string | null;
};
export type Link = { role: string; to?: RowCtx; from?: RowCtx };
export type RowsAnswer = {
  view: { id: string | null; label: string; entity: string; entityLabel?: { singular: string; plural: string } };
  display: {
    key?: string;
    renderer?: string;
    settings: CalendarSettings & {
      columns?: { field: string; visible?: boolean; position?: number; label?: string }[];
      primary?: { field: string };
      leading?: { field: string; icons?: Record<string, string> };
    };
  };
  columns: Column[];
  rows: PlatformRow[];
  nextCursor: string | null;
  total?: number;
  emptyText?: string;
  options?: { items: Option[]; capped?: boolean };
  /** A calendar's shown days, its columns, its empty words, the hour it opens at and the times it suggests. */
  displays?: { key: string; renderer: string }[];
  range?: { date: string; mode: CalendarMode; days: string[]; prev: string; next: string };
  resources?: { value: string | null; label: string; kind?: string; droppable: boolean }[];
  empty?: string;
  emptyDate?: string;
  scrollTo?: string;
  suggested?: Suggested[];
  /** What every row made from this list starts with. */
  fixed?: { entity: string; values: Record<string, unknown>; link?: Link };
};
export type PanelNode = { id: string; label: string; parentId: string | null; ref: string; renderer: string; icon: string | null };
export type ViewNode = {
  id: string;
  viewId: string;
  key: string | null;
  label: string;
  slot: string | null;
  display: { renderer: string };
  settings: Record<string, unknown>;
  list: { panel: { nodes: PanelNode[]; open: string }; actions?: { toolbar: string[]; single?: string[] } } | null;
  children: ViewNode[];
};
export type Page = {
  view: ViewNode;
  rows: { request: RowsRequest; answer: RowsAnswer } | null;
  counts: { answer: { nodes: { id: string; value?: number | null; tone?: string; /** A part counted by person. */ groups?: { key: string; label: string; count: number; flagged: number }[] }[] } };
};

export const fetchShell = () => request<Shell>('GET', '/shell');
export const fetchPage = (ask: { path: string; list?: string } | { list: string } | { ctx: RowCtx }) => request<Page>('POST', '/page', ask);
export const fetchRows = (ask: RowsRequest, cursor?: string) => request<RowsAnswer>('POST', '/views/query', cursor ? { ...ask, cursor } : ask);
/** The choices of one field, as the platform offers them. */
export async function fetchFieldOptions(entity: string, field: string): Promise<Option[]> {
  const answer = await request<RowsAnswer>('POST', '/views/query', { view: { entity, columns: [field] }, limit: 1 });
  return answer.columns.find((c) => c.field === field)?.options ?? [];
}

/** The choices of a field that has too many to serve with the list: searched where they are kept. */
export async function fetchOptions(from: { list?: string | null; entity: string; ctx?: RowCtx }, field: string, search: string): Promise<Option[]> {
  const source = from.list ? { list: from.list, ...(from.ctx ? { ctx: from.ctx } : {}) } : { view: { entity: from.entity, filters: [], sort: [], columns: [] } };
  const answer = await request<RowsAnswer>('POST', '/views/query', { ...source, optionsFor: { field, ...(search ? { search } : {}) }, limit: 1 });
  return answer.options?.items ?? [];
}

export type CreateField = {
  key: string;
  label: string;
  type: string;
  required: boolean;
  /** Where its value goes in what is sent; a link has none. */
  input: string[] | null;
  link: { role: string; direction: 'from' | 'to'; target: string } | null;
  allowNew: boolean;
  pick: { view: { id: string }; label: string } | null;
  defaultFrom: { from: string; column: string } | null;
};
export type CreateLayout = { singular: string; fields: CreateField[] };
type RecordLayout = { kind: string; pipeline: string | null; type?: string | null; create?: CreateLayout | null };
export const fetchRecordLayouts = () => request<{ layouts: RecordLayout[] }>('GET', '/record-layouts');
