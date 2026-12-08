"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveCountGrid } from "@/lib/actions";

type Day = { iso: string; label: string; future: boolean };
type Row = { id: string; name: string; counts: Record<string, number | null>; off: Record<string, string | null> };
type Rules = { target: number; lowDayBelow: number };

const tone = (n: number, r: Rules) => (n >= r.target ? "g" : n >= r.lowDayBelow ? "y" : "r");

/**
 * Supervisor enters each person's done visits per day (Mon–Sat) for one week.
 * Used when the department's daily count is entered by the supervisor (Setup → Departments), so staff send no report.
 */
export function WeekCounts({
  days,
  rows,
  rules,
  canEdit,
  weekLabel,
  prevHref,
  nextHref,
}: {
  days: Day[];
  rows: Row[];
  rules: Rules;
  canEdit: boolean;
  weekLabel: string;
  prevHref: string;
  nextHref: string | null;
}) {
  const start = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, Object.fromEntries(days.map((d) => [d.iso, r.counts[d.iso] == null ? "" : String(r.counts[d.iso])]))])), [rows, days]);
  const [vals, setVals] = useState<Record<string, Record<string, string>>>(start);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, run] = useTransition();
  const router = useRouter();

  const changed = rows.flatMap((r) => days.filter((d) => vals[r.id][d.iso] !== start[r.id][d.iso] && vals[r.id][d.iso] !== "").map((d) => ({ staffId: r.id, date: d.iso, n: Number(vals[r.id][d.iso]) })));
  const bad = changed.some((c) => !Number.isInteger(c.n) || c.n < 0 || c.n > 99);

  const set = (id: string, iso: string, v: string) => {
    setMsg(null);
    setVals((x) => ({ ...x, [id]: { ...x[id], [iso]: v.replace(/[^0-9]/g, "").slice(0, 2) } }));
  };

  const save = () =>
    run(async () => {
      const r = await saveCountGrid(changed);
      if (r?.error) return setMsg({ error: r.error });
      setMsg({ ok: `Saved ${r?.changed ?? changed.length} counts.` });
      router.refresh();
    });

  return (
    <section className="card pad col" style={{ flex: "1 1 100%", minWidth: 0, gap: 14 }}>
      <div className="actions" style={{ justifyContent: "space-between" }}>
        <div>
          <h2>Visit counts · {weekLabel}</h2>
          <div className="lbl small">Type how many visits each person finished each day. Staff don&apos;t send a daily report in this department.</div>
        </div>
        <div className="actions" style={{ gap: 6 }}>
          <Link className="btn" href={prevHref} style={{ height: 36 }}>
            ← Previous week
          </Link>
          {nextHref && (
            <Link className="btn" href={nextHref} style={{ height: 36 }}>
              Next week →
            </Link>
          )}
        </div>
      </div>

      <div className="scroll-x">
        <table>
          <thead>
            <tr>
              <th>Staff</th>
              {days.map((d) => (
                <th key={d.iso} style={{ textAlign: "center" }}>
                  {d.label}
                </th>
              ))}
              <th style={{ textAlign: "right" }}>Week</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const nums = days.filter((d) => !r.off[d.iso] && vals[r.id][d.iso] !== "").map((d) => Number(vals[r.id][d.iso]));
              const avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
              const low = nums.filter((n) => n < rules.lowDayBelow).length;
              return (
                <tr key={r.id}>
                  <td style={{ fontWeight: 700 }}>{r.name}</td>
                  {days.map((d) => {
                    const off = r.off[d.iso];
                    const v = vals[r.id][d.iso];
                    const t = v === "" ? "" : tone(Number(v), rules);
                    return (
                      <td key={d.iso} style={{ textAlign: "center", padding: "8px 6px" }}>
                        {off ? (
                          <span className="tag" style={{ background: "#EEF2F6", color: "#64748B" }} title={`Day off: ${off}`}>
                            off
                          </span>
                        ) : (
                          <input
                            className={`in count-in ${t}`}
                            inputMode="numeric"
                            aria-label={`${r.name}, ${d.label}`}
                            value={v}
                            disabled={!canEdit || d.future || pending}
                            placeholder={d.future ? "" : "–"}
                            onChange={(e) => set(r.id, d.iso, e.target.value)}
                          />
                        )}
                      </td>
                    );
                  })}
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {avg == null ? (
                      <span className="sx">—</span>
                    ) : (
                      <>
                        <b>{avg.toFixed(1)}</b> <span className="lbl small">/ day</span>
                        {low > 0 && <span className="tag r" style={{ marginLeft: 6 }}>{low} low</span>}
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="actions" style={{ justifyContent: "space-between" }}>
        <span className="lbl small">
          <span className="sg">■</span> {rules.target}+ on target · <span className="sy">■</span> {rules.lowDayBelow}–{rules.target - 1} fine · <span className="sr">■</span> below {rules.lowDayBelow} is a low day · empty = not entered (not counted) · Sunday is off
        </span>
        {canEdit && (
          <span className="actions" style={{ gap: 10 }}>
            {msg?.error && <span className="sr small">{msg.error}</span>}
            {msg?.ok && <span className="sg small">{msg.ok}</span>}
            {bad && <span className="sr small">Counts must be 0–99.</span>}
            <button type="button" className="btnp" disabled={pending || changed.length === 0 || bad} onClick={save}>
              {pending ? "Saving…" : changed.length ? `Save ${changed.length} ${changed.length === 1 ? "count" : "counts"}` : "Saved"}
            </button>
          </span>
        )}
      </div>
    </section>
  );
}
