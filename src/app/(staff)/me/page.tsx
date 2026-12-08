import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getDeptMonth, dayCount } from "@/lib/evaluation";
import { getDept, staffReportsFor } from "@/lib/departments";
import { dayUTC, isoDay, longDate, monthKey, monthLabel, monthRange, prevMonthKey, quizTiming, shortDate, weekLabel } from "@/lib/dates";
import { finalTone, fmtPoint, visitTone, WEEKLY_AVG_TEXT } from "@/lib/scoring";
import { reportStatus, STATUS_TEXT } from "@/lib/dailyReport";
import { requestReview, signEvaluation } from "@/lib/actions";
import { Delta, Final, Meter, PageHead, Point, StatusPill, Result } from "@/components/ui";
import { ChangePasswordForm } from "@/app/(supervisor)/settings/UserForms";

export const dynamic = "force-dynamic";

const toneClass = { g: "sg", y: "sy", r: "sr", x: "sx" } as const;
const SHOWN = ["SENT", "SIGNED", "REVIEW_REQUESTED", "REOPENED"]; // staff never see drafts

export default async function MyScore() {
  const user = await requirePage("myScore.view");
  if (!user.staffId) return <div className="card empty-state">This login is not linked to a staff member. Ask your supervisor.</div>;
  const staffId = user.staffId;
  const dept = await getDept(user.staffDepartmentId);
  if (!dept) return <div className="card empty-state">Your department is closed. Ask your supervisor.</div>;
  const { target: VISIT_TARGET, lowDayBelow: LOW_DAY_BELOW } = dept.kpi;
  const PASS_PCT = dept.quiz.passPct;
  const crit = dept.criteria;
  const kpiC = crit.find((c) => c.type === "dailyKpi");
  const quizC = crit.find((c) => c.type === "quiz");

  const now = monthKey();
  const { start, end, days } = monthRange(now);
  const [live] = await getDeptMonth(dept, now, { staffId });
  const [quizzes, reports, evals, todayReport, todayOff] = await Promise.all([
    prisma.quizAssignment.findMany({ where: { staffId }, orderBy: { sentAt: "desc" }, include: { topic: true }, take: 10 }),
    prisma.dailyReport.findMany({ where: { staffId, date: { gte: start, lt: end } }, select: { date: true, doneCount: true, correctedCount: true } }),
    prisma.monthlyEvaluation.findMany({ where: { staffId, status: { in: SHOWN } }, orderBy: { month: "desc" }, take: 6, include: { scores: true } }),
    prisma.dailyReport.findUnique({ where: { staffId_date: { staffId, date: dayUTC() } }, include: { items: { select: { done: true } } } }),
    prisma.dayOff.findFirst({ where: { date: dayUTC(), OR: [{ staffId }, { staffId: null }] } }),
  ]);
  const latest = evals[0];
  const sentToday = !!todayReport?.submittedAt;
  const todayStatus = reportStatus(dayUTC(), todayReport?.submittedAt ?? null, { deadline: dept.reportDeadline, dayOff: !!todayOff });
  const reopenLog =
    latest?.status === "REOPENED" ? await prisma.evaluationLog.findFirst({ where: { evaluationId: latest.id, action: "REOPENED" }, orderBy: { createdAt: "desc" } }) : null;
  const weeklyRows = latest
    ? await prisma.weeklyScore.findMany({ where: { staffId, month: latest.month }, orderBy: { weekStart: "asc" }, include: { criterion: { select: { name: true, position: true } } } })
    : [];
  const weeks = [...new Map(weeklyRows.map((w) => [isoDay(w.weekStart), w.weekStart])).values()];
  const prevOfLatest = latest ? evals.find((e) => e.month === prevMonthKey(latest.month)) : undefined;
  const openQuizzes = quizzes.filter((q) => !q.answeredAt);
  const byDay = new Map(reports.map((r) => [r.date.getUTCDate(), dayCount(r)]));
  const today = new Date().getDate();
  const scoreOf = (e: (typeof evals)[number], criterionId: string) => e.scores.find((x) => x.criterionId === criterionId)?.score ?? null;

  return (
    <>
      <PageHead title={`Hello, ${user.name}`} sub={`Your scores · ${monthLabel(now)}`} />

      {staffReportsFor(user, dept) && (
      <section className="card pad" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <div style={{ flex: "1 1 240px" }}>
          <h2>Today&apos;s daily report</h2>
          <div className="lbl">
            {sentToday
              ? `${todayReport!.items.filter((i) => i.done).length} visits done · you can still correct it`
              : todayStatus === "dayoff"
                ? `Day off${todayOff?.reason ? ` (${todayOff.reason})` : ""} · no report needed`
                : todayStatus === "missing"
                  ? `Not sent by ${dept.reportDeadline} · send it now, it will be marked late`
                  : `Not sent yet · send your visits by ${dept.reportDeadline}`}
          </div>
        </div>
        <span className={`tag ${STATUS_TEXT[todayStatus][1] === "x" ? "" : STATUS_TEXT[todayStatus][1]}`}>{STATUS_TEXT[todayStatus][0]}</span>
        <Link href="/report" className={sentToday ? "btn" : "btnp"}>
          {sentToday ? "Open report" : "Write today's report"}
        </Link>
      </section>
      )}

      {/* Points staff to Source · Document & Video (UI preview: no "new" count until links are saved) */}
      <section className="card pad" style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", background: "#F0F9FF", borderColor: "#BAE6FD" }}>
        <span className="ico" style={{ background: "#E0F2FE", color: "#075985" }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM10 9l5 3-5 3z" />
          </svg>
        </span>
        <div style={{ flex: "1 1 260px" }}>
          <h2>Training videos and documents</h2>
          <div className="lbl">Click the link to watch the videos and read the documents from your supervisor. Watch them before you answer a quiz.</div>
        </div>
        <Link href="/reference" className="btnp">
          Open Document &amp; Video →
        </Link>
      </section>

      {openQuizzes.length > 0 && (
        <section className="card pad" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", background: "var(--coral-50)", borderColor: "var(--coral-300)" }}>
          <div style={{ flex: "1 1 240px" }}>
            <h2>You have {openQuizzes.length === 1 ? "a quiz" : `${openQuizzes.length} quizzes`} to answer</h2>
            <div className="lbl">Answer before the due date. It counts for your Training point.</div>
          </div>
          {openQuizzes.map((q) => (
            <Link key={q.id} href={`/quiz/${q.id}`} className="btnp">
              {q.topic.name} · due {shortDate(q.dueDate)}
            </Link>
          ))}
        </section>
      )}

      {latest ? (
        <div className="row">
          <section className="card pad col grow2" style={{ gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
              <div>
                <h2>{monthLabel(latest.month)}</h2>
                <div className="lbl">Your evaluation from the supervisor</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 36, fontWeight: 800 }} className={toneClass[finalTone(latest.final)]}>
                  {latest.final ?? "—"} <Delta now={latest.final} before={prevOfLatest?.final} />
                </div>
                <div className="lbl small">out of 100</div>
                <div style={{ marginTop: 6 }}>
                  <Result value={latest.final} big />
                </div>
              </div>
            </div>
            {crit.map((c, i) => {
              const v = scoreOf(latest, c.id);
              const detail = latest.scores.find((x) => x.criterionId === c.id)?.detail;
              return (
                <div key={c.id} className="col" style={{ gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                    <span style={{ fontWeight: 700 }}>
                      {i + 1} · {c.name} <span className="lbl small">{c.weight}%</span>
                    </span>
                    <span style={{ fontWeight: 800 }}>{v == null ? "—" : fmtPoint(v)} / 5</span>
                  </div>
                  <Meter pct={((v ?? 0) / 5) * 100} height={8} />
                  {detail && <div className="lbl small">{detail}</div>}
                </div>
              );
            })}
            {weeks.length > 0 && (
              <div className="soft col" style={{ gap: 6 }}>
                <div className="cap">Weekly checks</div>
                <div className="lbl small">{WEEKLY_AVG_TEXT}</div>
                {weeks.map((w, i) => {
                  const rows = weeklyRows.filter((x) => x.weekStart.getTime() === w.getTime()).sort((a, b) => a.criterion.position - b.criterion.position);
                  const note = rows.find((x) => x.comment)?.comment;
                  return (
                    <div key={isoDay(w)} style={{ display: "flex", gap: 10, fontSize: 14, flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 700, minWidth: 64 }}>Week {i + 1}</span>
                      <span className="lbl">{weekLabel(w)}</span>
                      <span>{rows.map((x) => `${x.criterion.name} ${x.score}`).join(" · ")}</span>
                      {note && <span className="lbl">— {note}</span>}
                    </div>
                  );
                })}
              </div>
            )}
            {latest.comment && (
              <div className="soft">
                <div className="cap">Supervisor comment</div>
                <div style={{ fontSize: 14, marginTop: 4 }}>{latest.comment}</div>
              </div>
            )}
          </section>

          <section className="card pad col grow1" style={{ gap: 14, flexBasis: 300 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2>Sign-off</h2>
              <StatusPill status={latest.status} />
            </div>
            {latest.reviewComment && (
              <div style={{ padding: 12, borderRadius: 12, background: "var(--coral-50)" }}>
                <div className="cap" style={{ color: "var(--coral-800)" }}>Your review request{latest.reviewAt ? ` · ${shortDate(latest.reviewAt)}` : ""}</div>
                <div style={{ fontSize: 14, marginTop: 4 }}>{latest.reviewComment}</div>
              </div>
            )}
            {latest.reviewReply && (
              <div style={{ padding: 12, borderRadius: 12, background: "var(--blue-50)" }}>
                <div className="cap" style={{ color: "var(--blue-700)" }}>Supervisor reply</div>
                <div style={{ fontSize: 14, marginTop: 4 }}>{latest.reviewReply}</div>
              </div>
            )}
            {latest.status === "SENT" && (
              <>
                <form action={signEvaluation.bind(null, latest.id)}>
                  <button className="btnp" type="submit" style={{ width: "100%" }}>
                    Sign — I agree with my score
                  </button>
                </form>
                <form action={requestReview} className="col" style={{ gap: 8 }}>
                  <input type="hidden" name="id" value={latest.id} />
                  <label className="field">
                    Don&apos;t agree? Tell your supervisor why
                    <textarea name="comment" className="in" rows={3} placeholder="For example: two low days were when my motorbike was being repaired." required />
                  </label>
                  <button className="btn" type="submit">
                    Request review
                  </button>
                </form>
              </>
            )}
            {latest.status === "REVIEW_REQUESTED" && <div className="lbl">Your supervisor will look at it and send the score back to you.</div>}
            {latest.status === "SIGNED" && <div className="lbl">You signed this score. Last change {longDate(latest.updatedAt)}.</div>}
            {latest.status === "REOPENED" && (
              <div style={{ padding: 12, borderRadius: 12, background: "#FEF0F0" }}>
                <div className="cap" style={{ color: "#B42318" }}>
                  Reopened by {reopenLog?.byName ?? "your supervisor"}
                  {reopenLog ? ` · ${shortDate(reopenLog.createdAt)}` : ""}
                </div>
                <div style={{ fontSize: 14, marginTop: 4 }}>{reopenLog?.reason ?? "A mistake is being corrected."}</div>
                <div className="lbl small" style={{ marginTop: 6 }}>Your supervisor is correcting this month. You will be asked to sign it again.</div>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="card empty-state">No evaluation has been sent to you yet.</div>
      )}

      <div className="row">
        <section className="card pad col grow1">
          <h2>This month so far</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            {crit.map((c) => (
              <div key={c.id} className="soft">
                <div className="cap">{c.name}</div>
                <div style={{ fontSize: 18, fontWeight: 800, marginTop: 4 }}>{live?.points[c.id] == null ? "—" : fmtPoint(live.points[c.id] as number)} / 5</div>
                <div className="lbl small">
                  {c.type === "dailyKpi" && live?.visitDays ? `${live.avgVisits?.toFixed(1)} visits/day · ${live.lowDays} low days` : live?.details[c.id]}
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(26px, 1fr))", gap: 4 }}>
            {Array.from({ length: Math.min(days, Math.max(today, ...reports.map((v) => v.date.getUTCDate()))) }, (_, i) => {
              const n = byDay.get(i + 1);
              return (
                <div key={i} title={`Day ${i + 1}`} className={`cell ${n == null ? "empty" : visitTone(n, dept.kpi)}`} style={{ height: 30 }}>
                  {n ?? i + 1}
                </div>
              );
            })}
          </div>
          <div className="lbl small">
            Target {VISIT_TARGET} visits a day. Fewer than {LOW_DAY_BELOW} is a low day.
          </div>
        </section>

        <section className="card grow1">
          <div className="card-head">
            <h2>My quizzes</h2>
            <span className="lbl">Pass mark {PASS_PCT}%</span>
          </div>
          <div style={{ padding: "0 18px 18px", display: "flex", flexDirection: "column", gap: 8 }}>
            <Link href="/quiz/sample" className="box" style={{ color: "inherit", background: "#FFF4E5", borderColor: "#FED7AA" }}>
              <span style={{ flex: 1, fontWeight: 600 }}>Customer greeting · written answer</span>
              <span className="tag y">Preview →</span>
            </Link>
            {quizzes.length === 0 && <div className="lbl">No quizzes yet.</div>}
            {quizzes.map((q) => {
              const pct = q.total ? Math.round(((q.score ?? 0) / q.total) * 100) : null;
              return (
                <div key={q.id} className="box">
                  <span style={{ flex: 1, fontWeight: 600 }}>
                    {q.topic.name}
                    <span className="lbl small" style={{ display: "block", fontWeight: 500 }}>
                      {q.answeredAt ? `Answered ${shortDate(q.answeredAt)}` : `Due ${shortDate(q.dueDate)}`}
                      {quizTiming(q.dueDate, q.answeredAt) === "late" && " · late"}
                    </span>
                  </span>
                  {pct == null ? (
                    <Link href={`/quiz/${q.id}`} className={`tag ${quizTiming(q.dueDate, null) === "overdue" ? "r" : "y"}`}>
                      {quizTiming(q.dueDate, null) === "overdue" ? "Overdue · answer now →" : "Answer now →"}
                    </Link>
                  ) : (
                    <span className={`tag ${pct >= PASS_PCT ? "g" : "r"}`}>
                      {q.score}/{q.total} · {pct >= PASS_PCT ? "Passed" : "Ask again"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>My history</h2>
        </div>
        <div className="scroll-x">
          <table>
            <thead>
              <tr>
                <th>Month</th>
                {crit.map((c) => (
                  <th key={c.id}>{c.name}</th>
                ))}
                <th>Final</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {evals.map((e) => (
                <tr key={e.id}>
                  <td>{monthLabel(e.month)}</td>
                  {crit.map((c) => (
                    <td key={c.id}>
                      <Point value={scoreOf(e, c.id)} />
                    </td>
                  ))}
                  <td><Final value={e.final} /></td>
                  <td><StatusPill status={e.status} /></td>
                </tr>
              ))}
              {evals.length === 0 && (
                <tr>
                  <td colSpan={crit.length + 3} className="empty-state">
                    Nothing yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <div style={{ maxWidth: 420 }}>
        <ChangePasswordForm name={user.name} />
      </div>
    </>
  );
}
