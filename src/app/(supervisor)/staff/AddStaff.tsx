"use client";

import { useActionState } from "react";
import { addStaff } from "@/lib/actions";

/** Add a staff member to a department, optionally with a login (email + password). */
export function AddStaff({ departments, withLogin }: { departments: { id: string; name: string }[]; withLogin: boolean }) {
  const [state, action, pending] = useActionState(addStaff, undefined);
  return (
    <form action={action} key={state?.ok} className="card pad" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
      <label className="field grow1">
        Name
        <input name="name" className="in" placeholder="Full name" required />
      </label>
      {departments.length > 1 ? (
        <label className="field" style={{ flex: "0 1 180px" }}>
          Department
          <select name="departmentId" className="in" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="departmentId" value={departments[0]?.id ?? ""} />
      )}
      {withLogin && (
        <>
          <label className="field" style={{ flex: "0 1 220px" }}>
            Email for login (optional)
            <input name="email" type="email" className="in" placeholder="name@company.com" autoComplete="off" />
          </label>
          <label className="field" style={{ flex: "0 1 180px" }}>
            Password
            <input name="password" type="password" className="in" minLength={6} placeholder="6+ characters" autoComplete="new-password" />
          </label>
        </>
      )}
      <button className="btnp" type="submit" disabled={pending}>
        + Add staff
      </button>
      {state?.error && <div className="err" style={{ flex: "1 1 100%" }}>{state.error}</div>}
      {state?.ok && <div className="lbl sg" style={{ flex: "1 1 100%" }}>{state.ok}</div>}
    </form>
  );
}
