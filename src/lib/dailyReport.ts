// Shared by staff and supervisor pages (no server-only imports here).

/** One visit in a daily report. Job types come from the staff member's department (Settings). */
export type ReportItem = { customer: string; area: string; jobTypeId: string; done: boolean; note: string };

export type ReportStatus = "sent" | "late" | "missing" | "open" | "dayoff";

const DAY = 864e5;
/** Calendar day of a moment, as 00:00 UTC (same convention as every stored date). */
const dayOf = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

/** The moment a work day's report is due: its calendar day at `deadline` ("HH:MM", local time). */
export function dueAt(date: Date, deadline: string): Date {
  const [h, m] = deadline.split(":").map(Number);
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), h || 0, m || 0);
}

export type StatusContext = {
  deadline: string; // "21:00"
  dayOff?: boolean; // leave or holiday marked by a supervisor
  now?: Date;
};

/**
 * sent    = sent by the deadline (e.g. 21:00 the same day)
 * late    = sent after the deadline (still counts)
 * missing = past the deadline with no report
 * open    = not sent yet, deadline not passed
 * dayoff  = Sunday, leave or holiday, with no report
 */
export function reportStatus(date: Date, submittedAt: Date | null, ctx: StatusContext): ReportStatus {
  const due = dueAt(date, ctx.deadline);
  if (submittedAt) return submittedAt.getTime() > due.getTime() ? "late" : "sent";
  if (ctx.dayOff || date.getUTCDay() === 0) return "dayoff";
  return (ctx.now ?? new Date()).getTime() > due.getTime() ? "missing" : "open";
}

export const STATUS_TEXT: Record<ReportStatus, [string, "g" | "y" | "r" | "x"]> = {
  sent: ["Sent", "g"],
  late: ["Sent late", "y"],
  missing: ["Missing", "r"],
  open: ["Not sent yet", "y"],
  dayoff: ["Day off", "x"],
};

/** The last `n` days up to today, newest first, as 00:00 UTC dates. */
export function lastDays(n: number, now = new Date()): Date[] {
  const today = dayOf(now);
  return Array.from({ length: n }, (_, i) => new Date(today - i * DAY));
}

export const DAY_OFF_REASONS = ["Leave", "Sick", "Holiday", "Other"] as const;
