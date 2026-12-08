import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { longDate, quizTiming } from "@/lib/dates";
import { getDept } from "@/lib/departments";
import { PageHead } from "@/components/ui";
import { QuizForm } from "./QuizForm";

export const dynamic = "force-dynamic";

export default async function QuizPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("myQuiz.view");
  const { id } = await params;
  const quiz = await prisma.quizAssignment.findUnique({
    where: { id },
    include: { topic: { include: { questions: { orderBy: { createdAt: "asc" } } } } },
  });
  // Only the person the quiz was sent to can open it
  if (!quiz || quiz.staffId !== user.staffId) notFound();

  const PASS_PCT = (await getDept(user.staffDepartmentId))?.quiz.passPct ?? 60;
  const pct = quiz.total ? Math.round(((quiz.score ?? 0) / quiz.total) * 100) : null;

  return (
    <>
      <PageHead title={`Quiz · ${quiz.topic.name}`} sub={`Answer by ${longDate(quiz.dueDate)}`} />
      {quiz.answeredAt ? (
        <div className="card pad col" style={{ maxWidth: 560 }}>
          <h2>Thank you, your answers are in</h2>
          <div>
            <span className="big">{pct}%</span>{" "}
            <span className="lbl">
              {quiz.score} of {quiz.total} correct
            </span>{" "}
            <span className={`tag ${pct != null && pct >= PASS_PCT ? "g" : "r"}`}>{pct != null && pct >= PASS_PCT ? "Passed" : "Ask again"}</span>
          </div>
          <Link href="/me">← Back to my score</Link>
        </div>
      ) : (
        <>
        {quizTiming(quiz.dueDate, null) === "overdue" && (
          <div className="err" style={{ maxWidth: 720 }}>This quiz was due {longDate(quiz.dueDate)}. You can still answer, but it will be marked late.</div>
        )}
        <QuizForm
          quizId={quiz.id}
          questions={quiz.topic.questions.map((q) => ({
            id: q.id,
            text: q.text,
            // The correct answer is never sent to the browser.
            options: [q.optionA, q.optionB, q.optionC, q.optionD].map((text, i) => ({ i, text })).filter((o) => o.text),
          }))}
        />
        </>
      )}
    </>
  );
}
