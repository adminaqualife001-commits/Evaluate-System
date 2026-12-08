"use client";

import { useRouter } from "next/navigation";

export function DatePick({ value }: { value: string }) {
  const router = useRouter();
  return (
    <input
      type="date"
      className="in"
      value={value}
      onChange={(e) => e.target.value && router.push(`/visits?date=${e.target.value}`)}
    />
  );
}
