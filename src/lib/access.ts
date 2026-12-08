// Pure access rules (no Next.js or database imports), shared by auth, the menu and scripts.
import { isStaffPerm } from "./modules";

/** One role a person holds, for one department (or all departments). */
export type RoleCtx = {
  id: string; // UserRole id
  roleId: string;
  roleName: string;
  departmentId: string | null; // null = all departments
  departmentName: string | null;
  /** "module.action" allowed in at least one department of the role's scope (what the menu and actions check first). */
  perms: string[];
  /** Ticks per department (Setup → Roles → role → department), only departments in the role's scope. */
  deptPerms: Record<string, string[]>;
};

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  staffId: string | null;
  staffDepartmentId: string | null;
  roles: RoleCtx[];
  /** The role in use now. Permissions and department scope come from it. */
  active: RoleCtx;
};

export const roleLabel = (r: Pick<RoleCtx, "roleName" | "departmentName">) => (r.departmentName ? `${r.roleName} · ${r.departmentName}` : r.roleName);

/** Managing roles first (more permissions first), the staff self-service role last. */
export const roleRank = (r: RoleCtx) => (r.perms.some((p) => !isStaffPerm(p)) ? 0 : 1) * 1000 - r.perms.length;

/** Allowed in at least one department of the active role. */
export const can = (user: CurrentUser, permission: string) => user.active.perms.includes(permission);

/** Allowed in this department (its own ticks for the active role). */
export const canIn = (user: CurrentUser, departmentId: string | null | undefined, permission: string) =>
  !!departmentId && !!user.active.deptPerms[departmentId]?.includes(permission);

/** Can the active role use any managing page (not only the staff self-service ones)? */
export const isManager = (user: CurrentUser) => user.active.perms.some((p) => !isStaffPerm(p));

/** Where a person lands with their active role. */
export function homeOf(user: CurrentUser): string {
  if (can(user, "dashboard.view")) return "/";
  if (can(user, "myScore.view") && user.staffId) return "/me";
  if (can(user, "staff.view")) return "/staff";
  if (can(user, "reports.view")) return "/reports";
  if (can(user, "settings.manage")) return "/settings";
  return "/account";
}

/** The department the active role is limited to, or null for all departments. */
export const scopeDept = (user: CurrentUser) => user.active.departmentId;

/** Prisma filter for staff the active role may see. */
export const staffScope = (user: CurrentUser) => (user.active.departmentId ? { departmentId: user.active.departmentId } : {});

/** Is this department inside the active role's scope? */
export const inScope = (user: CurrentUser, departmentId: string | null | undefined) => !user.active.departmentId || user.active.departmentId === departmentId;

export const mockEnabled = () => process.env.NODE_ENV !== "production" || process.env.ALLOW_MOCK_DATA === "1";
