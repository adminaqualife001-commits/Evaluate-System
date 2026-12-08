/* Mock data for testing. Dates are relative to today, so the app always has:
 *  - Service (10 staff): this month in progress, last month with the design's sample numbers
 *    (Staff C 60 with a review request, etc.), 4 older months signed for history and trends.
 *  - Technician (3 staff): its own score points, job types and a lighter history, to show departments.
 *  - Built-in roles (Admin, Supervisor, Staff), a custom "Manager (view only)" role, and one person with two roles.
 * Used by `npm run db:seed` and by the "Test data" page. */
import type { PrismaClient } from "@prisma/client";
import { avg1, finalScore, kpiFromLowDays } from "./scoring";
import { saturdayOf, weeksOfMonth } from "./dates";
import { hashPassword } from "./password";
import { SYSTEM_ROLES } from "./modules";

/** Test logins created with the mock data. Test values only — never use these for real accounts. */
export const TEST_ADMIN = { email: "admin@evaluate.test", password: "admin123", name: "System Admin" };
export const TEST_SUPERVISOR = { email: "supervisor@evaluate.test", password: "supervisor123", name: "Service Supervisor" };
export const TEST_MANAGER = { email: "manager@evaluate.test", password: "manager123", name: "Operations Manager" };
export const TEST_STAFF_PASSWORD = "staff123";
/** Test staff email, e.g. Staff A → staff.a@evaluate.test (.test is a reserved, non-routable domain). */
export const staffEmail = (name: string) => `${name.toLowerCase().replace(/\s+/g, ".")}@evaluate.test`;

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const key = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;
const shift = (y: number, m: number, by: number) => {
  const t = y * 12 + (m - 1) + by;
  return { y: Math.floor(t / 12), m: (t % 12) + 1 };
};
/** Local clock time on a stored day (days are stored as 00:00 UTC of the local calendar day). */
const at = (d: Date, h: number, m: number) => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m);

/** Working days (Mon–Sat) of a month, up to an optional last day. */
function workDays(y: number, m: number, upTo?: number) {
  const last = upTo ?? new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out: Date[] = [];
  for (let d = 1; d <= last; d++) if (utc(y, m, d).getUTCDay() !== 0) out.push(utc(y, m, d));
  return out;
}

/** Visit counts with exactly `low` low days spread through the month, averaging near `avg`. */
function visitCounts(n: number, avg: number, low: number, seed: number, lowBelow = 5) {
  const base = Math.round(avg);
  const pattern = [base, base + 1, base, base - 1, base, base + 1, base];
  const counts = Array.from({ length: n }, (_, i) => Math.max(lowBelow, pattern[(i + seed) % pattern.length]));
  for (let k = 0; k < Math.min(low, n); k++) counts[Math.floor(((k + 0.5) * n) / low) % n] = Math.max(0, lowBelow - 1 - (k % 2));
  return counts;
}

const clamp = (v: number) => Math.max(1, Math.min(5, v));

