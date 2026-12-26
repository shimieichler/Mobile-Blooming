/**
 * What the web platform serves every screen from: its menu, its choice lists, and each page's lists, rows and fields.
 * The phone draws what these answers name; it keeps no list, field or label of its own.
 */
import { request } from '@/src/api/live';

export type Option = { key: string; label: string; icon?: string; tone?: string; group?: string };
export type NavItem = { key: string; label: string; icon?: string; path: string; soon?: boolean };
export type Shell = {
  nav: { sidebar: { sections: { key: string; label: string; items: NavItem[] }[] } };
  catalogue: {
    options: {
      contactTypes: Option[];
      sources: Option[];
      contactLanguages: Option[];
      taskTypes: Option[];
      taskPriorities: Option[];
      taskOutcomes: { taskType: string; items: Option[] }[];
    };
    actions: Record<string, { label: string; runs?: string }>;
    kinds: Record<string, { opens: boolean; icon?: string }>;
  };
  /** How a kind opens in work mode, and the action run on a row when it is shown there. */
  openers?: { openers: { focus?: Record<string, { on_open?: { action: string } }> } };
};

export type FilterRow = { field: string; op: string; value?: unknown };
export type RowCtx = { type: string; id: string };
export type RowsRequest = { list?: string; view?: { entity: string; filters: FilterRow[]; sort: never[]; columns: string[] }; path?: string; ctx?: RowCtx; search?: string; filters?: FilterRow[]; limit?: number };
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
};
export type PlatformRow = { id: string; version: number; cells: Record<string, unknown>; extras?: Record<string, unknown> };
export type RowsAnswer = {
  view: { id: string | null; label: string; entity: string; entityLabel?: { singular: string; plural: string } };
  display: {
    settings: {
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
  options?: { items: Option[] };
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
  list: { panel: { nodes: PanelNode[]; open: string }; actions?: { toolbar: string[] } } | null;
  children: ViewNode[];
};
export type Page = {
  view: ViewNode;
  rows: { request: RowsRequest; answer: RowsAnswer } | null;
  counts: { answer: { nodes: { id: string; value?: number | null; tone?: string }[] } };
};

export const fetchShell = () => request<Shell>('GET', '/shell');
export const fetchPage = (ask: { path: string; list?: string } | { ctx: RowCtx }) => request<Page>('POST', '/page', ask);
export const fetchRows = (ask: RowsRequest, cursor?: string) => request<RowsAnswer>('POST', '/views/query', cursor ? { ...ask, cursor } : ask);
/** The choices of one field, as the platform offers them. */
export async function fetchFieldOptions(entity: string, field: string): Promise<Option[]> {
  const answer = await request<RowsAnswer>('POST', '/views/query', { view: { entity, columns: [field] }, limit: 1 });
  return answer.columns.find((c) => c.field === field)?.options ?? [];
}
