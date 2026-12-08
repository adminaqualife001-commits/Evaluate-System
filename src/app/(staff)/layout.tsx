import { redirect } from "next/navigation";
import { can, homeOf, requirePage } from "@/lib/auth";
import { STAFF_PAGES } from "@/lib/modules";
import { StaffShell } from "@/components/Shells";

export const dynamic = "force-dynamic";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePage();
  if (!STAFF_PAGES.some((p) => can(user, p))) redirect(homeOf(user));
  return <StaffShell user={user}>{children}</StaffShell>;
}
