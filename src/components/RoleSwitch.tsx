"use client";

import { useTransition } from "react";
import { switchRole } from "@/lib/actions";

/** For people with more than one role: pick which one to work in. The pages and rights follow the choice. */
export function RoleSwitch({ roles, active, dark = false }: { roles: { id: string; label: string }[]; active: string; dark?: boolean }) {
  const [pending, start] = useTransition();
  if (roles.length < 2) return null;
  return (
    <label className={`role-switch${dark ? " dark" : ""}${pending ? " pending-dim" : ""}`}>
      <span>Working as</span>
      <select className="in" value={active} disabled={pending} onChange={(e) => start(() => switchRole(e.target.value))} aria-label="Switch role">
        {roles.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}
          </option>
        ))}
      </select>
    </label>
  );
}