// topic → department name (null = shared by all departments) and [question, options, correct index]
export const TOPICS: Record<string, { dept: string | null; qs: [string, string[], number][] }> = {
  "Water filter basics": {
    dept: "Service",
    qs: [
      ["What do you check first at the customer house?", ["The water supply and the old filter", "The customer's bill", "The kitchen lights", "The roof"], 0],
      ["How do you turn off the water safely?", ["Pull out the pipe", "Close the main valve, then open a tap", "Ask the customer to do it", "Turn off the electricity"], 1],
      ["When should a filter be changed?", ["Only when it breaks", "Every 2 years", "Every 6 months, or when water flow drops", "Every week"], 2],
      ["What do you tell the customer after the job?", ["Nothing", "Only the price", "What was done and when to change next", "The next customer's address"], 2],
      ["How do you check for leaks?", ["Look quickly and leave", "Dry the joints, run water 2 minutes, check again", "Ask the customer later", "Shake the pipes"], 1],
    ],
  },
  "Customer greeting": {
    dept: "Service",
    qs: [
      ["What do you do first when you arrive?", ["Greet the customer and say your name and company", "Start working right away", "Call the office", "Ask for payment"], 0],
      ["What must you wear at every visit?", ["Any clean shirt", "Uniform and ID badge", "Only the cap", "Nothing special"], 1],
      ["Before entering the house you should…", ["Walk straight in", "Ask permission and remove or cover your shoes", "Wait in the car", "Call the supervisor"], 1],
      ["If the customer is angry, you should…", ["Argue back", "Leave the house", "Listen calmly, then explain what you will do", "Ignore them"], 2],
      ["How do you end the visit?", ["Leave quietly", "Thank the customer and leave the area clean", "Ask for a tip", "Close the door loudly"], 1],
    ],
  },
  "Explaining the price": {
    dept: "Service",
    qs: [
      ["When do you tell the customer the price?", ["After the work is done", "Before starting the work", "Never", "Only if they ask twice"], 1],
      ["What should the price include?", ["Parts and labour, clearly listed", "Only the parts", "A round number", "Whatever you think"], 0],
      ["The customer says it is too expensive. You…", ["Lower the price yourself", "Explain each part and offer the official options", "Leave", "Tell them to call the office"], 1],
      ["Where do you write the final price?", ["On your hand", "On the official receipt", "In a text message", "Nowhere"], 1],
      ["How do you explain the warranty?", ["Skip it", "Say 'it is fine'", "Tell how long it lasts and what it covers", "Tell them to read online"], 2],
    ],
  },
  "Safety at work": {
    dept: null,
    qs: [
      ["Before using a drill you should…", ["Check the cable and wear glasses", "Use it right away", "Ask the customer to hold it", "Remove the guard"], 0],
      ["Where do you put tools during the job?", ["On the floor anywhere", "In the tool bag or on a cloth", "On the customer's sofa", "In the sink"], 1],
      ["If you see a wet electrical socket you…", ["Touch it to check", "Keep working", "Turn off power and tell the customer", "Cover it with tape"], 2],
    ],
  },
  "Pump installation": {
    dept: "Technician",
    qs: [
      ["Before installing a pump you check…", ["The power supply and the pipe size", "The customer's phone", "The weather", "Nothing"], 0],
      ["How tight should the pipe joints be?", ["As tight as possible", "Hand tight, then a quarter turn with the tool", "Loose", "Glued"], 1],
      ["After installing you must…", ["Leave", "Run the pump, check pressure and leaks", "Ask for a tip", "Turn off the water"], 1],
      ["Which tool tests the voltage?", ["Hammer", "Multimeter", "Tape", "Spanner"], 1],
    ],
  },
};

// Service: name, last month [dress, training, service], last month avg visits, low days, last month status
const STAFF: [string, [number, number, number], number, number, string][] = [
  ["Staff A", [5, 4, 4], 7.1, 1, "SIGNED"],
  ["Staff B", [4, 5, 5], 7.4, 0, "SIGNED"],
  ["Staff C", [4, 3, 3], 6.3, 3, "REVIEW_REQUESTED"],
  ["Staff D", [3, 2, 4], 6.5, 0, "SENT"],
  ["Staff E", [4, 4, 4], 6.4, 2, "SENT"],
  ["Staff F", [5, 3, 4], 6.8, 1, "SIGNED"],
  ["Staff G", [5, 5, 4], 7.3, 0, "SIGNED"],
  ["Staff H", [3, 4, 3], 5.9, 4, "SENT"],
  ["Staff I", [4, 4, 5], 6.9, 1, "SIGNED"],
  ["Staff J", [4, 2, 3], 5.6, 5, "SENT"],
];
// Technician: name, last month [safety, training, repair quality], avg jobs/day, low days, last month status
const TECHS: [string, [number, number, number], number, number, string][] = [
  ["Tech A", [5, 4, 4], 5.2, 0, "SIGNED"],
  ["Tech B", [3, 3, 4], 4.4, 2, "SENT"],
  ["Tech Lead", [5, 5, 5], 5.6, 0, "SIGNED"],
];

