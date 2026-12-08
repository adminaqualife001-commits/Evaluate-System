import Link from "next/link";
import { can, roleLabel, type CurrentUser } from "@/lib/auth";
import { logout } from "@/lib/actions";
import { buildNav } from "@/lib/nav";
import { getDept, staffReportsFor } from "@/lib/departments";
import { Sidebar } from "./Sidebar";
import { StaffNav } from "./StaffNav";
import { RoleSwitch } from "./RoleSwitch";

/** Page frame for supervisors, managers and admins: the grouped sidebar. */
export async function ManagerShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const nav = await buildNav(user);
  return (
    <div className="shell">
      <Sidebar {...nav} userName={user.name} />
      <main className="main">{children}</main>
    </div>
  );
}

/** Page frame for staff: the top bar with My score, Daily report and Source · Document & Video. */
export async function StaffShell({ user, children, needStaff = true }: { user: CurrentUser; children: React.ReactNode; needStaff?: boolean }) {
  const dept = await getDept(user.staffDepartmentId);
  return (
    <div style={{ minHeight: "100vh" }}>
      <header className="topbar">
        <Link href="/me" className="brand-sm">
          <span className="logo">SE</span>
          <span>
            <span className="brand-name-sm" style={{ display: "block", fontWeight: 800 }}>Staff Evaluate</span>
            <span style={{ display: "block", fontSize: 12, color: "var(--blue-700)" }}>{user.active.departmentName ?? "Staff"}</span>
          </span>
        </Link>
        <StaffNav showReport={staffReportsFor(user, dept)} showScore={can(user, "myScore.view")} showSource={can(user, "reference.view")} />
        <div className="actions">
          <RoleSwitch dark roles={user.roles.map((r) => ({ id: r.id, label: roleLabel(r) }))} active={user.active.id} />
          <form action={logout} className="actions">
            <span className="topbar-name" style={{ fontSize: 14 }}>{user.name}</span>
            <button className="btn" style={{ height: 36 }} type="submit">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="main" style={{ maxWidth: 1120, margin: "0 auto" }}>
        {!needStaff || user.staffId ? children : <div className="card empty-state">This login is not linked to a staff member. Ask an Admin.</div>}
      </main>
    </div>
  );
}
