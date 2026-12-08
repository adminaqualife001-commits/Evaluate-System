"use client";

import { useTransition } from "react";
import { devLogin } from "@/lib/actions";

/** Testing only (hidden in production): one-click sign-in as a mock account. */
export function QuickLogin({ accounts, compact = false }: { accounts: { email: string; label: string; staff: boolean }[]; compact?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div className="card" style={{ padding: compact ? 0 : 20, border: compact ? 0 : undefined, boxShadow: compact ? "none" : undefined, display: "flex", flexDirection: "column", gap: 10 }}>
      {!compact && (
        <div>
          <div className="cap">Test accounts</div>
          <div className="lbl small">Mock data only. Click to sign in without a password.</div>
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, opacity: pending ? 0.5 : 1 }}>
        {accounts.map((a) => (
          <button key={a.email} type="button" className={a.staff ? "btn" : "btnp"} style={{ height: 36, padding: "0 12px" }} disabled={pending} onClick={() => start(() => devLogin(a.email))} title={a.email}>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
