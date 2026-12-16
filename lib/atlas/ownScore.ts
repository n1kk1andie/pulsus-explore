// Score your own organisation (/score): a US bank's own figures read exactly as Explore reads every US bank, with the
// SAME functions (lib/atlas/orgHealth.ts: orgScore, orgParts, scaled; nothing here repeats their maths), and placed among
// US banks from the spread of today's readings, shipped as percentile points only (lib/atlas/data/org-extras.json; no
// bank's row). Runs in the browser; nothing is sent or kept. Pure, so it is tested directly (tests/score.test.mjs).

import { readField, type Raw } from "../calculators/common";
import { ORG_CUTS, ORG_INPUTS, ORG_ROLL, orgParts, orgScore, scaled, type OrgInputId } from "./orgHealth";
import { MIN_COMPLAINTS, SIZE_BANDS, sizeBandOf, type SizeBand } from "./operational";

/** One quarter as typed: total assets now and a year earlier ($ millions), the efficiency ratio, noncurrent loans (as a
 *  percentage, or as noncurrent loans and total loans in $ millions), the tier 1 leverage ratio, and, optionally,
 *  complaints received over the 12 months to the quarter's end. */
export type QuarterField = "assets" | "assetsYearAgo" | "efficiency" | "nclPct" | "ncl" | "loans" | "tier1" | "complaints";
export type QuarterInput = Partial<Record<QuarterField, Raw>>;
export interface QuarterRead {
  ok: boolean; errors: Partial<Record<QuarterField, string>>;
  raw: Partial<Record<OrgInputId, number>>; assets: number | null;
  /** Why complaints are not in the reading, when they were typed. */
  complaintsNote?: string;
}

/** A quarter's figures read into the inputs orgScore takes, as the build reads the FDIC's (scripts/operational/org.mjs,
 *  rawInputs): growth over the year, the efficiency ratio, noncurrent loans to loans, the tier 1 leverage ratio, and
 *  complaints per $1bn of total assets where there are at least MIN_COMPLAINTS (as for every bank Explore reads). */
export function readQuarter(v: QuarterInput): QuarterRead {
  const errors: Partial<Record<QuarterField, string>> = {};
  const get = (k: QuarterField, rule: Parameters<typeof readField>[1]) => { const r = readField(v[k], rule); if (r.error) errors[k] = r.error; return r.value; };
  const assets = get("assets", { required: true }), before = get("assetsYearAgo", { required: true });
  const eff = get("efficiency", { required: true, max: 500 }), tier1 = get("tier1", { required: true, max: 100 });
  const hasPct = v.nclPct !== undefined && String(v.nclPct ?? "").trim() !== "";
  let ncl: number | null = null;
  if (hasPct) ncl = get("nclPct", { required: true, max: 100 });
  else {
    const a = get("ncl", { required: true }), b = get("loans", { required: true });
    if (a !== null && b !== null) { if (b <= 0) errors.loans = "Enter total loans above zero."; else if (a > b) errors.ncl = "Noncurrent loans can't be more than total loans."; else ncl = (100 * a) / b; }
  }
  const complaints = get("complaints", { integer: true });
  if (assets !== null && assets <= 0) errors.assets = "Enter total assets above zero.";
  if (before !== null && before <= 0) errors.assetsYearAgo = "Enter total assets above zero.";
  if (eff !== null && eff <= 0) errors.efficiency = "Enter an efficiency ratio above zero.";
  if (tier1 !== null && tier1 <= 0) errors.tier1 = "Enter a tier 1 leverage ratio above zero.";
  const raw: Partial<Record<OrgInputId, number>> = {};
  let complaintsNote: string | undefined;
  if (!Object.keys(errors).length) {
    raw.growth = ((assets as number) / (before as number) - 1) * 100;
    raw.efficiency = eff as number; raw.loanQuality = ncl as number; raw.capital = tier1 as number;
    if (complaints !== null) {
      if (complaints >= MIN_COMPLAINTS) raw.complaints = complaints / ((assets as number) / 1000);
      else complaintsNote = `Under ${MIN_COMPLAINTS} complaints: read on momentum alone, as Explore reads every bank with fewer.`;
    }
  }
  return { ok: !Object.keys(errors).length, errors, raw, assets, complaintsNote };
}

export interface OwnReading { score: number; momentum: number; disorder?: number; parts: Partial<Record<OrgInputId, number>>; reads: { id: OrgInputId; value: number; reading: number }[] }
/** A quarter's Organisational Health with its two sides and what each input adds: orgScore and orgParts, unchanged. */
export function ownReading(raw: Partial<Record<OrgInputId, number>>): OwnReading | null {
  const r = orgScore(raw), parts = orgParts(raw);
  if (r.score === null || !parts || r.momentum === undefined) return null;
  const reads = ORG_INPUTS.filter((d) => raw[d.id] !== undefined).map((d) => ({ id: d.id, value: raw[d.id] as number, reading: scaled(d.id, raw[d.id] as number) as number }));
  return { score: r.score, momentum: r.momentum, ...(r.disorder !== undefined ? { disorder: r.disorder } : {}), parts, reads };
}

/** A spread of readings as percentile points (5th, 10th … 95th). */
export interface Dist { n: number; q: number[] }
export interface Placed { pct: number; side: "below" | "within" | "above" }
/** Where a reading sits in a spread: the share of readings below it, read from the percentile points by straight lines
 *  between them; below the 5th or above the 95th, said so rather than guessed. */
export function placeIn(score: number, d: Dist, points: number[]): Placed {
  const q = d.q;
  if (score < q[0]) return { pct: points[0], side: "below" };
  if (score > q[q.length - 1]) return { pct: points[points.length - 1], side: "above" };
  // The share at or below: the last point whose value the score reaches, and a straight line to the next.
  let i = 0; while (i + 1 < q.length && q[i + 1] <= score) i++;
  if (i + 1 >= q.length || q[i + 1] === q[i]) return { pct: points[i], side: "within" };
  return { pct: Math.round(points[i] + ((points[i + 1] - points[i]) * (score - q[i])) / (q[i + 1] - q[i])), side: "within" };
}
export const placedWords = (p: Placed) => (p.side === "below" ? "lower than about 95% of them" : p.side === "above" ? "higher than about 95% of them" : `higher than about ${p.pct}% of them`);
/** A bank's size band from its total assets in $ millions (the FDIC's bands, as Explore's US banks layer uses them). */
export const bandOfMillions = (assetsMillions: number): SizeBand => sizeBandOf(assetsMillions * 1000);
export const bandLabel = (b: SizeBand) => SIZE_BANDS.find((x) => x.id === b)!.label;

/** The four-quarter view: the rolling four-quarter average of the readings (ORG_ROLL), as Explore's stages are read from,
 *  and where it sits against the stage cut points (ORG_CUTS). The stage itself is read by Pulsus's engine from a bank's
 *  own run of readings over at least three years; Explore does not run the engine in a browser, so this is the level only. */
export function fourQuarter(scores: (number | null)[]): { avg: number; zone: "weak" | "middle" | "healthy" } | null {
  if (scores.length !== ORG_ROLL || scores.some((s) => s === null || !Number.isFinite(s))) return null;
  const avg = (scores as number[]).reduce((a, b) => a + b, 0) / ORG_ROLL;
  return { avg, zone: avg < ORG_CUTS.weak ? "weak" : avg < ORG_CUTS.healthy ? "middle" : "healthy" };
}
