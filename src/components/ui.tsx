import Link from "next/link";
import { finalTone, fmtPoint, pointTone, resultOf, STATUS_LABEL } from "@/lib/scoring";

const toneText = { g: "sg", y: "sy", r: "sr", x: "sx" } as const;
const toneBg = { g: "#ECFDF3", y: "#FFF4E5", r: "#FEF0F0", x: "#F3F6F9" } as const;

export function PageHead({ title, sub, children }: { title: React.ReactNode; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}

export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  const letter = name.trim().split(/\s+/).pop()?.[0]?.toUpperCase() ?? "?";
  const variant = name.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 3;
  return (
    <span className={`av av-${variant}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}>
      {letter}
    </span>
  );
}

export function PersonLink({ id, name, sub }: { id: string; name: string; sub?: string }) {
  return (
    <Link href={`/staff/${id}`} className="person">
      <Avatar name={name} />
      <span>
        <span style={{ fontWeight: 700 }}>{name}</span>
        {sub && <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 500 }}>{sub}</div>}
      </span>
    </Link>
  );
}

export function Point({ value }: { value: number | null }) {
  if (value == null) return <span className="sx">—</span>;
  return (
    <>
      <span className={toneText[pointTone(value)]}>{fmtPoint(value)}</span> <span className="lbl small">/ 5</span>
    </>
  );
}

export function Final({ value, result = true }: { value: number | null; result?: boolean }) {
  const t = finalTone(value);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
      <span className={`final ${toneText[t]}`} style={{ background: toneBg[t] }}>
        {value ?? "—"}
      </span>
      {result && <Result value={value} />}
    </span>
  );
}

/** The month's result: Excellent / Passed / Conditional pass / Needs training. */
export function Result({ value, big = false }: { value: number | null | undefined; big?: boolean }) {
  const r = resultOf(value);
  if (!r) return null;
  const excellent = r.label === "Excellent";
  return (
    <span
      className={`tag ${r.tone}`}
      style={{
        ...(big ? { fontSize: 13, padding: "4px 10px" } : {}),
        ...(excellent ? { background: "#067647", color: "#fff" } : {}),
      }}
    >
      {excellent ? "★ " : ""}
      {r.label}
    </span>
  );
}

export function Delta({ now, before }: { now: number | null; before: number | null | undefined }) {
  if (now == null || before == null || now === before) return null;
  const d = now - before;
  return <span className={d > 0 ? "up" : "dn"}>{d > 0 ? `↑${d}` : `↓${-d}`}</span>;
}

export function StatusPill({ status }: { status: string }) {
  const [label, cls] = STATUS_LABEL[status] ?? [status, "wait"];
  return <span className={`pill ${cls}`}>{label}</span>;
}

export function Meter({ pct, color = "var(--blue)", height = 10 }: { pct: number; color?: string; height?: number }) {
  return (
    <div className="meter" style={{ height }}>
      <div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
    </div>
  );
}
