"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { visitTone, type KpiConfig } from "@/lib/scoring";
import { DAY_OFF_REASONS, STATUS_TEXT, type ReportStatus } from "@/lib/dailyReport";
import { saveCounts, setDayOff } from "@/lib/actions";

const TAG = { g: "On target", y: "Fine", r: "Low day" } as const;
const PILL = { g: "ok", y: "warn", r: "bad", x: "wait" } as const;

export type Row = {
  id: string;
  name: string;
  sub: string;
  count: number | null;
  correctedBy: string | null; // set when a supervisor corrected the count
  status: ReportStatus;
  sentAt: string | null;
  note: string;
  items: { customer: string; area: string; job: string; done: boolean; note: string }[];
  off: { reason: string; holiday: boolean } | null;
};

export function VisitEntry({
  date,
  label,
  rows,
  rules,
  deadline,
  holiday,
  canEdit,
  canHoliday,
}: {
  date: string;
  label: string;
  rows: Row[];
  rules: KpiConfig;
  deadline: string;
  holiday: string | null;
  canEdit: boolean; // correct counts, mark days off
  canHoliday: boolean; // holiday for everyone (all-departments roles only)
}) {
  const { target: VISIT_TARGET, lowDayBelow: LOW_DAY_BELOW } = rules;
  const [why, setWhy] = useState("");
  const [v, setV] = useState<Record<string, number | null>>(() => Object.fromEntries(rows.map((r) => [r.id, r.count])));
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [offPending, startOff] = useTransition();
  const router = useRouter(); // reload the page's data (month grid, KPI) after a save
  const [askOff, setAskOff] = useState<string | null>(null); // staff id, or "*" for a holiday
  const [reason, setReason] = useState<string>("Leave");
  const markOff = (staffId: string | null, off: boolean, reasonText?: string) =>
    startOff(async () => {
      const r = await setDayOff({ date, staffId, off, reason: reasonText });
      if (r && "error" in r && r.error) setMsg(r.error);
      setAskOff(null);
      router.refresh();
    });

  const step = (id: string, d: number) => {
    setMsg(null);
    setV((all) => ({ ...all, [id]: Math.max(0, (all[id] ?? (d > 0 ? 0 : VISIT_TARGET)) + d) }));
  };
  const changed = rows.filter((r) => v[r.id] != null && v[r.id] !== r.count);
  const tally = (s: ReportStatus[]) => rows.filter((r) => s.includes(r.status)).length;

  return (
    <section className="card pad col" style={{ gap: 10, flex: "1 1 100%", minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <h2>Daily reports · {label}</h2>
        <span className="actions" style={{ gap: 6 }}>
          <span className="pill ok">Sent {tally(["sent"])}</span>
          <span className="pill warn">Late {tally(["late"])}</span>
          <span className="pill bad">Missing {tally(["missing"])}</span>
          {tally(["open"]) > 0 && <span className="pill wait">Not sent yet {tally(["open"])}</span>}
          {tally(["dayoff"]) > 0 && <span className="pill" style={{ background: "#EEF2F6", color: "#475569" }}>Day off {tally(["dayoff"])}</span>}
        </span>
      </div>
      {(holiday || canHoliday) && (
      <div className="box" style={{ flexWrap: "wrap", gap: 10, background: holiday ? "#F1F5F9" : undefined }}>
        <span style={{ flex: "1 1 260px", fontSize: 14 }}>
          {holiday ? (
            <>
              <b>{holiday}</b> · this day is off for everyone and doesn&apos;t count for the Daily KPI.
            </>
          ) : (
            <span className="lbl">Public holiday or company day off? Mark it for everyone.</span>
          )}
        </span>
        {canHoliday &&
          (holiday ? (
            <button className="btn" style={{ height: 34 }} disabled={offPending} onClick={() => markOff(null, false)}>
              Remove holiday
            </button>
          ) : (
            <button className="btn" style={{ height: 34 }} disabled={offPending} onClick={() => markOff(null, true, "Holiday")}>
              Holiday for everyone
            </button>
          ))}
      </div>
      )}
      <div className="lbl small">
        Reports are due by {deadline}; later ones are marked late but still count. Done visits count for the KPI. Target {VISIT_TARGET} · {LOW_DAY_BELOW}–{VISIT_TARGET - 1} fine · below {LOW_DAY_BELOW} low.{canEdit ? " Use − / + to correct a count." : ""}
      </div>

      {rows.map((r) => {
        const n = v[r.id];
        const tone = n == null ? null : visitTone(n, rules);
        const [stLabel, stTone] = STATUS_TEXT[r.status];
        const fixed = !!r.correctedBy || (n !== r.count && n != null);
        const isOpen = open === r.id;
        return (
          <div key={r.id} style={{ border: "1px solid #EEF2F6", borderRadius: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 160px", minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{r.name}</div>
                <div className="lbl small">
                  {r.sub}
                  {r.sentAt ? ` · sent ${r.sentAt}` : ""}
                  {r.items.length ? ` · ${r.items.length} visits listed` : ""}
                </div>
              </div>
              <span className={`pill ${PILL[stTone]}`}>
                {r.off && r.status === "dayoff" ? `Day off · ${r.off.reason}` : stLabel}
              </span>
              {!holiday &&
                canEdit &&
                (r.off ? (
                  <button className="btn" style={{ height: 32, padding: "0 10px" }} disabled={offPending} onClick={() => markOff(r.id, false)}>
                    Undo day off
                  </button>
                ) : askOff === r.id ? (
                  <span className="actions" style={{ gap: 6 }}>
                    <select className="in" style={{ height: 32 }} value={reason} onChange={(e) => setReason(e.target.value)} aria-label={`Reason for ${r.name}'s day off`}>
                      {DAY_OFF_REASONS.filter((x) => x !== "Holiday").map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                    <button className="btnp" style={{ height: 32, padding: "0 10px" }} disabled={offPending} onClick={() => markOff(r.id, true, reason)}>
                      Save
                    </button>
                    <button className="btn" style={{ height: 32, padding: "0 10px" }} onClick={() => setAskOff(null)}>
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button className="btn" style={{ height: 32, padding: "0 10px" }} onClick={() => setAskOff(r.id)}>
                    Day off…
                  </button>
                ))}
              {r.items.length > 0 && (
                <button className="btn" style={{ height: 32, padding: "0 10px" }} onClick={() => setOpen(isOpen ? null : r.id)} aria-expanded={isOpen}>
                  {isOpen ? "Hide visits" : "View visits"}
                </button>
              )}
              <span style={{ minWidth: 76, textAlign: "right" }}>
                {tone ? <span className={`tag ${tone}`}>{TAG[tone]}</span> : <span className="lbl small">No count</span>}
              </span>
              {canEdit && (
                <button className="stp" onClick={() => step(r.id, -1)} aria-label={`Fewer visits for ${r.name}`}>
                  −
                </button>
              )}
              <div style={{ width: 30, textAlign: "center", fontSize: 20, fontWeight: 800 }}>{n ?? "–"}</div>
              {canEdit && (
                <button className="stp" onClick={() => step(r.id, 1)} aria-label={`More visits for ${r.name}`}>
                  +
                </button>
              )}
              <span className="lbl small" style={{ width: 110 }} title={r.correctedBy ? `Corrected by ${r.correctedBy}` : undefined}>
                {n == null ? "" : fixed ? `Set by ${r.correctedBy ?? "supervisor"}` : "From report"}
              </span>
            </div>
            {isOpen && (
              <div style={{ borderTop: "1px solid #EEF2F6", padding: "8px 10px 10px", background: "#FAFCFE" }}>
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Customer</th>
                      <th>Area</th>
                      <th>Job</th>
                      <th>Result</th>
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.items.map((it, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td style={{ fontWeight: 600 }}>{it.customer}</td>
                        <td>{it.area || "—"}</td>
                        <td>{it.job}</td>
                        <td>{it.done ? <span className="tag g">Done</span> : <span className="tag r">Not done</span>}</td>
                        <td className="lbl" style={{ whiteSpace: "normal" }}>{it.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {r.note && <div className="lbl small" style={{ marginTop: 8 }}>Note for the day: {r.note}</div>}
              </div>
            )}
          </div>
        );
      })}

      {canEdit && (
        <div className="actions" style={{ justifyContent: "space-between" }}>
          <span className={`lbl ${msg ? "sg" : ""}`}>{msg ?? (changed.length ? `${changed.length} count(s) changed, not saved yet` : "No changes")}</span>
          <span className="actions">
            <input className="in" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Reason (optional), e.g. reported by phone" aria-label="Reason for the correction" style={{ minWidth: 240 }} />
            <button
              className="btnp"
              disabled={pending || changed.length === 0}
              onClick={() =>
                start(async () => {
                  const r = await saveCounts(date, Object.fromEntries(changed.map((c) => [c.id, v[c.id] as number])), why);
                  if ("error" in r && r.error) return setMsg(r.error);
                  setMsg(`Saved ${"changed" in r ? r.changed : 0} correction(s)`);
                  setWhy("");
                  router.refresh();
                })
              }
            >
              {pending ? "Saving…" : "Save corrections"}
            </button>
          </span>
        </div>
      )}
      {!canEdit && msg && <span className="lbl">{msg}</span>}
    </section>
  );
}
