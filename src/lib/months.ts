import { monthKey, monthLabel, prevMonthKey } from "./dates";

/** Current month and the 11 before it, for month pickers. */
export function monthOptions(): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  let k = monthKey();
  for (let i = 0; i < 12; i++) {
    out.push({ value: k, label: monthLabel(k) });
    k = prevMonthKey(k);
  }
  return out;
}

export function pickMonth(param: string | string[] | undefined): string {
  const v = Array.isArray(param) ? param[0] : param;
  return v && /^\d{4}-\d{2}$/.test(v) ? v : monthKey();
}
