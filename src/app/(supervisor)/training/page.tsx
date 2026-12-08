import { requirePage } from "@/lib/auth";
import { PageHead } from "@/components/ui";
import { TrainingView } from "./TrainingView";

export const dynamic = "force-dynamic";

/** All training sessions across topics. The menu now opens them per topic (Topics → Sessions); this page stays for links. */
export default async function TrainingPage({ searchParams }: { searchParams: Promise<{ id?: string; new?: string }> }) {
  const user = await requirePage("training.view");
  return (
    <>
      <PageHead title="All training sessions" sub="Every topic's sessions in one list. To work on one topic, open it from Topics." />
      <TrainingView user={user} sp={await searchParams} base="/training?" />
    </>
  );
}
