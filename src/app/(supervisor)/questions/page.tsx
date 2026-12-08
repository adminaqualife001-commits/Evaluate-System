import Link from "next/link";
import { prisma } from "@/lib/db";
import { dayUTC, isoDay, quizTiming, shortDate } from "@/lib/dates";
import { can, canIn, requirePage, staffScope } from "@/lib/auth";
import { getDept, visibleDepartments } from "@/lib/departments";
import { addTopic } from "@/lib/actions";
import { PageHead, PersonLink } from "@/components/ui";
import { AddQuestion } from "./AddQuestion";
import { DeleteQuestion } from "./DeleteQuestion";
import { SendQuiz, type Pick } from "./SendQuiz";
import { ResultsByType, TypeFilter } from "@/components/preview/QuestionTypes";
import { UsedForFilter, UsedForTag } from "@/components/preview/UsedFor";
import { ReferencePreview } from "@/components/preview/ReferencePreview";
import { TrainingView } from "../training/TrainingView";

export const dynamic = "force-dynamic";

const LETTERS = ["A", "B", "C", "D"];

const TABS = [
  ["questions", "Questions"],
  ["documents", "Document & Video"],
  ["sessions", "Training sessions"],
  ["results", "Quizzes & results"],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function QuestionsPage({ searchParams }: { searchParams: Promise<{ topic?: string; tab?: string; id?: string; new?: string }> }) {
  const user = await requirePage("quiz.view");
  const canEdit = can(user, "quiz.edit");
  const sp = await searchParams;
  const tab: Tab = TABS.some(([k]) => k === sp.tab) ? (sp.tab as Tab) : "questions";
  const scope = user.active.departmentId;
  const depts = await visibleDepartments(user);
  if (!depts.some((d) => canIn(user, d.id, "quiz.view")))
    return <div className="card empty-state">Your role can&apos;t open Topics in your department (Setup → Roles).</div>;
  // A department role sees its own topics and the shared ones
  const topics = await prisma.topic.findMany({
    where: scope ? { OR: [{ departmentId: null }, { departmentId: scope }] } : {},
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { questions: true } }, department: { select: { name: true } } },
  });
  const topic = topics.find((t) => t.id === sp.topic) ?? topics[0];
  const PASS_PCT = (await getDept(topic?.departmentId ?? scope ?? depts[0]?.id))?.quiz.passPct ?? 60;
  // Who can be sent this topic: its department's staff (or every visible department for a shared topic)
  const staffWhere = { active: true, ...staffScope(user), ...(topic?.departmentId ? { departmentId: topic.departmentId } : {}) };

  const [questions, quizzes, staff] = topic
    ? await Promise.all([
        prisma.question.findMany({ where: { topicId: topic.id }, orderBy: { createdAt: "asc" }, include: { answers: { select: { correct: true } } } }),
        prisma.quizAssignment.findMany({ where: { topicId: topic.id }, orderBy: { sentAt: "desc" }, include: { staff: true } }),
        prisma.staff.findMany({ where: staffWhere, orderBy: { name: "asc" }, select: { id: true, name: true, department: { select: { name: true } } } }),
      ])
    : [[], [], []];

  // Latest quiz per staff member for this topic
  const latest = new Map<string, (typeof quizzes)[number]>();
  for (const q of quizzes) if (!latest.has(q.staffId)) latest.set(q.staffId, q);
  const perf = [...latest.values()].sort((a, b) => {
    const pa = a.total ? (a.score ?? 0) / a.total : -1;
    const pb = b.total ? (b.score ?? 0) / b.total : -1;
    return pb - pa || a.staff.name.localeCompare(b.staff.name);
  });

  const today = dayUTC();
  const due = new Date(today.getTime() + 7 * 864e5);

  // Who can get this quiz: anyone without an open (unanswered) copy of it
  const people: Pick[] = staff.map((s) => {
    const base = { id: s.id, name: s.name, group: s.department.name };
    const q = latest.get(s.id);
    if (q && !q.answeredAt) return { ...base, state: "open", note: `Waiting · due ${shortDate(q.dueDate)}` };
    if (q?.total) return { ...base, state: "done", note: `Answered ${q.score}/${q.total} · retake` };
    return { ...base, state: "none", note: "" };
  });

  const tabHref = (t: string) => `/questions?topic=${topic?.id}&tab=${t}`;

  return (
    <>
      <PageHead title="Topics" sub="Everything for one training topic in one place: questions, documents and videos, training sessions, quizzes and results">
        <Link href="/todo" className="btn">
          To do
        </Link>
      </PageHead>

      <div className="row" style={{ alignItems: "flex-start" }}>
        <section className="card" style={{ flex: "1 1 240px", minWidth: 0, padding: 14, display: "flex", flexDirection: "column", gap: 4 }}>
          <h2 style={{ padding: "4px 6px 8px" }}>Topics</h2>
          {topics.map((t) => (
            <Link key={t.id} href={`/questions?topic=${t.id}&tab=${tab}`} className={t.id === topic?.id ? "pk on" : "pk"}>
              <span style={{ flex: 1 }}>
                {t.name}
                {!scope || !t.departmentId ? <span className="lbl small" style={{ display: "block", fontWeight: 500 }}>{t.department?.name ?? "Shared by all departments"}</span> : null}
              </span>
              <span className="lbl small">{t._count.questions} q</span>
            </Link>
          ))}
          {canEdit && (
            <form action={addTopic} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              <input name="name" className="in" placeholder="New topic" style={{ flex: "1 1 140px", minWidth: 0 }} required />
              {!scope && (
                <select name="departmentId" className="in" aria-label="Topic for which department" style={{ flex: "1 1 140px" }}>
                  <option value="">Shared by all</option>
                  {depts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}
              <button className="btn" type="submit">
                + Add
              </button>
            </form>
          )}
        </section>

        {topic ? (
          <div style={{ flex: "3 1 600px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
            <section className="card pad col" style={{ gap: 14 }}>
              <div className="actions" style={{ justifyContent: "space-between" }}>
                <div>
                  <div className="cap">Topic</div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: "var(--navy)" }}>{topic.name}</div>
                  <div className="lbl">
                    {topic.department?.name ?? "Shared by all departments"} · {questions.length} questions · pass mark {PASS_PCT}%
                  </div>
                </div>
              </div>
              <nav className="tabs" aria-label="Topic sections">
                {TABS.map(([key, label]) => (
                  <Link key={key} href={tabHref(key)} className={tab === key ? "on" : undefined} aria-current={tab === key ? "page" : undefined}>
                    {label}
                  </Link>
                ))}
              </nav>
            </section>

            {tab === "questions" && (
              <>
                {canEdit && <AddQuestion topicId={topic.id} topicName={topic.name} />}

                <section className="card">
                  <div className="card-head">
                    <h2>Questions and results · {topic.name}</h2>
                    <span className="actions" style={{ gap: 14 }}>
                      <UsedForFilter />
                      <TypeFilter />
                    </span>
                  </div>
                  <div className="preview-note" style={{ margin: "0 18px 12px" }}>UI preview: “Use for” is not saved yet, so every question shows as Both (asked face to face and sent in the quiz).</div>
                  <div style={{ padding: "0 18px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
                    {questions.length === 0 && <div className="empty-state">No questions yet. Add the first one above.</div>}
                    {questions.map((q, i) => {
                      const n = q.answers.length;
                      const rate = n ? Math.round((q.answers.filter((a) => a.correct).length / n) * 100) : 0;
                      const col = rate >= 70 ? "#16A34A" : rate >= 50 ? "#F59E0B" : "var(--coral-600)";
                      const opts = [q.optionA, q.optionB, q.optionC, q.optionD];
                      return (
                        <div key={q.id} className="box" style={{ flexWrap: "wrap" }}>
                          <div style={{ flex: "1 1 300px", minWidth: 0 }}>
                            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                              <UsedForTag />
                              <span className="tag" style={{ background: "#F1F5F9", color: "#64748B" }} title="UI preview: types are saved after the database update">
                                Type not set
                              </span>
                              <span style={{ fontSize: 15, fontWeight: 700 }}>
                                {i + 1}. {q.text}
                              </span>
                            </div>
                            <div style={{ fontSize: 13, color: "#067647", marginTop: 4 }}>
                              Answer {LETTERS[q.correctIndex]}: {opts[q.correctIndex]}
                            </div>
                          </div>
                          <div style={{ flex: "0 0 200px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700 }}>
                              <span className="lbl small">{n ? `${n} answers` : "Not answered yet"}</span>
                              <span>{rate}%</span>
                            </div>
                            <div style={{ height: 8, borderRadius: 9, background: "#EEF2F6", marginTop: 6 }}>
                              <div style={{ height: 8, borderRadius: 9, background: col, width: `${rate}%` }} />
                            </div>
                          </div>
                          {canEdit && <DeleteQuestion id={q.id} />}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {tab === "documents" && <ReferencePreview canManage={canEdit} department={user.active.departmentName} topic={topic.name} />}

            {tab === "sessions" && <TrainingView user={user} sp={sp} topicId={topic.id} base={`${tabHref("sessions")}&`} />}

            {tab === "results" && (
              <>
                <div className="actions" style={{ justifyContent: "space-between" }}>
                  <span className="lbl">Send this topic&apos;s questions to staff, then see who passed. Written answers wait in To do (Mark written answers).</span>
                  <Link href="/questions/mark" className="btn">
                    Mark written answers
                  </Link>
                </div>
                  <div className="row">
                    {canEdit && (
                      <SendQuiz
                        key={topic.id}
                        topicId={topic.id}
                        topicName={topic.name}
                        questionCount={questions.length}
                        people={people}
                        defaultDue={isoDay(due)}
                        minDue={isoDay(today)}
                      />
                    )}

                    <section className="card" style={{ flex: "2 1 560px", minWidth: 0 }}>
                      <div className="card-head">
                        <h2>Staff performance · {topic.name}</h2>
                        <span className="lbl">Pass mark {PASS_PCT}%</span>
                      </div>
                      <div className="scroll-x">
                        <table>
                          <thead>
                            <tr>
                              <th>Staff</th>
                              <th>Score</th>
                              <th>Answered</th>
                              <th>Result</th>
                            </tr>
                          </thead>
                          <tbody>
                            {perf.map((q) => {
                              const pct = q.total ? Math.round(((q.score ?? 0) / q.total) * 100) : null;
                              return (
                                <tr key={q.id}>
                                  <td>
                                    <PersonLink id={q.staffId} name={q.staff.name} />
                                  </td>
                                  <td>
                                    {pct == null ? (
                                      <span className="sx">—</span>
                                    ) : (
                                      <span className={pct >= 80 ? "sg" : pct >= PASS_PCT ? "sy" : "sr"}>
                                        {q.score} of {q.total} · {pct}%
                                      </span>
                                    )}
                                  </td>
                                  <td>
                                    {q.answeredAt ? shortDate(q.answeredAt) : `Due ${shortDate(q.dueDate)}`}{" "}
                                    {quizTiming(q.dueDate, q.answeredAt) === "late" && <span className="tag r">Late</span>}
                                    {quizTiming(q.dueDate, q.answeredAt) === "overdue" && <span className="tag r">Overdue</span>}
                                  </td>
                                  <td>
                                    {pct == null ? (
                                      <span className="pill warn">Not answered</span>
                                    ) : pct >= PASS_PCT ? (
                                      <span className="pill ok">Passed</span>
                                    ) : (
                                      <span className="pill bad">Ask again</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                            {perf.length === 0 && (
                              <tr>
                                <td colSpan={4} className="empty-state">
                                  Not sent to staff yet.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </div>
                  <div className="row">
                    <ResultsByType topicName={topic.name} />
                  </div>
              </>
            )}
          </div>
        ) : (
          <div className="card empty-state grow3">Add a training topic to start.</div>
        )}
      </div>
    </>
  );
}
