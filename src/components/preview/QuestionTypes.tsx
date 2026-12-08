"use client";

import { useState } from "react";
import { Avatar } from "@/components/ui";

// UI preview only: question types (Technical, Theory, …) are sample data, nothing is saved yet.
export const SAMPLE_TYPES = ["Technical", "Theory"];
export const TYPE_TAG: Record<string, string> = { Technical: "tag b", Theory: "tag y" };

type Row = { name: string; dept: string; active: boolean };

/** Setup → Question types: the list Admin manages. */
export function QuestionTypesSettings({ departments }: { departments: string[] }) {
  const [rows, setRows] = useState<Row[]>([
    { name: "Technical", dept: "", active: true },
    { name: "Theory", dept: "", active: true },
  ]);
  const [name, setName] = useState("");
  const [dept, setDept] = useState("");
  const set = (i: number, r: Partial<Row>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...r } : x)));

  return (
    <section className="card" id="question-types">
      <div className="card-head">
        <h2>Question types</h2>
        <span className="lbl">What a question tests, e.g. Technical or Theory. Used for tags, filters and results by type.</span>
      </div>
      <div className="pad col" style={{ gap: 10, paddingTop: 0 }}>
        <div className="preview-note">UI preview — changes here are not saved yet.</div>
        {rows.map((r, i) => (
          <div key={i} className="box" style={{ flexWrap: "wrap", gap: 10, opacity: r.active ? 1 : 0.6 }}>
            <span className="lbl" style={{ width: 24, textAlign: "right" }}>
              {i + 1}
            </span>
            <input className="in" value={r.name} onChange={(e) => set(i, { name: e.target.value })} aria-label="Type name" style={{ flex: "1 1 180px" }} />
            <select className="in" value={r.dept} onChange={(e) => set(i, { dept: e.target.value })} aria-label="For department">
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <select className="in" value={r.active ? "1" : "0"} onChange={(e) => set(i, { active: e.target.value === "1" })} aria-label="Status">
              <option value="1">In use</option>
              <option value="0">Hidden</option>
            </select>
          </div>
        ))}
        <div className="actions" style={{ gap: 8 }}>
          <input className="in" placeholder="New type, e.g. Safety" value={name} onChange={(e) => setName(e.target.value)} style={{ minWidth: 220 }} />
          <select className="in" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="For department">
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <button
            type="button"
            className="btn"
            disabled={!name.trim()}
            onClick={() => {
              setRows([...rows, { name: name.trim(), dept, active: true }]);
              setName("");
            }}
          >
            + Add type
          </button>
        </div>
        <div className="lbl small">A hidden type stays on old questions but can&apos;t be picked for new ones. Types don&apos;t change the Training score; they only split results.</div>
      </div>
    </section>
  );
}

/** Filter chips above the question list. */
export function TypeFilter() {
  const [on, setOn] = useState("All");
  return (
    <div role="group" aria-label="Question type" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {["All", ...SAMPLE_TYPES].map((t) => (
        <button key={t} type="button" className={on === t ? "seg on" : "seg"} onClick={() => setOn(t)}>
          {t}
        </button>
      ))}
    </div>
  );
}

const BY_TYPE: [string, number | null, number | null][] = [
  ["Staff B", 100, 100],
  ["Staff A", 90, 70],
  ["Staff E", 85, 75],
  ["Staff C", 70, 50],
  ["Staff D", 80, 40],
  ["Staff J", null, null],
];

function Pct({ v }: { v: number | null }) {
  if (v == null) return <span className="sx">—</span>;
  return <span className={v >= 80 ? "sg" : v >= 60 ? "sy" : "sr"}>{v}%</span>;
}

/** Results split by question type (sample numbers). */
export function ResultsByType({ topicName }: { topicName: string }) {
  return (
    <section className="card" style={{ flex: "1 1 420px", minWidth: 0 }}>
      <div className="card-head">
        <h2>Results by type · {topicName}</h2>
        <span className="lbl">Sample numbers (preview)</span>
      </div>
      <div className="scroll-x">
        <table>
          <thead>
            <tr>
              <th>Staff</th>
              <th>
                <span className={TYPE_TAG.Technical}>Technical</span>
              </th>
              <th>
                <span className={TYPE_TAG.Theory}>Theory</span>
              </th>
              <th>Needs work on</th>
            </tr>
          </thead>
          <tbody>
            {BY_TYPE.map(([name, tech, theory]) => (
              <tr key={name}>
                <td>
                  <span className="actions" style={{ gap: 10 }}>
                    <Avatar name={name} />
                    <b>{name}</b>
                  </span>
                </td>
                <td>
                  <Pct v={tech} />
                </td>
                <td>
                  <Pct v={theory} />
                </td>
                <td>
                  {tech == null || theory == null ? (
                    <span className="pill warn">Not answered</span>
                  ) : Math.min(tech, theory) >= 80 ? (
                    <span className="lbl">—</span>
                  ) : (
                    <span className={tech < theory ? TYPE_TAG.Technical : TYPE_TAG.Theory}>{tech < theory ? "Technical" : "Theory"}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
