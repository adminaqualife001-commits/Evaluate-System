"use client";

import { useState, useTransition } from "react";
import { saveFaceToFace } from "@/lib/actions";

type Person = { id: string; name: string; marks: Record<string, boolean> };

export function FaceToFace({
  trainingId,
  passPct: PASS_PCT,
  questions,
  people,
}: {
  trainingId: string;
  passPct: number;
  questions: { id: string; text: string }[];
  people: Person[];
}) {
  const [marks, setMarks] = useState<Record<string, Record<string, boolean>>>(() => Object.fromEntries(people.map((p) => [p.id, p.marks])));
  const [cur, setCur] = useState(people[0]?.id ?? "");
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (people.length === 0) {
    return <div className="card empty-state">Tick who came to start the face-to-face check.</div>;
  }
  if (questions.length === 0) {
    return <div className="card empty-state">This topic has no questions yet. Add them on the Questions tab of this topic.</div>;
  }

  const total = questions.length;
  const stat = (pid: string): ["g" | "y" | "r", string] => {
    const m = marks[pid] ?? {};
    const answered = questions.filter((q) => q.id in m).length;
    const right = questions.filter((q) => m[q.id] === true).length;
    if (answered < total) return ["y", `${answered}/${total}`];
    return (right / total) * 100 >= PASS_PCT ? ["g", "Passed"] : ["r", "Ask again"];
  };

  const mine = marks[cur] ?? {};
  const right = questions.filter((q) => mine[q.id] === true).length;
  const answered = questions.filter((q) => q.id in mine).length;
  const pct = Math.round((right / total) * 100);
  const who = people.find((p) => p.id === cur)?.name;

  const set = (qid: string, v: boolean) => {
    setSaved(null);
    setMarks((all) => ({ ...all, [cur]: { ...(all[cur] ?? {}), [qid]: v } }));
  };

  return (
    <div className="row">
      <section className="card grow1" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 4 }}>
        <h2 style={{ padding: "4px 6px 8px" }}>Face-to-face check</h2>
        {people.map((p) => {
          const [tone, tag] = stat(p.id);
          return (
            <button key={p.id} className={p.id === cur ? "pk on" : "pk"} onClick={() => { setCur(p.id); setSaved(null); }}>
              <span style={{ flex: 1 }}>{p.name}</span>
              <span className={`tag ${tone}`}>{tag}</span>
            </button>
          );
        })}
      </section>

      <section className="card grow3 pad col">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h2>Face-to-face check · {who}</h2>
          <span className="lbl">Press ✓ correct or ✕ not correct</span>
        </div>
        <div className="lbl small">Asks the questions marked <b>Face to face</b> or <b>Both</b>. Quiz-only questions (and written ones) are sent in the quiz.</div>
        {questions.map((q, i) => (
          <div key={q.id} className="box">
            <div style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>
              {i + 1}. {q.text}
            </div>
            <button className={mine[q.id] === true ? "yn ok" : "yn"} onClick={() => set(q.id, true)} aria-label="Correct">✓</button>
            <button className={mine[q.id] === false ? "yn no" : "yn"} onClick={() => set(q.id, false)} aria-label="Not correct">✕</button>
          </div>
        ))}
        <div className="divider" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <span style={{ fontSize: 24, fontWeight: 800 }}>{pct}%</span>{" "}
            <span className="lbl">
              {right} of {total} correct
            </span>{" "}
            {answered < total ? (
              <span className="tag y">In progress</span>
            ) : pct >= PASS_PCT ? (
              <span className="tag g">Passed</span>
            ) : (
              <span className="tag r">Ask again later</span>
            )}
          </div>
          <div className="actions">
            {saved && <span className="lbl sg">{saved}</span>}
            <button
              className="btnp"
              disabled={pending || answered === 0}
              onClick={() =>
                start(async () => {
                  await saveFaceToFace(trainingId, cur, mine);
                  setSaved("Saved");
                })
              }
            >
              {pending ? "Saving…" : "Save answers"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
