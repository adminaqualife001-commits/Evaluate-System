import Link from "next/link";
import { prisma } from "@/lib/db";
import { COUNT_BY_KEY } from "@/lib/departments";
import { roleLabel, type CurrentUser } from "@/lib/auth";
import { CRITERION_TYPES, type CriterionType } from "@/lib/modules";
import { KPI_TABLE_TEXT, RESULT_BANDS_TEXT, TRAINING_BANDS_TEXT, WEEKLY_AVG_TEXT } from "@/lib/scoring";
import { PageHead } from "@/components/ui";
import { AddDepartmentForm, AddRoleForm, CriterionForm, DepartmentForm, JobTypeForm, RoleHeader } from "./SettingsForms";
import { AddUserForm, UserRow } from "./UserForms";
import { QuestionTypesSettings } from "@/components/preview/QuestionTypes";
import { RoleDeptForm } from "./RoleDeptForm";

export type Section = "departments" | "question-types" | "roles" | "users";

const STEPS: [Section, string, string, string][] = [
  ["departments", "/settings", "Departments", "Name, report deadline, modules, score points and job types"],
  ["question-types", "/settings/question-types", "Question types", "What a question tests, e.g. Technical or Theory"],
  ["roles", "/settings/roles", "Roles", "Tick what each role can do"],
  ["users", "/settings/users", "Users", "Admin, supervisor and manager logins, and extra roles"],
];

