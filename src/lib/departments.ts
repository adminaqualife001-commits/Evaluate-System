import "server-only";
import { cache } from "react";
import { prisma } from "./db";
import { canIn, type CurrentUser } from "./access";
import { DEFAULT_KPI, DEFAULT_QUIZ, kpiConfig, quizConfig, type KpiConfig, type QuizConfig } from "./scoring";
import { CRITERION_TYPES, type CriterionType } from "./modules";

export type CritInfo = { id: string; name: string; type: CriterionType; weight: number; hint: string; position: number; config: string };

export type DeptInfo = {
  id: string;
  name: string;
  reportDeadline: string;
  /** Kinds of work used here: a module counts when any role has a tick for it in this department (Setup → Roles). */
  modules: string[];
  /** Some role here sends its own daily report (My daily report · edit) and staff enter the count. */
  staffReport: boolean;
  criteria: CritInfo[]; // active, in order, and only those whose kind of work is used here (e.g. no Daily KPI without daily counts)
  jobTypes: { id: string; name: string }[]; // active
  kpi: KpiConfig; // from the department's Daily KPI point (or defaults)
  quiz: QuizConfig; // from its Training point (or defaults)
  /** Who enters the daily visit count: staff send a daily report, or the supervisor types the count only. */
  countBy: CountBy;
};

export type CountBy = "staff" | "supervisor";
export const COUNT_BY_KEY = (departmentId: string) => `countBy:${departmentId}`;

/** Does this person write their own daily report here? Their role ticks "My daily report · edit" and staff enter the count. */
export const staffReportsFor = (user: CurrentUser, d: DeptInfo | undefined | null) => !!d && d.countBy === "staff" && canIn(user, d.id, "myReport.edit");

/** Does the person see this kind of work in this department? (any tick on the module) */
export const usesIn = (user: CurrentUser, departmentId: string, module: string) => !!user.active.deptPerms[departmentId]?.some((p) => p.startsWith(`${module}.`));

/** Every active department with its setup. Cached per request. */
export const getDepartments = cache(async (): Promise<DeptInfo[]> => {
  const countRows = await prisma.setting.findMany({ where: { key: { startsWith: "countBy:" } } });
  const countBy = new Map(countRows.map((r) => [r.key, r.value]));
  const rows = await prisma.department.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    include: {
      permissions: { select: { module: true, action: true } },
      criteria: { where: { active: true }, orderBy: [{ position: "asc" }, { name: "asc" }] },
      jobTypes: { where: { active: true }, orderBy: { name: "asc" } },
    },
  });
  return rows.map((d) => {
    // Kinds of work used here, from the role ticks: staff self-service counts toward its kind (My daily report → Daily reports)
    const ticks = d.permissions.map((p) => `${p.module}.${p.action}`);
    const mods = new Set(d.permissions.map((p) => p.module));
    if (mods.has("myReport")) mods.add("dailyReport");
    if (mods.has("myQuiz")) mods.add("quiz");
    const modules = [...mods];
    const cb = (countBy.get(COUNT_BY_KEY(d.id)) === "supervisor" ? "supervisor" : "staff") as CountBy;
    // A point whose module is off (e.g. Daily KPI while Daily reports is off) is not scored; the final uses the other points
    const criteria = d.criteria
      .map((c) => ({ id: c.id, name: c.name, type: c.type as CriterionType, weight: c.weight, hint: c.hint, position: c.position, config: c.config }))
      .filter((c) => !CRITERION_TYPES[c.type] || modules.includes(CRITERION_TYPES[c.type].module));
    const kpiC = criteria.find((c) => c.type === "dailyKpi");
    const quizC = criteria.find((c) => c.type === "quiz");
    return {
      id: d.id,
      name: d.name,
      reportDeadline: d.reportDeadline,
      modules,
      criteria,
      jobTypes: d.jobTypes.map((j) => ({ id: j.id, name: j.name })),
      kpi: kpiC ? kpiConfig(kpiC.config) : DEFAULT_KPI,
      quiz: quizC ? quizConfig(quizC.config) : DEFAULT_QUIZ,
      countBy: cb,
      staffReport: cb === "staff" && ticks.includes("myReport.edit"),
    };
  });
});

export async function getDept(id: string | null | undefined): Promise<DeptInfo | undefined> {
  return (await getDepartments()).find((d) => d.id === id);
}

/** Departments the active role may see. */
export async function visibleDepartments(user: CurrentUser): Promise<DeptInfo[]> {
  const all = await getDepartments();
  return user.active.departmentId ? all.filter((d) => d.id === user.active.departmentId) : all;
}

/**
 * The department a managing page shows: the role's own department, or (for an all-departments role)
 * the one picked in the ?dept= parameter, else the first. Optionally only departments where the role can view a module.
 */
export async function pickDept(user: CurrentUser, param: string | string[] | undefined, module?: string): Promise<{ dept: DeptInfo | undefined; options: DeptInfo[] }> {
  const v = Array.isArray(param) ? param[0] : param;
  const options = (await visibleDepartments(user)).filter((d) => !module || canIn(user, d.id, `${module}.view`));
  return { dept: options.find((d) => d.id === v) ?? options[0], options };
}