const RIGHT_OF_10: Record<number, number> = { 5: 10, 4: 8, 3: 6, 2: 4, 1: 2 };
// This month's quiz: correct out of 5 (null = not answered yet → test the quiz link)
const QUIZ: Record<string, number | null> = { "Staff A": 4, "Staff B": 5, "Staff C": 3, "Staff D": 2, "Staff E": 4, "Staff F": 3, "Staff G": 5, "Staff H": 3, "Staff I": null, "Staff J": null };
// This month's face-to-face marks (Staff D left empty → test entering it)
const F2F: Record<string, number[]> = { "Staff A": [1, 1, 1, 0, 1], "Staff B": [1, 1, 1, 1, 1], "Staff C": [1, 0, 0, 1, 0] };
// This week's checks already done (the rest are left to test the weekly check): [dress, service]
const THIS_WEEK: Record<string, [number, number]> = { "Staff A": [5, 4], "Staff B": [4, 5], "Staff G": [5, 4], "Staff I": [4, 5] };
// Small week-to-week changes for older months; they cancel out over 4 weeks
const WEEK_WOBBLE = [0, 1, -1, 0, 0];
const WEEK_NOTES = ["", "ID badge missing on Tuesday", "", "Customer praised the explanation", ""];

const SERVICE_JOBS = ["Filter change", "Install", "Repair", "Check-up", "Other"];
const TECH_JOBS = ["Pump install", "Repair", "Inspection", "Pipe work"];
const AREAS = ["Toul Kork", "BKK1", "Sen Sok", "Chamkar Mon", "Daun Penh", "Russey Keo", "Mean Chey", "Chbar Ampov"];

type Weights = { id: string; weight: number }[];

