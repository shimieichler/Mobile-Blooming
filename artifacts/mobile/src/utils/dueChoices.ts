/** Day and time choices for a task's due date. Picking a day keeps the time, and picking a time keeps the day. */
export type DueChoice = { iso: string; selected: boolean };

const DAYS_AHEAD = 30;
const FIRST_HOUR = 8;
const LAST_HOUR = 20;

function choices(dates: Date[], current: string): DueChoice[] {
  const selected = new Date(current).getTime();
  return [...new Set(dates.map((d) => d.getTime()))].sort((a, b) => a - b).map((ms) => ({ iso: new Date(ms).toISOString(), selected: ms === selected }));
}

/** Today and the next 30 days, plus the current and the original day when they are outside that. */
export function dayChoices(current: string, original: string, now: number = Date.now()): DueChoice[] {
  const cur = new Date(current);
  const on = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), cur.getHours(), cur.getMinutes(), cur.getSeconds(), cur.getMilliseconds());
  const today = new Date(now);
  const ahead = Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i));
  return choices([...ahead, new Date(original), cur].map(on), current);
}

/** Every hour from 8 to 20, plus the current and the original time. */
export function timeChoices(current: string, original: string): DueChoice[] {
  const cur = new Date(current);
  const orig = new Date(original);
  const at = (h: number, m = 0, s = 0, ms = 0) => new Date(cur.getFullYear(), cur.getMonth(), cur.getDate(), h, m, s, ms);
  const hours = Array.from({ length: LAST_HOUR - FIRST_HOUR + 1 }, (_, i) => at(FIRST_HOUR + i));
  return choices([...hours, at(orig.getHours(), orig.getMinutes(), orig.getSeconds(), orig.getMilliseconds()), cur], current);
}
