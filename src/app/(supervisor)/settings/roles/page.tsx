import { requirePage } from "@/lib/auth";
import { SettingsSection } from "../Sections";

export const dynamic = "force-dynamic";

export default async function RolesSetupPage({ searchParams }: { searchParams: Promise<{ dept?: string; role?: string; staff?: string }> }) {
  const me = await requirePage("settings.manage"); // others are sent to their own start page
  return <SettingsSection me={me} section="roles" sp={await searchParams} />;
}
