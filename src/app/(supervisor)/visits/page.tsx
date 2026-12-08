import { prisma } from "@/lib/db";
import { can, requirePage } from "@/lib/auth";
import { pickDept } from "@/lib/departments";
import { dayCount } from "@/lib/evaluation";
import { dayUTC, isoDay, monthKey, monthLabel, monthRange, parseDay, shortDate, weekLabel, weekStartOf } from "@/lib/dates";
import { kpiFromLowDays, visitTone } from "@/lib/scoring";
import { DeptPicker } from "@/components/DeptPicker";
import { getDaysOff } from "@/lib/daysOff";
import { PageHead } from "@/components/ui";
import { VisitEntry } from "./VisitEntry";
import { reportStatus } from "@/lib/dailyReport";
import { DatePick } from "./DatePick";
import { WeekCounts } from "./WeekCounts";

export const dynamic = "force-dynamic";

export default async function VisitsPage({ searchParams }: { searchParams: Promise<{ date?: string; dept?: string }> }) {
  const user = await requirePage("dailyReport.view");
  const sp = await searchParams;
  const { dept, options } = await pickDept(user, sp.dept, "dailyReport");
  if (!dept) return <div className="card empty-state">No department uses daily reports.</div>;
  const dateStr = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : isoDay(dayUTC());
  const day = parseDay(dateStr);
  const month = monthKey(new Date(day.getUTCFullYear(), day.getUTCMonth(), 1));
  const { start, end, days } = monthRange(month);

  const off = await getDaysOff(start, end);
  const ctx = (staffId: string, d: Date) => ({ deadline: dept.reportDeadline, dayOff: off.has(staffId, d) });
  const holiday = staff0Holiday(off, day);
  const rules = dept.kpi;
  const { target: VISIT_TARGET, lowDayBelow: LOW_DAY_BELOW } = rules;
  const staff = await prisma.staff.findMany({
    where: { active: true, departmentId: dept.id },
    orderBy: { name: "asc" },
    include: { reports: { where: { date: { gte: start, lt: end } }, include: { items: { orderBy: { position: "asc" }, include: { jobType: { select: { name: true } } } } } } },
  });

  // Show the grid up to the chosen day (or the full month if it is in the past)
  const lastDay = Math.min(days, Math.max(day.getUTCDate(), ...staff.flatMap((s) => s.reports.map((v) => v.date.getUTCDate()))));
  const cols = `110px repeat(${lastDay}, minmax(24px, 1fr)) 96px`;

  // Supervisor enters the count (Setup → Departments): a week grid instead of the staff reports list
  const bySupervisor = dept.countBy === "supervisor";
  const week = weekStartOf(day);
  const weekDays = Array.from({ length: 6 }, (_, i) => new Date(week.getTime() + i * 864e5)); // Mon–Sat
  const weekEnd = new Date(week.getTime() + 7 * 864e5);
  const [weekReports, weekOff] = bySupervisor
    ? await Promise.all([
        prisma.dailyReport.findMany({ where: { date: { gte: week, lt: weekEnd }, staffId: { in: staff.map((s) => s.id) } } }),
        getDaysOff(week, weekEnd, staff.map((s) => s.id)),
      ])
    : [[], null];
  const today = dayUTC();
  const prevWeek = isoDay(new Date(week.getTime() - 7 * 864e5));
  const nextWeekStart = new Date(week.getTime() + 7 * 864e5);
  const deptQ = sp.dept ? `&dept=${sp.dept}` : "";

  return (
    <>
      <PageHead
        title="Daily reports"
        sub={
          bySupervisor
            ? `${dept.name} · the supervisor enters each person's visit count · done visits count for the KPI`
            : `${dept.name} · reports due by ${dept.reportDeadline} · done visits count for the KPI · correct a count or mark a day off`
        }
      >
        <DeptPicker value={dept.id} options={options} />
        <DatePick value={dateStr} />
        <a className="btn" href={`/api/export?month=${month}&kind=visits&dept=${dept.id}`}>
          Export
        </a>
      </PageHead>

      <div className="row">
        {bySupervisor && (
          <WeekCounts
            key={isoDay(week)}
            weekLabel={weekLabel(week)}
            rules={rules}
            canEdit={can(user, "dailyReport.edit")}
            prevHref={`/visits?date=${prevWeek}${deptQ}`}
            nextHref={nextWeekStart <= today ? `/visits?date=${isoDay(nextWeekStart)}${deptQ}` : null}
            days={weekDays.map((d) => ({ iso: isoDay(d), label: shortDate(d), future: d > today }))}
            rows={staff.map((s) => ({
              id: s.id,
              name: s.name,
              counts: Object.fromEntries(weekDays.map((d) => {
                const r = weekReports.find((x) => x.staffId === s.id && x.date.getTime() === d.getTime());
                return [isoDay(d), r ? dayCount(r) : null];
              })),
              off: Object.fromEntries(weekDays.map((d) => [isoDay(d), weekOff?.get(s.id, d)?.reason ?? (weekOff?.has(s.id, d) ? "Day off" : null)])),
            }))}
          />
        )}
        {!bySupervisor && (
        <VisitEntry
          key={dateStr}
          rules={rules}
          date={dateStr}
          label={shortDate(day)}
          deadline={dept.reportDeadline}
          holiday={holiday}
          canEdit={can(user, "dailyReport.edit")}
          canHoliday={can(user, "dailyReport.edit") && !user.active.departmentId}
          rows={staff.map((s) => {
            const report = s.reports.find((r) => r.date.getTime() === day.getTime());
            return {
              id: s.id,
              name: s.name,
              sub: dept.name,
              count: report ? dayCount(report) : null,
              correctedBy: report?.correctedCount != null ? report.correctedBy : null,
              status: reportStatus(day, report?.submittedAt ?? null, ctx(s.id, day)),
              off: off.get(s.id, day) ?? null,
              sentAt: report?.submittedAt ? `${shortDate(report.submittedAt)} ${report.submittedAt.toTimeString().slice(0, 5)}` : null,
              note: report?.note ?? "",
              items: report?.items.map((i) => ({ customer: i.customer, area: i.area, job: i.jobType.name, done: i.done, note: i.note })) ?? [],
            };
          })}
        />
        )}

        <section className="card pad col" style={{ flex: "1 1 100%", minWidth: 0, overflowX: "auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2>{monthLabel(month)}</h2>
            <span className="lbl">Low days → KPI score</span>
          </div>
          <div style={{ minWidth: 110 + lastDay * 27 + 96 }}>
            <div style={{ display: "grid", gridTemplateColumns: cols, gap: 3, fontSize: 11, color: "var(--muted)", fontWeight: 600, marginBottom: 3 }}>
              <span />
              {Array.from({ length: lastDay }, (_, i) => (
                <span key={i} style={{ textAlign: "center" }}>
                  {i + 1}
                </span>
              ))}
              <span style={{ textAlign: "right" }}>Low → KPI</span>
            </div>
            {staff.map((s) => {
              const byDay = new Map(s.reports.map((v) => [v.date.getUTCDate(), dayCount(v)]));
              const counted = s.reports.filter((v) => !off.has(s.id, v.date)).map(dayCount); // days off don't count
              const low = counted.filter((n) => n < LOW_DAY_BELOW).length;
              const kpi = counted.length ? kpiFromLowDays(low) : null;
              return (
                <div key={s.id} style={{ display: "grid", gridTemplateColumns: cols, gap: 3, alignItems: "center", marginBottom: 3 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
                  {Array.from({ length: lastDay }, (_, i) => {
                    const n = byDay.get(i + 1);
                    const d = new Date(start.getTime() + i * 864e5);
                    const rep = s.reports.find((r) => r.date.getTime() === d.getTime());
                    const st = bySupervisor ? (n == null ? "open" : "sent") : reportStatus(d, rep?.submittedAt ?? null, ctx(s.id, d));
                    const isOff = off.has(s.id, d);
                    const title = `${shortDate(d)}: ${isOff ? `day off (${off.get(s.id, d)?.reason}), not counted · ` : ""}${n ?? "no"} visits · ${st === "sent" ? "report sent" : st === "late" ? "report sent late" : st === "missing" ? "no report" : st === "dayoff" ? "day off" : "not sent yet"}`;
                    return (
                      <span
                        key={i}
                        title={title}
                        className={`cell ${isOff || n == null ? "empty" : visitTone(n, rules)}`}
                        style={
                          isOff
                            ? { background: "#EEF2F6", color: "#64748B", fontSize: 10 }
                            : st === "late"
                              ? { boxShadow: "inset 0 0 0 2px #F59E0B" }
                              : st === "missing" && n == null
                                ? { boxShadow: "inset 0 0 0 2px #E8603C", color: "#B3401F" }
                                : undefined
                        }
                      >
                        {isOff ? "off" : (n ?? (st === "missing" ? "!" : "·"))}
                      </span>
                    );
                  })}
                  <span style={{ textAlign: "right", fontSize: 13 }}>
                    <span className={low === 0 ? "sg" : low <= 2 ? "sy" : "sr"}>{low}</span> → <b>{kpi ?? "—"}</b>
                    <span className="lbl small"> / 5</span>
                  </span>
                </div>
              );
            })}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 12, color: "var(--muted)" }}>
            <span><span className="sg">■</span> {VISIT_TARGET}+ on target</span>
            <span><span className="sy">■</span> {LOW_DAY_BELOW}–{VISIT_TARGET - 1} fine</span>
            <span><span className="sr">■</span> below {LOW_DAY_BELOW} low</span>
            {!bySupervisor && (
              <>
                <span><span style={{ boxShadow: "inset 0 0 0 2px #F59E0B", padding: "0 4px", borderRadius: 3 }}>&nbsp;</span> report late</span>
                <span><span style={{ color: "#B3401F", fontWeight: 800 }}>!</span> no report</span>
              </>
            )}
            <span><span style={{ background: "#EEF2F6", padding: "0 4px", borderRadius: 3 }}>off</span> day off, not counted</span>
            <span>KPI: 0 low → 5 · 1 → 4 · 2 → 3 · 3–4 → 2 · 5+ → 1</span>
          </div>
        </section>
      </div>
    </>
  );
}

/** The holiday reason when the chosen day is off for everyone. */
function staff0Holiday(off: Awaited<ReturnType<typeof getDaysOff>>, day: Date): string | null {
  const h = off.get("__nobody__", day);
  return h?.holiday ? h.reason || "Holiday" : null;
}
