/**
 * Work mode's runs: a list frozen at Start and worked through one by one. A run keeps ids and a place only; every word
 * it shows is read from the platform. Leaving the screen keeps the run on this phone, exiting drops it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '@/src/components/ui';
import { fetchRows, type PlatformRow, type RowsAnswer, type RowsRequest } from '@/src/platform/api';
import { useAuth } from '@/src/store/auth';

export type WorkRun = {
  id: string;
  name: string;
  entity: string;
  /** The list's request at Start; the done marks read it again over the queue's ids. */
  request: RowsRequest;
  items: string[];
  columns: string[];
  primary: string | null;
  at: number;
  skipped: string[];
  /** Rows done or removed elsewhere, passed over when reached. */
  passed: number;
  /** Worked through with the Live Agent. */
  guided?: boolean;
  /** The whole queue is still being read behind the rows already shown. */
  filling: boolean;
  total: number | null;
  /** How many rows the earlier parts of a long list held, and where its next part starts. */
  offset: number;
  more: string | null;
};
type Shape = { entity: string; columns: string[]; primary: string | null };
/** The list as it was answered, or only its shape when it was started from the map. */
type Start = { request: RowsRequest; answer: RowsAnswer | Shape; name: string; known: string[]; selected: string[]; total: number; guided?: boolean };
/** The Live Agent guides tasks only, as on the web. */
export const canGuide = (entity: string) => entity === 'task';
type Work = {
  runs: WorkRun[];
  ready: boolean;
  start: (args: Start) => void;
  /** Reads the next part of a list too long for one queue. */
  next: (run: WorkRun) => Promise<void>;
  patch: (id: string, change: (run: WorkRun) => WorkRun) => void;
  exit: (id: string) => void;
};

// The web's own limits (its views-limits), which the platform does not send.
const MAX_ITEMS = 500;
const MAX_RUNS = 5;

/** The runs that opening `run` closes: other Live Agents, an older run of the same whole list, and the oldest ones over the limit. Nobody is ever told to close one first. */
export function replacedBy(run: WorkRun, runs: WorkRun[]): WorkRun[] {
  const others = runs.filter((r) => r.id !== run.id);
  const whole = (r: WorkRun) => (r.total === null ? null : JSON.stringify(r.request));
  const old = others.filter((r) => (run.guided ? r.guided : !r.guided && whole(r) !== null && whole(r) === whole(run)));
  const kept = others.filter((r) => !old.includes(r));
  return [...old, ...kept.slice(0, Math.max(0, kept.length + 1 - MAX_RUNS))];
}
const PAGE = 100;
const STORE = 'br.work-runs';

export const onlyIds = (request: RowsRequest, ids: string[]): RowsRequest => ({ ...request, filters: [...(request.filters ?? []), { field: 'self', op: 'in', value: ids }] });

/** A list's rows in its own order, up to one queue's worth. */
export async function readAll(request: RowsRequest, from?: string) {
  const rows: PlatformRow[] = [];
  let cursor = from;
  let first: RowsAnswer | undefined;
  do {
    const answer = await fetchRows({ ...request, limit: PAGE }, cursor);
    first ??= answer;
    rows.push(...answer.rows);
    cursor = answer.nextCursor ?? undefined;
  } while (cursor && rows.length < MAX_ITEMS);
  return { rows, first: first!, more: cursor ?? null };
}
const shapeOf = (answer: RowsAnswer | Shape): Shape => (!('view' in answer) ? answer : { entity: answer.view.entity, columns: answer.columns.filter((c) => c.inView).map((c) => c.field), primary: answer.display.settings.primary?.field ?? null });

const WorkContext = createContext<Work | null>(null);

export function WorkProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const owner = useAuth().user?.id ?? null;
  const [runs, setRuns] = useState<WorkRun[]>([]);
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const had = useRef<string | null>(null);

  // One person's queues never show for the next person on this phone.
  useEffect(() => {
    let current = true;
    setRuns([]);
    setReadyFor(null);
    if (!owner) {
      if (had.current) void AsyncStorage.removeItem(STORE);
      had.current = null;
      return;
    }
    had.current = owner;
    void AsyncStorage.getItem(STORE)
      .then((saved) => (saved ? (JSON.parse(saved) as { owner: string; runs: WorkRun[] }) : null))
      .catch(() => null)
      .then((saved) => {
        if (!current) return;
        if (saved?.owner === owner) setRuns(saved.runs.map((r) => ({ ...r, filling: false })));
        setReadyFor(owner);
      });
    return () => {
      current = false;
    };
  }, [owner]);
  useEffect(() => {
    if (owner && readyFor === owner) void AsyncStorage.setItem(STORE, JSON.stringify({ owner, runs: runs.filter((r) => r.items.length) }));
  }, [owner, readyFor, runs]);

  const patch = useCallback((id: string, change: (run: WorkRun) => WorkRun) => setRuns((all) => all.map((r) => (r.id === id ? change(r) : r))), []);
  const exit = useCallback((id: string) => setRuns((all) => all.filter((r) => r.id !== id)), []);

  const start = useCallback(
    ({ request, answer, name, known, selected, total, guided }: Start) => {
      const all = selected.length === 0 || selected.length >= total;
      const id = randomUUID();
      // Opens at once on the rows the list already holds; the whole queue replaces them when it is read.
      setRuns((was) => [
        ...was,
        { id, name, request, guided, ...shapeOf(answer), items: all ? known : known.filter((x) => selected.includes(x)), at: 0, skipped: [], passed: 0, filling: true, total: all ? total : null, offset: 0, more: null },
      ]);
      router.push(`/work/${id}` as never);
      void readAll(all ? request : onlyIds(request, selected))
        .then(({ rows, first, more }) =>
          patch(id, (r) => {
            const items = rows.map((x) => x.id);
            const shown = items.indexOf(r.items[r.at] ?? '');
            return { ...r, ...shapeOf(first), items, at: shown < 0 ? Math.min(r.at, items.length) : shown, total: all ? (first.total ?? items.length) : null, more: all ? more : null, filling: false };
          }),
        )
        .catch(() => {
          // One that never got a row would read as finished, so it closes.
          if (known.length) patch(id, (r) => ({ ...r, filling: false }));
          else exit(id);
          toast.show(t('m.work.loadFailed'), 'error');
        });
    },
    [patch, exit, router, t, toast],
  );

  const next = useCallback(
    async (run: WorkRun) => {
      if (!run.more) return;
      const from = run.more;
      try {
        const { rows, more } = await readAll(run.request, from);
        patch(run.id, (r) => (r.more !== from ? r : { ...r, items: rows.map((x) => x.id), at: 0, skipped: [], passed: 0, offset: r.offset + r.items.length, more }));
      } catch {
        toast.show(t('m.work.loadFailed'), 'error');
      }
    },
    [patch, t, toast],
  );

  const value = useMemo<Work>(() => ({ runs, ready: !!owner && readyFor === owner, start, next, patch, exit }), [runs, owner, readyFor, start, next, patch, exit]);
  return <WorkContext.Provider value={value}>{children}</WorkContext.Provider>;
}

export function useWork(): Work {
  const v = useContext(WorkContext);
  if (!v) throw new Error('useWork outside WorkProvider');
  return v;
}