/** Setup is split into numbered steps, one page each; this renders one of them. */
export async function SettingsSection({ me, section, sp }: { me: CurrentUser; section: Section; sp: { dept?: string; role?: string; staff?: string } }) {
  const [depts, roles, users] = await Promise.all([
    prisma.department.findMany({
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: {
        criteria: { orderBy: [{ active: "desc" }, { position: "asc" }, { name: "asc" }] },
        jobTypes: { orderBy: [{ active: "desc" }, { name: "asc" }] },
        _count: { select: { staff: { where: { active: true } } } },
      },
    }),
    prisma.role.findMany({ orderBy: [{ isSystem: "desc" }, { name: "asc" }], include: { permissions: true, _count: { select: { userRoles: true } } } }),
    prisma.user.findMany({ orderBy: { name: "asc" }, include: { roles: { include: { role: true, department: true } } } }),
  ]);
  const dept = depts.find((d) => d.id === sp.dept) ?? depts[0];
  // Who enters the daily count (Setting "countBy:<deptId>"; read directly so closed departments show it too)
  const countBy = dept && (await prisma.setting.findUnique({ where: { key: COUNT_BY_KEY(dept.id) } }))?.value === "supervisor" ? ("supervisor" as const) : ("staff" as const);
  const role = roles.find((r) => r.id === sp.role) ?? roles[0];
  const weightTotal = dept ? dept.criteria.filter((c) => c.active).reduce((a, c) => a + c.weight, 0) : 0;
  const deptOpts = depts.filter((d) => d.active).map((d) => ({ id: d.id, name: d.name }));
  const roleOpts = roles.map((r) => ({ id: r.id, name: r.name }));
  // Managing people first, then staff
  users.sort((a, b) => Number(!!a.staffId) - Number(!!b.staffId) || a.name.localeCompare(b.name));
  // Staff logins are managed on each staff page; here only when asked (e.g. to give a staff member a second role)
  const showStaff = sp.staff === "1";
  const staffLogins = users.filter((u) => u.staffId).length;
  const listed = showStaff ? users : users.filter((u) => !u.staffId);

  return (
    <>
      <PageHead title={`Setup · ${STEPS.find((x) => x[0] === section)?.[2]}`} sub={STEPS.find((x) => x[0] === section)?.[3]} />

      <nav className="steps" aria-label="Setup steps">
        {STEPS.map(([key, href, label], i) => (
          <Link key={key} href={href} className={key === section ? "on" : undefined} aria-current={key === section ? "page" : undefined}>
            <span className="n">{i + 1}</span>
            {label}
          </Link>
        ))}
      </nav>
      <div className="lbl small">Set up in this order for a new department. Only a new module needs code.</div>

      {/* ---------- Departments ---------- */}
      {section === "departments" && (
      <section className="card" id="departments">
        <div className="card-head">
          <h2>Departments</h2>
          <span className="lbl">Each department has its own modules, report deadline, job types and score points</span>
        </div>
        <div className="pad col" style={{ gap: 16, paddingTop: 0 }}>
          <div className="actions" style={{ gap: 8 }}>
            {depts.map((d) => (
              <Link key={d.id} href={`/settings?dept=${d.id}`} className={d.id === dept?.id ? "pk on" : "pk"} style={{ width: "auto", border: "1px solid #E6EDF4" }}>
                {d.name}
                <span className="lbl small">
                  {d.active ? `${d._count.staff} staff` : "closed"}
                </span>
              </Link>
            ))}
          </div>
          <AddDepartmentForm departments={depts.map((d) => ({ id: d.id, name: d.name }))} />

          {dept && (
            <>
              <div className="divider" />
              <DepartmentForm key={dept.id} dept={{ id: dept.id, name: dept.name, reportDeadline: dept.reportDeadline, active: dept.active, countBy }} />

              <div className="divider" />
              <div className="actions" style={{ justifyContent: "space-between" }}>
                <h2>Score points · {dept.name}</h2>
                <span className={`pill ${weightTotal === 100 ? "ok" : "bad"}`}>Weights in use: {weightTotal}%{weightTotal === 100 ? "" : " (should be 100%)"}</span>
              </div>
              <div className="lbl small">
                {WEEKLY_AVG_TEXT} Final score = weighted average of the points × 20 (0–100). Result: {RESULT_BANDS_TEXT}. Training: {TRAINING_BANDS_TEXT}. Daily KPI: {KPI_TABLE_TEXT}. Months already sent keep the score they were sent with.
              </div>
              <div className="col" style={{ gap: 10 }}>
                {dept.criteria.map((c) => (
                  <CriterionForm key={c.id} departmentId={dept.id} crit={c} />
                ))}
                <CriterionForm key={`new-${dept.criteria.length}`} departmentId={dept.id} nextPosition={dept.criteria.length + 1} />
              </div>
              <div className="lbl small">
                Types: {(Object.keys(CRITERION_TYPES) as CriterionType[]).map((t) => CRITERION_TYPES[t].label).join(" · ")}.
              </div>

              <div className="divider" />
              <h2>Job types · {dept.name}</h2>
              <div className="lbl small">The jobs staff can pick in their daily report. Hidden jobs stay in old reports.</div>
              <div className="col" style={{ gap: 8 }}>
                {dept.jobTypes.map((j) => (
                  <JobTypeForm key={j.id} departmentId={dept.id} job={j} />
                ))}
                <JobTypeForm key={`new-${dept.jobTypes.length}`} departmentId={dept.id} />
              </div>
            </>
          )}
        </div>
      </section>

      )}

      {/* ---------- Question types (UI preview) ---------- */}
      {section === "question-types" && <QuestionTypesSettings departments={depts.map((d) => d.name)} />}

      {/* ---------- Roles ---------- */}
      {section === "roles" && (
      <section className="card" id="roles">
        <div className="card-head">
          <h2>Roles</h2>
          <span className="lbl">Pick a role, pick a department, tick what it can do there. A person gets a role for one department or for all.</span>
        </div>
        <div className="pad col" style={{ gap: 16, paddingTop: 0 }}>
          <div className="actions" style={{ gap: 8 }}>
            {roles.map((r) => (
              <Link key={r.id} href={`/settings/roles?role=${r.id}`} className={r.id === role?.id ? "pk on" : "pk"} style={{ width: "auto", border: "1px solid #E6EDF4" }}>
                {r.name}
                <span className="lbl small">{r.isSystem ? "built in" : `${r._count.userRoles} people`}</span>
              </Link>
            ))}
          </div>
          <AddRoleForm roles={roleOpts} />
          {role && (
            <>
              <div className="divider" />
              <RoleHeader key={`h-${role.id}`} role={{ id: role.id, name: role.name, isSystem: role.isSystem, people: role._count.userRoles }} />
              <RoleDeptForm
                key={role.id}
                role={{ id: role.id, name: role.name, isAdmin: role.isSystem && role.name === "Admin" }}
                departments={depts.map((d) => ({ id: d.id, name: d.active ? d.name : `${d.name} (closed)` }))}
                saved={role.permissions.reduce<Record<string, string[]>>((acc, p) => {
                  (acc[p.departmentId] ??= []).push(`${p.module}.${p.action}`);
                  return acc;
                }, {})}
              />
            </>
          )}
        </div>
      </section>

      )}

      {/* ---------- Users ---------- */}
      {section === "users" && (
      <>
      <section className="card" id="users">
        <div className="card-head">
          <h2>Users</h2>
          <span className="lbl">
            {showStaff ? "Everyone" : "Admin, supervisor and manager logins"} ·{" "}
            <Link href={showStaff ? "/settings/users" : "/settings/users?staff=1"}>{showStaff ? "Hide staff logins" : `Show staff logins too (${staffLogins})`}</Link>
          </span>
        </div>
        <div className="scroll-x">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Roles</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {listed.map((u) => (
                <UserRow
                  key={u.id}
                  isMe={u.id === me.id}
                  roles={roleOpts}
                  departments={deptOpts}
                  user={{
                    id: u.id,
                    name: u.name,
                    email: u.email,
                    active: u.active,
                    locked: !!u.lockedAt,
                    staffId: u.staffId,
                    roles: u.roles.map((r) => ({ id: r.id, label: roleLabel({ roleName: r.role.name, departmentName: r.department?.name ?? null }) })),
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div style={{ maxWidth: 560 }}>
        <AddUserForm roles={roleOpts.filter((r) => r.name !== "Staff")} departments={deptOpts} />
      </div>
      </>
      )}
    </>
  );
}
