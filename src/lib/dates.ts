// All dates are stored as 00:00 UTC of the calendar day.

export function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function monthRange(key: string): { start: Date; end: Date; days: number } {
  const [y, m] = key.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start, end, days };
}

export function prevMonthKey(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function dayUTC(d = new Date()): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export function parseDay(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function shortDate(d: Date): string {
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });
}

export function longDate(d: Date): string {
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

/* ---------- Weeks (Mon–Sat, evaluated on Saturday) ---------- */

const DAY = 864e5;

/** Monday of the week a day belongs to. Sunday belongs to the week that just ended. */
export function weekStartOf(d: Date): Date {
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = day.getUTCDay(); // 0 Sun … 6 Sat
  const back = dow === 0 ? 6 : dow - 1;
  return new Date(day.getTime() - back * DAY);
}

export function saturdayOf(weekStart: Date): Date {
  return new Date(weekStart.getTime() + 5 * DAY);
}

/** Month a week counts toward: the month of its Saturday. */
export function monthOfWeek(weekStart: Date): string {
  const sat = saturdayOf(weekStart);
  return `${sat.getUTCFullYear()}-${String(sat.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The weeks whose Saturday falls in the month, in order. */
export function weeksOfMonth(key: string): Date[] {
  const { start, end } = monthRange(key);
  const firstSat = new Date(start.getTime() + ((6 - start.getUTCDay() + 7) % 7) * DAY);
  const out: Date[] = [];
  for (let sat = firstSat; sat < end; sat = new Date(sat.getTime() + 7 * DAY)) out.push(new Date(sat.getTime() - 5 * DAY));
  return out;
}

export function weekLabel(weekStart: Date): string {
  return `${shortDate(weekStart)} – ${shortDate(saturdayOf(weekStart))}`;
}

/* ---------- Quiz due dates ---------- */

/** The due date is a whole day: answering any time on that day is on time. */
const endOfDay = (due: Date) => due.getTime() + 864e5;

export function quizTiming(due: Date, answeredAt: Date | null, now = new Date()): "late" | "overdue" | "ontime" | "open" {
  if (answeredAt) return answeredAt.getTime() >= endOfDay(due) ? "late" : "ontime";
  return now.getTime() >= endOfDay(due) ? "overdue" : "open";
}
