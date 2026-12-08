import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { monthKey, monthLabel, prevMonthKey } from "@/lib/dates";
import { PageHead } from "@/components/ui";
import { ResetButton } from "./ResetButton";
import { QuickLogin } from "@/app/login/QuickLogin";
import { mockEnabled, requirePage } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function TestDataPage() {
  if (!mockEnabled()) notFound();
  await requirePage();

  const now = monthKey();
  const last = prevMonthKey(now);
  const [staff, topics, questions, trainings, reports, answers, evals, openQuizzes, review, sent, latestTraining] = await Promise.all([
    prisma.staff.count(),
    prisma.topic.count(),
    prisma.question.count(),
    prisma.training.count(),
    prisma.dailyReport.count(),
    prisma.answer.count(),
    prisma.monthlyEvaluation.count(),
    prisma.quizAssignment.findMany({ where: { answeredAt: null }, include: { staff: true, topic: true } }),
    prisma.monthlyEvaluation.findFirst({ where: { status: "REVIEW_REQUESTED" }, include: { staff: true } }),
    prisma.monthlyEvaluation.findFirst({ where: { status: "SENT" }, orderBy: { month: "desc" }, include: { staff: true } }),
    prisma.training.findFirst({ orderBy: { date: "desc" } }),
  ]);
  const signed = await prisma.monthlyEvaluation.findFirst({ where: { status: "SIGNED", month: last }, orderBy: { staff: { name: "asc" } }, include: { staff: true } });
  const accounts = (
    await prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { email: true, name: true, staffId: true, roles: { select: { role: { select: { name: true } } } } } })
  )
    .map((u) => ({ email: u.email, label: u.staffId ? u.name : `${u.name} (${u.roles.map((r) => r.role.name).join(" + ")})`, staff: !!u.staffId }))
    .sort((a, b) => Number(a.staff) - Number(b.staff) || a.label.localeCompare(b.label));

  const counts: [string, number][] = [
    ["Staff", staff],
    ["Topics", topics],
    ["Questions", questions],
    ["Trainings", trainings],
    ["Daily reports", reports],
    ["Answers", answers],
    ["Evaluations", evals],
  ];

  const scenarios: { title: string; how: string; href: string }[] = [
    { title: "Face-to-face check", how: "Staff D came to today's training but has no marks yet. Mark ✓/✕ for 5 questions and save.", href: latestTraining ? `/questions?topic=${latestTraining.topicId}&tab=sessions&id=${latestTraining.id}` : "/questions?tab=sessions" },
    { title: "Weekly check", how: "This week: Staff A, B, G, I are done; the other 6 are 'To do'. Score Dress and Customer service and save — it jumps to the next person.", href: `/monthly?month=${now}` },
    { title: "Send a month", how: "Last month has weekly checks for everyone. Open a person, check the weekly averages, and send it.", href: `/monthly?month=${last}` },
    { title: "Daily report (staff)", how: "Switch to Staff I below, open Daily report, list today's visits (customer, area, job, Done / Not done) and send. The done visits become today's KPI count.", href: "/test-data" },
    { title: "Daily reports (supervisor)", how: "Staff I and J haven't sent today's report. Staff B sent a report at 21:40 two days ago (after the 21:00 deadline → Late), Staff E sent yesterday's the next morning (Late), Staff H has no report 3 days ago but the supervisor entered the count (with a reason). Open a report with View visits, or correct a count with − / +.", href: "/visits" },
    { title: "Days off (leave & holiday)", how: "Staff C was off sick 4–6 days ago: the grid shows 'off' and that day isn't counted for the KPI. On Daily reports, press 'Day off…' for someone (pick Leave or Sick), or 'Holiday for everyone'. Their Missing turns into Day off.", href: "/visits" },
    { title: "Departments", how: "There are two departments: Service (10 staff) and Technician (3 staff) with its own points (Training, Safety, Repair quality, Daily jobs), job types and pass mark. As Admin, use the Department picker on the Dashboard, Weekly check, Daily reports and Reports.", href: "/" },
    { title: "Roles you can create", how: "Setup → 3 Roles: the built-in Admin, Supervisor and Staff, plus a custom 'Manager (view only)' role. Tick or untick what a role can do; people with the role get it straight away. Sign in as Operations Manager below: everything is view only.", href: "/settings/roles" },
    { title: "One person, two roles", how: "Tech Lead is staff in Technician and also its Supervisor. Switch to Tech Lead below, then use 'Working as' to switch between Supervisor · Technician (sees only Technician) and Staff · Technician (own report and score).", href: "/test-data" },
    { title: "Score points per department", how: "Setup → 1 Departments: change a point's weight, add a point (e.g. a monthly check), or add a job type. The Weekly check, dashboard and reports follow without code changes.", href: "/settings" },
    { title: "Account lock", how: "Sign out and type a wrong password 5 times for staff.j@evaluate.test: the account locks. Sign in as Admin → Setup → 4 Users → Users shows 'Locked' with an Unlock button (resetting the password unlocks it too). Reset test data unlocks the admin, supervisor and manager test accounts.", href: "/settings" },
    { title: "Topics", how: "Topics → a topic → Questions: add a question to 'Safety at work', then on the Quizzes & results tab, in Send to staff, search a name (e.g. 'staff d'), tick a few people and send. Try ticking someone who still has the quiz open: they can't be picked. 'Customer greeting' shows a Late answer (Staff D) and an Overdue quiz (Staff J).", href: "/questions?tab=results" },
    ...(review
      ? [{ title: "Review request", how: `${review.staff.name} disagrees with ${monthLabel(review.month)}. Reply, or fix visits and resend.`, href: `/staff/${review.staffId}?month=${review.month}` }]
      : []),
    ...(sent ? [{ title: "Staff sign-off", how: `${sent.staff.name} has the ${monthLabel(sent.month)} score waiting. Switch to ${sent.staff.name} below to sign it or ask for a review.`, href: `/staff/${sent.staffId}?month=${sent.month}` }] : []),
    ...(signed
      ? [{ title: "Reopen a signed month", how: `${signed.staff.name}'s ${monthLabel(signed.month)} is signed. Press "Reopen to fix a mistake", give a reason, fix a week in Weekly check, send again — then see the History list and sign again as ${signed.staff.name}.`, href: `/staff/${signed.staffId}?month=${signed.month}` }]
      : []),
    { title: "Last month (design numbers)", how: "The full example from the design: team average 76, Staff C 60.", href: `/?month=${last}` },
  ];

  return (
    <>
      <PageHead title="Test data" sub="Mock data for trying the system. Not shown in production.">
        <ResetButton />
      </PageHead>

      <div className="kpis">
        {counts.map(([label, n]) => (
          <div key={label} className="card kpi">
            <div className="lbl">{label}</div>
            <div className="big">{n}</div>
          </div>
        ))}
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Things to test</h2>
          <span className="lbl">Each one is set up in the mock data</span>
        </div>
        <div style={{ padding: "0 18px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
          {scenarios.map((s, i) => (
            <Link key={s.title} href={s.href} className="box person" style={{ alignItems: "flex-start" }}>
              <span className={`av av-${i % 3}`}>{i + 1}</span>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontWeight: 700 }}>{s.title}</span>
                <span className="lbl">{s.how}</span>
              </span>
              <span className="lbl">Open →</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Switch account</h2>
          <span className="lbl">Sign in as another role or a staff member: sign scores, ask for a review, answer a quiz</span>
        </div>
        <div style={{ padding: "0 18px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
          <QuickLogin compact accounts={accounts} />
          {openQuizzes.length > 0 && (
            <div className="lbl small">Quiz not answered yet: {openQuizzes.map((q) => q.staff.name).join(", ")}</div>
          )}
          <div className="lbl small">Test passwords are in README.md (section &quot;Mock data for testing&quot;).</div>
        </div>
      </section>
    </>
  );
}
