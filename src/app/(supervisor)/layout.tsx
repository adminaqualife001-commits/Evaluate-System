import { redirect } from "next/navigation";
import { homeOf, isManager, requirePage } from "@/lib/auth";
import { ManagerShell } from "@/components/Shells";

export const dynamic = "force-dynamic";

export default async function SupervisorLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePage();
  if (!isManager(user)) redirect(homeOf(user)); // staff self-service role → /me
  return <ManagerShell user={user}>{children}</ManagerShell>;
}
