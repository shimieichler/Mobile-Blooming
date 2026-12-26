/**
 * Priority formula and sort order — identical to the web app (guide §5).
 * Server-provided priorityScore/priorityBand always win; this is for the mock
 * layer and optimistic UI only.
 */
import type { Deal, PriorityBand, Property, Settings, Task, Urgency } from '@/src/types';

export function commissionFor(deal: Deal | null | undefined, property: Property | null | undefined): number {
  if (deal) return deal.commissionOverride ?? deal.commissionExpected;
  if (property) {
    const price = property.verifiedData.price ?? property.mlsData.price ?? 0;
    return Math.round(price * 0.025);
  }
  return 2000;
}

export function bandFor(commission: number, settings: Settings): PriorityBand {
  const { highMin, mediumMin } = settings.priorityWeights.commissionBands;
  return commission >= highMin ? 'high' : commission >= mediumMin ? 'normal' : 'low';
}

export function scoreFor(commission: number): number {
  return Math.min(100, Math.round(commission / 600) + 10);
}

export function computePriority(
  deal: Deal | null | undefined,
  property: Property | null | undefined,
  settings: Settings,
): { priorityScore: number; priorityBand: PriorityBand } {
  const commission = commissionFor(deal, property);
  return { priorityScore: scoreFor(commission), priorityBand: bandFor(commission, settings) };
}

const BAND_RANK: Record<PriorityBand, number> = { high: 0, normal: 1, low: 2 };
const URGENCY_RANK: Record<Urgency, number> = { critical: 0, high: 1, normal: 2, low: 3 };

export function isOverdue(task: Task, now: number = Date.now()): boolean {
  // The platform says so itself: some types, such as meetings, never count as overdue.
  if (effectiveStatus(task, now) !== 'open') return false;
  return task.overdue ?? (!!task.dueAt && new Date(task.dueAt).getTime() < now);
}

/** A task without a due date comes after every dated one. */
const dueMs = (task: Task) => (task.dueAt ? new Date(task.dueAt).getTime() : Number.MAX_SAFE_INTEGER);

/** The platform's order when it gave one; else overdue first → band → urgency → dueAt ascending. */
export function sortTasks(tasks: Task[], now: number = Date.now()): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.rank !== undefined && b.rank !== undefined) return a.rank - b.rank;
    const ao = isOverdue(a, now) ? 0 : 1;
    const bo = isOverdue(b, now) ? 0 : 1;
    if (ao !== bo) return ao - bo;
    if (BAND_RANK[a.priorityBand] !== BAND_RANK[b.priorityBand]) {
      return BAND_RANK[a.priorityBand] - BAND_RANK[b.priorityBand];
    }
    if (URGENCY_RANK[a.urgency] !== URGENCY_RANK[b.urgency]) {
      return URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
    }
    return dueMs(a) - dueMs(b);
  });
}

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
export function endOfDay(ts: number): number {
  return startOfDay(ts) + 24 * 60 * 60 * 1000 - 1;
}

export function isDueToday(task: Task, now: number = Date.now()): boolean {
  const t = dueMs(task);
  return t >= startOfDay(now) && t <= endOfDay(now);
}

export type TaskSegment = 'overdue' | 'today' | 'upcoming' | 'snoozed' | 'done';

/** Effective status: a snoozed task whose snoozedUntil passed is open again. */
export function effectiveStatus(task: Task, now: number = Date.now()): Task['status'] {
  if (task.status === 'snoozed' && task.snoozedUntil && new Date(task.snoozedUntil).getTime() <= now) {
    return 'open';
  }
  return task.status;
}

export function segmentOf(task: Task, now: number = Date.now()): TaskSegment {
  const status = effectiveStatus(task, now);
  if (status === 'done') return 'done';
  if (status === 'snoozed') return 'snoozed';
  if (isOverdue(task, now)) return 'overdue';
  if (isDueToday(task, now)) return 'today';
  return 'upcoming';
}
