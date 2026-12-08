import "server-only";
import { can, canIn, mockEnabled, roleLabel, staffScope, type CurrentUser } from "./access";
import { prisma } from "./db";
import { dayUTC } from "./dates";
import { visibleDepartments } from "./departments";
import type { NavGroup, NavItem } from "@/components/Sidebar";

/** Menu for the active role: a page shows when the role may view it and (for department modules) a visible department uses it. */
export async function buildNav(user: CurrentUser) {
  const depts = await visibleDepartments(user);
  // A page shows when the role can view it in at least one department it can see (Setup → Roles, per department)
  const used = (m: string) => depts.some((d) => canIn(user, d.id, `${m}.view`));
  // Menu arranged by job: daily work, training, people, reports, then one-time setup
  const daily: NavItem[] = [];
  if (can(user, "dashboard.view")) daily.push({ href: "/", label: "Dashboard", icon: "dashboard" });
  if (used("dailyReport")) daily.push({ href: "/visits", label: "Daily reports", icon: "visits" });
  if (used("weeklyCheck")) daily.push({ href: "/monthly", label: "Weekly check", icon: "monthly" });
  if (can(user, "staff.view") || can(user, "quiz.view") || can(user, "dailyReport.view")) {
    // Badge: things waiting for this person (review requests + quizzes past due), in their department scope
    const scope = staffScope(user);
    const [reviews, overdue] = await Promise.all([
      can(user, "staff.view") ? prisma.monthlyEvaluation.count({ where: { status: "REVIEW_REQUESTED", staff: scope } }) : 0,
      can(user, "quiz.view") ? prisma.quizAssignment.count({ where: { answeredAt: null, dueDate: { lt: dayUTC() }, staff: { active: true, ...scope } } }) : 0,
    ]);
    daily.push({ href: "/todo", label: "To do", icon: "inbox", badge: reviews + overdue });
  }

  const training: NavItem[] = [];
  // One page per topic: questions, documents & videos, sessions, quizzes & results
  if (used("quiz")) training.push({ href: "/questions", label: "Topics", icon: "training" });

  // Source: links to training videos and documents on the company website
  const source: NavItem[] = [];
  if (used("reference")) source.push({ href: "/reference", label: "Document & Video", icon: "book" });

  const people: NavItem[] = [];
  if (can(user, "staff.view")) people.push({ href: "/staff", label: "Staff", icon: "staff" });
  if (can(user, "reports.view")) people.push({ href: "/reports", label: "Reports", icon: "reports" });

  const setup: NavItem[] = [];
  if (can(user, "settings.manage")) {
    setup.push({ href: "/settings", label: "1 · Departments", icon: "settings" });
    setup.push({ href: "/settings/question-types", label: "2 · Question types", icon: "questions" });
    setup.push({ href: "/settings/roles", label: "3 · Roles", icon: "lock" });
    setup.push({ href: "/settings/users", label: "4 · Users", icon: "user" });
  }

  const account: NavItem[] = [{ href: "/account", label: "My account", icon: "user" }];
  if (mockEnabled()) account.push({ href: "/test-data", label: "Test data", icon: "flask" });

  const groups: NavGroup[] = [
    { title: "Daily work", items: daily },
    { title: "Training", items: training },
    { title: "Source", items: source },
    { title: "People", items: people },
    { title: "Setup", items: setup },
    { title: "Account", items: account },
  ].filter((g) => g.items.length > 0);

  return {
    groups,
    subtitle: user.active.departmentName ?? (depts.length === 1 ? depts[0].name : "All departments"),
    roles: user.roles.map((r) => ({ id: r.id, label: roleLabel(r) })),
    activeRole: user.active.id,
    roleLabel: roleLabel(user.active),
  };
}
