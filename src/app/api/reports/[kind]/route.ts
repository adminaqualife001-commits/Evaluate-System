import ExcelJS from "exceljs";
import { can, getUser } from "@/lib/auth";
import { pickDept } from "@/lib/departments";
import { monthKey } from "@/lib/dates";
import { buildReport, isReportKind } from "@/lib/reports";

/** GET /api/reports/<kind>?month=2026-12&team=all → .xlsx download */
export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const user = await getUser();
  if (!user || !can(user, "reports.view")) return new Response("Not allowed", { status: 403 });

  const { kind } = await params;
  if (!isReportKind(kind)) return new Response("Unknown report", { status: 404 });
  const url = new URL(req.url);
  const m = url.searchParams.get("month");
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : monthKey();
  const { dept } = await pickDept(user, url.searchParams.get("dept") ?? undefined, "reports");
  if (!dept) return new Response("No department", { status: 404 });

  const report = await buildReport(kind, month, dept);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Staff Evaluate";
  wb.created = new Date();
  for (const sheet of report.sheets) {
    const ws = wb.addWorksheet(sheet.name.slice(0, 31));
    // Title rows, then the table
    ws.addRow([report.title]).font = { bold: true, size: 14, color: { argb: "FF0F2A4A" } };
    ws.addRow([report.subtitle]).font = { color: { argb: "FF64748B" } };
    ws.addRow([]);
    const head = ws.addRow(sheet.columns);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.eachCell((c) => {
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2A4A" } };
      c.alignment = { vertical: "middle" };
    });
    for (const r of sheet.rows) ws.addRow(r);
    if (sheet.rows.length === 0) ws.addRow(["No data for this month."]).font = { italic: true, color: { argb: "FF64748B" } };
    // Column widths: fit the longest value, within limits
    sheet.columns.forEach((col, i) => {
      const longest = Math.max(col.length, ...sheet.rows.map((r) => String(r[i] ?? "").length));
      ws.getColumn(i + 1).width = Math.min(48, Math.max(sheet.columns.length > 20 ? 4 : 8, longest + 2));
    });
    ws.views = [{ state: "frozen", ySplit: 4, xSplit: 1 }];
  }

  const buf = await wb.xlsx.writeBuffer();
  const file = `${kind}-${month}-${dept.name.replace(/[^A-Za-z0-9]+/g, "")}.xlsx`;
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${file}"`,
    },
  });
}
