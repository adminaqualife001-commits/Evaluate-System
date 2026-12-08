import "server-only";
import { prisma } from "./db";
import { dayCount, getDeptMonth } from "./evaluation";
import { getDaysOff } from "./daysOff";
import type { DeptInfo } from "./departments";
import { isoDay, monthLabel, monthRange, quizTiming, shortDate, weekLabel, weeksOfMonth } from "./dates";
import { kpiFromLowDays, resultOf, STATUS_LABEL } from "./scoring";

export type Cell = string | number | null;
export type Sheet = { name: string; columns: string[]; rows: Cell[][] };
export type Report = { title: string; subtitle: string; sheets: Sheet[] };

export const REPORTS = {
  team: { title: "Monthly team report", about: "Every staff member of the department: all points, final score and status", icon: "dashboard" },
  scorecards: { title: "Staff scorecards", about: "One page per person, with supervisor and staff signatures", icon: "staff" },
  training: { title: "Training results", about: "Every training, who attended, quiz and face-to-face results", icon: "training" },
  visits: { title: "Daily KPI", about: "Count per day per person, low days and KPI score", icon: "visits" },
} as const;
export type ReportKind = keyof typeof REPORTS;
export const isReportKind = (k: string): k is ReportKind => k in REPORTS;

const round1 = (n: number | null | undefined) => (n == null ? null : Math.round(n * 10) / 10);
const statusText = (s: string) => STATUS_LABEL[s]?.[0] ?? s;

