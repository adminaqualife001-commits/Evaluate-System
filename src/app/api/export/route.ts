import { prisma } from "@/lib/db";
import { can, getUser } from "@/lib/auth";
import { pickDept } from "@/lib/departments";
import { dayCount, getDeptMonth } from "@/lib/evaluation";
import { isoDay, monthKey, monthRange } from "@/lib/dates";
import { resultOf, STATUS_LABEL } from "@/lib/scoring";

const csv = (rows: (string | number | null)[][]) =>
  rows.map((r) => r.map((c) => (c == null ? "" : /[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c))).join(",")).join("\n");

/** GET /api/export?month=2026-12&dept=<id>[&kind=visits] → CSV download for one department */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user || !(can(user, "dashboard.view") || can(user, "reports.view") || can(user, "dailyReport.view"))) return new Response("Not allowed", { status: 403 });
  const url = new URL(req.url);
  const m = url.searchParams.get("month");
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : monthKey();
  const kind = url.searchParams.get("kind");
  const { dept } = await pickDept(user, url.searchParams.get("dept") ?? undefined, "reports");
  if (!dept) return new Response("No department", { status: 404 });

  let body: string;
  if (kind === "visits") {
    const { start, end } = monthRange(month);
    const rows = await prisma.dailyReport.findMany({
      where: { date: { gte: start, lt: end }, staff: { departmentId: dept.id } },
      include: { staff: true },
      orderBy: [{ date: "asc" }],
    });
    body = csv([
      ["Date", "Staff", "Count", "Sent", "Corrected by"],
      ...rows.map((r) => [isoDay(r.date), r.staff.name, dayCount(r), r.submittedAt ? r.submittedAt.toISOString() : null, r.correctedCount != null ? r.correctedBy : null]),
    ]);
  } else {
    const team = await getDeptMonth(dept, month);
    body = csv([
      ["Staff", ...dept.criteria.map((c) => c.name), "Avg / day", "Low days", "Final", "Result", "Status"],
      ...team.map((s) => [s.name, ...dept.criteria.map((c) => s.points[c.id]), s.avgVisits?.toFixed(1) ?? null, s.lowDays, s.final, resultOf(s.final)?.label ?? null, STATUS_LABEL[s.status]?.[0] ?? s.status]),
    ]);
  }

  const tag = dept.name.replace(/[^A-Za-z0-9]+/g, "");
  return new Response("﻿" + body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind === "visits" ? "daily-kpi" : "evaluation"}-${tag}-${month}.csv"`,
    },
  });
}
