"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { loadMockData } from "@/lib/mock";
import {
  assertStaffInScope,
  can,
  canIn,
  endSession,
  getUser,
  homeOf,
  inScope,
  isManager,
  mockEnabled,
  requirePerm,
  ROLE_COOKIE,
  roleLabel,
  startSession,
  type CurrentUser,
} from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { checkLogin, isEmail, UNLOCK } from "@/lib/loginGuard";
import { dayUTC, monthOfWeek, parseDay, weekStartOf } from "@/lib/dates";
import { livePoints, type StaffMonth } from "@/lib/evaluation";
import { COUNT_BY_KEY, getDept, staffReportsFor, type DeptInfo } from "@/lib/departments";
import { DAY_OFF_REASONS, reportStatus, type ReportItem } from "@/lib/dailyReport";
import { isCriterionType, isValidPermission } from "@/lib/modules";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => Number(str(f, k));
export type FormState = { ok?: string; error?: string } | undefined;

function refreshAll() {
  revalidatePath("/", "layout");
}

/** Staff role row (built in). */
const staffRole = () => prisma.role.findFirstOrThrow({ where: { name: "Staff", isSystem: true } });

/* ---------- Switching between a person's roles ---------- */

export async function switchRole(userRoleId: string) {
  const me = await getUser();
  const next = me?.roles.find((r) => r.id === userRoleId);
  if (!me || !next) throw new Error("Not allowed");
  (await cookies()).set(ROLE_COOKIE, userRoleId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  redirect(homeOf({ ...me, active: next }));
}

/* ---------- Staff ---------- */

/** The department a new or edited staff member goes into: must be inside the active role's scope. */
async function deptFromForm(me: CurrentUser, form: FormData) {
  const id = me.active.departmentId ?? str(form, "departmentId");
  const dept = await getDept(id);
  if (!dept || !inScope(me, dept.id)) return null;
  return dept;
}

export async function addStaff(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requirePerm("staff.edit");
  const name = str(form, "name");
  if (!name) return { error: "Type the name." };
  const dept = await deptFromForm(me, form);
  if (!dept) return { error: "Choose the department." };
  const email = str(form, "email").toLowerCase();
  const password = str(form, "password");
  if (email) {
    if (!can(me, "staff.manage")) return { error: "You can't create logins. Leave the email empty." };
    if (!isEmail(email)) return { error: "That doesn't look like an email address." };
    if (password.length < 6) return { error: "Password must be at least 6 characters." };
    if (await prisma.user.findUnique({ where: { email } })) return { error: `${email} already has a login.` };
  }
  const staff = await prisma.staff.create({ data: { name, departmentId: dept.id } });
  if (email) {
    const role = await staffRole();
    await prisma.user.create({
      data: { email, name, staffId: staff.id, passwordHash: hashPassword(password), roles: { create: { roleId: role.id, departmentId: dept.id } } },
    });
  }
  refreshAll();
  return { ok: `${name} added to ${dept.name}.` };
}

/** Change a staff member's name or department. Their login's name and Staff role follow. */
export async function updateStaff(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requirePerm("staff.edit");
  const id = str(form, "id");
  await assertStaffInScope(me, id, "staff.edit");
  const name = str(form, "name");
  if (!name || name.length > 80) return { error: "Type a name (80 letters at most)." };
  const dept = await deptFromForm(me, form);
  if (!dept) return { error: "Choose the department." };
  const role = await staffRole();
  const user = await prisma.user.findUnique({ where: { staffId: id } });
  await prisma.$transaction([
    prisma.staff.update({ where: { id }, data: { name, departmentId: dept.id } }),
    ...(user
      ? [
          prisma.user.update({ where: { id: user.id }, data: { name } }),
          prisma.userRole.updateMany({ where: { userId: user.id, roleId: role.id }, data: { departmentId: dept.id } }),
        ]
      : []),
  ]);
  refreshAll();
  return { ok: "Saved" };
}

/**
 * Remove a person from the team without losing history: hidden from every list and
 * score, login turned off and signed out. Can be undone with "Bring back".
 */
export async function setStaffActive(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requirePerm("staff.edit");
  const id = str(form, "id");
  await assertStaffInScope(me, id, "staff.edit");
  const active = str(form, "active") === "1";
  const user = await prisma.user.findUnique({ where: { staffId: id }, select: { id: true } });
  await prisma.$transaction([
    prisma.staff.update({ where: { id }, data: { active } }),
    ...(user
      ? [prisma.user.update({ where: { id: user.id }, data: { active } }), ...(active ? [] : [prisma.session.deleteMany({ where: { userId: user.id } })])]
      : []),
  ]);
  refreshAll();
  return { ok: active ? "Back in the team" : "Removed from the team" };
}

/** Permanently delete a staff member. Only allowed when nothing was recorded for them (e.g. added by mistake). */
export async function deleteStaff(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requirePerm("staff.edit");
  const id = str(form, "id");
  await assertStaffInScope(me, id, "staff.edit");
  if (str(form, "confirm") !== "1") return { error: "Tick the box to confirm." };
  const s = await prisma.staff.findUnique({
    where: { id },
    include: { _count: { select: { attendances: true, answers: true, quizzes: true, reports: true, evaluations: true, weeklyScores: true, daysOff: true } } },
  });
  if (!s) return { error: "Staff not found." };
  if (Object.values(s._count).some((n) => n > 0)) return { error: "This person has scores or reports. Use “Remove from team” instead, so the history is kept." };
  const user = await prisma.user.findUnique({ where: { staffId: id }, select: { id: true } });
  await prisma.$transaction([...(user ? [prisma.user.delete({ where: { id: user.id } })] : []), prisma.staff.delete({ where: { id } })]);
  refreshAll();
  redirect("/staff");
}

/** Create or change a staff member's login. A new login gets the Staff role for their department. */
export async function setStaffLogin(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requirePerm("staff.manage");
  const staffId = str(form, "staffId");
  const staff = await assertStaffInScope(me, staffId, "staff.manage");
  const email = str(form, "email").toLowerCase();
  const password = str(form, "password");
  if (!isEmail(email)) return { error: "That doesn't look like an email address." };
  const existing = await prisma.user.findUnique({ where: { staffId } });
  const taken = await prisma.user.findUnique({ where: { email } });
  if (taken && taken.id !== existing?.id) return { error: `${email} already has a login.` };
  if (password && password.length < 6) return { error: "Password must be at least 6 characters." };
  if (existing) {
    await prisma.user.update({ where: { id: existing.id }, data: { email, ...(password ? { passwordHash: hashPassword(password), ...UNLOCK } : {}) } });
    if (password) await prisma.session.deleteMany({ where: { userId: existing.id } });
  } else {
    if (!password) return { error: "Type a password for the new login." };
    const role = await staffRole();
    await prisma.user.create({
      data: { email, name: staff.name, staffId, passwordHash: hashPassword(password), roles: { create: { roleId: role.id, departmentId: staff.departmentId } } },
    });
  }
  refreshAll();
  return { ok: existing ? (password ? "Saved. New password set and account unlocked; they were signed out." : "Saved.") : "Login created." };
}

/* ---------- Topics & questions ---------- */

/** Is this topic usable by the active role? Shared topics (no department) are usable by everyone. */
async function assertTopic(me: CurrentUser, topicId: string) {
  const t = await prisma.topic.findUnique({ where: { id: topicId } });
  if (!t || (t.departmentId && (!inScope(me, t.departmentId) || !canIn(me, t.departmentId, "quiz.edit")))) throw new Error("Not allowed");
  return t;
}

export async function addTopic(form: FormData) {
  const me = await requirePerm("quiz.edit");
  const name = str(form, "name");
  if (!name) return;
  // A department-limited role makes topics for its department; an all-departments role picks one, or "shared".
  const departmentId = me.active.departmentId ?? (str(form, "departmentId") || null);
  if (departmentId && !(await getDept(departmentId))) return;
  const existing = await prisma.topic.findUnique({ where: { name } });
  if (existing && existing.departmentId && !inScope(me, existing.departmentId)) return;
  const t = existing ?? (await prisma.topic.create({ data: { name, departmentId } }));
  refreshAll();
  redirect(`/questions?topic=${t.id}`);
}

export async function addQuestion(input: { topicId: string; text: string; options: string[]; correctIndex: number }) {
  const me = await requirePerm("quiz.edit");
  await assertTopic(me, input.topicId);
  const text = input.text.trim();
  const opts = input.options.map((o) => o.trim());
  if (!text || !opts[input.correctIndex]) return { error: "Type the question and the correct answer." };
  await prisma.question.create({
    data: { topicId: input.topicId, text, optionA: opts[0] ?? "", optionB: opts[1] ?? "", optionC: opts[2] ?? "", optionD: opts[3] ?? "", correctIndex: input.correctIndex },
  });
  refreshAll();
  return { ok: true };
}

export async function deleteQuestion(id: string) {
  const me = await requirePerm("quiz.edit");
  const q = await prisma.question.findUniqueOrThrow({ where: { id } });
  await assertTopic(me, q.topicId);
  await prisma.question.delete({ where: { id } });
  refreshAll();
}

/**
 * Send every question of a topic to the staff members picked by name.
 * Anyone who still has this quiz open (not answered yet) is skipped, so nobody gets it twice.
 * People who already answered can get it again (a retake).
 */
export async function sendQuiz(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requirePerm("quiz.edit");
  const topicId = str(form, "topicId");
  const due = str(form, "due");
  const ids = [...new Set(form.getAll("staffIds").map(String))];
  if (!topicId) return { error: "Choose a topic." };
  const topic = await assertTopic(me, topicId);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return { error: "Choose the answer-by date." };
  if (parseDay(due) < dayUTC()) return { error: "The answer-by date is in the past." };
  if (ids.length === 0) return { error: "Tick at least one person." };
  if ((await prisma.question.count({ where: { topicId } })) === 0) return { error: "This topic has no questions yet." };

  const scope = me.active.departmentId ?? topic.departmentId;
  const staff = await prisma.staff.findMany({ where: { id: { in: ids }, active: true, ...(scope ? { departmentId: scope } : {}) }, select: { id: true, name: true } });
  const open = await prisma.quizAssignment.findMany({ where: { topicId, staffId: { in: staff.map((s) => s.id) }, answeredAt: null }, select: { staffId: true } });
  const waiting = new Set(open.map((o) => o.staffId));
  const toSend = staff.filter((s) => !waiting.has(s.id));
  const skipped = staff.filter((s) => waiting.has(s.id)).map((s) => s.name);

  if (toSend.length) await prisma.quizAssignment.createMany({ data: toSend.map((s) => ({ topicId, staffId: s.id, dueDate: parseDay(due) })) });
  refreshAll();
  if (!toSend.length) return { error: skipped.length ? `Nothing sent: ${skipped.join(", ")} still ha${skipped.length === 1 ? "s" : "ve"} this quiz open.` : "Nobody to send to." };
  return { ok: `Sent to ${toSend.length} ${toSend.length === 1 ? "person" : "people"}.${skipped.length ? ` Skipped ${skipped.join(", ")} (still open).` : ""}` };
}

/** Staff submits their online quiz. Answers are checked on the server. */
export async function submitQuiz(quizId: string, chosen: Record<string, number>) {
  const user = await requirePerm("myQuiz.edit");
  const quiz = await prisma.quizAssignment.findUnique({ where: { id: quizId }, include: { topic: { include: { questions: true } } } });
  if (!quiz || quiz.staffId !== user.staffId) return { error: "This quiz is not yours." };
  if (quiz.answeredAt) return { error: "This quiz was already answered." };
  const qs = quiz.topic.questions;
  let score = 0;
  const now = new Date();
  await prisma.$transaction(
    qs.map((q) => {
      const pick = chosen[q.id];
      const correct = pick === q.correctIndex;
      if (correct) score++;
      return prisma.answer.create({ data: { staffId: quiz.staffId, questionId: q.id, quizId, chosen: pick ?? null, correct, createdAt: now } });
    }),
  );
  await prisma.quizAssignment.update({ where: { id: quizId }, data: { answeredAt: now, score, total: qs.length } });
  refreshAll();
  return { ok: true, score, total: qs.length };
}

/* ---------- Training (face to face) ---------- */

export async function createTraining(form: FormData) {
  const me = await requirePerm("training.edit");
  const topicId = str(form, "topicId");
  const date = str(form, "date");
  const trainer = str(form, "trainer") || me.name;
  if (!topicId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  await assertTopic(me, topicId);
  const ids = form.getAll("staff").map(String);
  const staff = await prisma.staff.findMany({ where: { id: { in: ids }, ...(me.active.departmentId ? { departmentId: me.active.departmentId } : {}) }, select: { id: true } });
  const t = await prisma.training.create({
    data: { topicId, date: parseDay(date), trainer, attendances: { create: staff.map((s) => ({ staffId: s.id, attended: true })) } },
  });
  refreshAll();
  redirect(`/questions?topic=${t.topicId}&tab=sessions&id=${t.id}`);
}

export async function setAttendance(trainingId: string, staffId: string, attended: boolean) {
  const me = await requirePerm("training.edit");
  await assertStaffInScope(me, staffId, "training.edit");
  await prisma.trainingAttendance.upsert({ where: { trainingId_staffId: { trainingId, staffId } }, update: { attended }, create: { trainingId, staffId, attended } });
  refreshAll();
}

/** Save the ✓ / ✕ marks for one person in one training. */
export async function saveFaceToFace(trainingId: string, staffId: string, marks: Record<string, boolean>) {
  const me = await requirePerm("training.edit");
  await assertStaffInScope(me, staffId, "training.edit");
  const training = await prisma.training.findUniqueOrThrow({ where: { id: trainingId } });
  await prisma.$transaction(
    Object.entries(marks).map(([questionId, correct]) =>
      prisma.answer.upsert({
        where: { staffId_questionId_trainingId: { staffId, questionId, trainingId } },
        update: { correct },
        create: { staffId, questionId, trainingId, correct, createdAt: training.date },
      }),
    ),
  );
  refreshAll();
  return { ok: true };
}

/* ---------- Daily reports & KPI ---------- */

/**
 * Supervisor corrects visit counts for a day. Only counts that change are saved. The correction wins over the
 * staff member's report and keeps who made it. A day without a report gets a count-only record.
 */
export async function saveCounts(date: string, counts: Record<string, number>, reason = "") {
  const me = await requirePerm("dailyReport.edit");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Bad date." };
  const day = parseDay(date);
  const ids = Object.keys(counts);
  const staff = await prisma.staff.findMany({ where: { id: { in: ids } }, select: { id: true, departmentId: true } });
  if (staff.length !== ids.length || staff.some((s) => !inScope(me, s.departmentId) || !canIn(me, s.departmentId, "dailyReport.edit"))) throw new Error("Not allowed");
  if (Object.values(counts).some((n) => !Number.isInteger(n) || n < 0 || n > 99)) return { error: "Counts must be whole numbers from 0 to 99." };
  const existing = await prisma.dailyReport.findMany({ where: { date: day, staffId: { in: ids } } });
  const changed = Object.entries(counts).filter(([staffId, n]) => {
    const r = existing.find((e) => e.staffId === staffId);
    return !r || (r.correctedCount ?? r.doneCount) !== n;
  });
  const by = { correctedBy: me.name, correctedReason: reason.trim() || null };
  await prisma.$transaction(
    changed.map(([staffId, n]) =>
      prisma.dailyReport.upsert({
        where: { staffId_date: { staffId, date: day } },
        update: { correctedCount: n, ...by },
        create: { staffId, date: day, correctedCount: n, ...by },
      }),
    ),
  );
  refreshAll();
  return { ok: true, changed: changed.length };
}

/** Supervisor's week grid: many people and days at once (departments where the supervisor enters the count). */
export async function saveCountGrid(entries: { staffId: string; date: string; n: number }[]) {
  await requirePerm("dailyReport.edit");
  if (entries.length > 500) return { error: "Too many counts at once." };
  if (entries.some((e) => !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || parseDay(e.date) > dayUTC())) return { error: "You can't enter counts for future days." };
  const byDate = new Map<string, Record<string, number>>();
  for (const e of entries) byDate.set(e.date, { ...(byDate.get(e.date) ?? {}), [e.staffId]: e.n });
  let changed = 0;
  for (const [date, counts] of byDate) {
    const r = await saveCounts(date, counts, "Entered by supervisor");
    if ("error" in r && r.error) return { error: r.error };
    changed += "changed" in r ? (r.changed ?? 0) : 0;
  }
  return { ok: true, changed };
}

/**
 * Staff sends (or corrects) their report for one day. Visits marked done become the day's count, unless a
 * supervisor corrected it. Sent after the department's deadline (e.g. 21:00) = Late, but it still counts.
 */
export async function submitDailyReport(input: { date: string; note: string; items: ReportItem[] }) {
  const me = await requirePerm("myReport.edit");
  if (!me.staffId) return { error: "This login is not linked to a staff member." };
  const staff = await prisma.staff.findUniqueOrThrow({ where: { id: me.staffId } });
  const dept = await getDept(staff.departmentId);
  if (!dept) return { error: "Your department is closed. Ask your supervisor." };
  if (!staffReportsFor(me, dept)) return { error: "Daily reports are not used in your department." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Choose the day." };
  const day = parseDay(input.date);
  const today = dayUTC();
  if (day > today) return { error: "You can't report a day that hasn't happened yet." };
  if (today.getTime() - day.getTime() > 31 * 864e5) return { error: "That day is too long ago. Ask your supervisor." };

  const jobIds = new Set(dept.jobTypes.map((j) => j.id));
  const items = input.items
    .map((it) => ({ customer: it.customer.trim(), area: it.area.trim(), jobTypeId: it.jobTypeId, done: !!it.done, note: it.note.trim() }))
    .filter((it) => it.customer || it.area || it.note);
  if (items.length === 0) return { error: "Add at least one visit." };
  if (items.length > 40) return { error: "Too many visits in one day (40 max)." };
  if (items.some((it) => !it.customer)) return { error: "Each visit needs the customer name." };
  if (items.some((it) => !jobIds.has(it.jobTypeId))) return { error: "Choose the job type for each visit." };

  const staffId = me.staffId;
  const doneCount = items.filter((it) => it.done).length;
  const prev = await prisma.dailyReport.findUnique({ where: { staffId_date: { staffId, date: day } } });
  const report = await prisma.dailyReport.upsert({
    where: { staffId_date: { staffId, date: day } },
    update: { note: input.note.trim(), doneCount, ...(prev?.submittedAt ? {} : { submittedAt: new Date() }) },
    create: { staffId, date: day, note: input.note.trim(), doneCount, submittedAt: new Date() },
  });
  await prisma.$transaction([
    prisma.dailyReportItem.deleteMany({ where: { reportId: report.id } }),
    prisma.dailyReportItem.createMany({ data: items.map((it, position) => ({ ...it, position, reportId: report.id })) }),
  ]);
  refreshAll();
  return {
    ok: true,
    done: doneCount,
    late: reportStatus(day, report.submittedAt, { deadline: dept.reportDeadline }) === "late",
    updated: !!prev?.submittedAt,
    supervisorCount: report.correctedCount,
  };
}

/**
 * Supervisor marks a day off: leave for one person, or a holiday for everyone (staffId null).
 * Days off don't count for the Daily KPI and show "Day off" instead of "Missing".
 * A holiday for everyone touches every department, so only an all-departments role can set it.
 */
export async function setDayOff(input: { date: string; staffId: string | null; off: boolean; reason?: string }) {
  const me = await requirePerm("dailyReport.edit");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Bad date." };
  if (input.staffId) await assertStaffInScope(me, input.staffId, "dailyReport.edit");
  else if (me.active.departmentId) return { error: "A holiday for everyone affects every department. Ask an Admin to mark it." };
  const date = parseDay(input.date);
  const reason = input.reason && (DAY_OFF_REASONS as readonly string[]).includes(input.reason) ? input.reason : input.staffId ? "Leave" : "Holiday";
  const where = { date, staffId: input.staffId };
  await prisma.$transaction([prisma.dayOff.deleteMany({ where }), ...(input.off ? [prisma.dayOff.create({ data: { ...where, reason, byName: me.name } })] : [])]);
  refreshAll();
  return { ok: true };
}

/* ---------- Weekly check (every Saturday) & the month ---------- */

/** Save one person's weekly-check points for one week (Mon–Sat). `scores`: criterionId → 1–5. */
export async function saveWeekly(input: { staffId: string; weekStart: string; scores: Record<string, number>; comment: string }) {
  const me = await requirePerm("weeklyCheck.edit");
  const staff = await assertStaffInScope(me, input.staffId, "weeklyCheck.edit");
  const dept = await getDept(staff.departmentId);
  const weekly = dept?.criteria.filter((c) => c.type === "weeklyCheck") ?? [];
  if (weekly.length === 0) return { error: "This department has no weekly-check points. Add them in Setup → Departments → Score points." };
  if (weekly.some((c) => !Number.isInteger(input.scores[c.id]) || input.scores[c.id] < 1 || input.scores[c.id] > 5))
    return { error: `Score ${weekly.map((c) => c.name).join(" and ")} from 1 to 5.` };
  const weekStart = weekStartOf(parseDay(input.weekStart));
  const month = monthOfWeek(weekStart);
  const ev = await prisma.monthlyEvaluation.findUnique({ where: { staffId_month: { staffId: input.staffId, month } } });
  if (ev?.status === "SIGNED") return { error: "This month is already signed. It can't be changed." };
  const comment = input.comment.trim();
  await prisma.$transaction(
    weekly.map((c) =>
      prisma.weeklyScore.upsert({
        where: { staffId_criterionId_weekStart: { staffId: input.staffId, criterionId: c.id, weekStart } },
        update: { score: input.scores[c.id], comment, month, byUserId: me.id },
        create: { staffId: input.staffId, criterionId: c.id, weekStart, month, score: input.scores[c.id], comment, byUserId: me.id },
      }),
    ),
  );
  refreshAll();
  return { ok: true };
}

/** Score a once-a-month point (type monthlyCheck) before the month is sent. */
export async function saveMonthlyCheck(input: { staffId: string; month: string; criterionId: string; score: number }) {
  const me = await requirePerm("weeklyCheck.edit");
  const staff = await assertStaffInScope(me, input.staffId, "weeklyCheck.edit");
  const dept = await getDept(staff.departmentId);
  const c = dept?.criteria.find((x) => x.id === input.criterionId && x.type === "monthlyCheck");
  if (!c) return { error: "Unknown point." };
  if (!Number.isInteger(input.score) || input.score < 1 || input.score > 5) return { error: "Score from 1 to 5." };
  if (!/^\d{4}-\d{2}$/.test(input.month)) return { error: "Bad month." };
  const ev = await prisma.monthlyEvaluation.upsert({
    where: { staffId_month: { staffId: input.staffId, month: input.month } },
    update: {},
    create: { staffId: input.staffId, month: input.month },
  });
  if (ev.status === "SIGNED") return { error: "This month is already signed. It can't be changed." };
  await prisma.evaluationScore.upsert({
    where: { evaluationId_criterionId: { evaluationId: ev.id, criterionId: c.id } },
    update: { score: input.score, detail: "Scored for the month" },
    create: { evaluationId: ev.id, criterionId: c.id, score: input.score, detail: "Scored for the month" },
  });
  refreshAll();
  return { ok: true };
}

/* ---------- History of each month's evaluation ---------- */

type Snapshot = Record<string, number | null>;

/** Points by name plus the final, for the history list. */
async function snapshotOf(evaluationId: string): Promise<Snapshot> {
  const ev = await prisma.monthlyEvaluation.findUniqueOrThrow({ where: { id: evaluationId }, include: { scores: { include: { criterion: true } } } });
  return { ...Object.fromEntries(ev.scores.map((s) => [s.criterion.name, s.score])), final: ev.final };
}

async function logStep(evaluationId: string, action: string, by: CurrentUser, extra: { reason?: string | null; before?: Snapshot | null; after?: Snapshot | null } = {}) {
  await prisma.evaluationLog.create({
    data: {
      evaluationId,
      action,
      byName: by.name,
      byRole: roleLabel(by.active),
      reason: extra.reason || null,
      before: extra.before ? JSON.stringify(extra.before) : null,
      after: extra.after ? JSON.stringify(extra.after) : null,
    },
  });
}

/** Save every point of the month (as computed now) and the final on the evaluation. */
async function writeScores(evaluationId: string, live: StaffMonth, dept: DeptInfo) {
  await prisma.$transaction([
    prisma.evaluationScore.deleteMany({ where: { evaluationId, criterionId: { notIn: dept.criteria.map((c) => c.id) } } }),
    ...dept.criteria.map((c) =>
      prisma.evaluationScore.upsert({
        where: { evaluationId_criterionId: { evaluationId, criterionId: c.id } },
        update: { score: live.points[c.id], detail: live.details[c.id] },
        create: { evaluationId, criterionId: c.id, score: live.points[c.id], detail: live.details[c.id] },
      }),
    ),
    prisma.monthlyEvaluation.update({ where: { id: evaluationId }, data: { final: live.final } }),
  ]);
}

/** Send the month to the staff member: every point as computed from the data now. */
export async function sendMonth(input: { staffId: string; month: string; comment: string }) {
  const me = await requirePerm("weeklyCheck.approve");
  const staff = await assertStaffInScope(me, input.staffId, "weeklyCheck.approve");
  const dept = await getDept(staff.departmentId);
  if (!dept || dept.criteria.length === 0) return { error: "This department has no score points. Add them in Setup → Departments → Score points." };
  const live = await livePoints(dept, input.staffId, input.month);
  if (dept.criteria.some((c) => c.type === "weeklyCheck") && live.weeksDone === 0) return { error: "Do at least one weekly check first." };
  const ev = await prisma.monthlyEvaluation.findUnique({ where: { staffId_month: { staffId: input.staffId, month: input.month } } });
  if (ev?.status === "SIGNED") return { error: "Already signed. Use Reopen on the staff page to correct it." };
  const wasSent = !!ev && ev.status !== "DRAFT";
  const before = wasSent ? await snapshotOf(ev.id) : null;
  const saved = await prisma.monthlyEvaluation.upsert({
    where: { staffId_month: { staffId: input.staffId, month: input.month } },
    update: { comment: input.comment.trim(), status: "SENT" },
    create: { staffId: input.staffId, month: input.month, comment: input.comment.trim(), status: "SENT" },
  });
  await writeScores(saved.id, live, dept);
  await logStep(saved.id, wasSent ? "SENT_AGAIN" : "SENT", me, { before, after: await snapshotOf(saved.id) });
  refreshAll();
  return { ok: true, final: live.final };
}

/* ---------- Sign-off, review & reopen ---------- */

/** Staff signs their own score (only when it was sent to them). */
export async function signEvaluation(id: string) {
  const user = await requirePerm("myScore.approve");
  const r = await prisma.monthlyEvaluation.updateMany({ where: { id, staffId: user.staffId ?? "", status: "SENT" }, data: { status: "SIGNED" } });
  if (r.count) await logStep(id, "SIGNED", user);
  refreshAll();
}

/** Staff disagrees with their own score and explains why. */
export async function requestReview(form: FormData) {
  const user = await requirePerm("myScore.approve");
  const id = str(form, "id");
  const comment = str(form, "comment");
  if (!comment) return;
  const r = await prisma.monthlyEvaluation.updateMany({
    where: { id, staffId: user.staffId ?? "", status: "SENT" },
    data: { status: "REVIEW_REQUESTED", reviewComment: comment, reviewAt: new Date(), reviewReply: null },
  });
  if (r.count) await logStep(id, "REVIEW_REQUESTED", user, { reason: comment });
  refreshAll();
}

/** Supervisor replies and sends the score back. Re-reads the data, so fixes (e.g. corrected visits) count. */
export async function replyReview(form: FormData) {
  const me = await requirePerm("weeklyCheck.approve");
  const id = str(form, "id");
  const reply = str(form, "reply");
  const ev = await prisma.monthlyEvaluation.findUniqueOrThrow({ where: { id } });
  const staff = await assertStaffInScope(me, ev.staffId, "weeklyCheck.approve");
  if (ev.status !== "REVIEW_REQUESTED") return;
  const dept = await getDept(staff.departmentId);
  if (!dept) return;
  const before = await snapshotOf(id);
  await writeScores(id, await livePoints(dept, ev.staffId, ev.month), dept);
  await prisma.monthlyEvaluation.update({ where: { id }, data: { reviewReply: reply || null, status: "SENT" } });
  await logStep(id, "REPLIED", me, { reason: reply, before, after: await snapshotOf(id) });
  refreshAll();
}

/**
 * Reopen a SIGNED month to fix a mistake. A reason is required and kept in the history.
 * The month goes to REOPENED: checks can be edited again, then "Send again" and the staff member signs again.
 */
export async function reopenMonth(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requirePerm("weeklyCheck.approve");
  const id = str(form, "id");
  const reason = str(form, "reason");
  if (reason.length < 5) return { error: "Write the reason (what was wrong)." };
  const ev = await prisma.monthlyEvaluation.findUnique({ where: { id } });
  if (!ev || ev.status !== "SIGNED") return { error: "Only a signed month can be reopened." };
  await assertStaffInScope(me, ev.staffId, "weeklyCheck.approve");
  const before = await snapshotOf(id);
  await prisma.monthlyEvaluation.update({ where: { id }, data: { status: "REOPENED" } });
  await logStep(id, "REOPENED", me, { reason, before });
  refreshAll();
  return { ok: "Reopened. Fix the weekly check, then press Send again." };
}

/* ---------- Mock data (testing only) ---------- */

export async function resetMockData() {
  const me = await getUser();
  if (!me || !isManager(me)) throw new Error("Not allowed");
  if (!mockEnabled()) throw new Error("Mock data is turned off in production.");
  const r = await loadMockData(prisma);
  refreshAll();
  return r;
}

/* ---------- Login ---------- */

export type LoginState = { error?: string; email?: string } | undefined;

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const r = await checkLogin(email, password);
  if (!r.user) return { error: r.error, email };
  await startSession(r.user.id);
  redirect("/");
}

/** Testing only: sign in as a mock account without typing its password. */
export async function devLogin(email: string) {
  if (!mockEnabled()) throw new Error("Not available.");
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error("No such test account.");
  await endSession();
  await startSession(user.id);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

/* ---------- Settings: departments, score points, job types ---------- */

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function addDepartment(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePerm("settings.manage");
  const name = str(form, "name");
  if (!name || name.length > 60) return { error: "Type a department name." };
  if (await prisma.department.findUnique({ where: { name } })) return { error: `${name} already exists.` };
  // Start with the same access as an existing department (chosen, else the oldest); change it in Setup → Roles
  const from = str(form, "copyFrom") || (await prisma.department.findFirst({ orderBy: { createdAt: "asc" } }))?.id;
  const d = await prisma.department.create({ data: { name } });
  if (from) {
    const src = await prisma.rolePermission.findMany({ where: { departmentId: from } });
    await prisma.rolePermission.createMany({ data: src.map((p) => ({ roleId: p.roleId, departmentId: d.id, module: p.module, action: p.action })) });
  }
  refreshAll();
  redirect(`/settings?dept=${d.id}#departments`);
}

export async function updateDepartment(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePerm("settings.manage");
  const id = str(form, "id");
  const name = str(form, "name");
  const reportDeadline = str(form, "reportDeadline");
  const active = str(form, "active") === "1";
  const countBy = str(form, "countBy") === "supervisor" ? "supervisor" : "staff";
  if (!name || name.length > 60) return { error: "Type a department name." };
  if (!TIME.test(reportDeadline)) return { error: "Report deadline: use a time like 21:00." };
  const clash = await prisma.department.findFirst({ where: { name, id: { not: id } } });
  if (clash) return { error: `${name} already exists.` };
  await prisma.$transaction([
    prisma.department.update({ where: { id }, data: { name, reportDeadline, active } }),
    prisma.setting.upsert({ where: { key: COUNT_BY_KEY(id) }, update: { value: countBy }, create: { key: COUNT_BY_KEY(id), value: countBy } }),
  ]);
  refreshAll();
  return { ok: "Saved." };
}

/** Add or change one score point of a department. */
export async function saveCriterion(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePerm("settings.manage");
  const id = str(form, "id");
  const departmentId = str(form, "departmentId");
  const name = str(form, "name");
  const type = str(form, "type");
  const weight = num(form, "weight");
  const position = num(form, "position") || 0;
  const active = str(form, "active") !== "0";
  if (!(await prisma.department.findUnique({ where: { id: departmentId } }))) return { error: "Unknown department." };
  if (!name || name.length > 60) return { error: "Type the point's name." };
  if (!isCriterionType(type)) return { error: "Choose how the point is scored." };
  if (!Number.isInteger(weight) || weight < 0 || weight > 100) return { error: "Weight: a whole number from 0 to 100." };
  let config: Record<string, number> = {};
  if (type === "dailyKpi") {
    const target = num(form, "target");
    const lowDayBelow = num(form, "lowDayBelow");
    if (!Number.isInteger(target) || !Number.isInteger(lowDayBelow) || lowDayBelow < 1 || target <= lowDayBelow) return { error: "The visit target must be higher than the low-day limit." };
    config = { target, lowDayBelow };
  } else if (type === "quiz") {
    const passPct = num(form, "passPct");
    if (!Number.isInteger(passPct) || passPct < 1 || passPct > 100) return { error: "Pass mark: 1 to 100%." };
    config = { passPct };
  }
  const data = { name, type, weight, position, active, hint: str(form, "hint").slice(0, 120), config: JSON.stringify(config) };
  if (id) {
    const c = await prisma.criterion.findUnique({ where: { id } });
    if (!c || c.departmentId !== departmentId) return { error: "Unknown point." };
    if (c.type !== type && (await prisma.weeklyScore.count({ where: { criterionId: id } })) > 0)
      return { error: "This point already has scores, so how it is scored can't change. Add a new point instead." };
    await prisma.criterion.update({ where: { id }, data });
  } else {
    await prisma.criterion.create({ data: { ...data, departmentId } });
  }
  refreshAll();
  return { ok: `${name} saved. Months already sent keep the score they were sent with.` };
}

export async function saveJobType(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePerm("settings.manage");
  const id = str(form, "id");
  const departmentId = str(form, "departmentId");
  const name = str(form, "name");
  const active = str(form, "active") !== "0";
  if (!name || name.length > 40) return { error: "Type the job type." };
  const clash = await prisma.jobType.findFirst({ where: { departmentId, name, ...(id ? { id: { not: id } } : {}) } });
  if (clash) return { error: `${name} already exists.` };
  if (id) await prisma.jobType.update({ where: { id }, data: { name, active } });
  else await prisma.jobType.create({ data: { departmentId, name } });
  refreshAll();
  return { ok: "Saved." };
}

/* ---------- Settings: roles and permissions ---------- */

/** Someone active must always hold the built-in Admin role for all departments (it always keeps Setup), or nobody could fix access. */
async function assertSettingsAdminRemains() {
  const n = await prisma.userRole.count({ where: { departmentId: null, user: { active: true }, role: { isSystem: true, name: "Admin" } } });
  if (n === 0) throw new Error("At least one active person must keep the Admin role for all departments.");
}

export async function addRole(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePerm("settings.manage");
  const name = str(form, "name");
  if (!name || name.length > 60) return { error: "Type the role's name." };
  if (await prisma.role.findUnique({ where: { name } })) return { error: `${name} already exists.` };
  const copyFrom = str(form, "copyFrom");
  const src = copyFrom ? await prisma.rolePermission.findMany({ where: { roleId: copyFrom } }) : [];
  const r = await prisma.role.create({ data: { name, permissions: { create: src.map((p) => ({ departmentId: p.departmentId, module: p.module, action: p.action })) } } });
  refreshAll();
  redirect(`/settings/roles?role=${r.id}`);
}

export async function renameRole(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePerm("settings.manage");
  const roleId = str(form, "roleId");
  const role = await prisma.role.findUnique({ where: { id: roleId } });
  if (!role) return { error: "Unknown role." };
  const name = str(form, "name");
  if (role.isSystem) return { error: "Built-in roles keep their name." };
  if (!name || name.length > 60) return { error: "Type the role's name." };
  if (name !== role.name && (await prisma.role.findUnique({ where: { name } }))) return { error: `${name} already exists.` };
  await prisma.role.update({ where: { id: roleId }, data: { name } });
  refreshAll();
  return { ok: "Renamed." };
}

/** Save one role's ticks in one department (Setup → Roles → role → department). `permissions`: "module.action". */
export async function saveRoleDeptPermissions(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePerm("settings.manage");
  const roleId = str(form, "roleId");
  const departmentId = str(form, "departmentId");
  const [role, dept] = await Promise.all([prisma.role.findUnique({ where: { id: roleId } }), prisma.department.findUnique({ where: { id: departmentId } })]);
  if (!role) return { error: "Unknown role." };
  if (!dept) return { error: "Unknown department." };
  const perms = [...new Set(form.getAll("permissions").map(String))].map((p) => p.split(".")).filter(([m, a]) => isValidPermission(m, a));
  // The built-in Admin always keeps Setup
  if (role.isSystem && role.name === "Admin" && !perms.some(([m, a]) => m === "settings" && a === "manage")) perms.push(["settings", "manage"]);
  await prisma.$transaction([
    prisma.rolePermission.deleteMany({ where: { roleId, departmentId } }),
    prisma.rolePermission.createMany({ data: perms.map(([module, action]) => ({ roleId, departmentId, module, action })) }),
  ]);
  refreshAll();
  return { ok: `${role.name} in ${dept.name} saved. People with this role get it straight away.` };
}

export async function deleteRole(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePerm("settings.manage");
  const id = str(form, "roleId");
  const role = await prisma.role.findUnique({ where: { id }, include: { _count: { select: { userRoles: true } } } });
  if (!role) return { error: "Unknown role." };
  if (role.isSystem) return { error: "Built-in roles can't be deleted." };
  if (role._count.userRoles > 0) return { error: `${role._count.userRoles} people still have this role. Remove it from them first.` };
  await prisma.role.delete({ where: { id } });
  refreshAll();
  redirect("/settings/roles");
}

/* ---------- Settings: users ---------- */

/** Add a login (for people who are not staff, e.g. supervisors) with a first role. Staff logins are made on the staff page. */
export async function addUser(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePerm("settings.manage");
  const name = str(form, "name");
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const roleId = str(form, "roleId");
  const departmentId = str(form, "departmentId") || null;
  if (!name || !email) return { error: "Type a name and an email." };
  if (!isEmail(email)) return { error: "That doesn't look like an email address." };
  if (password.length < 6) return { error: "Password must be at least 6 characters." };
  if (await prisma.user.findUnique({ where: { email } })) return { error: `${email} already has a login.` };
  const role = await prisma.role.findUnique({ where: { id: roleId } });
  if (!role) return { error: "Choose a role." };
  if (role.isSystem && role.name === "Staff") return { error: "Staff logins are made on the staff member's page." };
  if (departmentId && !(await getDept(departmentId))) return { error: "Unknown department." };
  await prisma.user.create({ data: { name, email, passwordHash: hashPassword(password), roles: { create: { roleId, departmentId } } } });
  refreshAll();
  return { ok: `${name} added as ${role.name}.` };
}

/** Give a person one more role (for one department, or all). */
export async function addUserRole(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePerm("settings.manage");
  const userId = str(form, "userId");
  const roleId = str(form, "roleId");
  const departmentId = str(form, "departmentId") || null;
  const role = await prisma.role.findUnique({ where: { id: roleId } });
  if (!role) return { error: "Choose a role." };
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { error: "Unknown user." };
  if (role.name === "Staff" && role.isSystem && !user.staffId) return { error: "The Staff role is for staff members. Create their login on the staff page." };
  if (departmentId && !(await getDept(departmentId))) return { error: "Unknown department." };
  const dup = await prisma.userRole.findFirst({ where: { userId, roleId, departmentId } });
  if (dup) return { error: "They already have this role." };
  await prisma.userRole.create({ data: { userId, roleId, departmentId } });
  refreshAll();
  return { ok: "Role added." };
}

export async function removeUserRole(id: string) {
  await requirePerm("settings.manage");
  const ur = await prisma.userRole.findUniqueOrThrow({ where: { id } });
  const count = await prisma.userRole.count({ where: { userId: ur.userId } });
  if (count <= 1) throw new Error("Everyone needs at least one role. Turn the login off instead.");
  await prisma.userRole.delete({ where: { id } });
  try {
    await assertSettingsAdminRemains();
  } catch (e) {
    await prisma.userRole.create({ data: { id: ur.id, userId: ur.userId, roleId: ur.roleId, departmentId: ur.departmentId } });
    throw e;
  }
  refreshAll();
}

/** Turn a login on or off. Off = can't sign in, and is signed out now. */
export async function setUserActive(id: string, active: boolean) {
  const me = await requirePerm("settings.manage");
  if (id === me.id) throw new Error("You can't turn off your own account.");
  await prisma.user.update({ where: { id }, data: { active } });
  if (!active) {
    try {
      await assertSettingsAdminRemains();
    } catch (e) {
      await prisma.user.update({ where: { id }, data: { active: true } });
      throw e;
    }
    await prisma.session.deleteMany({ where: { userId: id } });
  }
  refreshAll();
}

export async function resetUserPassword(_prev: FormState, form: FormData): Promise<FormState> {
  await requirePerm("settings.manage");
  const id = str(form, "id");
  const password = String(form.get("password") ?? "");
  if (password.length < 6) return { error: "At least 6 characters." };
  await prisma.user.update({ where: { id }, data: { passwordHash: hashPassword(password), ...UNLOCK } });
  await prisma.session.deleteMany({ where: { userId: id } });
  refreshAll();
  return { ok: "Password changed and account unlocked. They were signed out." };
}

/** Admin unlocks an account that was locked after 5 wrong passwords (keeps the same password). */
export async function unlockUser(id: string) {
  await requirePerm("settings.manage");
  await prisma.user.update({ where: { id }, data: UNLOCK });
  refreshAll();
}

/** Any signed-in user changes their own password. Other sessions are signed out; this one stays. */
export async function changeMyPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await getUser();
  if (!me) return { error: "Please sign in again." };
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
  if (!verifyPassword(current, user.passwordHash)) return { error: "Your current password is wrong." };
  if (next.length < 6) return { error: "New password must be at least 6 characters." };
  if (next !== String(form.get("confirm") ?? "")) return { error: "The new passwords don't match." };
  await prisma.user.update({ where: { id: me.id }, data: { passwordHash: hashPassword(next) } });
  await prisma.session.deleteMany({ where: { userId: me.id } });
  await startSession(me.id);
  return { ok: "Password changed." };
}
