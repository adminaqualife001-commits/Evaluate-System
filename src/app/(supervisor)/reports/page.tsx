import { prisma } from "@/lib/db";
import { requirePage, canIn } from "@/lib/auth";
import { pickDept, visibleDepartments } from "@/lib/departments";
import { getDeptMonth } from "@/lib/evaluation";
import { monthLabel, monthRange, prevMonthKey, shortDate } from "@/lib/dates";
import { monthOptions, pickMonth } from "@/lib/months";
import { finalTone, fmtPoint, pointTone } from "@/lib/scoring";
import { REPORTS, type ReportKind } from "@/lib/reports";
import { Icon } from "@/components/Icon";
import { QuerySelect } from "@/components/QuerySelect";
import { DeptPicker } from "@/components/DeptPicker";
import { Delta, PageHead } from "@/components/ui";

export const dynamic = "force-dynamic";

const toneText = { g: "sg", y: "sy", r: "sr", x: "sx" } as const;
const BAR = { g: "#16A34A", y: "#F59E0B", r: "var(--coral-600)", x: "#CBD5E1" } as const;

const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const r1 = (n: number | null) => (n == null ? null : Math.round(n * 10) / 10);

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string; dept?: string }> }) {
  const user = await requirePage("reports.view");
  const sp = await searchParams;
  const month = pickMonth(sp.month);
  const { dept, options } = await pickDept(user, sp.dept, "reports");
  if (!dept) return <div className="card empty-state">No department to report on.</div>;
  const crit = dept.criteria;

  // The selected month and the 5 before it (oldest first)
  const keys = [month];
  for (let i = 0; i < 5; i++) keys.unshift(prevMonthKey(keys[0]));
  const months = await Promise.all(keys.map((k) => getDeptMonth(dept, k)));
  const byMonth = keys.map((k, i) => ({
    key: k,
    all: months[i],
    final: avg(months[i].map((s) => s.final)),
    points: Object.fromEntries(crit.map((c) => [c.id, avg(months[i].map((s) => s.points[c.id]))])) as Record<string, number | null>,
  }));
  const now = byMonth[byMonth.length - 1];

  // By department (selected month), so departments can be compared
  const depts = (await visibleDepartments(user)).filter((d) => canIn(user, d.id, "reports.view"));
  const deptRows = await Promise.all(
    depts.map(async (d) => {
      const ss = d.id === dept.id ? now.all : await getDeptMonth(d, month);
      const days = ss.reduce((a, s) => a + s.visitDays, 0);
      return {
        id: d.id,
        name: d.name,
        staff: ss.length,
        avgVisits: days ? ss.reduce((a, s) => a + (s.avgVisits ?? 0) * s.visitDays, 0) / days : null,
        low: ss.reduce((a, s) => a + s.lowDays, 0),
        final: avg(ss.map((s) => s.final)),
      };
    }),
  );

  // Training summary: the latest trainings of this department (and shared topics) up to the end of the month
  const { end } = monthRange(month);
  const trainings = await prisma.training.findMany({
    where: { date: { lt: end }, OR: [{ topic: { departmentId: null } }, { topic: { departmentId: dept.id } }] },
    orderBy: { date: "desc" },
    take: 6,
    include: {
      topic: { include: { _count: { select: { questions: true } } } },
      attendances: { where: { staff: { departmentId: dept.id } }, include: { staff: true } },
      answers: { where: { staff: { departmentId: dept.id } } },
    },
  });
  const trainingRows = trainings
    .filter((t) => t.attendances.length > 0)
    .map((t) => {
      const came = t.attendances.filter((a) => a.attended);
      const qn = t.topic._count.questions;
      const passed = came.filter((a) => {
        const right = t.answers.filter((x) => x.staffId === a.staffId && x.correct).length;
        return qn > 0 && (right / qn) * 100 >= dept.quiz.passPct;
      }).length;
      return { id: t.id, date: t.date, topic: t.topic.name, staff: came.length, passed, rate: came.length ? Math.round((passed / came.length) * 100) : null };
    });

  const q = `month=${month}&dept=${dept.id}`;
  const maxFinal = 100;

  return (
    <>
      <PageHead title="Reports" sub={`For management and HR · download as PDF or Excel · ${monthLabel(month)}`}>
        <QuerySelect name="month" label="Month" value={month} options={monthOptions()} />
        <DeptPicker value={dept.id} options={options} />
      </PageHead>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 16 }}>
        {(Object.keys(REPORTS) as ReportKind[]).map((k) => (
          <div key={k} className="card pad col" style={{ gap: 10 }}>
            <div className="ico" style={{ width: 42, height: 42, borderRadius: 12, background: "var(--blue-50)", color: "var(--blue-600)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name={REPORTS[k].icon} size={20} />
            </div>
            <div style={{ fontWeight: 800, fontSize: 15, color: "var(--navy)" }}>{REPORTS[k].title}</div>
            <div className="lbl" style={{ flex: 1 }}>{REPORTS[k].about}</div>
            <div className="actions" style={{ gap: 8 }}>
              <a className="btn" href={`/print/${k}?${q}`} target="_blank" rel="noopener" style={{ height: 36, padding: "0 12px" }}>
                <Icon name="download" size={15} />
                PDF
              </a>
              <a className="btn" href={`/api/reports/${k}?${q}`} style={{ height: 36, padding: "0 12px" }}>
                <Icon name="download" size={15} />
                Excel
              </a>
            </div>
          </div>
        ))}
      </div>

      <div className="row">
        <section className="card" style={{ flex: "1 1 440px", minWidth: 0 }}>
          <div className="card-head">
            <h2>Score trend</h2>
            <span className="lbl">{dept.name} staff</span>
          </div>
          <div style={{ padding: "0 18px 10px", display: "flex", alignItems: "flex-end", gap: 14, height: 200 }} role="img" aria-label={`Average final score, ${byMonth.map((m) => `${monthLabel(m.key)} ${m.final == null ? "no data" : Math.round(m.final)}`).join(", ")}`}>
            {byMonth.map((m) => {
              const v = m.final == null ? null : Math.round(m.final);
              const tone = finalTone(v);
              return (
                <div key={m.key} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, height: "100%", justifyContent: "flex-end" }}>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{v ?? "—"}</div>
                  <div style={{ width: "100%", maxWidth: 56, height: `${((v ?? 0) / maxFinal) * 150}px`, minHeight: 4, borderRadius: "8px 8px 0 0", background: m.key === month ? BAR[tone] : "var(--blue-300)" }} />
                  <div className="lbl small">{monthLabel(m.key).slice(0, 3)}</div>
                </div>
              );
            })}
          </div>
          <div className="lbl small" style={{ padding: "0 18px 18px" }}>Team average final score, last 6 months (out of 100)</div>
        </section>

        <section className="card" style={{ flex: "1 1 440px", minWidth: 0 }}>
          <div className="card-head">
            <h2>By department · {monthLabel(month).split(" ")[0]}</h2>
          </div>
          <div className="scroll-x">
            <table>
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Staff</th>
                  <th>Avg / day</th>
                  <th>Low days</th>
                  <th>Avg final</th>
                </tr>
              </thead>
              <tbody>
                {deptRows.map((t) => {
                  const f = t.final == null ? null : Math.round(t.final);
                  return (
                    <tr key={t.id} style={t.id !== dept.id ? { opacity: 0.6 } : undefined}>
                      <td style={{ fontWeight: 700 }}>{t.name}</td>
                      <td>{t.staff}</td>
                      <td>{t.avgVisits == null ? "—" : `${t.avgVisits.toFixed(1)} / day`}</td>
                      <td>{t.low}</td>
                      <td>
                        <span className={toneText[finalTone(f)]}>{f ?? "—"}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="row">
        <section className="card" style={{ flex: "3 1 560px", minWidth: 0 }}>
          <div className="card-head">
            <h2>Average by point, month by month</h2>
            <span className="lbl">Scores out of 5</span>
          </div>
          <div className="scroll-x">
            <table>
              <thead>
                <tr>
                  <th>Month</th>
                  {crit.map((c) => (
                    <th key={c.id}>{c.name}</th>
                  ))}
                  <th>Final avg</th>
                </tr>
              </thead>
              <tbody>
                {[...byMonth].reverse().map((m, i, arr) => {
                  const f = m.final == null ? null : Math.round(m.final);
                  const prev = arr[i + 1]?.final;
                  return (
                    <tr key={m.key}>
                      <td style={{ fontWeight: m.key === month ? 800 : 500 }}>{monthLabel(m.key)}</td>
                      {crit.map((c) => m.points[c.id]).map((v, k) => (
                        <td key={k}>
                          <span className={toneText[pointTone(r1(v))]}>{v == null ? "—" : fmtPoint(r1(v) as number)}</span>
                        </td>
                      ))}
                      <td>
                        <span className={toneText[finalTone(f)]}>{f ?? "—"}</span> <Delta now={f} before={prev == null ? null : Math.round(prev)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card" style={{ flex: "2 1 400px", minWidth: 0 }}>
          <div className="card-head">
            <h2>Training summary</h2>
            <span className="lbl">Face-to-face · pass mark {dept.quiz.passPct}%</span>
          </div>
          <div className="scroll-x">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Topic</th>
                  <th>Staff</th>
                  <th>Passed</th>
                  <th>Pass rate</th>
                </tr>
              </thead>
              <tbody>
                {trainingRows.map((t) => (
                  <tr key={t.id}>
                    <td>{shortDate(t.date)}</td>
                    <td>{t.topic}</td>
                    <td>{t.staff}</td>
                    <td>
                      {t.passed} of {t.staff}
                    </td>
                    <td>
                      <span className={t.rate == null ? "sx" : t.rate >= 80 ? "sg" : t.rate >= 60 ? "sy" : "sr"}>{t.rate == null ? "—" : `${t.rate}%`}</span>
                    </td>
                  </tr>
                ))}
                {trainingRows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="empty-state">
                      No trainings yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {now.all.length === 0 && <div className="card empty-state">No staff in {dept.name} yet.</div>}
    </>
  );
}
