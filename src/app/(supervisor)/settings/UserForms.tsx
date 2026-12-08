"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { addUser, addUserRole, changeMyPassword, removeUserRole, resetUserPassword, setUserActive, unlockUser } from "@/lib/actions";

type Opt = { id: string; name: string };
export type UserView = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  locked: boolean;
  staffId: string | null;
  roles: { id: string; label: string }[];
};

/** One login: its roles (several allowed), lock, password reset, on/off. */
export function UserRow({ user, isMe, roles, departments }: { user: UserView; isMe: boolean; roles: Opt[]; departments: Opt[] }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<null | "role" | "password">(null);
  const [err, setErr] = useState<string | null>(null);
  const [pwState, pwAction, pwSaving] = useActionState(resetUserPassword, undefined);
  const [roleState, roleAction, roleSaving] = useActionState(addUserRole, undefined);
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      setErr(null);
      try {
        await fn();
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Could not change it.");
      }
    });

  return (
    <>
      <tr style={{ opacity: user.active ? 1 : 0.55 }}>
        <td style={{ fontWeight: 700 }}>
          {user.staffId ? <Link href={`/staff/${user.staffId}`}>{user.name}</Link> : user.name}
          {isMe && <span className="lbl small"> (you)</span>}
        </td>
        <td className="lbl">{user.email}</td>
        <td style={{ whiteSpace: "normal" }}>
          <span style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {user.roles.map((r) => (
              <span key={r.id} className="tag g" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                {r.label}
                {!isMe && user.roles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => run(() => removeUserRole(r.id))}
                    disabled={pending}
                    aria-label={`Remove ${r.label} from ${user.name}`}
                    style={{ border: 0, background: "none", padding: 0, cursor: "pointer", color: "inherit", fontWeight: 800 }}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </span>
        </td>
        <td>
          {!user.active ? <span className="pill bad">Turned off</span> : user.locked ? <span className="pill warn" title="5 wrong passwords in a row">Locked</span> : <span className="pill ok">Active</span>}
        </td>
        <td style={{ textAlign: "right" }}>
          <span className="actions" style={{ justifyContent: "flex-end", gap: 6 }}>
            {user.locked && (
              <button className="btnp" style={{ height: 32, padding: "0 10px" }} disabled={pending} onClick={() => run(() => unlockUser(user.id))}>
                Unlock
              </button>
            )}
            <button className="btn" style={{ height: 32, padding: "0 10px" }} onClick={() => setOpen((o) => (o === "role" ? null : "role"))}>
              + Role
            </button>
            {!isMe && (
              <>
                <button className="btn" style={{ height: 32, padding: "0 10px" }} onClick={() => setOpen((o) => (o === "password" ? null : "password"))}>
                  Reset password
                </button>
                <button
                  className="btn"
                  style={{ height: 32, padding: "0 10px", color: user.active ? "#B42318" : "#067647" }}
                  disabled={pending}
                  onClick={() => run(() => setUserActive(user.id, !user.active))}
                >
                  {user.active ? "Turn off" : "Turn on"}
                </button>
              </>
            )}
          </span>
          {err && <div className="sr small">{err}</div>}
        </td>
      </tr>
      {open === "role" && (
        <tr>
          <td colSpan={5} style={{ background: "#F8FAFC" }}>
            <form action={roleAction} className="actions">
              <input type="hidden" name="userId" value={user.id} />
              <span className="lbl">Give {user.name} the role</span>
              <select name="roleId" className="in" required defaultValue="">
                <option value="" disabled>
                  Choose role…
                </option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <span className="lbl">for</span>
              <select name="departmentId" className="in" defaultValue="">
                <option value="">All departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <button className="btnp" style={{ height: 40 }} disabled={roleSaving}>
                Add
              </button>
              {roleState?.error && <span className="sr small">{roleState.error}</span>}
              {roleState?.ok && <span className="sg small">{roleState.ok}</span>}
            </form>
          </td>
        </tr>
      )}
      {open === "password" && (
        <tr>
          <td colSpan={5} style={{ background: "#F8FAFC" }}>
            <form action={pwAction} className="actions">
              <input type="hidden" name="id" value={user.id} />
              <span className="lbl">New password for {user.name}:</span>
              <input name="password" type="password" className="in" minLength={6} required autoComplete="new-password" placeholder="At least 6 characters" />
              <button className="btnp" style={{ height: 40 }} disabled={pwSaving}>
                Save
              </button>
              {pwState?.error && <span className="sr small">{pwState.error}</span>}
              {pwState?.ok && <span className="sg small">{pwState.ok}</span>}
            </form>
          </td>
        </tr>
      )}
    </>
  );
}

export function AddUserForm({ roles, departments }: { roles: Opt[]; departments: Opt[] }) {
  const [state, action, pending] = useActionState(addUser, undefined);
  return (
    <form action={action} className="card pad col" key={state?.ok}>
      <h2>+ Add user</h2>
      <div className="lbl small">For people who are not staff (supervisors, managers, admins). Staff logins are made on the staff member&apos;s page, so each one is linked to the right person. Add more roles later with “+ Role”.</div>
      <label className="field">
        Name
        <input name="name" className="in" required />
      </label>
      <label className="field">
        Email
        <input name="email" type="email" className="in" required autoComplete="off" placeholder="name@company.com" />
      </label>
      <label className="field">
        Password
        <input name="password" type="password" className="in" minLength={6} required autoComplete="new-password" placeholder="At least 6 characters" />
      </label>
      <div className="row" style={{ gap: 12 }}>
        <label className="field grow1">
          Role
          <select name="roleId" className="in" required defaultValue="">
            <option value="" disabled>
              Choose role…
            </option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field grow1">
          For
          <select name="departmentId" className="in" defaultValue="">
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {state?.error && <div className="err">{state.error}</div>}
      {state?.ok && <div className="flash ok">{state.ok}</div>}
      <button className="btnp" disabled={pending}>
        Add user
      </button>
    </form>
  );
}

export function ChangePasswordForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(changeMyPassword, undefined);
  return (
    <form action={action} className="card pad col" key={state?.ok}>
      <h2>My account</h2>
      <div className="lbl small">Signed in as {name}. Changing your password signs you out on other devices.</div>
      <label className="field">
        Current password
        <input name="current" type="password" className="in" required autoComplete="current-password" />
      </label>
      <label className="field">
        New password
        <input name="next" type="password" className="in" minLength={6} required autoComplete="new-password" />
      </label>
      <label className="field">
        Repeat new password
        <input name="confirm" type="password" className="in" minLength={6} required autoComplete="new-password" />
      </label>
      {state?.error && <div className="err">{state.error}</div>}
      {state?.ok && <div className="flash ok">{state.ok}</div>}
      <button className="btn" disabled={pending}>
        Change password
      </button>
    </form>
  );
}
