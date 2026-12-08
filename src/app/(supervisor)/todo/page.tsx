import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { can, homeOf, requirePage, staffScope } from "@/lib/auth";
import { dayUTC, monthLabel, shortDate } from "@/lib/dates";
import { visibleDepartments } from "@/lib/departments";
import { getDaysOff } from "@/lib/daysOff";
import { reportStatus } from "@/lib/dailyReport";
import { PageHead, PersonLink } from "@/components/ui";

export const dynamic = "force-dynamic";

/** One inbox for what is waiting for the supervisor, instead of looking on each page. Reads existing data only. */
export default async function TodoPage() {
  const user = await requirePage();
  if (!can(user, "staff.view") && !can(user, "quiz.view") && !can(user, "dailyReport.view")) redirect(homeOf(user));
  const scope = staffScope(user);
  const today = dayUTC();
  const depts = await visibleDepartments(user);
  const deadlineOf = new Map(depts.map((d) => [d.id, d.reportDeadline]));
  // Only departments where staff send reports can have a "missing" report
  const reporting = new Set(depts.filter((d) => d.staffReport).map((d) => d.id));

  const [reviews, overdue, staff, todays] = await Promise.all([
    can(user, "staff.view")
      ? prisma.monthlyEvaluation.findMany({ where: { status: "REVIEW_REQUESTED", staff: scope }, include: { staff: true }, orderBy: { reviewAt: "asc" } })
      : Promise.resolve([]),
    can(user, "quiz.view")
      ? prisma.quizAssignment.findMany({ where: { answeredAt: null, dueDate: { lt: today }, staff: { active: true, ...scope } }, include: { staff: true, topic: true }, orderBy: { dueDate: "asc" } })
      : Promise.resolve([]),
    prisma.staff.findMany({ where: { active: true, ...scope }, orderBy: { name: "asc" } }),
    prisma.dailyReport.findMany({ where: { date: today, staff: { active: true, ...scope } } }),
  ]);
  const off = await getDaysOff(today, new Date(today.getTime() + 864e5), staff.map((s) => s.id));
  const sentBy = new Map(todays.map((r) => [r.staffId, r.submittedAt]));
  const missing = can(user, "dailyReport.view")
    ? staff.filter((s) => reporting.has(s.departmentId) && reportStatus(today, sentBy.get(s.id) ?? null, { deadline: deadlineOf.get(s.departmentId) ?? "21:00", dayOff: off.has(s.id, today) }) === "missing")
    : [];

  // Sample until written answers are saved (UI preview)
  const toMark = can(user, "quiz.view") ? 3 : 0;
  const total = reviews.length + overdue.length + missing.length + toMark;

  return (
    <>
      <PageHead title="To do" sub={total ? `${total} things are waiting for you` : "Nothing is waiting for you"} />

      <div className="row" style={{ alignItems: "flex-start" }}>
        {toMark > 0 && (
          <section className="card pad col" style={{ flex: "1 1 360px", minWidth: 0 }}>
            <div className="actions" style={{ justifyContent: "space-between" }}>
              <h2>Written answers to mark</h2>
              <span className="pill wait">{toMark}</span>
            </div>
            <div className="lbl">Customer greeting · Staff D, Staff J, Staff H</div>
            <div className="preview-note">Sample (UI preview) until written answers are saved.</div>
            <Link href="/questions/mark" className="btnp" style={{ alignSelf: "flex-start" }}>
              Mark answers
            </Link>
          </section>
        )}

        {can(user, "staff.view") && (
          <section className="card pad col" style={{ flex: "1 1 360px", minWidth: 0 }}>
            <div className="actions" style={{ justifyContent: "space-between" }}>
              <h2>Review requests</h2>
              <span className={`pill ${reviews.length ? "warn" : "ok"}`}>{reviews.length}</span>
            </div>
            {reviews.length === 0 && <div className="lbl">No one has asked for a review.</div>}
            {reviews.map((e) => (
              <div key={e.id} className="box" style={{ flexWrap: "wrap" }}>
                <PersonLink id={e.staffId} name={e.staff.name} sub={monthLabel(e.month)} />
                <span className="lbl" style={{ flex: "1 1 200px" }}>
                  “{e.reviewComment ?? ""}”
                </span>
                <Link href={`/staff/${e.staffId}`} className="btn" style={{ height: 36 }}>
                  Reply
                </Link>
              </div>
            ))}
          </section>
        )}

        {can(user, "dailyReport.view") && reporting.size > 0 && (
          <section className="card pad col" style={{ flex: "1 1 360px", minWidth: 0 }}>
            <div className="actions" style={{ justifyContent: "space-between" }}>
              <h2>Daily reports missing today</h2>
              <span className={`pill ${missing.length ? "bad" : "ok"}`}>{missing.length}</span>
            </div>
            {missing.length === 0 ? (
              <div className="lbl">Everyone has sent, is off, or still has time.</div>
            ) : (
              <div className="lbl">{missing.map((s) => s.name).join(", ")}</div>
            )}
            <Link href="/visits" className="btn" style={{ alignSelf: "flex-start" }}>
              Open daily reports
            </Link>
          </section>
        )}

        {can(user, "quiz.view") && (
          <section className="card pad col" style={{ flex: "1 1 360px", minWidth: 0 }}>
            <div className="actions" style={{ justifyContent: "space-between" }}>
              <h2>Quizzes past due</h2>
              <span className={`pill ${overdue.length ? "warn" : "ok"}`}>{overdue.length}</span>
            </div>
            {overdue.length === 0 && <div className="lbl">No quiz is past its due date.</div>}
            {overdue.map((q) => (
              <div key={q.id} className="box" style={{ flexWrap: "wrap" }}>
                <PersonLink id={q.staffId} name={q.staff.name} sub={`${q.topic.name} · due ${shortDate(q.dueDate)}`} />
                <Link href={`/questions?topic=${q.topicId}&tab=results`} className="btn" style={{ height: 36, marginLeft: "auto" }}>
                  Open topic
                </Link>
              </div>
            ))}
          </section>
        )}
      </div>
    </>
  );
}
