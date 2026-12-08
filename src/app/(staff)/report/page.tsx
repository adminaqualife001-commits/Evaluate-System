import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { dayUTC, isoDay, longDate, parseDay, shortDate } from "@/lib/dates";
import { lastDays, reportStatus, STATUS_TEXT } from "@/lib/dailyReport";
import { getDept, staffReportsFor } from "@/lib/departments";
import { getDaysOff } from "@/lib/daysOff";
import { PageHead } from "@/components/ui";
import { ReportForm } from "./ReportForm";

export const dynamic = "force-dynamic";

export default async function DailyReportPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requirePage("myReport.view");
  if (!user.staffId) return <div className="card empty-state">This login is not linked to a staff member. Ask your supervisor.</div>;
  const sp = await searchParams;
  const today = dayUTC();
  let day = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? parseDay(sp.date) : today;
  if (day > today) day = today;

  const days = lastDays(14);
  const dept = await getDept(user.staffDepartmentId);
  if (!dept) return <div className="card empty-state">Your department is closed. Ask your supervisor.</div>;
  if (!staffReportsFor(user, dept)) return <div className="card empty-state">Daily reports are not used in your department. Your supervisor enters your visit count.</div>;
  const [report, recent, off] = await Promise.all([
    prisma.dailyReport.findUnique({ where: { staffId_date: { staffId: user.staffId, date: day } }, include: { items: { orderBy: { position: "asc" } } } }),
    prisma.dailyReport.findMany({ where: { staffId: user.staffId, date: { gte: days[days.length - 1] } }, include: { items: { select: { done: true } } } }),
    getDaysOff(new Date(Math.min(days[days.length - 1].getTime(), day.getTime())), new Date(today.getTime() + 864e5), [user.staffId]),
  ]);
  const staffId = user.staffId;
  const ctx = (d: Date) => ({ deadline: dept.reportDeadline, dayOff: off.has(staffId, d) });

  const status = reportStatus(day, report?.submittedAt ?? null, ctx(day));
  const dayOff = off.get(staffId, day);
  const supervisorCount = report?.correctedCount ?? null;

  return (
    <>
      <PageHead title="Daily report" sub={`Your visits for the day · counts for your Daily KPI · send it by ${dept.reportDeadline}`} />

      <div className="row" style={{ alignItems: "flex-start" }}>
        <div style={{ flex: "3 1 560px", minWidth: 0 }}>
          <ReportForm
            key={isoDay(day)}
            date={isoDay(day)}
            dateLabel={longDate(day)}
            isToday={day.getTime() === today.getTime()}
            status={status}
            sentAt={report?.submittedAt ? `${shortDate(report.submittedAt)} ${report.submittedAt.toTimeString().slice(0, 5)}` : null}
            initialNote={report?.note ?? ""}
            initialItems={report?.items.map((i) => ({ customer: i.customer, area: i.area, jobTypeId: i.jobTypeId, done: i.done, note: i.note })) ?? []}
            jobTypes={dept.jobTypes}
            supervisorCount={supervisorCount}
            deadline={dept.reportDeadline}
            dayOff={dayOff ? (dayOff.holiday ? `Holiday${dayOff.reason ? ` · ${dayOff.reason}` : ""}` : dayOff.reason || "Leave") : null}
            kpi={dept.kpi}
          />
        </div>

        <section className="card" style={{ flex: "1 1 260px", minWidth: 0 }}>
          <div className="card-head">
            <h2>Last 14 days</h2>
          </div>
          <div style={{ padding: "0 12px 12px", display: "flex", flexDirection: "column", gap: 2 }}>
            {days.map((d) => {
              const r = recent.find((x) => x.date.getTime() === d.getTime());
              const st = reportStatus(d, r?.submittedAt ?? null, ctx(d));
              const [label, tone] = STATUS_TEXT[st];
              const on = d.getTime() === day.getTime();
              return (
                <Link key={d.toISOString()} href={`/report?date=${isoDay(d)}`} className={on ? "pk on" : "pk"}>
                  <span style={{ flex: 1 }}>
                    {d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })} {shortDate(d)}
                  </span>
                  {r?.submittedAt && <span className="lbl small">{r.items.filter((i) => i.done).length} done</span>}
                  <span className={`tag ${tone === "x" ? "" : tone}`} style={tone === "x" ? { color: "var(--muted)" } : undefined}>
                    {label}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
