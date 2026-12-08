"use client";

import { useState } from "react";

// UI preview: where a question is asked. Not saved yet; existing questions count as "Both".
export type UsedFor = "quiz" | "faceToFace" | "both";
export const USED_FOR_LABEL: Record<UsedFor, string> = { quiz: "Quiz", faceToFace: "Face to face", both: "Both" };
export const USED_FOR_TAG: Record<UsedFor, string> = { quiz: "tag b", faceToFace: "tag y", both: "tag g" };

/** The tag shown next to a question. */
export function UsedForTag({ value = "both" }: { value?: UsedFor }) {
  return (
    <span className={USED_FOR_TAG[value]} title="Where this question is asked (UI preview: all questions are Both until saved)">
      {USED_FOR_LABEL[value]}
    </span>
  );
}

/** Show: All · Quiz · Face to face (filter above the question list). */
export function UsedForFilter() {
  const [on, setOn] = useState<"all" | "quiz" | "faceToFace">("all");
  return (
    <div role="group" aria-label="Show questions used for" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      <span className="lbl small">Show</span>
      {(
        [
          ["all", "All"],
          ["quiz", "Quiz"],
          ["faceToFace", "Face to face"],
        ] as const
      ).map(([k, label]) => (
        <button key={k} type="button" className={on === k ? "seg on" : "seg"} onClick={() => setOn(k)}>
          {label}
        </button>
      ))}
    </div>
  );
}
