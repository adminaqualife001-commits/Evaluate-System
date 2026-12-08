"use client";

import { useActionState } from "react";
import { setStaffLogin } from "@/lib/actions";

/** Create or change a staff member's login (email + password). A new password also unlocks the account. */
export function StaffLogin({ staffId, name, email, locked }: { staffId: string; name: string; email: string | null; locked: boolean }) {
  const [state, action, pending] = useActionState(setStaffLogin, undefined);
  return (
    <form action={action} className="card pad" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
      <div style={{ flex: "1 1 100%" }}>
        <h2>Login</h2>
        <div className="lbl">
          {email ? `${name} signs in with ${email}. Type a new password to reset it (signs them out everywhere).` : `${name} has no login yet.`}
          {locked && (
            <span className="sr" style={{ display: "block", marginTop: 4 }}>
              Locked after 5 wrong passwords. Set a new password to unlock it (or an Admin can unlock it in Setup → Users).
            </span>
          )}
        </div>
      </div>
      <input type="hidden" name="staffId" value={staffId} />
      <label className="field grow1">
        Email
        <input name="email" type="email" className="in" defaultValue={email ?? ""} placeholder="name@company.com" required />
      </label>
      <label className="field grow1">
        {email ? "New password (optional)" : "Password"}
        <input name="password" type="password" className="in" minLength={6} required={!email} placeholder="At least 6 characters" autoComplete="new-password" />
      </label>
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Saving…" : email ? "Save login" : "Create login"}
      </button>
      {state?.error && <div className="err" style={{ flex: "1 1 100%" }}>{state.error}</div>}
      {state?.ok && <div className="lbl sg" style={{ flex: "1 1 100%" }}>{state.ok}</div>}
    </form>
  );
}
