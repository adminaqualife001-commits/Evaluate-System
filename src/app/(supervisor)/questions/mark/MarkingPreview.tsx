"use client";

import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/ui";

type Mark = 1 | 0.5 | 0;

// UI preview only: sample answers, nothing is saved yet.
const ANSWERS = [
  { name: "Staff D", when: "03 Dec, 18:20", text: "Knock and wait. When the customer opens I say hello, I come to change the filter. Then I go in.", ph: "e.g. Good start. Remember to say your name and ask before coming in." },
  {
    name: "Staff J",
    when: "03 Dec, 17:05",
    text: 'Smile and say good morning.\nSay my name and that I am from TC.\nTell them I came for the filter service.\nAsk "May I come in?" and take off my shoes.',
    ph: "e.g. Very good, all steps.",
  },
  { name: "Staff H", when: "02 Dec, 20:40", text: "Say hi and start work.", ph: "e.g. Please watch the greeting video in Document & Video." },
];

const MARKED: [string, Mark, string][] = [
  ["Staff A", 1, "All 5 steps, well done."],
  ["Staff B", 1, ""],
  ["Staff C", 0.5, "Forgot to ask before coming in."],
  ["Staff E", 1, ""],
  ["Staff F", 0.5, "Say your name and company."],
  ["Staff G", 1, ""],
  ["Staff I", 0.5, "No smile / greeting first."],
];

const LABEL: Record<Mark, [string, string]> = { 1: ["Full · 1", "tag g"], 0.5: ["Half · 0.5", "tag y"], 0: ["None · 0", "tag r"] };

export function MarkingPreview() {
  const [tab, setTab] = useState<"to" | "done">("to");
  const [marks, setMarks] = useState<Record<number, Mark>>({});
  const [feedback, setFeedback] = useState<Record<number, string>>({});
  const [saved, setSaved] = useState<Record<number, boolean>>({});

  const todo = ANSWERS.map((a, i) => ({ a, i })).filter((x) => !saved[x.i]);
  const done: [string, Mark, string][] = [
    ...ANSWERS.map((a, i) => ({ a, i }))
      .filter((x) => saved[x.i])
      .map(({ a, i }) => [a.name, marks[i], feedback[i] ?? ""] as [string, Mark, string]),
    ...MARKED,
  ];

  return (
    <>
      <div className="actions" style={{ justifyContent: "space-between" }}>
        <label className="field" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          Topic
          <select className="in">
            <option>Customer greeting</option>
            <option>All topics</option>
          </select>
        </label>
        <div role="group" aria-label="Show" style={{ display: "flex", gap: 6 }}>
          <button type="button" className={tab === "to" ? "seg on" : "seg"} onClick={() => setTab("to")}>
            To mark · {todo.length}
          </button>
          <button type="button" className={tab === "done" ? "seg on" : "seg"} onClick={() => setTab("done")}>
            Marked · {done.length}
          </button>
        </div>
      </div>

      <div className="row" style={{ alignItems: "flex-start" }}>
        <div style={{ flex: "3 1 600px", minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
          {tab === "to" &&
            todo.map(({ a, i }) => {
              const m = marks[i];
              return (
                <section key={a.name} className="card pad col">
                  <div className="actions" style={{ gap: 12 }}>
                    <Avatar name={a.name} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700 }}>{a.name}</div>
                      <div className="lbl small">Sent {a.when}</div>
                    </div>
                    {m === undefined ? <span className="pill wait">Waiting</span> : <span className="pill warn">Not saved</span>}
                  </div>
                  <div className="soft" style={{ fontSize: 15, lineHeight: 1.6, whiteSpace: "pre-line" }}>
                    {a.text}
                  </div>
                  <div className="actions" style={{ alignItems: "flex-end", gap: 10 }}>
                    <div role="group" aria-label={`Mark for ${a.name}`} style={{ display: "flex", gap: 6 }}>
                      <button type="button" className={m === 1 ? "mk full" : "mk"} onClick={() => setMarks({ ...marks, [i]: 1 })}>
                        Full · 1
                      </button>
                      <button type="button" className={m === 0.5 ? "mk half" : "mk"} onClick={() => setMarks({ ...marks, [i]: 0.5 })}>
                        Half · 0.5
                      </button>
                      <button type="button" className={m === 0 ? "mk none" : "mk"} onClick={() => setMarks({ ...marks, [i]: 0 })}>
                        None · 0
                      </button>
                    </div>
                    <label className="field" style={{ flex: "1 1 260px" }}>
                      Feedback to staff (optional)
                      <input className="in" placeholder={a.ph} value={feedback[i] ?? ""} onChange={(e) => setFeedback({ ...feedback, [i]: e.target.value })} />
                    </label>
                    <button type="button" className="btnp" disabled={m === undefined} onClick={() => setSaved({ ...saved, [i]: true })}>
                      Save mark
                    </button>
                  </div>
                </section>
              );
            })}
          {tab === "to" && todo.length === 0 && (
            <section className="card empty-state">
              <h2>All answers are marked</h2>
              <div style={{ marginTop: 6 }}>Staff can now see their mark and your feedback on their quiz.</div>
            </section>
          )}
          {tab === "done" && (
            <section className="card">
              <div className="scroll-x">
                <table>
                  <thead>
                    <tr>
                      <th>Staff</th>
                      <th>Mark</th>
                      <th>Feedback</th>
                      <th>Marked by</th>
                    </tr>
                  </thead>
                  <tbody>
                    {done.map(([name, mark, fb]) => (
                      <tr key={name}>
                        <td style={{ fontWeight: 700 }}>{name}</td>
                        <td>
                          <span className={LABEL[mark][1]}>{LABEL[mark][0]}</span>
                        </td>
                        <td style={{ whiteSpace: "normal", color: "#475569" }}>{fb || "—"}</td>
                        <td className="lbl">Supervisor</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        <aside style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="card pad col" style={{ gap: 10 }}>
            <div className="cap">Question · Customer greeting</div>
            <h2 style={{ fontSize: 17, lineHeight: 1.4 }}>Write step by step how you greet a customer when you arrive at their house.</h2>
            <div className="cap" style={{ marginTop: 6 }}>
              Model answer · only supervisors see this
            </div>
            <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.7 }}>
              <li>Smile and make eye contact</li>
              <li>Say “Good morning / Good afternoon”</li>
              <li>Say your name and that you are from TC</li>
              <li>Say why you came (filter service)</li>
              <li>Ask permission before coming in</li>
            </ol>
          </section>
          <section className="card pad col" style={{ gap: 8 }}>
            <h2>How marks count</h2>
            <div style={{ fontSize: 14, color: "#475569", lineHeight: 1.6 }}>
              <b>Full</b> = 1 mark, <b>Half</b> = 0.5, <b>None</b> = 0. Training % = marks ÷ questions answered. An answer that isn&apos;t marked yet isn&apos;t counted.
            </div>
            <Link href="/reference" style={{ fontSize: 14, fontWeight: 600 }}>
              Greeting guide &amp; video in Document &amp; Video →
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}
