import Link from "next/link";
import { prisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { dayUTC, isoDay, longDate, shortDate } from "@/lib/dates";
import { can, staffScope } from "@/lib/auth";
import { getDept } from "@/lib/departments";
import { createTraining } from "@/lib/actions";
import { Icon } from "@/components/Icon";
import { FaceToFace } from "./FaceToFace";
import { AttendanceBox } from "./AttendanceBox";

type Result = { done: boolean; passed: boolean };

/**
 * Training sessions: run the training, tick who came, then ask each person face to face.
 * Shown as the "Sessions" tab of a topic (topicId set), or for all topics.
 * `base` is the page link the view's own links add their query to, e.g. "/questions?topic=x&tab=sessions&".
 */
export async function TrainingView({ user, sp, topicId, base }: { user: CurrentUser; sp: { id?: string; new?: string }; topicId?: string; base: string }) {
  const canEdit = can(user, "training.edit");
  const scope = user.active.departmentId;
  // A department role sees trainings on its own and shared topics, and only its own people in them
  const topicWhere = topicId ? { id: topicId } : scope ? { OR: [{ departmentId: null }, { departmentId: scope }] } : {};
  const inScopeStaff = scope ? { staff: { departmentId: scope } } : {};
  const [trainings, topics, staff] = await Promise.all([
    prisma.training.findMany({
      where: { topic: topicWhere },
      orderBy: { date: "desc" },
      include: {
        topic: { include: { questions: { orderBy: { createdAt: "asc" } } } },
        attendances: { where: inScopeStaff, include: { staff: true } },
        answers: { where: inScopeStaff },
      },
    }),
    prisma.topic.findMany({ where: topicWhere, orderBy: { name: "asc" }, include: { _count: { select: { questions: true } } } }),
    prisma.staff.findMany({ where: { active: true, ...staffScope(user) }, orderBy: { name: "asc" } }),
  ]);

  const current = trainings.find((t) => t.id === sp.id) ?? trainings[0];
  const PASS_PCT = (await getDept(current?.topic.departmentId ?? scope ?? staff[0]?.departmentId))?.quiz.passPct ?? 60;
  const showNew = canEdit && (sp.new === "1" || trainings.length === 0);

  const resultOf = (t: (typeof trainings)[number], staffId: string): Result => {
    const qn = t.topic.questions.length;
    const mine = t.answers.filter((a) => a.staffId === staffId);
    const right = mine.filter((a) => a.correct).length;
    return { done: qn > 0 && mine.length >= qn, passed: qn > 0 && (right / qn) * 100 >= PASS_PCT };
  };

  return (
    <>
      <div className="actions" style={{ justifyContent: "space-between" }}>
        <span className="lbl">Run the training, tick who came, then do the face-to-face check for each person.</span>
        {canEdit && !showNew && (
          <Link className="btnp" href={`${base}new=1`}>
            <Icon name="plus" size={16} />
            New training session
          </Link>
        )}
      </div>

      {showNew && (
        <form action={createTraining} className="card pad col">
          <h2>New training</h2>
          {topics.length === 0 ? (
            <div className="lbl">
              Add a topic and its questions in <Link href="/questions">Topics</Link> first.
            </div>
          ) : (
            <>
              <div className="row">
                <label className="field grow1">
                  Topic
                  <select name="topicId" className="in" required>
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t._count.questions} questions)
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field grow1">
                  Date
                  <input type="date" name="date" className="in" defaultValue={isoDay(dayUTC())} required />
                </label>
                <label className="field grow1">
                  Trainer
                  <input name="trainer" className="in" placeholder="Trainer name" />
                </label>
              </div>
              <div className="field">
                Who joins
                <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                  {staff.map((s) => (
                    <label key={s.id} className="check">
                      <input type="checkbox" name="staff" value={s.id} defaultChecked /> {s.name}
                    </label>
                  ))}
                </div>
              </div>
              <div className="actions">
                <button className="btnp" type="submit">Create training</button>
                {trainings.length > 0 && (
                  <Link className="btn" href={base.replace(/[?&]$/, "")}>
                    Cancel
                  </Link>
                )}
              </div>
            </>
          )}
        </form>
      )}

      {current && (
        <>
          <div className="card pad" style={{ display: "flex", flexWrap: "wrap", gap: 18, alignItems: "center" }}>
            <div style={{ flex: "1 1 260px" }}>
              <div className="cap">Current training</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: "var(--navy)", marginTop: 4 }}>{current.topic.name}</div>
              <div className="lbl" style={{ marginTop: 4 }}>
                {longDate(current.date)} · Trainer: {current.trainer} · {current.topic.questions.length} questions
              </div>
            </div>
            {canEdit && (
              <AttendanceBox
                trainingId={current.id}
                people={current.attendances.map((a) => ({ id: a.staffId, name: a.staff.name, attended: a.attended })).sort((a, b) => a.name.localeCompare(b.name))}
              />
            )}
          </div>

          {canEdit && (
          <FaceToFace
            key={current.id}
            trainingId={current.id}
            passPct={PASS_PCT}
            questions={current.topic.questions.map((q) => ({ id: q.id, text: q.text }))}
            people={current.attendances
              .filter((a) => a.attended)
              .sort((a, b) => a.staff.name.localeCompare(b.staff.name))
              .map((a) => ({
                id: a.staffId,
                name: a.staff.name,
                marks: Object.fromEntries(current.answers.filter((x) => x.staffId === a.staffId).map((x) => [x.questionId, x.correct])),
              }))}
          />
          )}
        </>
      )}

      <section className="card">
        <div className="card-head">
          <h2>{topicId ? "Sessions for this topic" : "All trainings"}</h2>
        </div>
        <div className="scroll-x">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Topic</th>
                <th>Attended</th>
                <th>Passed</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {trainings.map((t) => {
                const came = t.attendances.filter((a) => a.attended);
                const res = came.map((a) => ({ name: a.staff.name, ...resultOf(t, a.staffId) }));
                const done = res.filter((r) => r.done);
                const passed = done.filter((r) => r.passed).length;
                const failed = done.filter((r) => !r.passed).map((r) => r.name);
                const allDone = res.length > 0 && done.length === res.length;
                return (
                  <tr key={t.id} style={t.id === current?.id ? { background: "#F5FAFE" } : undefined}>
                    <td>
                      <Link href={`${base}id=${t.id}`}>{shortDate(t.date)}</Link>
                    </td>
                    <td>{t.topic.name}</td>
                    <td>
                      {came.length} of {t.attendances.length}
                    </td>
                    <td>
                      {passed} of {came.length}
                      {!allDone && " so far"}
                    </td>
                    <td>
                      {!allDone ? (
                        <span className="pill wait">In progress</span>
                      ) : failed.length ? (
                        <span className="pill warn">Ask again: {failed.join(", ")}</span>
                      ) : (
                        <span className="pill ok">Done</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {trainings.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty-state">
                    No training sessions yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
