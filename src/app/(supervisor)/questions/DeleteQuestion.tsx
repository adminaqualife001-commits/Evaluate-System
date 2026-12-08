"use client";

import { useState, useTransition } from "react";
import { deleteQuestion } from "@/lib/actions";

/** Two-step delete (no browser confirm dialog). Also removes the answers given to it. */
export function DeleteQuestion({ id }: { id: string }) {
  const [armed, setArmed] = useState(false);
  const [pending, start] = useTransition();
  return armed ? (
    <span style={{ display: "inline-flex", gap: 6 }}>
      <button className="btn" style={{ height: 32, color: "#B42318" }} disabled={pending} onClick={() => start(() => deleteQuestion(id))}>
        Delete
      </button>
      <button className="btn" style={{ height: 32 }} onClick={() => setArmed(false)}>
        Keep
      </button>
    </span>
  ) : (
    <button className="btn" style={{ height: 32, padding: "0 10px" }} onClick={() => setArmed(true)} aria-label="Delete question">
      ✕
    </button>
  );
}
