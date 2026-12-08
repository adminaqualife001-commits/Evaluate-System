"use client";

import { useActionState, useState } from "react";
import { deleteStaff, setStaffActive, updateStaff } from "@/lib/actions";

/** Edit name/department, remove from the team (keeps history), or delete someone added by mistake. */
export function ManageStaff({
  id,
  name,
  departmentId,
  departments,
  active,
  hasRecords,
}: {
  id: string;
  name: string;
  departmentId: string;
  departments: { id: string; name: string }[];
  active: boolean;
  hasRecords: boolean;
}) {
  const [saveState, save, saving] = useActionState(updateStaff, undefined);
  const [activeState, toggle, toggling] = useActionState(setStaffActive, undefined);
  const [delState, del, deleting] = useActionState(deleteStaff, undefined);
  const [ask, setAsk] = useState<null | "remove" | "delete">(null);

  return (
    <div className="row" style={{ alignItems: "stretch" }}>
      <form action={save} className="card pad col grow1" style={{ gap: 12, flexBasis: 320 }}>
        <h2>Edit staff</h2>
        <input type="hidden" name="id" value={id} />
        <label className="field">
          Name
          <input name="name" className="in" defaultValue={name} required maxLength={80} />
        </label>
        {departments.length > 1 ? (
          <label className="field">
            Department
            <select name="departmentId" className="in" defaultValue={departmentId}>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <input type="hidden" name="departmentId" value={departmentId} />
        )}
        <div className="actions">
          <button className="btnp" disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
          {saveState?.ok && <span className="lbl sg">{saveState.ok}</span>}
          {saveState?.error && <span className="err">{saveState.error}</span>}
        </div>
      </form>

      <section className="card pad col grow1" style={{ gap: 12, flexBasis: 320 }}>
        <h2>{active ? "Remove staff" : "Removed from the team"}</h2>

        {!active ? (
          <form action={toggle} className="col" style={{ gap: 10 }}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="active" value="1" />
            <div className="lbl">{name} is hidden from lists and scores and can&apos;t sign in. Their history is kept.</div>
            <button className="btnp" style={{ alignSelf: "flex-start" }} disabled={toggling}>
              {toggling ? "Saving…" : "Bring back to the team"}
            </button>
          </form>
        ) : ask === "remove" ? (
          <form action={toggle} className="col" style={{ gap: 10, padding: 12, borderRadius: 12, background: "#FEF0F0" }}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="active" value="0" />
            <div style={{ fontWeight: 700, color: "#B42318" }}>Remove {name} from the team?</div>
            <div className="lbl small">They disappear from the dashboard, checks, quizzes and reports, and their login stops working. All past scores and reports are kept. You can bring them back later.</div>
            <div className="actions">
              <button className="btnp" style={{ background: "var(--coral-600)", boxShadow: "none" }} disabled={toggling}>
                {toggling ? "Removing…" : "Remove from team"}
              </button>
              <button type="button" className="btn" onClick={() => setAsk(null)}>
                Cancel
              </button>
            </div>
          </form>
        ) : ask === "delete" ? (
          <form action={del} className="col" style={{ gap: 10, padding: 12, borderRadius: 12, background: "#FEF0F0" }}>
            <input type="hidden" name="id" value={id} />
            <div style={{ fontWeight: 700, color: "#B42318" }}>Delete {name} for good?</div>
            <div className="lbl small">Only for someone added by mistake. The staff record and their login are deleted. This can&apos;t be undone.</div>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
              <input type="checkbox" name="confirm" value="1" required /> Yes, delete permanently
            </label>
            {delState?.error && <div className="err">{delState.error}</div>}
            <div className="actions">
              <button className="btnp" style={{ background: "var(--coral-600)", boxShadow: "none" }} disabled={deleting}>
                {deleting ? "Deleting…" : "Delete permanently"}
              </button>
              <button type="button" className="btn" onClick={() => setAsk(null)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="col" style={{ gap: 10 }}>
            <div className="lbl">Someone left the team? Remove them: their history is kept and you can bring them back.</div>
            <div className="actions">
              <button type="button" className="btn" onClick={() => setAsk("remove")}>
                Remove from team…
              </button>
              {!hasRecords && (
                <button type="button" className="btn" style={{ color: "#B42318" }} onClick={() => setAsk("delete")}>
                  Delete (added by mistake)…
                </button>
              )}
            </div>
            {hasRecords && <div className="lbl small">Delete is only possible for staff with no scores or reports yet.</div>}
          </div>
        )}
        {activeState?.ok && <span className="lbl sg">{activeState.ok}</span>}
      </section>
    </div>
  );
}
