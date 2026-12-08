"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { StaffMonth } from "@/lib/evaluation";
import type { CritInfo } from "@/lib/departments";
import { avg1, finalScore, fmtPoint, STATUS_LABEL, WEEKLY_AVG_TEXT } from "@/lib/scoring";
import { saveMonthlyCheck, saveWeekly, sendMonth } from "@/lib/actions";

export type Week = { iso: string; n: number; label: string; started: boolean; current: boolean; saturdayPassed: boolean };
/** One person's weekly check for one week: weekly-point id → 1–5, plus a note. */
export type Check = { scores: Record<string, number>; comment: string };
type Draft = { scores: Record<string, number | null>; comment: string };

export function WeeklyForm({
  month,
  monthName,
  deptName,
  criteria,
  weeks,
  initialWeek,
  team,
  checks: initialChecks,
  initialStaff,
  canEdit,
  canApprove,
}: {
  month: string;
  monthName: string;
  deptName: string;
  criteria: CritInfo[];
  weeks: Week[];
  initialWeek: string;
  team: StaffMonth[];
  checks: Record<string, Record<string, Check>>;
  initialStaff?: string;
  canEdit: boolean;
  canApprove: boolean;
}) {
  const weekly = criteria.filter((c) => c.type === "weeklyCheck");
  const monthly = criteria.filter((c) => c.type === "monthlyCheck");
  const fromSystem = criteria.filter((c) => c.type === "quiz" || c.type === "dailyKpi");

  const [week, setWeek] = useState(initialWeek);
  const [checks, setChecks] = useState(initialChecks);
  const [status, setStatus] = useState<Record<string, string>>(() => Object.fromEntries(team.map((s) => [s.id, s.status])));
  const [monthComment, setMonthComment] = useState<Record<string, string>>(() => Object.fromEntries(team.map((s) => [s.id, s.comment])));
  // Monthly-check points, entered once a month: staffId → criterionId → 1–5
  const [monthScores, setMonthScores] = useState<Record<string, Record<string, number | null>>>(() =>
    Object.fromEntries(team.map((s) => [s.id, Object.fromEntries(monthly.map((c) => [c.id, s.points[c.id]]))])),
  );
  const isDone = (staffId: string, iso: string) => !!checks[staffId]?.[iso] && weekly.every((c) => checks[staffId][iso].scores[c.id] != null);
  const firstTodo = team.find((s) => !isDone(s.id, initialWeek))?.id;
  const [cur, setCur] = useState(team.find((s) => s.id === initialStaff)?.id ?? firstTodo ?? team[0].id);
  const toDraft = (c?: Check): Draft => ({ scores: Object.fromEntries(weekly.map((x) => [x.id, c?.scores[x.id] ?? null])), comment: c?.comment ?? "" });
  const [draft, setDraft] = useState<Draft>(() => toDraft(initialChecks[cur]?.[initialWeek]));
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();

  const s = team.find((x) => x.id === cur)!;
  const w = weeks.find((x) => x.iso === week)!;
  const mine = checks[cur] ?? {};
  const signed = status[cur] === "SIGNED";
  const sent = ["SENT", "REVIEW_REQUESTED", "SIGNED", "REOPENED"].includes(status[cur]);
  const reopened = status[cur] === "REOPENED";
  const locked = signed || !canEdit;

  // The month so far for this person, from the checks on screen
  const done = weeks.filter((x) => mine[x.iso]);
  const avgOf = (critId: string) => avg1(done.map((x) => mine[x.iso].scores[critId]).filter((v): v is number => v != null));
  const pointNow = (c: CritInfo) => (c.type === "weeklyCheck" ? avgOf(c.id) : c.type === "monthlyCheck" ? (monthScores[cur]?.[c.id] ?? null) : s.points[c.id]);
  const final = finalScore(criteria.map((c) => ({ value: pointNow(c), weight: c.weight })));

  const choose = (staffId: string, weekIso: string) => {
    setCur(staffId);
    setWeek(weekIso);
    setDraft(toDraft(checks[staffId]?.[weekIso]));
    setMsg(null);
  };

  const saveWeek = () =>
    start(async () => {
      if (weekly.some((c) => draft.scores[c.id] == null)) return setMsg({ text: `Score ${weekly.map((c) => c.name).join(" and ")}.`, bad: true });
      const scores = Object.fromEntries(weekly.map((c) => [c.id, draft.scores[c.id] as number]));
      const r = await saveWeekly({ staffId: cur, weekStart: week, scores, comment: draft.comment });
      if (r?.error) return setMsg({ text: r.error, bad: true });
      setChecks((all) => ({ ...all, [cur]: { ...(all[cur] ?? {}), [week]: { scores, comment: draft.comment } } }));
      if (status[cur] === "NONE") setStatus((st) => ({ ...st, [cur]: "IN_PROGRESS" }));
      // Jump to the next person who still needs this week
      const next = team.find((p) => p.id !== cur && !isDone(p.id, week));
      setMsg({ text: `Saved ${s.name} · Week ${w.n}${next ? ` · next: ${next.name}` : " · everyone done this week"}` });
      if (next) {
        setCur(next.id);
        setDraft(toDraft(checks[next.id]?.[week]));
      }
    });

  const setMonthly = (critId: string, n: number) =>
    start(async () => {
      const r = await saveMonthlyCheck({ staffId: cur, month, criterionId: critId, score: n });
      if (r?.error) return setMsg({ text: r.error, bad: true });
      setMonthScores((all) => ({ ...all, [cur]: { ...(all[cur] ?? {}), [critId]: n } }));
    });

  const send = () =>
    start(async () => {
      const r = await sendMonth({ staffId: cur, month, comment: monthComment[cur] ?? "" });
      if (r?.error) return setMsg({ text: r.error, bad: true });
      setStatus((st) => ({ ...st, [cur]: "SENT" }));
      setMsg({ text: `${monthName} sent to ${s.name} for sign-off (${r.final ?? "—"} / 100)` });
    });

  const weekDoneCount = (iso: string) => team.filter((p) => isDone(p.id, iso)).length;

  return (
    <>
      {/* Week picker */}
      <div className="card pad" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <span className="cap" style={{ marginRight: 6 }}>Week (Mon–Sat)</span>
        {weeks.map((x) => (
          <button
            key={x.iso}
            className={x.iso === week ? "pk on" : "pk"}
            style={{ width: "auto", border: "1px solid #E6EDF4", flexDirection: "column", alignItems: "flex-start", gap: 2 }}
            disabled={!x.started}
            title={x.started ? undefined : "This week has not started yet"}
            onClick={() => choose(cur, x.iso)}
          >
            <span>
              Week {x.n}
              {x.current && <span className="tag y" style={{ marginLeft: 6 }}>This week</span>}
            </span>
            <span className="lbl small">
              {x.label} · {weekDoneCount(x.iso)}/{team.length}
            </span>
          </button>
        ))}
      </div>

      <div className="row">
        <section className="card grow1" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 4 }}>
          <h2 style={{ padding: "4px 6px 8px" }}>Week {w.n} · staff</h2>
          {team.map((p) => (
            <button key={p.id} className={p.id === cur ? "pk on" : "pk"} onClick={() => choose(p.id, week)}>
              <span style={{ flex: 1 }}>{p.name}</span>
              <span className={`tag ${isDone(p.id, week) ? "g" : "y"}`}>{isDone(p.id, week) ? "Done" : "To do"}</span>
            </button>
          ))}
        </section>

        <div className="grow3" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {weekly.length > 0 && (
            <section className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <h2 style={{ fontSize: 20 }}>
                  {s.name} · Week {w.n}
                </h2>
                <span className="lbl">
                  {w.label} · {deptName}
                  {!w.saturdayPassed && " · Saturday not reached yet"}
                </span>
              </div>
              {weekly.map((c) => scoreRow(c.name, c.hint, draft.scores[c.id] ?? null, (n) => setDraft((d) => ({ ...d, scores: { ...d.scores, [c.id]: n } })), locked))}
              <label className="field" style={{ fontSize: 14, color: "var(--ink)" }}>
                Note for this week
                <textarea className="in" rows={2} disabled={locked} value={draft.comment} onChange={(e) => setDraft((d) => ({ ...d, comment: e.target.value }))} placeholder="ID badge missing on Tuesday…" />
              </label>
              <div className="divider actions" style={{ justifyContent: "space-between" }}>
                <span className={`lbl ${msg?.bad ? "sr" : msg ? "sg" : ""}`}>{msg?.text ?? (mine[week] ? "Already saved. Change and save again to update." : "Not checked yet this week.")}</span>
                {signed ? (
                  <span className="lbl">
                    Month signed — locked. <Link href={`/staff/${cur}?month=${month}`}>Reopen to fix a mistake</Link>
                  </span>
                ) : canEdit ? (
                  <button className="btnp" disabled={pending} onClick={saveWeek}>
                    {pending ? "Saving…" : "Save week"}
                  </button>
                ) : (
                  <span className="lbl">View only</span>
                )}
              </div>
            </section>
          )}

          <section className="card">
            <div className="card-head">
              <h2>
                {monthName} · {s.name}
              </h2>
              <span className={`pill ${STATUS_LABEL[status[cur]]?.[1] ?? "wait"}`}>{STATUS_LABEL[status[cur]]?.[0]}</span>
            </div>
            {weekly.length > 0 && (
              <div className="scroll-x">
                <table>
                  <thead>
                    <tr>
                      <th>Week</th>
                      {weekly.map((c) => (
                        <th key={c.id}>{c.name}</th>
                      ))}
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weeks.map((x) => {
                      const c = mine[x.iso];
                      return (
                        <tr key={x.iso} style={x.iso === week ? { background: "#F5FAFE" } : undefined}>
                          <td>
                            <button className="pk" style={{ padding: 0, width: "auto" }} disabled={!x.started} onClick={() => choose(cur, x.iso)}>
                              Week {x.n} <span className="lbl small">{x.label}</span>
                            </button>
                          </td>
                          {weekly.map((k) => (
                            <td key={k.id}>{c?.scores[k.id] ?? <span className="sx">—</span>}</td>
                          ))}
                          <td className="lbl" style={{ whiteSpace: "normal", maxWidth: 280 }}>
                            {c?.comment || ""}
                          </td>
                        </tr>
                      );
                    })}
                    <tr style={{ fontWeight: 800 }}>
                      <td>Month average</td>
                      {weekly.map((k) => {
                        const v = avgOf(k.id);
                        return <td key={k.id}>{v == null ? "—" : fmtPoint(v)}</td>;
                      })}
                      <td className="lbl">
                        {done.length} of {weeks.length} weeks checked
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div className="lbl small" style={{ padding: "10px 18px 0" }}>
                  {WEEKLY_AVG_TEXT}
                </div>
              </div>
            )}
            <div className="pad col" style={{ gap: 14 }}>
              {monthly.map((c) => (
                <div key={c.id} className="soft">
                  {scoreRow(`${c.name} (for the month)`, c.hint, monthScores[cur]?.[c.id] ?? null, (n) => setMonthly(c.id, n), locked || pending)}
                </div>
              ))}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
                {fromSystem.map((c) => (
                  <div key={c.id} className="soft">
                    <div className="cap">{c.name} (from system)</div>
                    <div style={{ fontSize: 18, fontWeight: 800, marginTop: 4 }}>{s.points[c.id] == null ? "—" : fmtPoint(s.points[c.id] as number)} / 5</div>
                    <div className="lbl small">{s.details[c.id]}</div>
                  </div>
                ))}
                <div className="soft">
                  <div className="cap">Final score</div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: "var(--navy)" }}>
                    {final ?? "—"}
                    <span className="lbl"> / 100</span>
                  </div>
                  {final == null && <div className="lbl small">Needs all {criteria.length} points</div>}
                </div>
              </div>
              <label className="field" style={{ fontSize: 14, color: "var(--ink)" }}>
                Comment for the month
                <textarea
                  className="in"
                  rows={2}
                  disabled={signed || !canApprove}
                  value={monthComment[cur] ?? ""}
                  onChange={(e) => setMonthComment((m) => ({ ...m, [cur]: e.target.value }))}
                  placeholder="Greets customers well, explain the price more clearly…"
                />
              </label>
              <div className="actions" style={{ justifyContent: "space-between" }}>
                <span className={`lbl small ${reopened ? "sr" : ""}`}>
                  {reopened
                    ? "Reopened: fix the wrong week above, then send again. The staff member signs again."
                    : `${weekly.length && done.length < weeks.length ? `${weeks.length - done.length} week(s) not checked yet. ` : ""}Sending saves every point as shown here.`}
                </span>
                {signed ? (
                  <Link className="btn" href={`/staff/${cur}?month=${month}`}>
                    Signed by {s.name} · Reopen…
                  </Link>
                ) : canApprove ? (
                  <button className="btnp" disabled={pending || (weekly.length > 0 && done.length === 0)} onClick={send}>
                    {sent ? "Send again" : `Send ${monthName.split(" ")[0]} to ${s.name}`}
                  </button>
                ) : null}
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function scoreRow(label: string, hint: string, value: number | null, set: (n: number) => void, locked: boolean) {
  return (
    <div key={label} className="col" style={{ gap: 8 }}>
      <div>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{label}</span> {hint && <span className="lbl small">· {hint}</span>}
      </div>
      <div style={{ display: "flex", gap: 8, maxWidth: 420 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} className={value === n ? "sc on" : "sc"} disabled={locked} onClick={() => set(n)}>
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
