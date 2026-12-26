import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useTheme } from '@/src/theme/ThemeProvider';
import { request } from '@/src/api/live';
import { fetchFieldOptions, fetchPage, fetchRecordLayouts, fetchRows, type CreateLayout, type RowsAnswer, fetchShell, type Option, type Page, type RowCtx, type RowsRequest, type Shell, type ViewNode } from './api';

// Labels come in the member's language, so every answer is kept per language.
const HOUR = 3600_000;

/** The menu, the choice lists and which kinds of record open. */
export function useShell() {
  const { lang } = useTheme();
  return useQuery({ queryKey: ['shell', lang], queryFn: fetchShell, staleTime: 5 * 60_000 });
}

export function usePage(ask: { path: string; list?: string } | { list: string } | { ctx: RowCtx }) {
  const { lang } = useTheme();
  return useQuery({ queryKey: ['page', lang, ask], queryFn: () => fetchPage(ask), staleTime: 15_000, placeholderData: keepPreviousData });
}

/** A list's rows a page at a time; `first` is the page of rows its structure came with. */
export function useRows(ask: RowsRequest | null, first?: { answer: NonNullable<Page['rows']>['answer']; at: number }, more?: { /** Show the last answer until the new one arrives. */ keep?: boolean; every?: number }) {
  const { lang } = useTheme();
  return useInfiniteQuery({
    queryKey: ['rows', lang, ask],
    queryFn: ({ pageParam }) => fetchRows(ask!, pageParam),
    enabled: !!ask,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    ...(more?.keep ? { placeholderData: keepPreviousData } : {}),
    refetchInterval: more?.every,
    ...(first ? { initialData: { pages: [first.answer], pageParams: [undefined] }, initialDataUpdatedAt: first.at } : {}),
  });
}

/** The office's time zone, which its calendar is drawn in. */
export function useOfficeZone() {
  return useQuery({ queryKey: ['me', 'zone'], queryFn: async () => (await request<{ org: { timezone: string } }>('GET', '/me')).org.timezone, staleTime: HOUR });
}

export function useFieldOptions(entity: string, field: string): Option[] {
  const { lang } = useTheme();
  return useQuery({ queryKey: ['fieldOptions', lang, entity, field], queryFn: () => fetchFieldOptions(entity, field), staleTime: HOUR }).data ?? [];
}

/** Whether a list can be worked through one by one: the platform puts that action on the list's own bar. */
export function useCanWork(): (node: ViewNode | undefined) => boolean {
  const actions = useShell().data?.catalogue.actions;
  return useCallback((node) => !!node?.list?.actions?.toolbar.some((key) => actions?.[key]?.runs === 'display'), [actions]);
}

type Options = Shell['catalogue']['options'];
export type Choice = Exclude<keyof Options, 'taskOutcomes'> | 'callResults';
const NONE: Option[] = [];
const listOf = (options: Options | undefined, choice: Choice): Option[] =>
  !options ? NONE : choice === 'callResults' ? (options.taskOutcomes.find((o) => o.taskType === 'call')?.items ?? NONE) : options[choice];

/** One of the platform's choice lists, in its order. */
export function useChoices(choice: Choice): Option[] {
  return listOf(useShell().data?.catalogue.options, choice);
}
const plain = (key: string) => key.replace(/_/g, ' ');
export const labelIn = (options: Option[], key: string | null | undefined): string => (key ? (options.find((o) => o.key === key)?.label ?? plain(key)) : '');
/** The platform's word for a choice. */
export function useWord(): (choice: Choice, key: string | null | undefined) => string {
  const options = useShell().data?.catalogue.options;
  return useCallback((choice, key) => labelIn(listOf(options, choice), key), [options]);
}

/** What "New" on a list makes: a contact, a property, a task, or a record by its served form. */
export type Making = { entity: 'contact' | 'property' | 'task' } | { entity: 'record'; create: CreateLayout };
export function useMaking(node: ViewNode | undefined, answer: RowsAnswer | undefined): Making | null {
  const { lang } = useTheme();
  const offered = !!node?.list?.actions?.toolbar.includes('create');
  const entity = answer?.view.entity;
  const layouts = useQuery({ queryKey: ['recordLayouts', lang], queryFn: fetchRecordLayouts, staleTime: 5 * 60_000, enabled: offered && entity === 'record' }).data?.layouts;
  if (!offered || !answer) return null;
  if (entity === 'contact' || entity === 'property' || entity === 'task') return { entity };
  const pipeline = answer.fixed?.values.pipeline ?? null;
  const create = layouts?.find((l) => l.kind === entity && !l.type && (l.pipeline ?? null) === pipeline && l.create)?.create;
  return entity === 'record' && create ? { entity, create } : null;
}
