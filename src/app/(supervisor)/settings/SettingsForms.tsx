"use client";

import { useActionState, useState } from "react";
import {
  addDepartment,
  addRole,
  deleteRole,
  saveCriterion,
  saveJobType,
  renameRole,
  updateDepartment,
  type FormState,
} from "@/lib/actions";
import { CRITERION_TYPES, type CriterionType } from "@/lib/modules";

function Note({ state }: { state: FormState }) {
  if (state?.error) return <span className="err">{state.error}</span>;
  if (state?.ok) return <span className="lbl sg">{state.ok}</span>;
  return null;
}

/* ---------- Departments ---------- */

export function AddDepartmentForm({ departments }: { departments: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(addDepartment, undefined);
  return (
    <form action={action} className="actions" style={{ marginTop: 8 }}>
      <input name="name" className="in" placeholder="New department, e.g. Technician" required style={{ minWidth: 220 }} />
      {departments.length > 0 && (
        <select name="copyFrom" className="in" aria-label="Copy access from" defaultValue={departments[0].id}>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              Same access as {d.name}
            </option>
          ))}
        </select>
      )}
      <button className="btn" disabled={pending}>
        + Add department
      </button>
      <Note state={state} />
    </form>
  );
}

export function DepartmentForm({ dept }: { dept: { id: string; name: string; reportDeadline: string; active: boolean; countBy: "staff" | "supervisor" } }) {
  const [state, action, pending] = useActionState(updateDepartment, undefined);
  return (
    <form action={action} className="col" style={{ gap: 14 }}>
      <input type="hidden" name="id" value={dept.id} />
      <div className="row" style={{ gap: 14 }}>
        <label className="field grow1">
          Name
          <input name="name" className="in" defaultValue={dept.name} required maxLength={60} />
        </label>
        <label className="field" style={{ flex: "1 1 260px" }}>
          Daily visit count entered by
          <select name="countBy" className="in" defaultValue={dept.countBy}>
            <option value="staff">Staff: they send a daily report</option>
            <option value="supervisor">Supervisor: types the count only</option>
          </select>
        </label>
        <label className="field" style={{ flex: "0 1 170px" }}>
          Daily report due by
          <input name="reportDeadline" type="time" className="in" defaultValue={dept.reportDeadline} required />
        </label>
        <label className="field" style={{ flex: "0 1 170px" }}>
          Status
          <select name="active" className="in" defaultValue={dept.active ? "1" : "0"}>
            <option value="1">Open</option>
            <option value="0">Closed (hidden, history kept)</option>
          </select>
        </label>
      </div>
      <div className="actions">
        <button className="btnp" disabled={pending}>
          {pending ? "Saving…" : "Save department"}
        </button>
        <Note state={state} />
      </div>
    </form>
  );
}

type Crit = { id: string; name: string; type: string; weight: number; hint: string; position: number; active: boolean; config: string };

/** One score point: edit in place, or add a new one when `crit` is empty. */
export function CriterionForm({ departmentId, crit, nextPosition }: { departmentId: string; crit?: Crit; nextPosition?: number }) {
  const [state, action, pending] = useActionState(saveCriterion, undefined);
  const [type, setType] = useState<string>(crit?.type ?? "weeklyCheck");
  const cfg = (() => {
    try {
      return JSON.parse(crit?.config || "{}");
    } catch {
      return {};
    }
  })();
  return (
    <form action={action} className="box" style={{ flexWrap: "wrap", gap: 10, alignItems: "flex-end", opacity: crit && !crit.active ? 0.6 : 1 }}>
      <input type="hidden" name="departmentId" value={departmentId} />
      {crit && <input type="hidden" name="id" value={crit.id} />}
      <label className="field" style={{ flex: "0 0 64px" }}>
        Order
        <input name="position" type="number" min={0} className="in" defaultValue={crit?.position ?? nextPosition ?? 1} />
      </label>
      <label className="field" style={{ flex: "2 1 160px" }}>
        Point
        <input name="name" className="in" defaultValue={crit?.name ?? ""} placeholder="e.g. Safety" required maxLength={60} />
      </label>
      <label className="field" style={{ flex: "2 1 220px" }}>
        How it is scored
        <select name="type" className="in" value={type} onChange={(e) => setType(e.target.value)}>
          {(Object.keys(CRITERION_TYPES) as CriterionType[]).map((t) => (
            <option key={t} value={t}>
              {CRITERION_TYPES[t].label}
            </option>
          ))}
        </select>
      </label>
      <label className="field" style={{ flex: "0 0 86px" }}>
        Weight %
        <input name="weight" type="number" min={0} max={100} className="in" defaultValue={crit?.weight ?? 25} required />
      </label>
      {type === "dailyKpi" && (
        <>
          <label className="field" style={{ flex: "0 0 96px" }}>
            Target / day
            <input name="target" type="number" min={2} className="in" defaultValue={cfg.target ?? 7} required />
          </label>
          <label className="field" style={{ flex: "0 0 110px" }}>
            Low day below
            <input name="lowDayBelow" type="number" min={1} className="in" defaultValue={cfg.lowDayBelow ?? 5} required />
          </label>
        </>
      )}
      {type === "quiz" && (
        <label className="field" style={{ flex: "0 0 96px" }}>
          Pass mark %
          <input name="passPct" type="number" min={1} max={100} className="in" defaultValue={cfg.passPct ?? 60} required />
        </label>
      )}
      <label className="field" style={{ flex: "3 1 200px" }}>
        Hint for supervisors
        <input name="hint" className="in" defaultValue={crit?.hint ?? ""} placeholder="e.g. Uniform, ID badge, clean and tidy" maxLength={120} />
      </label>
      {crit && (
        <label className="field" style={{ flex: "0 0 110px" }}>
          Status
          <select name="active" className="in" defaultValue={crit.active ? "1" : "0"}>
            <option value="1">In use</option>
            <option value="0">Retired</option>
          </select>
        </label>
      )}
      <button className={crit ? "btn" : "btnp"} disabled={pending}>
        {pending ? "Saving…" : crit ? "Save" : "+ Add point"}
      </button>
      <div style={{ flex: "1 1 100%" }}>
        <Note state={state} />
      </div>
    </form>
  );
}

