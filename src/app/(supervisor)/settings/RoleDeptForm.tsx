"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveRoleDeptPermissions, type FormState } from "@/lib/actions";
import { ACTION_LABEL, ACTIONS, MODULES } from "@/lib/modules";

/**
 * Setup → Roles: one role's ticks in one department. Each department has its own grid (no default).
 * A module with nothing ticked is not used by people with this role in that department.
 */
export function RoleDeptForm({
  role,
  departments,
  saved,
}: {
  role: { id: string; name: string; isAdmin: boolean };
  departments: { id: string; name: string }[];
  /** Saved ticks per department id */
  saved: Record<string, string[]>;
}) {
  const [dept, setDept] = useState(departments[0]?.id ?? "");
  const [edits, setEdits] = useState<Record<string, Set<string>>>({});
  const [copyFrom, setCopyFrom] = useState("");
  const [state, setState] = useState<FormState>(undefined);
  const [pending, start] = useTransition();
  const router = useRouter();
  // When fresh saved ticks arrive from the server, drop local copies that now match them
  const savedKey = JSON.stringify(saved);
  useEffect(() => {
    setEdits((x) => {
      const keep: Record<string, Set<string>> = {};
      for (const [d, set] of Object.entries(x)) {
        const now = new Set(saved[d] ?? []);
        if (set.size !== now.size || [...set].some((k) => !now.has(k))) keep[d] = set;
      }
      return keep;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey]);

  const savedSet = (d: string) => new Set(saved[d] ?? []);
  const ticks = edits[dept] ?? savedSet(dept);
  const deptName = departments.find((d) => d.id === dept)?.name ?? "";
  const keys = MODULES.flatMap((m) => ACTIONS.filter((a) => m.actions[a]).map((a) => `${m.key}.${a}`));
  const changedIn = (d: string) => (edits[d] ? keys.filter((k) => edits[d].has(k) !== savedSet(d).has(k)).length : 0);
  const changes = changedIn(dept);
  const locked = (k: string) => role.isAdmin && k === "settings.manage";

  const toggle = (k: string) =>
    setEdits((x) => {
      const next = new Set(x[dept] ?? savedSet(dept));
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return { ...x, [dept]: next };
    });

  if (departments.length === 0) return <div className="lbl">Add a department first (Setup → 1 Departments).</div>;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.set("roleId", role.id);
        fd.set("departmentId", dept);
        for (const k of ticks) fd.append("permissions", k);
        setState(undefined);
        start(async () => {
          // Wait for the save, then reload the saved ticks; unsaved changes stay on screen if it fails
          const r = await saveRoleDeptPermissions(undefined, fd);
          setState(r);
          if (r?.ok) router.refresh();
        });
      }}
      className="col"
      style={{ gap: 14 }}
    >

      <div className="field">
        Department
        <div role="group" aria-label="Department" className="actions" style={{ gap: 6 }}>
          {departments.map((d) => {
            const n = changedIn(d.id);
            return (
              <button key={d.id} type="button" className={dept === d.id ? "seg on" : "seg"} onClick={() => setDept(d.id)}>
                {d.name}
                {n > 0 && <span className="tag y" style={{ marginLeft: 6 }}>{n} not saved</span>}
              </button>
            );
          })}
        </div>
        <span className="lbl small" style={{ fontWeight: 500 }}>
          Each department has its own ticks for {role.name}. A module with nothing ticked is not used by {role.name}s in that department (hidden from the menu).
        </span>
      </div>

      <div className="scroll-x">
        <table>
          <thead>
            <tr>
              <th>Module · {deptName}</th>
              {ACTIONS.map((a) => (
                <th key={a} style={{ textAlign: "center" }}>
                  {ACTION_LABEL[a]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m, i) => {
              const none = ACTIONS.every((a) => !m.actions[a] || !ticks.has(`${m.key}.${a}`));
              const firstSelf = m.self && !MODULES[i - 1]?.self;
              return (
                <tr key={m.key} style={none ? { background: "#F8FAFC" } : undefined}>
                  <td style={{ fontWeight: 700, ...(firstSelf ? { borderTop: "2px solid #E6EDF4" } : {}) }}>
                    {firstSelf && <div className="cap" style={{ marginBottom: 4 }}>Staff · own data only</div>}
                    {m.label}
                    {none && <div className="lbl small" style={{ fontWeight: 600, color: "#B42318" }}>Not used in {deptName}</div>}
                  </td>
                  {ACTIONS.map((a) => {
                    const k = `${m.key}.${a}`;
                    if (!m.actions[a])
                      return (
                        <td key={a} style={{ textAlign: "center", ...(firstSelf ? { borderTop: "2px solid #E6EDF4" } : {}) }}>
                          <span className="sx">·</span>
                        </td>
                      );
                    const changed = ticks.has(k) !== savedSet(dept).has(k);
                    return (
                      <td
                        key={a}
                        style={{ textAlign: "center", background: changed ? "#FFF4E5" : undefined, ...(firstSelf ? { borderTop: "2px solid #E6EDF4" } : {}) }}
                        title={locked(k) ? "The built-in Admin always keeps Setup" : `${m.actions[a]}${changed ? " · not saved yet" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={ticks.has(k) || locked(k)}
                          disabled={locked(k) || pending}
                          onChange={() => toggle(k)}
                          aria-label={`${m.label}: ${m.actions[a]} in ${deptName}`}
                          style={{ width: 18, height: 18 }}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="lbl small">
        Hover a box to see what it allows. <span style={{ background: "#FFF4E5", padding: "1px 6px", borderRadius: 4 }}>Orange</span> = changed, not saved yet.
      </div>
      <div className="actions">
        <button className="btnp" disabled={pending || changes === 0}>
          {pending ? "Saving…" : `Save ${role.name} in ${deptName}`}
        </button>
        <button type="button" className="btn" disabled={changes === 0 || pending} onClick={() => setEdits((x) => ({ ...x, [dept]: savedSet(dept) }))}>
          Undo changes
        </button>
        {departments.length > 1 && (
          <span className="actions" style={{ gap: 6 }}>
            <select className="in" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} aria-label="Copy ticks from another department">
              <option value="">Copy ticks from…</option>
              {departments
                .filter((d) => d.id !== dept)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
            <button type="button" className="btn" disabled={!copyFrom || pending} onClick={() => setEdits((x) => ({ ...x, [dept]: new Set(x[copyFrom] ?? savedSet(copyFrom)) }))}>
              Copy
            </button>
          </span>
        )}
        {state?.error && <span className="err">{state.error}</span>}
        {state?.ok && changes === 0 && <span className="lbl sg">{state.ok}</span>}
        {changes > 0 && <span className="lbl small">{changes} box(es) changed</span>}
      </div>
    </form>
  );
}
