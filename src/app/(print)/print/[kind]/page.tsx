import { notFound } from "next/navigation";
import { buildReport, getScorecards, isReportKind } from "@/lib/reports";
import { longDate, monthLabel } from "@/lib/dates";
import { pickMonth } from "@/lib/months";
import { requirePage } from "@/lib/auth";
import { pickDept } from "@/lib/departments";
import { fmtPoint, STATUS_LABEL } from "@/lib/scoring";
import { PrintBar } from "./PrintBar";

export const dynamic = "force-dynamic";

const show = (v: string | number | null) => (v == null || v === "" ? "—" : typeof v === "number" && !Number.isInteger(v) ? v.toFixed(1) : String(v));

export default async function PrintReport({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ month?: string; dept?: string }> }) {
  const user = await requirePage("reports.view");
  const { kind } = await params;
  if (!isReportKind(kind)) notFound();
  const sp = await searchParams;
  const month = pickMonth(sp.month);
  const { dept } = await pickDept(user, sp.dept, "reports");
  if (!dept) notFound();
  const crit = dept.criteria;
  const weekly = crit.filter((c) => c.type === "weeklyCheck");
  const back = `/reports?month=${month}&dept=${dept.id}`;
  const printed = `Printed ${longDate(new Date())}`;

  // Wide daily-visits grid prints in landscape
  const pageStyle = kind === "visits" ? "@page { size: A4 landscape; margin: 10mm; }" : "@page { size: A4; margin: 14mm; }";

  if (kind === "scorecards") {
    const cards = await getScorecards(month, dept);
    return (
      <>
        <style>{pageStyle}</style>
        <PrintBar back={back} />
        {cards.length === 0 && <div className="paper">No staff in this department.</div>}
        {cards.map((c, i) => (
          <div key={c.id} className={`paper ${i < cards.length - 1 ? "page-break" : ""}`}>
            <h1>Staff scorecard · {c.name}</h1>
            <p className="sub">
              {monthLabel(month)} · {dept.name} · {printed}
            </p>
            <table>
              <thead>
                <tr>
                  {crit.map((k) => (
                    <th key={k.id}>{k.name}</th>
                  ))}
                  <th>Final</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  {crit.map((k) => {
                    const v = c.points[k.id];
                    return (
                      <td key={k.id} style={{ fontSize: 15, fontWeight: 700 }}>
                        {v == null ? "—" : `${fmtPoint(v)} / 5`}
                      </td>
                    );
                  })}
                  <td style={{ fontSize: 18, fontWeight: 800 }}>{c.final ?? "—"} / 100</td>
                  <td>{STATUS_LABEL[c.status]?.[0] ?? c.status}</td>
                </tr>
              </tbody>
            </table>

            <h2>Details</h2>
            <table>
              <tbody>
                {crit.map((k) => (
                  <tr key={k.id}>
                    <td style={{ width: 180, fontWeight: 700 }}>{k.name}</td>
                    <td>{c.details[k.id]}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h2>Weekly checks (every Saturday)</h2>
            <table>
              <thead>
                <tr>
                  <th>Week</th>
                  <th>Dates</th>
                  {weekly.map((k) => (
                    <th key={k.id}>{k.name}</th>
                  ))}
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {c.weeks.map((w) => (
                  <tr key={w.n}>
                    <td>Week {w.n}</td>
                    <td>{w.label}</td>
                    {weekly.map((k) => (
                      <td key={k.id}>{show(w.scores[k.id] ?? null)}</td>
                    ))}
                    <td>{w.comment}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h2>Supervisor comment</h2>
            <div style={{ minHeight: 48, border: "1px solid var(--line)", borderRadius: 8, padding: 10, fontSize: 13 }}>{c.comment || " "}</div>

            <div className="sign-row">
              <div className="sign-line">Supervisor signature · date</div>
              <div className="sign-line">
                Staff signature · date{c.signedOn ? ` (signed in the app on ${c.signedOn})` : ""}
              </div>
            </div>
          </div>
        ))}
      </>
    );
  }

  const report = await buildReport(kind, month, dept);
  return (
    <>
      <style>{pageStyle}</style>
      <PrintBar back={back} />
      <div className={`paper ${kind === "visits" ? "tight" : ""}`} style={kind === "visits" ? { maxWidth: 1400 } : undefined}>
        <h1>{report.title}</h1>
        <p className="sub">
          {report.subtitle} · {printed}
        </p>
        {report.sheets.map((s) => (
          <div key={s.name}>
            {report.sheets.length > 1 && <h2>{s.name}</h2>}
            <table>
              <thead>
                <tr>
                  {s.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((v, k) => (
                      <td key={k}>{show(v)}</td>
                    ))}
                  </tr>
                ))}
                {s.rows.length === 0 && (
                  <tr>
                    <td colSpan={s.columns.length} style={{ color: "var(--muted)" }}>
                      No data for this month.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </>
  );
}
