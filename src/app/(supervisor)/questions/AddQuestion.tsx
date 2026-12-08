"use client";

import { useState, useTransition } from "react";
import { addQuestion } from "@/lib/actions";
import { SAMPLE_TYPES } from "@/components/preview/QuestionTypes";
import { USED_FOR_LABEL, type UsedFor } from "@/components/preview/UsedFor";

const LETTERS = ["A", "B", "C", "D"];

export function AddQuestion({ topicId, topicName }: { topicId: string; topicName: string }) {
  const [text, setText] = useState("");
  const [opts, setOpts] = useState(["", "", "", ""]);
  const [correct, setCorrect] = useState(0);
  const [kind, setKind] = useState<"choice" | "written">("choice");
  const [model, setModel] = useState("");
  const [qType, setQType] = useState("");
  const [usedFor, setUsedFor] = useState<UsedFor>("both");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const written = kind === "written";
  const ready = written ? false : text.trim() && opts[correct].trim();

  return (
    <section className="card pad col">
      <h2>Add a question · {topicName}</h2>
      <label className="field">
        Question
        <input className="in" value={text} onChange={(e) => { setText(e.target.value); setMsg(null); }} placeholder="Type the question…" style={{ height: 44 }} />
      </label>
      <div className="actions" style={{ gap: 10 }}>
        <span className="lbl">Use for</span>
        <div role="group" aria-label="Use for" style={{ display: "flex", gap: 6 }}>
          {(["quiz", "faceToFace", "both"] as UsedFor[]).map((u) => (
            <button
              key={u}
              type="button"
              className={(written ? "quiz" : usedFor) === u ? "seg on" : "seg"}
              disabled={written && u !== "quiz"}
              title={written && u !== "quiz" ? "Written answers are for the quiz only (face to face is spoken)" : undefined}
              onClick={() => setUsedFor(u)}
            >
              {USED_FOR_LABEL[u]}
            </button>
          ))}
        </div>
        <span className="lbl small">
          {(written ? "quiz" : usedFor) === "quiz"
            ? "Sent to staff in the quiz only."
            : usedFor === "faceToFace"
              ? "Asked in the face-to-face check only."
              : "Asked face to face and sent in the quiz."}
        </span>
      </div>
      <div className="actions" style={{ gap: 10 }}>
        <label className="field" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          Question type
          <select className="in" value={qType} onChange={(e) => setQType(e.target.value)}>
            <option value="">Choose…</option>
            {SAMPLE_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <span className="lbl">Answer</span>
        <div role="group" aria-label="Answer format" style={{ display: "flex", gap: 6 }}>
          <button type="button" className={written ? "seg" : "seg on"} onClick={() => setKind("choice")}>
            Choice (A–D)
          </button>
          <button type="button" className={written ? "seg on" : "seg"} onClick={() => setKind("written")}>
            Written answer
          </button>
        </div>
      </div>
      {written && (
        <>
          <label className="field">
            Model answer · only supervisors see it when marking (optional)
            <textarea
              className="in"
              rows={4}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={"1. Smile and eye contact\n2. Good morning\n3. Your name and TC\n4. Why you came\n5. Ask before coming in"}
            />
          </label>
          <div className="lbl small">Staff type their own answer. A supervisor marks it Full (1), Half (0.5) or None (0) on the “Mark written answers” page (To do).</div>
          <div className="preview-note">UI preview: saving written questions comes with the database update.</div>
        </>
      )}
      {!written && <div className="cap">Answers · choose the correct one</div>}
      {!written && LETTERS.map((l, i) => (
        <div key={l} style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button type="button" className={i === correct ? "yn ok" : "yn"} onClick={() => setCorrect(i)} aria-label={`Mark ${l} correct`}>
            {l}
          </button>
          <input
            className="in"
            value={opts[i]}
            onChange={(e) => setOpts((o) => o.map((v, j) => (j === i ? e.target.value : v)))}
            placeholder={`Answer ${l}`}
            style={{ flex: 1, height: 42 }}
          />
        </div>
      ))}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span className={msg?.startsWith("✓") ? "sg" : msg ? "sr" : "lbl"}>
          {msg ?? (written ? "Written question · marked by a supervisor" : ready ? `Correct answer: ${LETTERS[correct]}` : "Type the question and the correct answer")}
        </span>
        <button
          className="btnp"
          disabled={pending}
          onClick={() => {
            // Say what is missing instead of a button that silently does nothing
            if (!text.trim()) return setMsg("Type the question first.");
            if (written) return setMsg("Written questions can't be saved yet: this part is a UI preview until the database update.");
            if (!opts[correct].trim()) return setMsg(`Type answer ${LETTERS[correct]} (the one marked correct), or click the letter of the answer that is correct.`);
            start(async () => {
              const r = await addQuestion({ topicId, text, options: opts, correctIndex: correct });
              if (r?.error) return setMsg(r.error);
              setText("");
              setOpts(["", "", "", ""]);
              setCorrect(0);
              setMsg("✓ Question added");
            });
          }}
        >
          {pending ? "Adding…" : "+ Add question"}
        </button>
      </div>
    </section>
  );
}
