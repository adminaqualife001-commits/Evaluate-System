import { requirePage, roleLabel } from "@/lib/auth";
import { PageHead } from "@/components/ui";
import { ChangePasswordForm } from "../settings/UserForms";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const me = await requirePage();
  return (
    <>
      <PageHead title="My account" sub={`${me.name} · signs in as ${me.email}`} />
      <div className="row" style={{ alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 380px", maxWidth: 460 }}>
          <ChangePasswordForm name={me.name} />
        </div>
        <section className="card pad col" style={{ flex: "1 1 300px", maxWidth: 460, gap: 8 }}>
          <h2>My roles</h2>
          <div className="lbl small">What you can do comes from your roles. An Admin changes them in Setup → Roles.</div>
          {me.roles.map((r) => (
            <div key={r.id} className="box">
              <span style={{ flex: 1, fontWeight: 600 }}>{roleLabel(r)}</span>
              {r.id === me.active.id && <span className="tag g">In use</span>}
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
