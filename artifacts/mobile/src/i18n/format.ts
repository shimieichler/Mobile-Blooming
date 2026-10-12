/**
 * Money, dates and relative times. Yiddish is hand-rolled (guide §7.3):
 * ICU has no Yiddish calendar/relative-time data and falls back to English.
 */
import type { Lang } from './index';

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const num = new Intl.NumberFormat('en-US');

export function money(n: number | null | undefined): string {
  if (n == null) return '—';
  return usd.format(n);
}
export function number(n: number | null | undefined): string {
  if (n == null) return '—';
  return num.format(n);
}

const YI_MONTHS = ['יאַנואַר', 'פעברואַר', 'מערץ', 'אַפּריל', 'מײַ', 'יוני', 'יולי', 'אויגוסט', 'סעפּטעמבער', 'אָקטאָבער', 'נאָוועמבער', 'דעצעמבער'];
const YI_MONTHS_SHORT = ['יאַנ', 'פעב', 'מערץ', 'אַפּר', 'מײַ', 'יוני', 'יולי', 'אויג', 'סעפּ', 'אָקט', 'נאָוו', 'דעצ'];
const YI_WEEKDAYS = ['זונטיק', 'מאָנטיק', 'דינסטיק', 'מיטוואָך', 'דאָנערשטיק', 'פרײַטיק', 'שבת'];

const pad = (n: number) => (n < 10 ? `0${n}` : String(n));

function toDate(v: string | number | Date): Date {
  return v instanceof Date ? v : new Date(v);
}

/** 14:05 (24h) in Yiddish, 2:05 PM in English. */
export function time(v: string | number | Date, lang: Lang): string {
  const d = toDate(v);
  if (lang === 'yi') return `${d.getHours()}:${pad(d.getMinutes())}`;
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** 12 אָקט 2026 / Oct 12, 2026 */
export function dateShort(v: string | number | Date, lang: Lang, withYear = true): string {
  const d = toDate(v);
  if (lang === 'yi') {
    return `${d.getDate()} ${YI_MONTHS_SHORT[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;
  }
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
  });
}

/** מאָנטיק, 12 אָקטאָבער / Monday, October 12 */
export function dateLong(v: string | number | Date, lang: Lang): string {
  const d = toDate(v);
  if (lang === 'yi') return `${YI_WEEKDAYS[d.getDay()]}, ${d.getDate()} ${YI_MONTHS[d.getMonth()]}`;
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

export function weekday(v: string | number | Date, lang: Lang): string {
  const d = toDate(v);
  if (lang === 'yi') return YI_WEEKDAYS[d.getDay()]!;
  return d.toLocaleDateString('en-US', { weekday: 'long' });
}

export function dateTime(v: string | number | Date, lang: Lang): string {
  const d = toDate(v);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${dateShort(d, lang, !sameYear)}, ${time(d, lang)}`;
}

function startOfDay(d: Date): number {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

/** Day distance (calendar days) from now: 0 today, 1 tomorrow, -1 yesterday. */
export function dayDiff(v: string | number | Date, now: number = Date.now()): number {
  return Math.round((startOfDay(toDate(v)) - startOfDay(new Date(now))) / 86400000);
}

function yiUnit(n: number, one: string, many: string) {
  return n === 1 ? one : many;
}

/**
 * Relative time. Yiddish: הײַנט, מאָרגן, נעכטן, מיט 3 טעג צוריק, אין 4 שעה אַרום, מיט אַ שעה צוריק.
 * English: hand-rolled as well (no Intl.RelativeTimeFormat in Hermes), with "today"/"tomorrow"/"yesterday" for day distances.
 */
export function relative(v: string | number | Date, lang: Lang, now: number = Date.now()): string {
  const d = toDate(v);
  const diffMs = d.getTime() - now;
  const absSec = Math.abs(diffMs) / 1000;
  const past = diffMs < 0;
  const dd = dayDiff(d, now);

  if (lang === 'yi') {
    if (absSec < 60) return past ? 'יעצט' : 'יעצט';
    if (absSec < 3600) {
      const m = Math.round(absSec / 60);
      const unit = yiUnit(m, 'מינוט', 'מינוט');
      return past ? `מיט ${m} ${unit} צוריק` : `אין ${m} ${unit} אַרום`;
    }
    if (absSec < 86400 && dd === 0) {
      const h = Math.round(absSec / 3600);
      if (h === 1) return past ? 'מיט אַ שעה צוריק' : 'אין אַ שעה אַרום';
      return past ? `מיט ${h} שעה צוריק` : `אין ${h} שעה אַרום`;
    }
    if (dd === 0) return 'הײַנט';
    if (dd === 1) return 'מאָרגן';
    if (dd === -1) return 'נעכטן';
    const ad = Math.abs(dd);
    if (ad < 30) {
      const unit = yiUnit(ad, 'טאָג', 'טעג');
      return past ? `מיט ${ad} ${unit} צוריק` : `אין ${ad} ${unit} אַרום`;
    }
    if (ad < 365) {
      const mo = Math.round(ad / 30);
      const unit = yiUnit(mo, 'חודש', 'חדשים');
      return past ? `מיט ${mo} ${unit} צוריק` : `אין ${mo} ${unit} אַרום`;
    }
    const y = Math.round(ad / 365);
    return past ? `מיט ${y} יאָר צוריק` : `אין ${y} יאָר אַרום`;
  }

  // Hermes (Expo Go on iOS/Android) has no Intl.RelativeTimeFormat, so English is hand-rolled too.
  const en = (n: number, unit: string) => {
    const label = `${n} ${unit}${n === 1 ? '' : 's'}`;
    return past ? `${label} ago` : `in ${label}`;
  };
  if (absSec < 60) return 'now';
  if (absSec < 3600) return en(Math.round(absSec / 60), 'minute');
  if (absSec < 86400 && dd === 0) return en(Math.round(absSec / 3600), 'hour');
  if (dd === 0) return 'today';
  if (dd === 1) return 'tomorrow';
  if (dd === -1) return 'yesterday';
  const ad = Math.abs(dd);
  if (ad < 30) return en(ad, 'day');
  if (ad < 365) return en(Math.round(ad / 30), 'month');
  return en(Math.round(ad / 365), 'year');
}

/** "Today 15:30" / "Tomorrow 10:00" / "Oct 14, 9:00" style due label. */
export function dueLabel(v: string | number | Date, lang: Lang, labels: { today: string; tomorrow: string; yesterday: string }, now = Date.now()): string {
  const d = toDate(v);
  const dd = dayDiff(d, now);
  const t = time(d, lang);
  if (dd === 0) return `${labels.today} ${t}`;
  if (dd === 1) return `${labels.tomorrow} ${t}`;
  if (dd === -1) return `${labels.yesterday} ${t}`;
  return `${dateShort(d, lang, false)}, ${t}`;
}

/** Day group header for timelines. */
export function dayHeader(v: string | number | Date, lang: Lang, labels: { today: string; yesterday: string }, now = Date.now()): string {
  const dd = dayDiff(v, now);
  if (dd === 0) return labels.today;
  if (dd === -1) return labels.yesterday;
  return dateLong(v, lang);
}

export function durationMin(sec: number | null | undefined): number {
  if (!sec) return 0;
  return Math.max(1, Math.round(sec / 60));
}

export function dayKey(v: string | number | Date): string {
  const d = toDate(v);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
