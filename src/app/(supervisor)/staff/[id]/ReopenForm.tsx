"use client";

import { useActionState, useState } from "react";
import { reopenMonth } from "@/lib/actions";

/** Reopen a signed month to fix a mistake. A reason is required and kept in the history. */
export function ReopenForm({ id, name, signedOn }: { id: string; name: string; signedOn: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(reopenMonth, undefined);

  if (!open)
    return (
      <div className="col" style={{ gap: 10 }}>
        <div className="lbl">Signed by {name}. Last change {signedOn}.</div>
        <button className="btn" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(true)}>
          Reopen to fix a mistake…
        </button>
      </div>
    );

  return (
    <form action={action} className="col" style={{ gap: 10, padding: 12, borderRadius: 12, background: "#FEF0F0" }}>
      <input type="hidden" name="id" value={id} />
      <div style={{ fontWeight: 700, color: "#B42318" }}>Reopen this signed month?</div>
      <div className="lbl small">
        The month goes back to editing. Fix the wrong week, then send it again — {name} has to sign again. The reason is saved in the history and {name} can see it.
      </div>
      <label className="field" style={{ color: "var(--ink)" }}>
        Reason (what was wrong)
        <textarea name="reason" className="in" rows={2} minLength={5} required placeholder="e.g. Week 2 Customer service entered as 2, should be 4" />
      </label>
      {state?.error && <div className="err">{state.error}</div>}
      <div className="actions">
        <button className="btnp" style={{ background: "var(--coral-600)", boxShadow: "none" }} disabled={pending}>
          {pending ? "Reopening…" : "Reopen month"}
        </button>
        <button type="button" className="btn" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