export function JobTypeForm({ departmentId, job }: { departmentId: string; job?: { id: string; name: string; active: boolean } }) {
  const [state, action, pending] = useActionState(saveJobType, undefined);
  return (
    <form action={action} className="actions" style={{ gap: 6 }}>
      <input type="hidden" name="departmentId" value={departmentId} />
      {job && <input type="hidden" name="id" value={job.id} />}
      <input name="name" className="in" defaultValue={job?.name ?? ""} placeholder="New job type" required maxLength={40} style={{ width: 170, height: 36 }} />
      {job && (
        <select name="active" className="in" defaultValue={job.active ? "1" : "0"} style={{ height: 36 }} aria-label={`Status of ${job.name}`}>
          <option value="1">In use</option>
          <option value="0">Hidden</option>
        </select>
      )}
      <button className="btn" style={{ height: 36 }} disabled={pending}>
        {job ? "Save" : "+ Add"}
      </button>
      <Note state={state} />
    </form>
  );
}

/* ---------- Roles ---------- */

export function AddRoleForm({ roles }: { roles: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(addRole, undefined);
  return (
    <form action={action} className="actions" style={{ marginTop: 8 }}>
      <input name="name" className="in" placeholder="New role, e.g. Technician supervisor" required style={{ minWidth: 240 }} />
      <select name="copyFrom" className="in" aria-label="Start from" defaultValue="">
        <option value="">Start empty</option>
        {roles.map((r) => (
          <option key={r.id} value={r.id}>
            Copy ticks from {r.name}
          </option>
        ))}
      </select>
      <button className="btn" disabled={pending}>
        + Add role
      </button>
      <Note state={state} />
    </form>
  );
}

/** Role name, people count and delete, without the tick grid (ticks are set per department below). */
export function RoleHeader({ role }: { role: { id: string; name: string; isSystem: boolean; people: number } }) {
  const [state, action, pending] = useActionState(renameRole, undefined);
  const [delState, del, deleting] = useActionState(deleteRole, undefined);
  return (
    <div className="actions" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
      <form action={action} className="actions" style={{ alignItems: "flex-end" }}>
        <input type="hidden" name="roleId" value={role.id} />
        <label className="field" style={{ minWidth: 260 }}>
          Role name
          <input name="name" className="in" defaultValue={role.name} disabled={role.isSystem} required maxLength={60} />
        </label>
        {!role.isSystem && (
          <button className="btn" disabled={pending}>
            {pending ? "Saving…" : "Rename"}
          </button>
        )}
        <Note state={state} />
      </form>
      <span className="actions">
        <span className="lbl">
          {role.isSystem ? "Built-in role · " : ""}
          {role.people} {role.people === 1 ? "person has" : "people have"} this role
        </span>
        {!role.isSystem && (
          <form action={del} className="actions">
            <input type="hidden" name="roleId" value={role.id} />
            <button className="btn" style={{ color: "#B42318" }} disabled={deleting || role.people > 0} title={role.people > 0 ? "Remove the role from everyone first" : undefined}>
              Delete role
            </button>
            <Note state={delState} />
          </form>
        )}
      </span>
    </div>
  );
}
