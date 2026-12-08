"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitQuiz } from "@/lib/actions";

const LETTERS = ["A", "B", "C", "D"];

export function QuizForm({ quizId, questions }: { quizId: string; questions: { id: string; text: string; options: { i: number; text: string }[] }[] }) {
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const done = questions.every((q) => q.id in chosen);

  return (
    <div className="card pad col" style={{ maxWidth: 720 }}>
      {questions.map((q, n) => (
        <div key={q.id} className="col" style={{ gap: 8 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>
            {n + 1}. {q.text}
          </div>
          {q.options.map((o) => (
            <button key={o.i} type="button" className={chosen[q.id] === o.i ? "pk on" : "pk"} style={{ border: "1px solid #E6EDF4" }} onClick={() => setChosen((c) => ({ ...c, [q.id]: o.i }))}>
              <b style={{ color: "var(--blue-700)" }}>{LETTERS[o.i]}</b> {o.text}
            </button>
          ))}
        </div>
      ))}
      <div className="divider actions" style={{ justifyContent: "space-between" }}>
        <span className="lbl">{err ?? `${Object.keys(chosen).length} of ${questions.length} answered`}</span>
        <button
          className="btnp"
          disabled={!done || pending}
          onClick={() =>
            start(async () => {
              const r = await submitQuiz(quizId, chosen);
              if (r?.error) setErr(r.error);
              router.refresh();
            })
          }
        >
          {pending ? "Sending…" : "Send answers"}
        </button>
      </div>
    </div>
  );
}