/** One report for one department and month. */
export async function buildReport(kind: ReportKind, month: string, dept: DeptInfo): Promise<Report> {
  const sub = `${monthLabel(month)} · ${dept.name}`;
  const { title } = REPORTS[kind];
  const crit = dept.criteria;

  if (kind === "team") {
    const rows = await getDeptMonth(dept, month);
    rows.sort((a, b) => (b.final ?? -1) - (a.final ?? -1) || a.name.localeCompare(b.name));
    return {
      title,
      subtitle: sub,
      sheets: [
        {
          name: "Team",
          columns: ["Staff", ...crit.map((c) => c.name), "Avg / day", "Low days", "Weeks checked", "Final / 100", "Result", "Status"],
          rows: rows.map((s) => [s.name, ...crit.map((c) => s.points[c.id]), round1(s.avgVisits), s.lowDays, `${s.weeksDone} of ${s.weeksInMonth}`, s.final, resultOf(s.final)?.label ?? null, statusText(s.status)]),
        },
      ],
    };
  }

  if (kind === "scorecards") {
    const cards = await getScorecards(month, dept);
    const weekly = crit.filter((c) => c.type === "weeklyCheck");
    return {
      title,
      subtitle: sub,
      sheets: [
        {
          name: "Scorecards",
          columns: ["Staff", ...crit.map((c) => c.name), "Final / 100", "Result", "Status", "Signed on", "Supervisor comment"],
          rows: cards.map((c) => [c.name, ...crit.map((k) => c.points[k.id]), c.final, resultOf(c.final)?.label ?? null, statusText(c.status), c.signedOn, c.comment]),
        },
        {
          name: "Weekly checks",
          columns: ["Staff", "Week", "Dates", ...weekly.map((c) => c.name), "Note"],
          rows: cards.flatMap((c) => c.weeks.map((w) => [c.name, w.n, w.label, ...weekly.map((k) => w.scores[k.id] ?? null), w.comment] as Cell[])),
        },
      ],
    };
  }

  if (kind === "training") {
    const { start, end } = monthRange(month);
    const passPct = dept.quiz.passPct;
    const inDept = { staff: { departmentId: dept.id } };
    const [trainings, quizzes] = await Promise.all([
      prisma.training.findMany({
        where: { date: { gte: start, lt: end }, OR: [{ topic: { departmentId: null } }, { topic: { departmentId: dept.id } }] },
        orderBy: { date: "asc" },
        include: { topic: { include: { _count: { select: { questions: true } } } }, attendances: { where: inDept, include: { staff: true } }, answers: { where: inDept } },
      }),
      prisma.quizAssignment.findMany({
        where: { ...inDept, OR: [{ sentAt: { gte: start, lt: end } }, { answeredAt: { gte: start, lt: end } }] },
        orderBy: [{ sentAt: "asc" }],
        include: { topic: true, staff: true },
      }),
    ]);
    const f2f: Cell[][] = [];
    for (const t of trainings) {
      const qn = t.topic._count.questions;
      for (const a of [...t.attendances].sort((x, y) => x.staff.name.localeCompare(y.staff.name))) {
        const mine = t.answers.filter((x) => x.staffId === a.staffId);
        const right = mine.filter((x) => x.correct).length;
        const result = !a.attended ? "Absent" : mine.length < qn ? "Not finished" : (right / qn) * 100 >= passPct ? "Passed" : "Ask again";
        f2f.push([isoDay(t.date), t.topic.name, a.staff.name, a.attended ? "Yes" : "No", a.attended ? right : null, a.attended ? qn : null, result]);
      }
    }
    const quiz: Cell[][] = quizzes.map((q) => {
      const pct = q.total ? Math.round(((q.score ?? 0) / q.total) * 100) : null;
      const timing = quizTiming(q.dueDate, q.answeredAt);
      return [
        q.topic.name,
        q.staff.name,
        isoDay(q.sentAt),
        isoDay(q.dueDate),
        q.answeredAt ? isoDay(q.answeredAt) : null,
        q.total ? `${q.score} of ${q.total}` : null,
        pct == null ? (timing === "overdue" ? "Overdue" : "Not answered") : pct >= passPct ? "Passed" : "Ask again",
        timing === "late" ? "Late" : timing === "overdue" ? "Overdue" : timing === "ontime" ? "On time" : "Open",
      ];
    });
    return {
      title,
      subtitle: `${sub} · pass mark ${passPct}%`,
      sheets: [
        { name: "Face-to-face", columns: ["Date", "Topic", "Staff", "Attended", "Correct", "Questions", "Result"], rows: f2f },
        { name: "Quizzes", columns: ["Topic", "Staff", "Sent", "Due", "Answered", "Score", "Result", "Timing"], rows: quiz },
      ],
    };
  }

  // Daily KPI
  const { start, end, days } = monthRange(month);
  const { target, lowDayBelow } = dept.kpi;
  const [off, staff] = await Promise.all([
    getDaysOff(start, end),
    prisma.staff.findMany({ where: { active: true, departmentId: dept.id }, orderBy: { name: "asc" }, include: { reports: { where: { date: { gte: start, lt: end } } } } }),
  ]);
  return {
    title,
    subtitle: `${sub} · target ${target}, low day below ${lowDayBelow} · "Off" = leave or holiday, not counted`,
    sheets: [
      {
        name: "Daily KPI",
        columns: ["Staff", ...Array.from({ length: days }, (_, i) => String(i + 1)), "Days", "Avg / day", "Low days", "KPI / 5"],
        rows: staff.map((s) => {
          const byDay = new Map(s.reports.map((v) => [v.date.getUTCDate(), dayCount(v)]));
          const counted = s.reports.filter((v) => !off.has(s.id, v.date)).map(dayCount); // days off don't count
          const low = counted.filter((n) => n < lowDayBelow).length;
          const avg = counted.length ? counted.reduce((a, n) => a + n, 0) / counted.length : null;
          return [
            s.name,
            ...Array.from({ length: days }, (_, i) => (off.has(s.id, new Date(start.getTime() + i * 864e5)) ? "Off" : (byDay.get(i + 1) ?? null))),
            counted.length,
            round1(avg),
            low,
            counted.length ? kpiFromLowDays(low) : null,
          ];
        }),
      },
    ],
  };
}

/** One card per person: every point, the weekly checks behind the weekly points, comment and sign-off. */
export async function getScorecards(month: string, dept: DeptInfo) {
  const people = await getDeptMonth(dept, month);
  const weeks = weeksOfMonth(month);
  const [scores, evals] = await Promise.all([
    prisma.weeklyScore.findMany({ where: { month, staffId: { in: people.map((p) => p.id) } } }),
    prisma.monthlyEvaluation.findMany({
      where: { month, staffId: { in: people.map((p) => p.id) } },
      include: { logs: { where: { action: "SIGNED" }, orderBy: { createdAt: "desc" }, take: 1 } },
    }),
  ]);
  return people.map((p) => {
    const ev = evals.find((e) => e.staffId === p.id);
    return {
      ...p,
      signedOn: ev?.status === "SIGNED" && ev.logs[0] ? shortDate(ev.logs[0].createdAt) : null,
      weeks: weeks.map((w, i) => {
        const rows = scores.filter((x) => x.staffId === p.id && x.weekStart.getTime() === w.getTime());
        return {
          n: i + 1,
          label: weekLabel(w),
          scores: Object.fromEntries(rows.map((r) => [r.criterionId, r.score])) as Record<string, number>,
          comment: rows.find((r) => r.comment)?.comment ?? "",
        };
      }),
    };
  });
}
