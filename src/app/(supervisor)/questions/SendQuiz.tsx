"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { sendQuiz } from "@/lib/actions";

export type Pick = {
  id: string;
  name: string;
  group: string; // department name
  /** open = has this quiz and hasn't answered (can't be sent again); done = answered before (retake allowed) */
  state: "none" | "open" | "done";
  note: string;
};

export function SendQuiz({ topicId, topicName, questionCount, people, defaultDue, minDue }: {
  topicId: string;
  topicName: string;
  questionCount: number;
  people: Pick[];
  defaultDue: string;
  minDue: string;
}) {
  const [state, action, pending] = useActionState(sendQuiz, undefined);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const teams = useMemo(() => [...new Set(people.map((p) => p.group))].sort(), [people]);

  // After a successful send, clear the ticks
  useEffect(() => {
    if (state?.ok) setPicked(new Set());
  }, [state]);

  const can = (p: Pick) => p.state !== "open";
  const term = q.trim().toLowerCase();
  const shown = people.filter((p) => !term || p.name.toLowerCase().includes(term) || p.group.toLowerCase().includes(term));
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const addAll = (list: Pick[]) => setPicked((s) => new Set([...s, ...list.filter(can).map((p) => p.id)]));
  const count = picked.size;

  return (
    <form action={action} className="card pad col" style={{ flex: "1 1 360px", minWidth: 0, gap: 12 }}>
      <h2>Send to staff · {topicName}</h2>
      <div style={{ fontSize: 14, color: "#475569", lineHeight: 1.5 }}>Tick who should answer. They see the quiz when they sign in, and results come back here.</div>
      <div className="lbl small">Sends the questions marked <b>Quiz</b> or <b>Both</b>. Face-to-face-only questions are asked in Training sessions.</div>
      <input type="hidden" name="topicId" value={topicId} />
      {[...picked].map((id) => (
        <input key={id} type="hidden" name="staffIds" value={id} />
      ))}

      <label className="field">
        Find staff
        <input
          className="in"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name or department…"
          aria-label="Search staff by name or department"
        />
      </label>

      <div className="actions" style={{ gap: 6 }}>
        <button type="button" className="btn" style={{ height: 32, padding: "0 10px" }} onClick={() => addAll(people)}>
          All
        </button>
        {teams.map((t) => (
          <button key={t} type="button" className="btn" style={{ height: 32, padding: "0 10px" }} onClick={() => addAll(people.filter((p) => p.group === t))}>
            {t}
          </button>
        ))}
        {term && (
          <button type="button" className="btn" style={{ height: 32, padding: "0 10px" }} onClick={() => addAll(shown)}>
            All shown ({shown.filter(can).length})
          </button>
        )}
        <button type="button" className="btn" style={{ height: 32, padding: "0 10px" }} onClick={() => setPicked(new Set())} disabled={!count}>
          Clear
        </button>
      </div>

      <div style={{ maxHeight: 260, overflowY: "auto", border: "1px solid #E6EDF4", borderRadius: 12 }} role="group" aria-label="Staff to send the quiz to">
        {shown.length === 0 && <div className="lbl" style={{ padding: 12 }}>No staff match “{q}”.</div>}
        {shown.map((p) => (
          <label
            key={p.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "9px 12px",
              borderBottom: "1px solid #F0F4F8",
              cursor: can(p) ? "pointer" : "not-allowed",
              background: picked.has(p.id) ? "var(--blue-50)" : undefined,
              opacity: can(p) ? 1 : 0.6,
            }}
          >
            <input type="checkbox" checked={picked.has(p.id)} disabled={!can(p)} onChange={() => toggle(p.id)} />
            <span style={{ flex: 1, fontWeight: 600, fontSize: 14 }}>
              {p.name} <span className="lbl small">· {p.group}</span>
            </span>
            {p.note && <span className={`tag ${p.state === "open" ? "y" : "g"}`}>{p.note}</span>}
          </label>
        ))}
      </div>

      <label className="field">
        Answer by
        <input type="date" name="due" className="in" defaultValue={defaultDue} min={minDue} required />
      </label>

      {state?.error && <div className="err">{state.error}</div>}
      {state?.ok && <div className="flash ok">{state.ok}</div>}

      <button className="btnp" type="submit" disabled={pending || count === 0 || questionCount === 0}>
        {pending ? "Sending…" : count === 0 ? "Tick who to send to" : `Send ${questionCount} questions to ${count} ${count === 1 ? "person" : "people"}`}
      </button>
    </form>
  );
}
