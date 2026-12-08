"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitDailyReport } from "@/lib/actions";
import { STATUS_TEXT, type ReportItem, type ReportStatus } from "@/lib/dailyReport";
import { visitTone, type KpiConfig } from "@/lib/scoring";

const blank = (): ReportItem => ({ customer: "", area: "", jobTypeId: "", done: true, note: "" });
const TONE_TEXT = { g: "On target", y: "Fine", r: "Low day" } as const;

export function ReportForm({
  date,
  dateLabel,
  isToday,
  status,
  sentAt,
  initialNote,
  initialItems,
  supervisorCount,
  deadline,
  dayOff,
  jobTypes,
  kpi,
}: {
  date: string;
  dateLabel: string;
  isToday: boolean;
  status: ReportStatus;
  sentAt: string | null;
  initialNote: string;
  initialItems: ReportItem[];
  supervisorCount: number | null;
  deadline: string;
  dayOff: string | null; // reason, when the supervisor marked this day off
  jobTypes: { id: string; name: string }[]; // the department's job list
  kpi: KpiConfig;
}) {
  const [items, setItems] = useState<ReportItem[]>(initialItems.length ? initialItems : [blank(), blank(), blank()]);
  const [note, setNote] = useState(initialNote);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const set = (i: number, patch: Partial<ReportItem>) => {
    setMsg(null);
    setItems((all) => all.map((it, k) => (k === i ? { ...it, ...patch } : it)));
  };
  const filled = items.filter((it) => it.customer.trim());
  const done = filled.filter((it) => it.done).length;
  const tone = visitTone(done, kpi);
  const [stLabel, stTone] = STATUS_TEXT[status];
  const sent = status === "sent" || status === "late";

  const send = () =>
    start(async () => {
      const r = await submitDailyReport({ date, note, items });
      if ("error" in r && r.error) return setMsg({ text: r.error, bad: true });
      if (!("ok" in r)) return;
      setMsg({
        text:
          `${r.updated ? "Report updated" : "Report sent"} · ${r.done} visit${r.done === 1 ? "" : "s"} done` +
          (r.late ? " · marked late (sent after the day)" : "") +
          (r.supervisorCount != null ? ` · your supervisor set this day's count to ${r.supervisorCount}` : ""),
      });
      router.refresh();
    });

  return (
    <section className="card pad col" style={{ gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ fontSize: 18 }}>
            {isToday ? "Today" : dateLabel}
            {isToday && <span className="lbl"> · {dateLabel}</span>}
          </h2>
          <div className="lbl small">{sentAt
              ? `Sent ${sentAt}. You can still correct it.`
              : status === "open"
                ? `Send by ${deadline}. Sending later marks it late.`
                : status === "dayoff"
                  ? "Day off · no report needed."
                  : `Not sent by ${deadline}. Sending now marks it late.`}</div>
        </div>
        <span className={`pill ${stTone === "g" ? "ok" : stTone === "r" ? "bad" : stTone === "y" ? "warn" : "wait"}`}>{stLabel}</span>
      </div>

      {dayOff && (
        <div className="flash" style={{ background: "#F1F5F9", color: "var(--ink)" }}>
          Your supervisor marked this day as a day off ({dayOff}). It doesn&apos;t count for your Daily KPI.
        </div>
      )}

      {supervisorCount != null && (
        <div className="flash" style={{ background: "var(--blue-50)", color: "var(--blue-700)" }}>
          Your supervisor set this day&apos;s count to {supervisorCount}. Changing your report won&apos;t change it.
        </div>
      )}

      <div className="col" style={{ gap: 10 }}>
        {items.map((it, i) => (
          <div key={i} className="box" style={{ flexWrap: "wrap", alignItems: "flex-end", gap: 10 }}>
            <span style={{ fontWeight: 800, color: "var(--muted)", width: 22, alignSelf: "center" }}>{i + 1}</span>
            <label className="field" style={{ flex: "2 1 160px" }}>
              Customer
              <input className="in" value={it.customer} onChange={(e) => set(i, { customer: e.target.value })} placeholder="Name or code" />
            </label>
            <label className="field" style={{ flex: "1 1 120px" }}>
              Area
              <input className="in" value={it.area} onChange={(e) => set(i, { area: e.target.value })} placeholder="e.g. Toul Kork" />
            </label>
            <label className="field" style={{ flex: "1 1 130px" }}>
              Job
              <select className="in" value={it.jobTypeId} onChange={(e) => set(i, { jobTypeId: e.target.value })}>
                <option value="">Choose…</option>
                {jobTypes.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="field" style={{ flex: "0 0 auto" }}>
              Result
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className={it.done ? "yn ok" : "yn"} style={{ width: "auto", padding: "0 12px", fontSize: 13 }} onClick={() => set(i, { done: true })} aria-pressed={it.done}>
                  Done
                </button>
                <button type="button" className={!it.done ? "yn no" : "yn"} style={{ width: "auto", padding: "0 12px", fontSize: 13 }} onClick={() => set(i, { done: false })} aria-pressed={!it.done}>
                  Not done
                </button>
              </div>
            </div>
            <label className="field" style={{ flex: "2 1 180px" }}>
              Note
              <input className="in" value={it.note} onChange={(e) => set(i, { note: e.target.value })} placeholder={it.done ? "Optional" : "Why not done? e.g. no one home"} />
            </label>
            <button
              type="button"
              className="btn"
              style={{ height: 40, padding: "0 12px" }}
              aria-label={`Remove visit ${i + 1}`}
              onClick={() => setItems((all) => (all.length > 1 ? all.filter((_, k) => k !== i) : [blank()]))}
            >
              ✕
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-dashed" onClick={() => setItems((all) => [...all, blank()])} style={{ alignSelf: "flex-start" }}>
          + Add visit
        </button>
      </div>

      <label className="field" style={{ color: "var(--ink)", fontSize: 14 }}>
        Note for the day (optional)
        <textarea className="in" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Heavy rain in the afternoon" />
      </label>

      <div className="divider" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <span style={{ fontSize: 24, fontWeight: 800 }}>{done}</span> <span className="lbl">visits done</span>{" "}
          <span className={`tag ${tone}`}>{TONE_TEXT[tone]}</span>{" "}
          <span className="lbl small">
            · target {kpi.target}, below {kpi.lowDayBelow} is a low day
          </span>
        </div>
        <div className="actions">
          {msg && <span className={`lbl ${msg.bad ? "sr" : "sg"}`}>{msg.text}</span>}
          <button className="btnp" disabled={pending} onClick={send}>
            {pending ? "Sending…" : sent ? "Update report" : "Send report"}
          </button>
        </div>
      </div>
    </section>
  );
}
