import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { PageHead } from "@/components/ui";
import { SampleQuiz } from "./SampleQuiz";

export const dynamic = "force-dynamic";

export default async function SampleQuizPage() {
  await requirePage("myQuiz.view");
  return (
    <>
      <Link href="/me" className="lbl" style={{ fontWeight: 600 }}>
        ← My score
      </Link>
      <PageHead title="Customer greeting" sub="Quiz · 2 questions · counts for your Training point" />
      <div className="preview-note">UI preview of a quiz with a written question — answers are not saved.</div>
      <SampleQuiz />
    </>
  );
}
