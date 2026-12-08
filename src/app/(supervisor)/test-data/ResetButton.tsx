"use client";

import { useState, useTransition } from "react";
import { resetMockData } from "@/lib/actions";

/** Two-step reset (no browser confirm dialog): replaces ALL data with fresh mock data. */
export function ResetButton() {
  const [armed, setArmed] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (pending) return <span className="lbl">Loading mock data…</span>;
  if (!armed)
    return (
      <span className="actions">
        {msg && <span className="lbl sg">{msg}</span>}
        <button className="btnp" onClick={() => { setArmed(true); setMsg(null); }}>
          Reset mock data
        </button>
      </span>
    );
  return (
    <span className="actions">
      <span className="lbl sr">This deletes all data and loads fresh mock data.</span>
      <button
        className="btnp"
        style={{ background: "var(--coral-600)", boxShadow: "none" }}
        onClick={() =>
          start(async () => {
            const r = await resetMockData();
            setArmed(false);
            setMsg(`Done: ${r.departments} departments, ${r.staff} staff, ${r.reports} daily reports, ${r.answers} answers`);
          })
        }
      >
        Yes, reset
      </button>
      <button className="btn" onClick={() => setArmed(false)}>
        Cancel
      </button>
    </span>
  );
}
