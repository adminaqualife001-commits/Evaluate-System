/* Create (or reset) an Admin login. Use this once on a real install, since nobody can open Settings until an Admin exists.
 *   npm run create-admin -- <email> <password> "<Full name>"
 * Also creates the built-in roles (Admin, Supervisor, Staff) if the database has none yet.
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import { SYSTEM_ROLES } from "../src/lib/modules";

const [rawEmail, password, name = "Admin"] = process.argv.slice(2);
const email = (rawEmail ?? "").toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 6) {
  console.error('Usage: npm run create-admin -- <email> <password (6+ chars)> "<Full name>"');
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  // Built-in roles, with their default ticks, if missing
  // Built-in roles, if missing, with their default ticks in every existing department (Admin always keeps Setup)
  const depts = await prisma.department.findMany({ select: { id: true } });
  for (const r of SYSTEM_ROLES) {
    const exists = await prisma.role.findUnique({ where: { name: r.name } });
    if (!exists) {
      await prisma.role.create({
        data: {
          name: r.name,
          isSystem: true,
          permissions: { create: depts.flatMap((d) => r.permissions.map((p) => ({ departmentId: d.id, module: p.split(".")[0], action: p.split(".")[1] }))) },
        },
      });
    }
  }
  const admin = await prisma.role.findUniqueOrThrow({ where: { name: "Admin" } });
  const u = await prisma.user.upsert({
    where: { email },
    update: { active: true, passwordHash: hashPassword(password), name, failedLogins: 0, lockedAt: null },
    create: { email, name, passwordHash: hashPassword(password) },
  });
  const has = await prisma.userRole.findFirst({ where: { userId: u.id, roleId: admin.id, departmentId: null } });
  if (!has) await prisma.userRole.create({ data: { userId: u.id, roleId: admin.id, departmentId: null } });
  console.log(`Admin ${u.email} is ready (all departments).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
