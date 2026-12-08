import Link from "next/link";
import { prisma } from "@/lib/db";
import { can, canIn, requirePage, staffScope } from "@/lib/auth";
import { visibleDepartments } from "@/lib/departments";
import { getDeptMonth } from "@/lib/evaluation";
import { monthKey, monthLabel } from "@/lib/dates";
import { Avatar, Final, PageHead, StatusPill } from "@/components/ui";
import { AddStaff } from "./AddStaff";

export const dynamic = "force-dynamic";

export default async function StaffList() {
  const user = await requirePage("staff.view");
  const month = monthKey();
  const depts = (await visibleDepartments(user)).filter((d) => canIn(user, d.id, "staff.view"));
  const [groups, removed] = await Promise.all([
    Promise.all(depts.map(async (d) => ({ dept: d, people: await getDeptMonth(d, month) }))),
    prisma.staff.findMany({ where: { active: false, ...staffScope(user) }, orderBy: { name: "asc" }, select: { id: true, name: true, department: { select: { name: true } } } }),
  ]);

  return (
    <>
      <PageHead title="Staff" sub={`Open a person to see their points and history${can(user, "staff.edit") ? ", or to edit or remove them" : ""} · ${monthLabel(month)}`} />

      {can(user, "staff.edit") && depts.length > 0 && <AddStaff departments={depts.map((d) => ({ id: d.id, name: d.name }))} withLogin={can(user, "staff.manage")} />}

      {groups.map(({ dept, people }) => (
        <section key={dept.id} className="col" style={{ gap: 12 }}>
          {groups.length > 1 && (
            <h2>
              {dept.name} <span className="lbl">({people.length})</span>
            </h2>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
            {people.map((s) => (
              <Link key={s.id} href={`/staff/${s.id}`} className="card pad person" style={{ gap: 14 }}>
                <Avatar name={s.name} size={44} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 800, fontSize: 15 }}>{s.name}</span>
                  <span className="lbl small" style={{ display: "block", marginBottom: 6 }}>
                    {dept.name}
                  </span>
                  <StatusPill status={s.status} />
                </span>
                <Final value={s.final} />
              </Link>
            ))}
            {people.length === 0 && <div className="card empty-state">No staff in {dept.name} yet.</div>}
          </div>
        </section>
      ))}

      {removed.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Removed from the team ({removed.length})</h2>
            <span className="lbl">History kept · open a person to bring them back</span>
          </div>
          <div style={{ padding: "0 18px 18px", display: "flex", flexWrap: "wrap", gap: 8 }}>
            {removed.map((s) => (
              <Link key={s.id} href={`/staff/${s.id}`} className="btn">
                {s.name} <span className="lbl small">· {s.department.name}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
