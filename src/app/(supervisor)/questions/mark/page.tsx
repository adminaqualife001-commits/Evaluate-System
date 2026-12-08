import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { PageHead } from "@/components/ui";
import { MarkingPreview } from "./MarkingPreview";

export const dynamic = "force-dynamic";

export default async function MarkPage() {
  await requirePage("quiz.view");
  return (
    <>
      <Link href="/questions" className="lbl" style={{ fontWeight: 600 }}>
        ← Topics
      </Link>
      <PageHead title="Mark written answers" sub="Read what staff wrote and give Full (1), Half (0.5) or None (0). Marks count in the Training point." />
      <div className="preview-note">UI preview with sample answers — marks are not saved yet.</div>
      <MarkingPreview />
    </>
  );
}
