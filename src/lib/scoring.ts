// Scoring rules shared by every page (server and client), so a score is the same everywhere.
// Each department's score points (Criterion) carry their own weight and settings; these are the formulas.

export type KpiConfig = { target: number; lowDayBelow: number };
export type QuizConfig = { passPct: number };
export const DEFAULT_KPI: KpiConfig = { target: 7, lowDayBelow: 5 };
export const DEFAULT_QUIZ: QuizConfig = { passPct: 60 };

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** A criterion's JSON config, with defaults filled in. */
export function kpiConfig(json: string | null | undefined): KpiConfig {
  try {
    const c = JSON.parse(json || "{}");
    return { target: num(c.target, DEFAULT_KPI.target), lowDayBelow: num(c.lowDayBelow, DEFAULT_KPI.lowDayBelow) };
  } catch {
    return DEFAULT_KPI;
  }
}
export function quizConfig(json: string | null | undefined): QuizConfig {
  try {
    return { passPct: num(JSON.parse(json || "{}").passPct, DEFAULT_QUIZ.passPct) };
  } catch {
    return DEFAULT_QUIZ;
  }
}

export type Tone = "g" | "y" | "r";

/** Low days in the month → Daily KPI score 1–5. */
export function kpiFromLowDays(low: number): number {
  if (low === 0) return 5;
  if (low === 1) return 4;
  if (low === 2) return 3;
  if (low <= 4) return 2;
  return 1;
}
export const KPI_TABLE_TEXT = "0 low days → 5 · 1 → 4 · 2 → 3 · 3–4 → 2 · 5+ → 1";

/** Training bands from the proposal: lowest percent for each score, 5 down to 2 (below the last = 1). */
export const TRAINING_BANDS: [score: number, minPct: number][] = [
  [5, 90],
  [4, 75],
  [3, 60],
  [2, 40],
];

/** Percent of questions answered correctly → Training score 1–5 (90%+ = 5, 75–89 = 4, 60–74 = 3, 40–59 = 2, below 40 = 1). */
export function trainingFromPct(pct: number): number {
  const p = Math.round(pct * 10) / 10; // avoid 89.99999 from float division
  for (const [score, min] of TRAINING_BANDS) if (p >= min) return score;
  return 1;
}
export const TRAINING_BANDS_TEXT = "90%+ = 5 · 75–89% = 4 · 60–74% = 3 · 40–59% = 2 · below 40% = 1";

/** Points (1–5) with their weights → weighted score 0–100. Null while any point is missing. */
export function finalScore(points: { value: number | null | undefined; weight: number }[]): number | null {
  if (points.length === 0 || points.some((p) => p.value == null)) return null;
  const total = points.reduce((a, p) => a + p.weight, 0) || 1;
  const sum = points.reduce((a, p) => a + (p.value as number) * p.weight, 0);
  return Math.round((sum / total) * 20);
}

export function visitTone(n: number, r: KpiConfig = DEFAULT_KPI): Tone {
  return n >= r.target ? "g" : n >= r.lowDayBelow ? "y" : "r";
}

export function pointTone(p: number | null | undefined): Tone | "x" {
  if (p == null) return "x";
  return p >= 3.75 ? "g" : p >= 2.75 ? "y" : "r";
}

/** Result of the month's final score (0–100). Highest band first. */
export const RESULT_BANDS: { min: number; label: string; tone: Tone }[] = [
  { min: 90, label: "Excellent", tone: "g" },
  { min: 75, label: "Passed", tone: "g" },
  { min: 60, label: "Conditional pass", tone: "y" },
  { min: 0, label: "Needs training", tone: "r" },
];
/** How a weekly check point becomes the month's score. */
export const WEEKLY_AVG_TEXT = "Month score of a point = (week 1 + week 2 + week 3 + week 4) ÷ number of weeks checked. A week not checked is left out, not counted as 0; a month with 5 Saturdays has 5 weeks.";

export const RESULT_BANDS_TEXT = "90–100 Excellent · 75–89 Passed · 60–74 Conditional pass · below 60 Needs training";

export function resultOf(f: number | null | undefined): { label: string; tone: Tone } | null {
  if (f == null) return null;
  return RESULT_BANDS.find((b) => f >= b.min) ?? RESULT_BANDS[RESULT_BANDS.length - 1];
}

export function finalTone(f: number | null | undefined): Tone | "x" {
  return resultOf(f)?.tone ?? "x";
}

export const STATUS_LABEL: Record<string, [string, string]> = {
  NONE: ["Not started", "warn"],
  IN_PROGRESS: ["Weekly checks", "wait"],
  DRAFT: ["Draft", "warn"],
  SENT: ["Waiting sign-off", "wait"],
  SIGNED: ["Signed", "ok"],
  REVIEW_REQUESTED: ["Review requested", "warn"],
  REOPENED: ["Reopened · fixing", "bad"],
};

/** Average, 1 decimal. */
export function avg1(xs: number[]): number | null {
  return xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;
}

export const fmtPoint = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** Colours for score points in charts and meters, by position. */
export const POINT_COLORS = ["var(--blue)", "var(--navy)", "#7DD3FC", "var(--coral)", "#16A34A", "#A855F7"];
