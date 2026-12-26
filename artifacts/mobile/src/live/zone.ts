/** Office wall time ("2026-12-28T10:00") and instants. Reads the printed date, because not every phone splits it into parts. */
function wallParts(ms: number, timeZone: string) {
  const text = new Intl.DateTimeFormat('en-US', { timeZone, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(ms));
  const [m, d, y, h, min, s] = (text.match(/\d+/g) ?? []).map(Number) as [number, number, number, number, number, number];
  return { y, m, d, h: h % 24, min, s };
}
const two = (n: number) => String(n).padStart(2, '0');
export function instantToWall(iso: string | null | undefined, timeZone: string): string {
  const ms = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(ms)) return '';
  const w = wallParts(ms, timeZone);
  return `${w.y}-${two(w.m)}-${two(w.d)}T${two(w.h)}:${two(w.min)}`;
}
/** Two passes settle a clock change. */
export function wallToInstant(wall: string, timeZone: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(wall);
  if (!m) return null;
  const asUtc = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  const offset = (ms: number) => {
    const w = wallParts(ms, timeZone);
    return Date.UTC(w.y, w.m - 1, w.d, w.h, w.min, w.s) - Math.floor(ms / 1000) * 1000;
  };
  return new Date(asUtc - offset(asUtc - offset(asUtc))).toISOString();
}
