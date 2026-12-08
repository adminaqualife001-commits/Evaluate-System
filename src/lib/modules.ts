// The only part of access that is fixed in code: the list of modules and the actions each one has.
// Everything else is data an Admin manages in Setup → Roles: for each role and each department, which
// boxes are ticked. A module with nothing ticked is not used by that role in that department.
// Adding a module = build its screens, then add it here.
// Shared by server and client code (no server-only imports).

export const ACTIONS = ["view", "edit", "approve", "manage"] as const;
export type Action = (typeof ACTIONS)[number];

export const ACTION_LABEL: Record<Action, string> = { view: "View", edit: "Edit", approve: "Approve", manage: "Manage" };

export type ModuleDef = {
  key: string;
  label: string;
  /** What each action means in this module (only the actions listed here exist for it). */
  actions: Partial<Record<Action, string>>;
  /** Counts as a department "using" this kind of work (for score points), e.g. Daily reports → Daily KPI. */
  perDepartment: boolean;
  /** Self-service module used by staff for their own data. */
  self?: boolean;
};

export const MODULES: ModuleDef[] = [
  { key: "dashboard", label: "Dashboard", perDepartment: false, actions: { view: "See the department dashboard" } },
  { key: "dailyReport", label: "Daily reports", perDepartment: true, actions: { view: "See staff daily reports", edit: "Correct counts, mark days off" } },
  { key: "weeklyCheck", label: "Weekly check", perDepartment: true, actions: { view: "See weekly checks", edit: "Score the weekly check", approve: "Send the month, reply to reviews, reopen" } },
  { key: "training", label: "Training sessions", perDepartment: true, actions: { view: "See training sessions", edit: "Create sessions, face-to-face check" } },
  { key: "quiz", label: "Topics", perDepartment: true, actions: { view: "See topics, questions and results", edit: "Add and change questions, send quizzes" } },
  { key: "staff", label: "Staff", perDepartment: false, actions: { view: "See staff and their scores", edit: "Add, edit, remove staff", manage: "Create and reset staff logins" } },
  { key: "reports", label: "Reports", perDepartment: false, actions: { view: "Download PDF and Excel reports" } },
  { key: "settings", label: "Setup", perDepartment: false, actions: { manage: "Departments, score points, question types, roles, users" } },
  { key: "reference", label: "Document & Video", perDepartment: true, actions: { view: "Open training videos and documents", edit: "Add, change, hide and delete them" } },
  // Staff self-service (own data only)
  { key: "myScore", label: "My score & sign-off", perDepartment: false, self: true, actions: { view: "See own score and history", approve: "Sign own month or ask for a review" } },
  { key: "myReport", label: "My daily report", perDepartment: false, self: true, actions: { view: "See own daily reports", edit: "Send own daily report" } },
  { key: "myQuiz", label: "My quizzes", perDepartment: false, self: true, actions: { view: "See own quizzes", edit: "Answer quizzes" } },
];

/** Staff self-service modules: they only ever touch the person's own data. */
export const SELF_MODULES = MODULES.filter((m) => m.self).map((m) => m.key);
export const isSelfPerm = (p: string) => SELF_MODULES.includes(p.split(".")[0]);
/** Ticks staff can have without becoming a "managing" role: their own data, and opening Document & Video. */
export const isStaffPerm = (p: string) => isSelfPerm(p) || p === "reference.view";

export const MODULE_KEYS = MODULES.map((m) => m.key);
export const moduleDef = (key: string) => MODULES.find((m) => m.key === key);
export const perm = (module: string, action: Action) => `${module}.${action}`;
export const isValidPermission = (module: string, action: string) => !!moduleDef(module)?.actions[action as Action];


/* ---------- Score point types ---------- */

export const CRITERION_TYPES = {
  weeklyCheck: { label: "Weekly check (1–5 every Saturday)", module: "weeklyCheck" },
  quiz: { label: "Training: quizzes and face-to-face check (% correct → 1–5)", module: "quiz" },
  dailyKpi: { label: "Daily KPI (low days → 1–5)", module: "dailyReport" },
  monthlyCheck: { label: "Monthly check (1–5 once a month)", module: "weeklyCheck" },
} as const;
export type CriterionType = keyof typeof CRITERION_TYPES;
export const isCriterionType = (t: string): t is CriterionType => t in CRITERION_TYPES;

/* ---------- Built-in roles (can't be deleted; their ticks can be changed) ---------- */

const all = (except: string[] = []) =>
  MODULES.filter((m) => !except.includes(m.key)).flatMap((m) => (Object.keys(m.actions) as Action[]).map((a) => perm(m.key, a)));

/** Default ticks, given in every department when the role is created. The built-in Admin always keeps Setup. */
export const SYSTEM_ROLES: { name: string; permissions: string[] }[] = [
  { name: "Admin", permissions: all(SELF_MODULES) },
  { name: "Supervisor", permissions: all([...SELF_MODULES, "settings"]) },
  { name: "Staff", permissions: ["myScore.view", "myScore.approve", "myReport.view", "myReport.edit", "myQuiz.view", "myQuiz.edit", "reference.view"] },
];

/** Every page a staff member can open needs one of these. */
export const STAFF_PAGES = ["myScore.view", "myReport.view", "myQuiz.view"];
