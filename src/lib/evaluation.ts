import "server-only";
import { prisma } from "./db";
import { monthRange, weeksOfMonth } from "./dates";
import { avg1, finalScore, kpiConfig, kpiFromLowDays, trainingFromPct } from "./scoring";
import { getDaysOff } from "./daysOff";
import type { DeptInfo } from "./departments";

/** The day's visit count: a supervisor's correction wins over the report's done visits. */
export const dayCount = (r: { doneCount: number; correctedCount: number | null }) => r.correctedCount ?? r.doneCount;

export type StaffMonth = {
  id: string;
  name: string;
  departmentId: string;
  active: boolean;
  /** criterionId → 1–5 (decimals for averages), null when not scored yet */
  points: Record<string, number | null>;
  /** criterionId → short explanation, e.g. "4 of 5 correct" */
  details: Record<string, string>;
  trainingRight: number;
  trainingTotal: number;
  avgVisits: number | null;
  lowDays: number;
  visitDays: number;
  weeksDone: number;
  weeksInMonth: number;
  final: number | null;
  status: string; // NONE | IN_PROGRESS | SENT | SIGNED | REVIEW_REQUESTED | REOPENED
  comment: string;
  evaluationId: string | null;
};

/**
 * Every active staff member of a department with their points for one month.
 * Once a month is sent, the numbers the staff member was sent are shown (a REOPENED month shows live numbers again).
 * opts.staffId: one person (even if removed from the team). opts.live: ignore what was sent, compute from the data now.
 */
export async function getDeptMonth(dept: DeptInfo, month: string, opts: { staffId?: string; live?: boolean } = {}): Promise<StaffMonth[]> {
  const { start, end } = monthRange(month);
  const weeksInMonth = weeksOfMonth(month).length;
  const crit = dept.criteria;
  const kpiC = crit.find((c) => c.type === "dailyKpi");
  const kpi = kpiConfig(kpiC?.config);

  const [staff, off] = await Promise.all([
    prisma.staff.findMany({
      where: opts.staffId ? { id: opts.staffId } : { departmentId: dept.id, active: true },
      orderBy: { name: "asc" },
      include: {
        answers: { where: { createdAt: { gte: start, lt: end } }, select: { correct: true } },
        reports: { where: { date: { gte: start, lt: end } }, select: { date: true, doneCount: true, correctedCount: true } },
        weeklyScores: { where: { month }, select: { criterionId: true, score: true, weekStart: true } },
        evaluations: { where: { month }, include: { scores: true } },
      },
    }),
    getDaysOff(start, end, opts.staffId ? [opts.staffId] : undefined),
  ]);

  return staff.map((s) => {
    const right = s.answers.filter((a) => a.correct).length;
    const total = s.answers.length;
    // Days off (leave, holidays) don't count for the Daily KPI
    const days = s.reports.filter((r) => !off.has(s.id, r.date)).map(dayCount);
    const lowDays = days.filter((n) => n < kpi.lowDayBelow).length;
    const ev = s.evaluations[0];
    const locked = !opts.live && ev && ev.status !== "DRAFT" && ev.status !== "REOPENED";

    const points: Record<string, number | null> = {};
    const details: Record<string, string> = {};
    for (const c of crit) {
      let v: number | null = null;
      let d = "";
      if (c.type === "quiz") {
        v = total ? trainingFromPct((right / total) * 100) : null;
        d = total ? `${right} of ${total} correct (${Math.round((right / total) * 100)}%)` : "No answers this month";
      } else if (c.type === "weeklyCheck") {
        const xs = s.weeklyScores.filter((w) => w.criterionId === c.id).map((w) => w.score);
        v = avg1(xs);
        d = xs.length ? `Average of ${xs.length} of ${weeksInMonth} weekly checks` : "No weekly checks yet";
      } else if (c.type === "dailyKpi") {
        const cfg = kpiConfig(c.config);
        const low = days.filter((n) => n < cfg.lowDayBelow).length;
        v = days.length ? kpiFromLowDays(low) : null;
        d = days.length ? `${days.length} days · ${low} low days (below ${cfg.lowDayBelow})` : "No visits yet";
      } else if (c.type === "monthlyCheck") {
        v = ev?.scores.find((x) => x.criterionId === c.id)?.score ?? null;
        d = v == null ? "Not scored yet" : "Scored for the month";
      }
      if (locked) {
        const saved = ev.scores.find((x) => x.criterionId === c.id);
        if (saved) {
          v = saved.score;
          d = saved.detail || d;
        }
      }
      points[c.id] = v;
      details[c.id] = d;
    }

    const weeksDone = new Set(s.weeklyScores.map((w) => w.weekStart.getTime())).size;
    return {
      id: s.id,
      name: s.name,
      departmentId: s.departmentId,
      active: s.active,
      points,
      details,
      trainingRight: right,
      trainingTotal: total,
      avgVisits: days.length ? days.reduce((a, b) => a + b, 0) / days.length : null,
      lowDays,
      visitDays: days.length,
      weeksDone,
      weeksInMonth,
      // A sent/signed month keeps the final it was sent with, even if weights change later
      final: locked && ev.final != null ? ev.final : finalScore(crit.map((c) => ({ value: points[c.id], weight: c.weight }))),
      status: ev && ev.status !== "DRAFT" ? ev.status : weeksDone ? "IN_PROGRESS" : "NONE",
      comment: ev?.comment ?? "",
      evaluationId: ev?.id ?? null,
    };
  });
}

/** One person's month, computed from the data now (used when sending the month). */
export async function livePoints(dept: DeptInfo, staffId: string, month: string) {
  return (await getDeptMonth(dept, month, { staffId, live: true }))[0];
}