export async function loadMockData(prisma: PrismaClient, today = new Date()) {
  // Everything except sessions and the test Admin/Supervisor/Manager logins (so whoever resets stays signed in).
  await prisma.answer.deleteMany();
  await prisma.quizAssignment.deleteMany();
  await prisma.trainingAttendance.deleteMany();
  await prisma.training.deleteMany();
  await prisma.question.deleteMany();
  await prisma.topic.deleteMany();
  await prisma.monthlyEvaluation.deleteMany();
  await prisma.weeklyScore.deleteMany();
  await prisma.dailyReport.deleteMany();
  await prisma.dayOff.deleteMany();
  await prisma.user.deleteMany({ where: { staffId: { not: null } } });
  await prisma.staff.deleteMany();
  await prisma.userRole.deleteMany();
  await prisma.department.deleteMany();
  await prisma.role.deleteMany();

  const Y = today.getFullYear(), M = today.getMonth() + 1, D = today.getDate();
  const todayUTC = utc(Y, M, D);
  const last = shift(Y, M, -1);
  const thisMonth = key(Y, M);
  const split = (p: string) => ({ module: p.split(".")[0], action: p.split(".")[1] });

  // ---------- Roles ----------
  const roles: Record<string, string> = {};
  // Ticks are per department, so they are given after the departments exist (below)
  const roleTicks: [string, string[]][] = [];
  for (const r of SYSTEM_ROLES) {
    roles[r.name] = (await prisma.role.create({ data: { name: r.name, isSystem: true } })).id;
    roleTicks.push([roles[r.name], r.permissions]);
  }
  const viewOnly = ["dashboard.view", "dailyReport.view", "weeklyCheck.view", "training.view", "quiz.view", "reference.view", "staff.view", "reports.view"];
  roles.Manager = (await prisma.role.create({ data: { name: "Manager (view only)" } })).id;
  roleTicks.push([roles.Manager, viewOnly]);

  // ---------- Departments, score points, job types ----------
  const mkDept = async (name: string, points: { name: string; type: string; weight: number; config?: object; hint: string }[], jobs: string[]) => {
    const d = await prisma.department.create({
      data: {
        name,
        jobTypes: { create: jobs.map((j) => ({ name: j })) },
        criteria: { create: points.map((p, i) => ({ name: p.name, type: p.type, weight: p.weight, hint: p.hint, position: i + 1, config: JSON.stringify(p.config ?? {}) })) },
      },
      include: { criteria: true, jobTypes: true },
    });
    return {
      id: d.id,
      crit: Object.fromEntries(d.criteria.map((c) => [c.name, c.id])) as Record<string, string>,
      jobs: d.jobTypes.map((j) => j.id),
      weights: d.criteria.map((c) => ({ id: c.id, weight: c.weight })) as Weights,
    };
  };
  const svc = await mkDept(
    "Service",
    [
      { name: "Training", type: "quiz", weight: 25, config: { passPct: 60 }, hint: "Face-to-face checks and quizzes" },
      { name: "Dress", type: "weeklyCheck", weight: 25, hint: "Uniform, ID badge, clean and tidy" },
      { name: "Customer service", type: "weeklyCheck", weight: 25, hint: "How they served customers this week" },
      { name: "Daily KPI", type: "dailyKpi", weight: 25, config: { target: 7, lowDayBelow: 5 }, hint: "Done visits per day" },
    ],
    SERVICE_JOBS,
  );
  const tech = await mkDept(
    "Technician",
    [
      { name: "Training", type: "quiz", weight: 20, config: { passPct: 70 }, hint: "Technical quizzes" },
      { name: "Safety", type: "weeklyCheck", weight: 30, hint: "Safety gear and safe work" },
      { name: "Repair quality", type: "weeklyCheck", weight: 30, hint: "Checked on site by the lead" },
      { name: "Daily jobs", type: "dailyKpi", weight: 20, config: { target: 5, lowDayBelow: 3 }, hint: "Done jobs per day" },
    ],
    TECH_JOBS,
  );
  const S = svc.crit, T = tech.crit;
  // Same ticks in both departments to start with (change them per department in Setup → Roles)
  await prisma.rolePermission.createMany({
    data: [svc.id, tech.id].flatMap((departmentId) => roleTicks.flatMap(([roleId, ticks]) => ticks.map((t) => ({ roleId, departmentId, ...split(t) })))),
  });

  // ---------- Logins ----------
  const login = async (who: { email: string; password: string; name: string }, list: [string, string | null][]) => {
    const u = await prisma.user.upsert({
      where: { email: who.email },
      update: { failedLogins: 0, lockedAt: null, active: true }, // a reset also unlocks the test accounts
      create: { email: who.email, name: who.name, passwordHash: hashPassword(who.password) },
    });
    await prisma.userRole.createMany({ data: list.map(([roleId, departmentId]) => ({ userId: u.id, roleId, departmentId })) });
  };
  await login(TEST_ADMIN, [[roles.Admin, null]]);
  await login(TEST_SUPERVISOR, [[roles.Supervisor, svc.id]]);
  await login(TEST_MANAGER, [[roles.Manager, null]]);

  const staffHash = hashPassword(TEST_STAFF_PASSWORD);
  const mkStaff = (name: string, deptId: string, extra: [string, string][] = []) =>
    prisma.staff.create({
      data: {
        name,
        departmentId: deptId,
        user: {
          create: {
            email: staffEmail(name),
            name,
            passwordHash: staffHash,
            roles: { create: [[roles.Staff, deptId] as [string, string], ...extra].map(([roleId, departmentId]) => ({ roleId, departmentId })) },
          },
        },
      },
    });
  const staff = [];
  for (const [name] of STAFF) staff.push(await mkStaff(name, svc.id));
  const techs = [];
  // Tech Lead is staff in Technician AND its supervisor: two roles, switch between them
  for (const [name] of TECHS) techs.push(await mkStaff(name, tech.id, name === "Tech Lead" ? [[roles.Supervisor, tech.id]] : []));
  const by = Object.fromEntries([...staff, ...techs].map((s) => [s.name, s]));

  // ---------- Topics and questions ----------
  const topics: Record<string, { id: string; questions: { id: string; correctIndex: number }[] }> = {};
  let qi = 0;
  for (const [name, t] of Object.entries(TOPICS)) {
    const row = await prisma.topic.create({ data: { name, departmentId: t.dept === "Service" ? svc.id : t.dept === "Technician" ? tech.id : null } });
    const created = [];
    for (const [text, [a, b, c, d], correctIndex] of t.qs) {
      created.push(await prisma.question.create({ data: { topicId: row.id, text, optionA: a, optionB: b, optionC: c, optionD: d, correctIndex, createdAt: new Date(Date.UTC(Y - 1, 0, 1, 0, qi++)) } }));
    }
    topics[name] = { id: row.id, questions: created };
  }

  /** Weekly scores for two weekly points of one person in one month; returns the month averages. */
  const weekly = async (staffId: string, month: string, c1: string, v1: number, c2: string, v2: number, wobble: boolean, onlyUpTo?: Date) => {
    const weeks = weeksOfMonth(month).filter((w) => !onlyUpTo || saturdayOf(w) <= onlyUpTo);
    const a = weeks.map((_, k) => clamp(v1 + (wobble ? WEEK_WOBBLE[k] : 0)));
    const b = weeks.map((_, k) => clamp(v2 - (wobble ? WEEK_WOBBLE[k] : 0)));
    await prisma.weeklyScore.createMany({
      data: weeks.flatMap((weekStart, k) => [
        { staffId, criterionId: c1, weekStart, month, score: a[k], comment: wobble ? WEEK_NOTES[k] : "" },
        { staffId, criterionId: c2, weekStart, month, score: b[k], comment: wobble ? WEEK_NOTES[k] : "" },
      ]),
    });
    return { a: avg1(a), b: avg1(b), weeks: weeks.length };
  };

  /** Count-only reports (sent in the afternoon, no visit list) for older days. */
  const reports = (staffId: string, days: Date[], counts: number[]) =>
    prisma.dailyReport.createMany({ data: days.map((date, k) => ({ staffId, date, doneCount: counts[k], submittedAt: at(date, 17, 15 + (k % 30)) })) });

  /** A month's evaluation with its point rows, sent (and maybe signed) on the 1st of the next month. */
  const evaluation = async (
    s: { id: string; name: string },
    deptName: string,
    month: string,
    points: [string, number | null, string][],
    weights: Weights,
    status: string,
    extra: { comment?: string; reviewComment?: string | null; sentOn: Date },
  ) => {
    const v = Object.fromEntries(points.map(([id, val]) => [id, val]));
    const ev = await prisma.monthlyEvaluation.create({
      data: {
        staffId: s.id,
        month,
        final: finalScore(weights.map((w) => ({ value: v[w.id], weight: w.weight }))),
        status,
        comment: extra.comment ?? "",
        reviewComment: extra.reviewComment ?? null,
        reviewAt: extra.reviewComment ? todayUTC : null,
        scores: { create: points.map(([criterionId, score, detail]) => ({ criterionId, score, detail })) },
      },
    });
    const sentAt = new Date(extra.sentOn.getTime() + 9 * 36e5);
    const sup = deptName === "Service" ? TEST_SUPERVISOR.name : "Tech Lead";
    const logs = [{ action: "SENT", byName: sup, byRole: `Supervisor · ${deptName}`, createdAt: sentAt, reason: null as string | null }];
    if (status === "SIGNED") logs.push({ action: "SIGNED", byName: s.name, byRole: `Staff · ${deptName}`, createdAt: new Date(sentAt.getTime() + 5 * 36e5), reason: null });
    if (status === "REVIEW_REQUESTED")
      logs.push({ action: "REVIEW_REQUESTED", byName: s.name, byRole: `Staff · ${deptName}`, createdAt: new Date(sentAt.getTime() + 6 * 36e5), reason: extra.reviewComment ?? null });
    await prisma.evaluationLog.createMany({ data: logs.map((l) => ({ ...l, evaluationId: ev.id })) });
  };

  // ---------- Service: 4 older months, signed (history) ----------
  for (let back = 5; back >= 2; back--) {
    const { y, m } = shift(Y, M, -back);
    const days = workDays(y, m);
    const next = shift(y, m, 1);
    for (const [i, [name, [dress, tr, service], avg, low]] of STAFF.entries()) {
      const wobble = ((i + back) % 3) - 1; // -1, 0, +1 so history moves a little
      const l = Math.max(0, low + (wobble < 0 ? -1 : 0));
      await reports(by[name].id, days, visitCounts(days.length, avg - wobble * 0.2, l, i + back));
      const t = clamp(tr + (back % 2 ? wobble : 0)), dr = clamp(dress - (wobble > 0 ? 1 : 0)), sv = clamp(service + (back === 2 && name === "Staff C" ? 1 : 0));
      const w = await weekly(by[name].id, key(y, m), S.Dress, dr, S["Customer service"], sv, true);
      await evaluation(
        by[name],
        "Service",
        key(y, m),
        [
          [S.Training, t, "From the month's trainings and quizzes"],
          [S.Dress, w.a, `Average of ${w.weeks} weekly checks`],
          [S["Customer service"], w.b, `Average of ${w.weeks} weekly checks`],
          [S["Daily KPI"], kpiFromLowDays(l), `${days.length} days · ${l} low days (below 5)`],
        ],
        svc.weights,
        "SIGNED",
        { sentOn: utc(next.y, next.m, 1) },
      );
    }
  }

  // ---------- Service: last month, the design's sample numbers ----------
  const lastDays = workDays(last.y, last.m);
  const lastTrainings = [
    { topic: "Explaining the price", date: utc(last.y, last.m, 4) },
    { topic: "Customer greeting", date: utc(last.y, last.m, 18) },
  ];
  const tIds: string[] = [];
  for (const lt of lastTrainings) {
    const t = await prisma.training.create({
      data: { topicId: topics[lt.topic].id, date: lt.date, trainer: TEST_SUPERVISOR.name, attendances: { create: staff.map((s) => ({ staffId: s.id, attended: true })) } },
    });
    tIds.push(t.id);
  }
  for (const [i, [name, [dress, tr, service], avg, low, status]] of STAFF.entries()) {
    const s = by[name];
    await reports(s.id, lastDays, visitCounts(lastDays.length, avg, low, i));
    let right = RIGHT_OF_10[tr];
    for (const [ti, lt] of lastTrainings.entries()) {
      await prisma.answer.createMany({ data: topics[lt.topic].questions.map((q) => ({ staffId: s.id, questionId: q.id, trainingId: tIds[ti], correct: right-- > 0, createdAt: lt.date })) });
    }
    const w = await weekly(s.id, key(last.y, last.m), S.Dress, dress, S["Customer service"], service, false); // equal weeks keep the design's numbers exact
    await evaluation(
      s,
      "Service",
      key(last.y, last.m),
      [
        [S.Training, tr, `${RIGHT_OF_10[tr]} of 10 correct (${RIGHT_OF_10[tr] * 10}%)`],
        [S.Dress, dress, `Average of ${w.weeks} weekly checks`],
        [S["Customer service"], service, `Average of ${w.weeks} weekly checks`],
        [S["Daily KPI"], kpiFromLowDays(low), `${lastDays.length} days · ${low} low days (below 5)`],
      ],
      svc.weights,
      status,
      {
        comment: name === "Staff C" ? "Friendly, but forgot to explain the warranty. ID badge missing once." : "",
        reviewComment: status === "REVIEW_REQUESTED" ? "Two low days were when my motorbike was being repaired." : null,
        sentOn: utc(Y, M, 1),
      },
    );
  }

  // ---------- Technician: last month ----------
  for (const [i, [name, [safety, tr, quality], avg, low, status]] of TECHS.entries()) {
    const s = by[name];
    await reports(s.id, lastDays, visitCounts(lastDays.length, avg, low, i, 3));
    const w = await weekly(s.id, key(last.y, last.m), T.Safety, safety, T["Repair quality"], quality, i === 1);
    await evaluation(
      s,
      "Technician",
      key(last.y, last.m),
      [
        [T.Training, tr, "From the month's quizzes"],
        [T.Safety, w.a, `Average of ${w.weeks} weekly checks`],
        [T["Repair quality"], w.b, `Average of ${w.weeks} weekly checks`],
        [T["Daily jobs"], kpiFromLowDays(low), `${lastDays.length} days · ${low} low days (below 3)`],
      ],
      tech.weights,
      status,
      { sentOn: utc(Y, M, 1) },
    );
  }

  // ---------- This month (in progress) ----------
  const nowDays = workDays(Y, M, D);
  const todayCounts = [7, 8, 4, 6, 7, 7, 8, 5, 7, 4];
  const counts: Record<string, [Date, number][]> = {};
  for (const [i, s] of staff.entries()) {
    const days = i >= 8 ? nowDays.filter((d) => d.getTime() !== todayUTC.getTime()) : nowDays; // Staff I and J: today not sent yet
    const c = visitCounts(days.length, STAFF[i][2], Math.min(STAFF[i][3], Math.floor(days.length / 6)), i + 1);
    counts[s.id] = days.map((d, k) => [d, d.getTime() === todayUTC.getTime() ? todayCounts[i] : c[k]]);
  }
  for (const [i, s] of techs.entries()) {
    const c = visitCounts(nowDays.length, TECHS[i][2], Math.min(TECHS[i][3], Math.floor(nowDays.length / 6)), i + 2, 3);
    counts[s.id] = nowDays.map((d, k) => [d, c[k]]);
  }

  const wf = topics["Water filter basics"];
  const training = await prisma.training.create({
    data: {
      topicId: wf.id,
      date: todayUTC,
      trainer: TEST_SUPERVISOR.name,
      attendances: { create: ["Staff A", "Staff B", "Staff C", "Staff D", "Staff E"].map((n) => ({ staffId: by[n].id, attended: n !== "Staff E" })) },
    },
  });
  for (const [name, marks] of Object.entries(F2F)) {
    await prisma.answer.createMany({ data: wf.questions.map((q, k) => ({ staffId: by[name].id, questionId: q.id, trainingId: training.id, correct: marks[k] === 1, createdAt: todayUTC })) });
  }

  const quiz = async (topic: { id: string; questions: { id: string; correctIndex: number }[] }, staffId: string, score: number | null, sentAt: Date, dueDate: Date, answeredAt: Date | null) => {
    const qz = await prisma.quizAssignment.create({ data: { topicId: topic.id, staffId, sentAt, dueDate, answeredAt, score, total: score == null ? null : topic.questions.length } });
    if (score == null || !answeredAt) return;
    await prisma.answer.createMany({
      data: topic.questions.map((q, k) => ({ staffId, questionId: q.id, quizId: qz.id, chosen: k < score ? q.correctIndex : (q.correctIndex + 1) % 4, correct: k < score, createdAt: answeredAt })),
    });
  };
  const due = new Date(todayUTC.getTime() + 7 * 864e5);
  for (const [idx, [name, score]] of Object.entries(QUIZ).entries()) {
    await quiz(wf, by[name].id, score, utc(Y, M, 1), due, score == null ? null : utc(Y, M, Math.max(1, D - (idx % 2))));
  }
  // Technicians: this month's pump quiz (Tech B not answered yet)
  const pump = topics["Pump installation"];
  await quiz(pump, by["Tech A"].id, 3, utc(Y, M, 1), due, utc(Y, M, Math.max(1, D - 1)));
  await quiz(pump, by["Tech Lead"].id, 4, utc(Y, M, 1), due, utc(Y, M, Math.max(1, D - 1)));
  await quiz(pump, by["Tech B"].id, null, utc(Y, M, 1), due, null);

  // Last month's "Customer greeting" quiz: Staff D answered after the due date (late), Staff J never answered (overdue)
  const cg = topics["Customer greeting"];
  const lateDue = utc(last.y, last.m, 20);
  await quiz(cg, by["Staff D"].id, 2, utc(last.y, last.m, 13), lateDue, utc(last.y, last.m, 24));
  await quiz(cg, by["Staff J"].id, null, utc(last.y, last.m, 13), lateDue, null);

  // This month's weekly checks: every week whose Saturday has passed, plus part of the current week
  for (const [i, s] of staff.entries()) await weekly(s.id, thisMonth, S.Dress, STAFF[i][1][0], S["Customer service"], STAFF[i][1][2], true, todayUTC);
  for (const [i, s] of techs.entries()) await weekly(s.id, thisMonth, T.Safety, TECHS[i][1][0], T["Repair quality"], TECHS[i][1][2], false, todayUTC);
  const currentWeek = weeksOfMonth(thisMonth).find((w) => w <= todayUTC && saturdayOf(w) > todayUTC);
  if (currentWeek) {
    await prisma.weeklyScore.createMany({
      data: Object.entries(THIS_WEEK).flatMap(([name, [dress, service]]) => [
        { staffId: by[name].id, criterionId: S.Dress, weekStart: currentWeek, month: thisMonth, score: dress },
        { staffId: by[name].id, criterionId: S["Customer service"], weekStart: currentWeek, month: thisMonth, score: service },
      ]),
    });
  }

  // ---------- Daily reports this month: visit lists for the last 2 weeks, count-only before that ----------
  // Special cases (Service):
  //  - Staff H, 3 days ago: no report, the supervisor entered the count → Missing, "Set by supervisor"
  //  - Staff E, yesterday: sent this morning → Late
  //  - Staff B, 2 days ago: sent at 21:40, after the 21:00 deadline → Late (same day)
  //  - Staff C, the last work day 4–6 days ago: on leave (Sick) → Day off, not counted for the KPI
  //  - Staff I and J, today: not sent yet
  const since = new Date(todayUTC.getTime() - 15 * 864e5);
  const leaveDay = [4, 5, 6].map((n) => new Date(todayUTC.getTime() - n * 864e5)).find((d) => d.getUTCDay() !== 0)!;
  await prisma.dayOff.create({ data: { staffId: by["Staff C"].id, date: leaveDay, reason: "Sick", byName: TEST_SUPERVISOR.name } });
  const daysAgo = (d: Date) => Math.round((todayUTC.getTime() - d.getTime()) / 864e5);
  let seq = 0;
  for (const s of [...staff, ...techs]) {
    const jobIds = s.departmentId === tech.id ? tech.jobs : svc.jobs;
    for (const [date, n] of counts[s.id]) {
      const ago = daysAgo(date);
      if (s.name === "Staff C" && date.getTime() === leaveDay.getTime()) continue; // on leave, no report
      if (s.name === "Staff H" && ago === 3) {
        await prisma.dailyReport.create({ data: { staffId: s.id, date, correctedCount: n, correctedBy: TEST_SUPERVISOR.name, correctedReason: "Phone broken, reported by call" } });
        continue;
      }
      const sent = s.name === "Staff E" && ago === 1 ? at(todayUTC, 8, 30) : s.name === "Staff B" && ago === 2 ? at(date, 21, 40) : at(date, 16 + (seq % 3), seq % 50);
      const submittedAt = new Date(Math.min(sent.getTime(), today.getTime() - 5 * 6e4)); // never in the future
      const withItems = date >= since;
      const notDone = withItems && seq % 3 === 0 ? 1 : 0;
      await prisma.dailyReport.create({
        data: {
          staffId: s.id,
          date,
          submittedAt,
          doneCount: n,
          note: withItems && seq % 11 === 0 ? "Heavy rain in the afternoon" : "",
          items: withItems
            ? {
                create: Array.from({ length: n + notDone }, (_, k) => ({
                  position: k,
                  customer: `Customer #${1000 + ((seq * 37 + k * 101) % 9000)}`,
                  area: AREAS[(seq + k) % AREAS.length],
                  jobTypeId: jobIds[(seq + k) % jobIds.length],
                  done: k < n,
                  note: k < n ? "" : "No one home, will come back tomorrow",
                })),
              }
            : undefined,
        },
      });
      seq++;
    }
  }

  return {
    departments: 2,
    staff: staff.length + techs.length,
    topics: Object.keys(TOPICS).length,
    months: 6,
    reports: await prisma.dailyReport.count(),
    answers: await prisma.answer.count(),
  };
}
