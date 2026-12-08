import { redirect } from "next/navigation";
import { getUser, homeOf, mockEnabled } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { LoginForm } from "./LoginForm";
import { QuickLogin } from "./QuickLogin";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getUser();
  if (user) redirect(homeOf(user));

  // Test accounts: managing roles first, staff last
  const testAccounts = mockEnabled()
    ? (
        await prisma.user.findMany({
          where: { active: true },
          orderBy: { name: "asc" },
          select: { email: true, name: true, staffId: true, roles: { select: { role: { select: { name: true } } } } },
        })
      )
        .map((u) => ({ email: u.email, name: u.name, label: u.staffId ? u.name : u.roles.map((r) => r.role.name).join(" + "), staff: !!u.staffId }))
        .sort((a, b) => Number(a.staff) - Number(b.staff) || a.name.localeCompare(b.name))
    : [];

  return (
    <div className="login">
      <div style={{ width: "100%", maxWidth: 420, display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className="logo">SE</span>
            <div>
              <div style={{ fontWeight: 800, fontSize: 18, color: "var(--navy)" }}>Staff Evaluate</div>
              <div className="lbl">Staff evaluation</div>
            </div>
          </div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: "var(--navy)" }}>Sign in</h1>
          <LoginForm />
        </div>
        {testAccounts.length > 0 && <QuickLogin accounts={testAccounts} />}
      </div>
    </div>
  );
}
