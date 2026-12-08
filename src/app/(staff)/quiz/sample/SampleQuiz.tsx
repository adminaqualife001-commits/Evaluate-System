"use client";

import Link from "next/link";
import { useState } from "react";

// UI preview only: one choice and one written question, nothing is saved.
const OPTS = ["Good morning, I am … from TC. I came for your filter service.", "Where is the filter?", "Hello, sorry I am late.", "I need to come in now."];
const SAMPLE_TEXT = "Knock and wait. When the customer opens I say hello, I come to change the filter. Then I go in.";

export function SampleQuiz() {
  const [stage, setStage] = useState<"answer" | "sent" | "marked">("answer");
  const [pick, setPick] = useState<number | null>(null);
  const [text, setText] = useState("");
  const sent = stage !== "answer";
  const right = pick === 0;

  return (
    <div className="col" style={{ gap: 18, maxWidth: 820 }}>
      <section className="card pad col" style={{ gap: 10, background: "#F0F9FF", borderColor: "#BAE6FD" }}>
        <h2>Read or watch first</h2>
        <div className="lbl">This topic has a video and a document. Click the link to watch and read them, then come back and answer.</div>
        <div className="actions">
          <Link href={`/reference?topic=${encodeURIComponent("Customer greeting")}`} className="btnp">
            Open Document &amp; Video →
          </Link>
        </div>
      </section>

      <section className="card pad col" style={{ gap: 12 }}>
        <div className="actions" style={{ justifyContent: "space-between" }}>
          <h2>1. What do you say first when the customer opens the door?</h2>
          {!sent ? <span className="tag b">Choice</span> : <span className={right ? "tag g" : "tag r"}>{right ? "Correct · 1" : "Wrong · 0"}</span>}
        </div>
        {OPTS.map((t, i) => (
          <button key={t} type="button" className={pick === i ? "opt on" : "opt"} onClick={() => !sent && setPick(i)}>
            <span className="ltr">{"ABCD"[i]}</span>
            {t}
          </button>
        ))}
      </section>

      <section className="card pad col" style={{ gap: 12 }}>
        <div className="actions" style={{ justifyContent: "space-between" }}>
          <h2>2. Write step by step how you greet a customer when you arrive at their house.</h2>
          {stage === "answer" ? <span className="tag b">Written</span> : <span className="tag y">{stage === "sent" ? "Waiting for mark" : "Half · 0.5"}</span>}
        </div>
        {!sent ? (
          <label className="field">
            Your answer
            <textarea className="in" rows={6} placeholder="Write each step on a new line…" value={text} onChange={(e) => setText(e.target.value)} />
          </label>
        ) : (
          <div className="soft" style={{ fontSize: 15, lineHeight: 1.6, whiteSpace: "pre-line" }}>
            {text.trim() || SAMPLE_TEXT}
          </div>
        )}
        {stage === "marked" && (
          <div className="soft" style={{ background: "#FFF4E5", display: "flex", flexDirection: "column", gap: 4 }}>
            <div className="sy">Half · 0.5 of 1 mark</div>
            <div style={{ fontSize: 14, color: "#475569" }}>Supervisor: “Good start. Remember to say your name and that you are from TC, and ask before coming in.”</div>
          </div>
        )}
      </section>

      {stage === "answer" && (
        <div className="actions">
          <button
            type="button"
            className="btnp"
            onClick={() => {
              if (pick === null) setPick(0);
              setStage("sent");
            }}
          >
            Send answers
          </button>
          <span className="lbl">You can&apos;t change answers after sending.</span>
        </div>
      )}
      {stage === "sent" && (
        <div className="actions">
          <span className="lbl">Sent. Question 1 was checked straight away. Question 2 waits for your supervisor to mark it.</span>
          <button type="button" className="btn" onClick={() => setStage("marked")}>
            Preview: after marking
          </button>
        </div>
      )}
      {stage === "marked" && (
        <section className="card pad actions" style={{ justifyContent: "space-between" }}>
          <div>
            <h2>Result</h2>
            <div className="lbl">
              {right ? 1 : 0} + 0.5 = {right ? 1.5 : 0.5} of 2 marks
            </div>
          </div>
          <div className={right ? "sy" : "sr"} style={{ fontSize: 30, fontWeight: 800 }}>
            {right ? 75 : 25}%
          </div>
        </section>
      )}
    </div>
  );
}
