import Link from "next/link";
import { redirect } from "next/navigation";
import { can, homeOf, isManager, requirePage } from "@/lib/auth";
import { PageHead } from "@/components/ui";
import { ReferencePreview } from "@/components/preview/ReferencePreview";

export const dynamic = "force-dynamic";

/** Source · Document & Video: one page for everyone. Staff only watch/read; supervisors can also hide items. ?topic=<name> shows one topic. */
export default async function ReferencePage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const user = await requirePage();
  const manager = isManager(user);
  if (!can(user, "reference.view")) redirect(homeOf(user));
  const canManage = manager && can(user, "reference.edit");
  const topic = (await searchParams).topic?.trim() || undefined;
  return (
    <>
      <PageHead
        title="Source · Document & Video"
        sub={topic ? `For the topic “${topic}”. Click Watch or Open on a card.` : "Training videos and documents. Click Watch or Open on a card to watch or read it."}
      >
        {topic && (
          <Link href="/reference" className="btn">
            Show all topics
          </Link>
        )}
      </PageHead>
      <div className="preview-note">UI preview with sample links.</div>
      <ReferencePreview canManage={canManage} department={user.active.departmentName} topic={topic} showAdd={false} />
    </>
  );
}
