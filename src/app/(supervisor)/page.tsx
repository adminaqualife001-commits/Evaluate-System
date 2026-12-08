import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { pickDept } from "@/lib/departments";
import { dayCount, getDeptMonth, type StaffMonth } from "@/lib/evaluation";
import { monthLabel, monthRange, prevMonthKey } from "@/lib/dates";
import { monthOptions, pickMonth } from "@/lib/months";
import { fmtPoint, POINT_COLORS, visitTone, RESULT_BANDS } from "@/lib/scoring";
import { Icon } from "@/components/Icon";
import { QuerySelect } from "@/components/QuerySelect";
import { DeptPicker } from "@/components/DeptPicker";
import { Delta, Final, Meter, PageHead, PersonLink, Point, StatusPill, Result } from "@/components/ui";

export const dynamic = "force-dynamic";

const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const fmt = (n: number | null, d = 1) => (n == null ? "—" : n.toFixed(d));

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePage("dashboard.view");
  const sp = await searchParams;
  const month = pickMonth(sp.month);
  const sort = typeof sp.sort === "string" ? sp.sort : "final";
  const { dept, options } = await pickDept(user, sp.dept, "dashboard");
  if (!dept) return <div className="card empty-state">No department to show. An Admin can add one in Setup → Departments.</div>;
  const crit = dept.criteria;
  const kpiC = crit.find((c) => c.type === "dailyKpi");
  const { target: VISIT_TARGET, lowDayBelow: LOW_DAY_BELOW } = dept.kpi;
  const PASS_PCT = dept.quiz.passPct;

  const [all, prev] = await Promise.all([getDeptMonth(dept, month), getDeptMonth(dept, prevMonthKey(month))]);

  // Header cards
  const teamAvg = avg(all.map((s) => s.final));
  const prevAvg = avg(prev.map((s) => s.final));
  const evaluated = all.filter((s) => s.final != null).length;
  const signed = all.filter((s) => s.status === "SIGNED").length;
  const totalVisitDays = all.reduce((a, s) => a + s.visitDays, 0);
  const avgVisits = totalVisitDays ? all.reduce((a, s) => a + (s.avgVisits ?? 0) * s.visitDays, 0) / totalVisitDays : null;
  const lowDays = all.reduce((a, s) => a + s.lowDays, 0);

  const { start, end, days } = monthRange(month);
  const ids = all.map((s) => s.id);
  const latestQuizTopic = await prisma.quizAssignment.findFirst({
    where: { answeredAt: { not: null }, staffId: { in: ids } },
    orderBy: { sentAt: "desc" },
    select: { topicId: true, topic: { select: { name: true } } },
  });
  const quizRows = latestQuizTopic
    ? await prisma.quizAssignment.findMany({ where: { topicId: latestQuizTopic.topicId, answeredAt: { not: null }, staffId: { in: ids } }, select: { score: true, total: true } })
    : [];
  const passed = quizRows.filter((q) => q.total && ((q.score ?? 0) / q.total) * 100 >= PASS_PCT).length;

  // Average by point
  const pointAvgs = crit.map((c, i) => ({ ...c, color: POINT_COLORS[i % POINT_COLORS.length], value: avg(all.map((s) => s.points[c.id])) }));
  const weakest = pointAvgs.filter((p) => p.value != null).sort((a, b) => (a.value as number) - (b.value as number))[0];
  const lowestPoint = (s: StaffMonth) =>
    crit
      .map((c) => ({ label: c.name, v: s.points[c.id] }))
      .filter((p) => p.v != null)
      .sort((a, b) => (a.v as number) - (b.v as number))[0];

  // Needs attention
  const scored = all.filter((s) => s.final != null).sort((a, b) => (a.final as number) - (b.final as number));
  const attention = scored.slice(0, 3);

  // Daily count strip for the person who needs most attention
  const focus = attention[0] ?? all[0];
  const focusDays = focus ? await prisma.dailyReport.findMany({ where: { staffId: focus.id, date: { gte: start, lt: end } }, orderBy: { date: "asc" } }) : [];
  const byDay = new Map(focusDays.map((v) => [v.date.getUTCDate(), dayCount(v)]));

  // Table
  const sortKey = (s: StaffMonth) => (sort === "final" ? s.final : s.points[sort]) ?? -1;
  const rows = [...all].sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sortKey(b) - sortKey(a)));
  const q = (extra: string) => `?month=${month}&dept=${dept.id}${extra}`;

  return (
    <>
      <PageHead title={`${dept.name} team`} sub={`Every ${dept.name} staff member on all ${crit.length} points · ${monthLabel(month)}`}>
        <DeptPicker value={dept.id} options={options} />
        <QuerySelect name="month" value={month} options={monthOptions()} />
        <a className="btn" href={`/api/export${q("")}`}>
          <Icon name="download" size={16} />
          Export
        </a>
        <Link className="btnp" href={`/monthly${q("")}`}>
          <Icon name="plus" size={16} />
          Weekly check
        </Link>
      </PageHead>

      <div className="kpis">
        <KpiCard label="Team average score" icon="award" tint="blue">
          <div className="big">
            {teamAvg == null ? "—" : Math.round(teamAvg)}
            <span style={{ fontSize: 15, color: "var(--muted)", fontWeight: 600 }}> / 100</span>
          </div>
          <div>
            <Delta now={teamAvg == null ? null : Math.round(teamAvg)} before={prevAvg == null ? null : Math.round(prevAvg)} />{" "}
            <span className="lbl">vs {monthLabel(prevMonthKey(month)).split(" ")[0]}</span>
          </div>
        </KpiCard>
        <KpiCard label={`${dept.name} staff evaluated`} icon="staff" tint="navy">
          <div className="big">
            {evaluated} <span style={{ fontSize: 15, color: "var(--muted)", fontWeight: 600 }}>of {all.length}</span>
          </div>
          <div className="lbl">
            {signed} signed · {all.length - signed} open
          </div>
        </KpiCard>
        <KpiCard label="Avg visits per day" icon="visits" tint="coral">
          <div className="big">{fmt(avgVisits)}</div>
          <div className="lbl">
            Target {VISIT_TARGET} · {lowDays} low days in team
          </div>
        </KpiCard>
        <KpiCard label="Training quiz pass rate" icon="training" tint="blue">
          <div className="big">{quizRows.length ? `${Math.round((passed / quizRows.length) * 100)}%` : "—"}</div>
          <div className="lbl">
            {latestQuizTopic ? `${latestQuizTopic.topic.name} · ${passed} of ${quizRows.length}` : "No quiz answered yet"}
          </div>
        </KpiCard>
      </div>

      <div className="row">
        <section className="card" style={{ flex: "1 1 300px", minWidth: 0 }}>
          <div className="card-head">
            <h2>Results</h2>
            <span className="lbl">Final score this month</span>
          </div>
          <div style={{ padding: "0 18px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
            {RESULT_BANDS.map((b, i) => {
              const top = i === 0 ? 101 : RESULT_BANDS[i - 1].min;
              const n = scored.filter((x) => (x.final as number) >= b.min && (x.final as number) < top).length;
              const pct = scored.length ? (n / scored.length) * 100 : 0;
              return (
                <div key={b.label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ flex: "0 0 140px" }}>
                    <Result value={b.min === 0 ? 0 : b.min} />
                  </span>
                  <span className="lbl small" style={{ flex: "0 0 58px" }}>
                    {b.min === 0 ? "below 60" : `${b.min}–${top - 1}`}
                  </span>
                  <div style={{ flex: 1, height: 8, borderRadius: 9, background: "#EEF2F6" }}>
                    <div style={{ height: 8, borderRadius: 9, width: `${pct}%`, background: b.tone === "g" ? "#16A34A" : b.tone === "y" ? "#F59E0B" : "var(--coral-600)" }} />
                  </div>
                  <b style={{ width: 24, textAlign: "right" }}>{n}</b>
                </div>
              );
            })}
            {scored.length === 0 && <div className="lbl small">No final scores yet this month.</div>}
          </div>
        </section>

        <section className="card" style={{ flex: "1 1 340px", minWidth: 0 }}>
          <div className="card-head">
            <h2>Average by point</h2>
            <span className="lbl">All {dept.name} staff</span>
          </div>
          <div style={{ padding: "0 18px 18px", display: "flex", flexDirection: "column", gap: 16 }}>
            {pointAvgs.map((p) => (
              <div key={p.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                  <span style={{ fontWeight: 700 }}>{p.name}</span>
                  <span style={{ fontWeight: 800 }}>{fmt(p.value)} / 5</span>
                </div>
                <Meter pct={((p.value ?? 0) / 5) * 100} color={p.color} />
                <div className="lbl small">{p.type === "dailyKpi" && avgVisits != null ? `Average ${fmt(avgVisits)} per day, target ${VISIT_TARGET}` : p.hint}</div>
              </div>
            ))}
            {weakest && (
              <div className="lbl small" style={{ borderTop: "1px solid #f0f4f8", paddingTop: 10 }}>
                Weakest point this month: <b style={{ color: "var(--ink)" }}>{weakest.name}</b>
              </div>
            )}
          </div>
        </section>

        <section className="card" style={{ flex: "1 1 300px", minWidth: 0 }}>
          <div className="card-head">
            <h2>Needs attention</h2>
            <span className="lbl">Lowest 3 scores</span>
          </div>
          <div style={{ padding: "0 18px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
            {attention.length === 0 && <div className="empty-state">No scores yet this month.</div>}
            {attention.map((s, i) => {
              const low = lowestPoint(s);
              return (
                <Link
                  key={s.id}
                  href={`/staff/${s.id}?month=${month}`}
                  className="person"
                  style={{ padding: "10px 12px", borderRadius: 14, background: i === 0 && (s.final ?? 100) < 60 ? "#FEF0F0" : "#FFF4E5" }}
                >
                  <span className={`av av-${i % 3}`}>{s.name.split(" ").pop()?.[0]}</span>
                  <span style={{ flex: 1 }}>
                    <span style={{ display: "block", fontWeight: 700, fontSize: 14 }}>
                      {s.name} · {s.final}
                    </span>
                    {low && <span style={{ display: "block", fontSize: 12, color: "var(--muted)" }}>Lowest: {low.label} {fmtPoint(low.v as number)}/5</span>}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="card" style={{ flex: "2 1 520px", minWidth: 0 }}>
          <div className="card-head">
            <h2>
              {kpiC?.name ?? "Daily count"} · {focus?.name ?? "—"} · {monthLabel(month).split(" ")[0]}
            </h2>
            {focus && (
              <Link href={`/visits${q("")}`} className="lbl">
                All staff →
              </Link>
            )}
          </div>
          <div style={{ padding: "0 18px 18px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(26px, 1fr))", gap: 4 }}>
              {Array.from({ length: days }, (_, i) => {
                const n = byDay.get(i + 1);
                return (
                  <div key={i} title={`Day ${i + 1}`} className={`cell ${n == null ? "empty" : visitTone(n, dept.kpi)}`} style={{ height: 34, fontSize: 12 }}>
                    {n ?? i + 1}
                  </div>
                );
              })}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginTop: 10, fontSize: 12, color: "var(--muted)" }}>
              <span><span className="sg">■</span> {VISIT_TARGET}+ on target</span>
              <span><span className="sy">■</span> {LOW_DAY_BELOW}–{VISIT_TARGET - 1} fine</span>
              <span><span className="sr">■</span> below {LOW_DAY_BELOW} low</span>
              <span><span style={{ color: "#c0cad6" }}>■</span> no entry (day number)</span>
            </div>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>
            All {dept.name} staff · {monthLabel(month).split(" ")[0]} ({rows.length})
          </h2>
          <div className="actions">
            <QuerySelect
              name="sort"
              label="Sort"
              value={sort}
              options={[{ value: "final", label: "Final score" }, ...crit.map((c) => ({ value: c.id, label: c.name })), { value: "name", label: "Name" }]}
            />
          </div>
        </div>
        <div className="scroll-x">
          <table>
            <thead>
              <tr>
                <th>Staff</th>
                {crit.map((c) =>
                  c.type === "dailyKpi" ? (
                    <th key={c.id} title="Average count per day this month, and days below the low-day limit">
                      Average {c.name}
                    </th>
                  ) : (
                    <th key={c.id}>{c.name}</th>
                  ),
                )}
                <th>Final</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td>
                    <PersonLink id={s.id} name={s.name} sub={dept.name} />
                  </td>
                  {crit.map((c) =>
                    c.type === "dailyKpi" ? (
                      <td key={c.id}>
                        {s.avgVisits == null ? (
                          <span className="sx">—</span>
                        ) : (
                          <>
                            <span className={s.avgVisits >= VISIT_TARGET ? "sg" : "sy"}>{s.avgVisits.toFixed(1)}</span> <span className="lbl small">/ day</span> ·{" "}
                            <span className={s.lowDays === 0 ? "sg" : s.lowDays <= 2 ? "sy" : "sr"} style={{ fontSize: 12 }}>
                              {s.lowDays} low
                            </span>
                          </>
                        )}
                      </td>
                    ) : (
                      <td key={c.id}>
                        <Point value={s.points[c.id]} />
                      </td>
                    ),
                  )}
                  <td><Final value={s.final} /></td>
                  <td><StatusPill status={s.status} /></td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={crit.length + 3} className="empty-state">
                    No staff yet. <Link href="/staff">Add staff</Link>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

const tints = {
  blue: { background: "var(--blue-50)", color: "var(--blue-600)" },
  navy: { background: "var(--navy-50)", color: "var(--navy)" },
  coral: { background: "var(--coral-50)", color: "var(--coral-600)" },
};

function KpiCard({ label, icon, tint, children }: { label: string; icon: "award" | "staff" | "visits" | "training"; tint: keyof typeof tints; children: React.ReactNode }) {
  return (
    <div className="card kpi">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
        <div className="lbl">{label}</div>
        <div className="ico" style={tints[tint]}>
          <Icon name={icon} size={20} />
        </div>
      </div>
      {children}
    </div>
  );
}
