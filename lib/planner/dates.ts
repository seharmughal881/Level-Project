// Day-key arithmetic for the planner. A "day key" is a local calendar day as YYYY-MM-DD —
// the same shape StudyTask.date and StudySession.date are stored in, and the same shape
// `dayOf`/`today` in lib/data/metrics.ts produce from an ISO timestamp. Metrics converts
// timestamps to days; this module does arithmetic and formatting on the days themselves.
// Pure and dependency-free so it runs in Node tests as well as the browser.

export const DAY_MS = 86_400_000;
export const DOW_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar day of a Date. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const todayKey = (now: Date = new Date()) => dayKey(now);

/** Midnight local time on that day, or null if the key is not a date. */
export function parseDay(key: string): Date | null {
  const [y, m, d] = String(key).split("-").map(Number);
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function addDays(key: string, n: number): string {
  const d = parseDay(key);
  if (!d) return key;
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function diffDays(from: string, to: string): number {
  const a = parseDay(from), b = parseDay(to);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

/** Inclusive list of day keys. Capped so a mis-typed year cannot hang the UI. */
export function rangeDays(from: string, to: string, max = 1500): string[] {
  const out: string[] = [];
  const span = diffDays(from, to);
  if (span < 0 || !parseDay(from)) return out;
  for (let i = 0; i <= Math.min(span, max); i++) out.push(addDays(from, i));
  return out;
}

/** Day of week, 0 = Sunday. */
export const dowOf = (key: string) => parseDay(key)?.getDay() ?? 0;

export function startOfWeek(key: string, weekStartsOn = 1): string {
  const d = parseDay(key);
  if (!d) return key;
  return addDays(key, -(((d.getDay() - weekStartsOn) + 7) % 7));
}

export function fmtDay(key: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }): string {
  const d = parseDay(key);
  if (!d) return "—";
  try { return d.toLocaleDateString("en-PK", opts); }
  catch { return `${DOW_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; }
}

export const fmtLongDay = (key: string) => fmtDay(key, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export function relativeDay(key: string, from: string = todayKey()): string {
  const n = diffDays(from, key);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n < 0 ? `${Math.abs(n)} days ago` : `in ${n} days`;
}

/** "45m" / "2h" / "2h 30m" — minutes are the planner's unit of work. */
export function fmtMinutes(mins: number): string {
  const m = Math.round(mins || 0);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
