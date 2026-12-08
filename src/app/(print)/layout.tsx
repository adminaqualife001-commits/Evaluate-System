import { requirePage } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Paper-style pages for printing / saving as PDF. No sidebar. */
export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  await requirePage("reports.view");
  return <div className="paper-wrap">{children}</div>;
}
