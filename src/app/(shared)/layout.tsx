import { redirect } from "next/navigation";
import { can, homeOf, isManager, requirePage } from "@/lib/auth";
import { ManagerShell, StaffShell } from "@/components/Shells";

export const dynamic = "force-dynamic";

/** Pages both sides open (Source · Document & Video): the frame follows the role in use. */
export default async function SharedLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePage();
  if (isManager(user)) return <ManagerShell user={user}>{children}</ManagerShell>;
  if (!can(user, "reference.view")) redirect(homeOf(user));
  return (
    <StaffShell user={user} needStaff={false}>
      {children}
    </StaffShell>
  );
}
