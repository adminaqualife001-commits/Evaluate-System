"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** A <select> that writes its value into the URL (?name=value), so server pages re-render. */
export function QuerySelect({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label?: string;
  value: string;
  options: { value: string; label: string }[];
}) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  return (
    <label className={pending ? "pending-dim" : undefined} style={{ fontSize: 13, color: "var(--muted)", display: "flex", gap: 6, alignItems: "center" }}>
      {label}
      <select
        className="in"
        value={value}
        onChange={(e) => {
          const next = new URLSearchParams(params.toString());
          next.set(name, e.target.value);
          start(() => router.push(`${path}?${next.toString()}`));
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
