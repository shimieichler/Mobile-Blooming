/**
 * What each call result suggests next. A copy of the web platform's rules (seed/follow_ups.json,
 * seed/date_presets.json) for calls made without a task; for a call made from a task, the platform decides.
 */
import type { CallResult, ContactRole, TaskType } from '@/src/types';

type When = 'today' | 'tomorrow' | 'in_2_days' | 'next_week';
type Rule = { type: TaskType; when: When };
export type FollowUp = { type: TaskType; dueAt: string };

/** Only this result counts as having spoken with the contact. */
export const REACHED: CallResult = 'good_number';

const RULES: Partial<Record<CallResult, Rule>> = {
  no_answer: { type: 'call', when: 'tomorrow' },
  busy: { type: 'call', when: 'today' },
  voicemail: { type: 'call', when: 'in_2_days' },
  good_number: { type: 'follow_up', when: 'next_week' },
};
const SELLER_REACHED: Rule = { type: 'call', when: 'in_2_days' };

function dueFor(when: When, now: number): Date {
  const d = new Date(now);
  if (when === 'today') {
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return d;
  }
  // next week: the next Monday
  const days = when === 'tomorrow' ? 1 : when === 'in_2_days' ? 2 : (8 - d.getDay()) % 7 || 7;
  d.setDate(d.getDate() + days);
  d.setHours(10, 0, 0, 0);
  return d;
}

/** The suggested follow-up, or null when the result has none. */
export function followUpFor(result: CallResult, roles: readonly ContactRole[], now: number = Date.now()): FollowUp | null {
  const rule = result === REACHED && roles.includes('seller') ? SELLER_REACHED : RULES[result];
  return rule ? { type: rule.type, dueAt: dueFor(rule.when, now).toISOString() } : null;
}
