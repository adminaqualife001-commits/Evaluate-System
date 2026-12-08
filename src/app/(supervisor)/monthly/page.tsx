import { prisma } from "@/lib/db";
import { can, requirePage } from "@/lib/auth";
import { pickDept } from "@/lib/departments";
import { getDeptMonth } from "@/lib/evaluation";
import { dayUTC, isoDay, monthLabel, saturdayOf, weekLabel, weeksOfMonth, weekStartOf } from "@/lib/dates";
import { monthOptions, pickMonth } from "@/lib/months";
import { QuerySelect } from "@/components/QuerySelect";
import { DeptPicker } from "@/components/DeptPicker";
import { PageHead } from "@/components/ui";
import { WeeklyForm, type Check, type Week } from "./WeeklyForm";

export const dynamic = "force-dynamic";

export default async function WeeklyCheckPage({ searchParams }: { searchParams: Promise<{ month?: string; staff?: string; week?: string; dept?: string }> }) {
  const user = await requirePage("weeklyCheck.view");
  const sp = await searchParams;
  const month = pickMonth(sp.month);
  // Opening a person from another department: show their department
  const staffDept = sp.staff ? (await prisma.staff.findUnique({ where: { id: sp.staff }, select: { departmentId: true } }))?.departmentId : undefined;
  const { dept, options } = await pickDept(user, sp.dept ?? staffDept, "weeklyCheck");
  if (!dept) return <div className="card empty-state">No department uses the weekly check.</div>;
  const today = dayUTC();
  const thisWeek = weekStartOf(today).getTime();

  const team = await getDeptMonth(dept, month);
  const scores = await prisma.weeklyScore.findMany({ where: { month, staffId: { in: team.map((s) => s.id) } } });

  const weeks: Week[] = weeksOfMonth(month).map((start, i) => ({
    iso: isoDay(start),
    n: i + 1,
    label: weekLabel(start),
    started: start.getTime() <= today.getTime(),
    current: start.getTime() === thisWeek,
    saturdayPassed: saturdayOf(start).getTime() <= today.getTime(),
  }));
  const initialWeek =
    weeks.find((w) => w.iso === sp.week)?.iso ?? weeks.find((w) => w.current)?.iso ?? [...weeks].reverse().find((w) => w.started)?.iso ?? weeks[0]?.iso;

  // staffId → week → { criterionId → score, comment }
  const checks: Record<string, Record<string, Check>> = {};
  for (const w of scores) {
    const c = ((checks[w.staffId] ??= {})[isoDay(w.weekStart)] ??= { scores: {}, comment: "" });
    c.scores[w.criterionId] = w.score;
    if (w.comment) c.comment = w.comment;
  }
  const weeklyNames = dept.criteria.filter((c) => c.type === "weeklyCheck").map((c) => c.name);

  return (
    <>
      <PageHead
        title="Weekly check"
        sub={`${dept.name} · every Saturday: score ${weeklyNames.join(" and ") || "the weekly points"} for the week. The month uses the average of its weeks.`}
      >
        <DeptPicker value={dept.id} options={options} />
        <QuerySelect name="month" value={month} options={monthOptions()} />
      </PageHead>
      {team.length === 0 ? (
        <div className="card empty-state">No staff in {dept.name} yet.</div>
      ) : (
        <WeeklyForm
          key={`${dept.id}-${month}`}
          month={month}
          monthName={monthLabel(month)}
          deptName={dept.name}
          criteria={dept.criteria}
          weeks={weeks}
          initialWeek={initialWeek}
          team={team}
          checks={checks}
          initialStaff={sp.staff}
          canEdit={can(user, "weeklyCheck.edit")}
          canApprove={can(user, "weeklyCheck.approve")}
        />
      )}
    </>
  );
}
