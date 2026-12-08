import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { can, inScope, requirePage } from "@/lib/auth";
import { getDept, visibleDepartments } from "@/lib/departments";
import { getDeptMonth } from "@/lib/evaluation";
import { longDate, monthLabel, monthRange, prevMonthKey, shortDate } from "@/lib/dates";
import { monthOptions, pickMonth } from "@/lib/months";
import { finalTone, fmtPoint } from "@/lib/scoring";
import { replyReview } from "@/lib/actions";
import { QuerySelect } from "@/components/QuerySelect";
import { ReopenForm } from "./ReopenForm";
import { ManageStaff } from "./ManageStaff";
import { StaffLogin } from "./StaffLogin";
import { Avatar, Delta, Final, Meter, PageHead, Point, StatusPill, Result } from "@/components/ui";

export const dynamic = "force-dynamic";

const toneClass = { g: "sg", y: "sy", r: "sr", x: "sx" } as const;

export default async function StaffDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ month?: string }> }) {
  const user = await requirePage("staff.view");
  const { id } = await params;
  const month = pickMonth((await searchParams).month);

  const staff = await prisma.staff.findUnique({
    where: { id },
    include: {
      user: { select: { email: true, lockedAt: true } },
      department: { select: { name: true } },
      _count: { select: { attendances: true, answers: true, quizzes: true, reports: true, evaluations: true, weeklyScores: true, daysOff: true } },
    },
  });
  if (!staff || !inScope(user, staff.departmentId)) notFound();
  const dept = await getDept(staff.departmentId);
  if (!dept) return <div className="card empty-state">{staff.name}&apos;s department ({staff.department.name}) is closed. An Admin can reopen it in Setup → Departments.</div>;
  const crit = dept.criteria;
  const canApprove = can(user, "weeklyCheck.approve");

  // This month + 5 before it
  const keys = [month];
  for (let i = 0; i < 5; i++) keys.push(prevMonthKey(keys[keys.length - 1]));
  const history = await Promise.all(keys.map(async (k) => ({ month: k, s: (await getDeptMonth(dept, k, { staffId: id }))[0] })));
  const now = history[0].s;
  const before = history[1].s;

  const hasRecords = Object.values(staff._count).some((n) => n > 0);
  const departments = (await visibleDepartments(user)).map((d) => ({ id: d.id, name: d.name }));

  const [ev, latestTraining] = await Promise.all([
    prisma.monthlyEvaluation.findUnique({ where: { staffId_month: { staffId: id, month } }, include: { logs: { orderBy: { createdAt: "asc" } } } }),
    prisma.answer.findFirst({ where: { staffId: id, createdAt: { gte: monthRange(month).start, lt: monthRange(month).end } }, orderBy: { createdAt: "desc" }, include: { training: { include: { topic: true } }, quiz: { include: { topic: true } } } }),
  ]);
  const topicName = latestTraining?.training?.topic.name ?? latestTraining?.quiz?.topic.name;

  const points = crit.map((c, i) => ({
    label: `${i + 1} · ${c.name}`,
    v: now.points[c.id],
    note: c.type === "quiz" && topicName && now.trainingTotal ? `${topicName} · ${now.details[c.id]}` : now.details[c.id],
  }));

  return (
    <>
      <PageHead title={<Link href={`/?dept=${dept.id}`} style={{ fontSize: 16, fontWeight: 600 }}>← {dept.name} team</Link>} sub="One person's scores, history and review requests">
        <QuerySelect name="month" value={month} options={monthOptions()} />
      </PageHead>

      {!staff.active && (
        <div className="flash" style={{ background: "#FEF0F0", color: "#B42318" }}>
          {staff.name} was removed from the team. Their history is kept below; they can&apos;t sign in. Use “Bring back to the team” to undo.
        </div>
      )}

      <div className="card" style={{ padding: 20, display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center" }}>
        <Avatar name={staff.name} size={64} />
        <div style={{ flex: "1 1 220px" }}>
          <div style={{ fontSize: 20, fontWeight: 800, color: "var(--navy)" }}>{staff.name}</div>
          <div className="lbl" style={{ marginTop: 4 }}>
            {dept.name}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="lbl">Final score · {monthLabel(month).split(" ")[0]}</div>
          <div style={{ fontSize: 36, fontWeight: 800 }} className={toneClass[finalTone(now.final)]}>
            {now.final ?? "—"} <Delta now={now.final} before={before.final} />
          </div>
          <Result value={now.final} big />
        </div>
      </div>

      <div className="row">
        <section className="card pad col grow2" style={{ gap: 14 }}>
          <h2>{monthLabel(month).split(" ")[0]} points</h2>
          {points.map((p) => (
            <div key={p.label} className="col" style={{ gap: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                <span style={{ fontWeight: 700 }}>{p.label}</span>
                <span style={{ fontWeight: 800 }}>{p.v == null ? "—" : fmtPoint(p.v)} / 5</span>
              </div>
              <Meter pct={((p.v ?? 0) / 5) * 100} height={8} />
              <div className="lbl small">{p.note}</div>
            </div>
          ))}
          <Link className="btn" href={`/monthly?month=${month}&staff=${id}&dept=${dept.id}`} style={{ alignSelf: "flex-start" }}>
            Open weekly check
          </Link>
        </section>

        <section className="card pad col grow1" style={{ gap: 14, flexBasis: 320 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2>Sign-off</h2>
            <StatusPill status={now.status} />
          </div>

          {!ev || ev.status === "DRAFT" ? (
            <div className="lbl">Not sent to {staff.name} yet. Do the weekly checks, then press “Send” on the Weekly check page.</div>
          ) : (
            <>
              {ev.reviewComment && (
                <div style={{ padding: 12, borderRadius: 12, background: "var(--coral-50)" }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--coral-800)", textTransform: "uppercase" }}>
                    {staff.name} requested a review{ev.reviewAt ? ` · ${shortDate(ev.reviewAt)}` : ""}
                  </div>
                  <div style={{ fontSize: 14, marginTop: 4, lineHeight: 1.5 }}>{ev.reviewComment}</div>
                </div>
              )}
              {ev.reviewReply && (
                <div style={{ padding: 12, borderRadius: 12, background: "var(--blue-50)" }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--blue-700)", textTransform: "uppercase" }}>Supervisor reply</div>
                  <div style={{ fontSize: 14, marginTop: 4, lineHeight: 1.5 }}>{ev.reviewReply}</div>
                </div>
              )}

              {ev.status === "REVIEW_REQUESTED" && canApprove && (
                <form action={replyReview} className="col">
                  <input type="hidden" name="id" value={ev.id} />
                  <label className="field" style={{ fontSize: 14, color: "var(--ink)" }}>
                    Your reply
                    <textarea name="reply" className="in" rows={3} placeholder="Explain your decision…" />
                  </label>
                  <div className="actions">
                    <Link className="btn" href={`/visits?date=${month}-01&dept=${dept.id}`}>
                      Fix daily visits
                    </Link>
                    <button className="btnp" type="submit">
                      Keep score &amp; resend
                    </button>
                  </div>
                  <div className="lbl small">Resending re-reads training and visits, so fixed visits change the KPI.</div>
                </form>
              )}

              {ev.status === "SENT" && <div className="lbl">Sent to {staff.name}. Waiting for them to sign or ask for a review.</div>}

              {ev.status === "SIGNED" && canApprove && <ReopenForm id={ev.id} name={staff.name} signedOn={longDate(ev.updatedAt)} />}

              {ev.status === "REOPENED" && (
                <div className="col" style={{ gap: 10, padding: 12, borderRadius: 12, background: "#FEF0F0" }}>
                  <div style={{ fontWeight: 700, color: "#B42318" }}>Reopened to fix a mistake</div>
                  <div style={{ fontSize: 14 }}>{[...ev.logs].reverse().find((l) => l.action === "REOPENED")?.reason}</div>
                  <Link className="btnp" href={`/monthly?month=${month}&staff=${id}`} style={{ alignSelf: "flex-start" }}>
                    Fix in Weekly check, then send again
                  </Link>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {ev && ev.logs.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>History · {monthLabel(month)}</h2>
            <span className="lbl">Every step is kept, including corrections</span>
          </div>
          <div style={{ padding: "0 18px 18px", display: "flex", flexDirection: "column", gap: 8 }}>
            {ev.logs.map((l) => {
              const [label, tone] = STEP[l.action] ?? [l.action, "y"];
              const b = l.before ? (JSON.parse(l.before) as Snap) : null;
              const a = l.after ? (JSON.parse(l.after) as Snap) : null;
              const changes = b && a ? diff(b, a) : [];
              return (
                <div key={l.id} className="box" style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
                  <span className={`tag ${tone}`} style={{ minWidth: 120, textAlign: "center" }}>{label}</span>
                  <div style={{ flex: "1 1 300px", minWidth: 0 }}>
                    <div style={{ fontSize: 14 }}>
                      <b>{l.byName}</b> <span className="lbl">({l.byRole.toLowerCase()}) · {longDate(l.createdAt)} {l.createdAt.toISOString().slice(11, 16)}</span>
                    </div>
                    {l.reason && <div style={{ fontSize: 14, marginTop: 4 }}>“{l.reason}”</div>}
                    {changes.length > 0 && <div className="lbl small" style={{ marginTop: 4 }}>Changed: {changes.join(" · ")}</div>}
                    {l.action === "REOPENED" && b && <div className="lbl small" style={{ marginTop: 4 }}>Signed score was {b.final ?? "—"} / 100</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {can(user, "staff.edit") && (
        <ManageStaff id={staff.id} name={staff.name} departmentId={staff.departmentId} departments={departments} active={staff.active} hasRecords={hasRecords} />
      )}

      {can(user, "staff.manage") && <StaffLogin staffId={staff.id} name={staff.name} email={staff.user?.email ?? null} locked={!!staff.user?.lockedAt} />}

      <section className="card">
        <div className="card-head">
          <h2>History</h2>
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
              {history.map((h, i) => (
                <tr key={h.month}>
                  <td>
                    <Link href={`/staff/${id}?month=${h.month}`}>{monthLabel(h.month)}</Link>
                  </td>
                  {crit.map((c) => (
                    <td key={c.id}>
                      <Point value={h.s.points[c.id]} />
                    </td>
                  ))}
                  <td>
                    <Final value={h.s.final} /> <Delta now={h.s.final} before={history[i + 1]?.s.final} />
                  </td>
                  <td><StatusPill status={h.s.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/** A history snapshot: points by name, plus "final". */
type Snap = Record<string, number | null>;

const STEP: Record<string, [string, string]> = {
  SENT: ["Sent", "y"],
  SENT_AGAIN: ["Sent again", "y"],
  SIGNED: ["Signed", "g"],
  REVIEW_REQUESTED: ["Review asked", "r"],
  REPLIED: ["Replied & resent", "y"],
  REOPENED: ["Reopened", "r"],
};

function diff(b: Snap, a: Snap): string[] {
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].sort((x, y) => (x === "final" ? 1 : y === "final" ? -1 : 0));
  return keys.filter((k) => b[k] !== a[k]).map((k) => `${k === "final" ? "Final" : k} ${b[k] ?? "—"} → ${a[k] ?? "—"}`);
}
