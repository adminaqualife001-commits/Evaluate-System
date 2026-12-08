import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { roleRank, can, canIn, homeOf, inScope, type CurrentUser, type RoleCtx } from "./access";

export { can, canIn, homeOf, inScope, isManager, mockEnabled, roleLabel, scopeDept, staffScope, type CurrentUser, type RoleCtx } from "./access";

export const SESSION_COOKIE = "se_session";
/** Which of the person's roles is in use (UserRole id), when they have more than one. */
export const ROLE_COOKIE = "se_role";
const SESSION_DAYS = 7;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Create a session and set the cookie. Call only from a server action or route handler. */
export async function startSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await prisma.session.create({ data: { id: sha256(token), userId, expiresAt } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: expiresAt });
  jar.delete(ROLE_COOKIE);
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(SESSION_COOKIE);
  jar.delete(ROLE_COOKIE);
}

/** The signed-in user with their roles, or null. Cached per request. */
export const getUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { id: sha256(token) },
    include: {
      user: {
        include: {
          staff: { select: { departmentId: true, active: true } },
          roles: {
            include: {
              role: { include: { permissions: { where: { department: { active: true } }, select: { departmentId: true, module: true, action: true } } } },
              department: { select: { name: true, active: true } },
            },
          },
        },
      },
    },
  });
  if (!session || session.expiresAt < new Date() || !session.user.active) return null;
  const u = session.user;
  const roles: RoleCtx[] = u.roles
    .filter((r) => !r.department || r.department.active)
    .map((r) => {
      // Ticks per department, only in the role's scope (one department, or every open department)
      const deptPerms: Record<string, string[]> = {};
      for (const p of r.role.permissions) {
        if (r.departmentId && p.departmentId !== r.departmentId) continue;
        (deptPerms[p.departmentId] ??= []).push(`${p.module}.${p.action}`);
      }
      const perms = new Set(Object.values(deptPerms).flat());
      // The built-in Admin always keeps Setup, so nobody can lock everyone out (and a new install can be set up)
      if (r.role.isSystem && r.role.name === "Admin" && !r.departmentId) perms.add("settings.manage");
      return {
        id: r.id,
        roleId: r.roleId,
        roleName: r.role.name,
        departmentId: r.departmentId,
        departmentName: r.department?.name ?? null,
        perms: [...perms],
        deptPerms,
      };
    })
    .sort((a, b) => roleRank(a) - roleRank(b) || a.roleName.localeCompare(b.roleName));
  if (roles.length === 0) return null; // no role = no access
  const chosen = jar.get(ROLE_COOKIE)?.value;
  const active = roles.find((r) => r.id === chosen) ?? roles[0];
  return { id: u.id, name: u.name, email: u.email, staffId: u.staffId, staffDepartmentId: u.staff?.departmentId ?? null, roles, active };
});

/** For pages and layouts: send people to the right place if they may not be here. */
export async function requirePage(permission?: string): Promise<CurrentUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  if (permission && !can(user, permission)) redirect(homeOf(user));
  return user;
}

/** For server actions and API routes: throw if the active role lacks the permission. */
export async function requirePerm(permission: string): Promise<CurrentUser> {
  const user = await getUser();
  if (!user || !can(user, permission)) throw new Error("Not allowed");
  return user;
}

/**
 * For actions: throw unless the staff member is in the active role's department scope and, when `permission`
 * is given, the role has that tick in the staff member's own department. Returns the staff row.
 */
export async function assertStaffInScope(user: CurrentUser, staffId: string, permission?: string) {
  const s = await prisma.staff.findUnique({ where: { id: staffId } });
  if (!s || !inScope(user, s.departmentId)) throw new Error("Not allowed");
  if (permission && !canIn(user, s.departmentId, permission)) throw new Error("Not allowed in this department");
  return s;
}

