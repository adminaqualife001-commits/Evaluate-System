import "server-only";
import { prisma } from "./db";

export type OffLookup = {
  /** The day off for this person on this date (their own leave, or a holiday for everyone), if any. */
  get(staffId: string, date: Date): { reason: string; holiday: boolean } | undefined;
  has(staffId: string, date: Date): boolean;
};

/** Days off (leave + holidays) between start (inclusive) and end (exclusive). */
export async function getDaysOff(start: Date, end: Date, staffIds?: string[]): Promise<OffLookup> {
  const rows = await prisma.dayOff.findMany({
    where: { date: { gte: start, lt: end }, ...(staffIds ? { OR: [{ staffId: null }, { staffId: { in: staffIds } }] } : {}) },
  });
  const key = (id: string | null, d: Date) => `${id ?? "*"}|${d.getTime()}`;
  const map = new Map(rows.map((r) => [key(r.staffId, r.date), { reason: r.reason, holiday: r.staffId == null }]));
  const get = (staffId: string, date: Date) => map.get(key(staffId, date)) ?? map.get(key(null, date));
  return { get, has: (staffId, date) => get(staffId, date) != null };
}
