"use client";

import { useActionState } from "react";
import { login } from "@/lib/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="col" style={{ gap: 14 }}>
      {state?.error && <div className="err" role="alert">{state.error}</div>}
      <label className="field">
        Email
        <input name="email" type="email" className="in" autoComplete="email" defaultValue={state?.email} key={state?.email} autoFocus={!state?.email} required placeholder="name@company.com" style={{ height: 44 }} />
      </label>
      <label className="field">
        Password
        <input name="password" type="password" className="in" autoComplete="current-password" autoFocus={!!state?.email} required style={{ height: 44 }} />
      </label>
      <button className="btnp" type="submit" disabled={pending} style={{ height: 46 }}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
