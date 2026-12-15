// Organisational Health: momentum minus disorder, read for each US bank from published figures, with its stage
// (Growth, Stability, Drift, Decay, Renewal (Turnaround)) from the same engine as every other reading in Explore. This is the one
// definition: the build (scripts/operational/org.mjs), the back-tests (scripts/operational/backtest-oos.mjs) and the app
// all read it, so they cannot drift apart.
//
//   Momentum   the financial side (ORG_INPUTS), from the FDIC's quarterly call reports.
//   Disorder   the operational side: complaints relative to size, where the CFPB publishes them for the bank.
//
// Each input is scaled against ONE fixed reference (ORG_REF): its median and spread over every US bank-quarter from
// 2006 to 2014, turned to 0–1 by the normal curve, so a bank's reading moves with its own figures, not with its peers that
// quarter. The two sides carry equal weight; a bank with no complaints data is read on momentum alone:
//
//   with complaints:  score = 100 × (W_fin × momentum + W_op × (1 − disorder)) / (W_fin + W_op)
//   without:          score = 100 × momentum
//
// Fixed on the 2008–2014 failures only, then tested on 2015–2026 failures it had not seen (ORG_TEST). Explore publishes
// medians, stage counts and outlooks of groups only, never a name. Pure.

/** Financial (momentum) and operational (disorder) carry equal weight. */
export const ORG_SIDE_WEIGHTS = { financial: 50, operational: 50 } as const;

export type OrgInputId = "growth" | "efficiency" | "loanQuality" | "capital" | "complaints";
export interface OrgInput { id: OrgInputId; side: "financial" | "operational"; label: string; better: "higher" | "lower"; source: string; log?: true }
/** The inputs: equal weights within each side. No staff measure: in the back-tests it added noise, not warning. */
export const ORG_INPUTS: OrgInput[] = [
  { id: "growth", side: "financial", label: "Growth: total assets, change over the year (%)", better: "higher", source: "FDIC call reports (ASSET)" },
  { id: "efficiency", side: "financial", label: "Efficiency: the efficiency ratio, non-interest expense to revenue (%)", better: "lower", source: "FDIC call reports (EEFFR)" },
  { id: "loanQuality", side: "financial", label: "Loan quality: noncurrent loans to loans (%)", better: "lower", source: "FDIC call reports (NCLNLSR)" },
  { id: "capital", side: "financial", label: "Capital: tier 1 leverage ratio (%)", better: "higher", source: "FDIC call reports (RBC1AAJ)" },
  { id: "complaints", side: "operational", label: "Complaints received over 12 months, per $1bn of total assets (log scale)", better: "lower", source: "CFPB Consumer Complaint Database (the banks it publishes complaints for)", log: true },
];
/** The fixed reference each input is read against: median and spread (interquartile range ÷ 1.349) over every US
 *  bank-quarter 2006 Q1 – 2014 Q4 (FDIC call reports). Complaints start later (the CFPB's database begins in December
 *  2011), so theirs is the matched banks' complaints over the 12 months to each quarter end from Q4 2012 to Q4 2014, per
 *  $1bn of total assets, on a log scale (243 bank-quarters, 30 banks; scripts/operational/org.mjs, complaintsReference):
 *  the earliest years the CFPB published, ending with the same 2014 as the other measures. */
export const ORG_REF: Record<OrgInputId, { median: number; scale: number }> = {
  growth: { median: 4.17325, scale: 7.89339 },
  efficiency: { median: 70.46696, scale: 16.34270 },
  loanQuality: { median: 1.03087, scale: 1.61674 },
  capital: { median: 9.76532, scale: 2.56700 },
  complaints: { median: 0.76009, scale: 0.27229 },
};
/** The fewest financial inputs a bank needs for a reading. */
export const ORG_MIN_FINANCIAL = 3;
/** Stage cut points on the score: weak below 31, healthy from 50 (the 15th and 50th percentiles of surviving banks' readings
 *  in 2008–2014). The engine's own stage rules are kept; each reading is mapped onto its levels (82 healthy, 65 watch). */
export const ORG_CUTS = { weak: 31, healthy: 50 } as const;
/** The stages are read from a rolling four-quarter average of each bank's readings, with the operating states' buffer. */
export const ORG_ROLL = 4;
/** Whether the stages are published. */
export const ORG_STATES_SHOWN = true;
/** The test on failures it had not seen (scripts/operational/backtest-oos.mjs, 14 Dec 2026): US bank failures 2015–2026,
 *  each against up to 50 surviving banks of the same size in the same quarter. `auc1`: one quarter before failure, the
 *  chance a failing bank reads lower than a similar surviving one (of `failedAt1` failures with a reading then);
 *  `warning`: the median number of quarters in a row it was flagged before failing; `falseAlarm`: the share of the
 *  surviving banks flagged at the same threshold. */
export const ORG_TEST = { failures: 45, failedAt1: 38, from: 2015, to: 2026, auc1: 0.89, warning: 8, falseAlarm: 0.15 } as const;

/** Said wherever momentum is explained. */
export const ORG_ENGAGEMENT_NOTE = "Staff engagement isn't public, so momentum is built from financial throughput and soundness.";
/** Government agencies' Organisational Health, said plainly wherever it is shown. */
export const GOV_NOTE = "For government agencies this is a limited operational measure (for example, how promptly information requests are answered), not a full reading of organisational health.";
/** Where a group has one side only: that side alone, with a short note. */
export const ORG_NOTE = {
  operational: "Based on operational data only, so not directly comparable with scores that combine both sides. Financial measures aren't used for government agencies yet.",
  financial: "Based on financial data only, so not directly comparable with scores that combine both sides.",
} as const;

const erf = (x: number) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
/** An input's value read against its fixed reference, 0–1, turned so that 1 is stronger (momentum) or more disordered (complaints). */
export function scaled(id: OrgInputId, v: number, ref: Record<OrgInputId, { median: number; scale: number }> = ORG_REF): number | undefined {
  if (!Number.isFinite(v) || (ORG_INPUTS.find((d) => d.id === id)!.log && v <= 0)) return undefined;
  const r = ref[id], x = ORG_INPUTS.find((d) => d.id === id)!.log ? Math.log10(v) : v;
  const p = 0.5 * (1 + erf(Math.max(-6, Math.min(6, (x - r.median) / r.scale)) / Math.SQRT2));
  if (id === "complaints") return p;   // more complaints, more disorder
  return ORG_INPUTS.find((d) => d.id === id)!.better === "higher" ? p : 1 - p;
}
/** A bank's reading from its raw inputs (any may be missing). Null with fewer than ORG_MIN_FINANCIAL financial inputs. */
export function orgScore(raw: Partial<Record<OrgInputId, number>>, ref = ORG_REF): { score: number | null; momentum?: number; disorder?: number } {
  const m = ORG_INPUTS.filter((d) => d.side === "financial").map((d) => (raw[d.id] === undefined ? undefined : scaled(d.id, raw[d.id] as number, ref))).filter((x): x is number => Number.isFinite(x));
  if (m.length < ORG_MIN_FINANCIAL) return { score: null };
  const momentum = m.reduce((a, b) => a + b, 0) / m.length;
  const disorder = raw.complaints === undefined ? undefined : scaled("complaints", raw.complaints, ref);
  if (disorder === undefined) return { score: Math.round(100 * momentum), momentum };
  const W = ORG_SIDE_WEIGHTS;
  return { score: Math.round((100 * (W.financial * momentum + W.operational * (1 - disorder))) / (W.financial + W.operational)), momentum, disorder };
}
/** The same reading split into what each input adds, in points out of 100 (orgScore's own scaling and weights, unrounded):
 *  the parts sum to the score before rounding. Null where orgScore gives no reading. Used to say why a reading moved
 *  (each input's part now minus its part a year earlier) and to show a reading's make-up; it changes nothing in orgScore. */
export function orgParts(raw: Partial<Record<OrgInputId, number>>, ref = ORG_REF): Partial<Record<OrgInputId, number>> | null {
  const fin = ORG_INPUTS.filter((d) => d.side === "financial").map((d) => [d.id, raw[d.id] === undefined ? undefined : scaled(d.id, raw[d.id] as number, ref)] as const)
    .filter((x): x is readonly [OrgInputId, number] => Number.isFinite(x[1]));
  if (fin.length < ORG_MIN_FINANCIAL) return null;
  const disorder = raw.complaints === undefined ? undefined : scaled("complaints", raw.complaints, ref);
  const W = ORG_SIDE_WEIGHTS, wf = disorder === undefined ? 1 : W.financial / (W.financial + W.operational);
  const out: Partial<Record<OrgInputId, number>> = {};
  for (const [id, s] of fin) out[id] = (100 * wf * s) / fin.length;
  if (disorder !== undefined) out.complaints = (100 * W.operational * (1 - disorder)) / (W.financial + W.operational);
  return out;
}
/** A reading mapped onto the engine's own levels before the engine reads it for a stage (ORG_CUTS → 65 and 82). */
export function stageMap(v: number, cuts: { weak: number; healthy: number } = ORG_CUTS): number {
  const { weak: w, healthy: h } = cuts;
  return v < w ? (v * 65) / w : v < h ? 65 + ((v - w) * 17) / (h - w) : 82 + ((v - h) * 18) / (100 - h);
}

/** The first, percentile-based version, kept for the earlier back-test (scripts/operational/backtest-emm.mjs) only. */
export function percentiles(values: Map<string, number>): Map<string, number> {
  const xs = [...values.entries()].filter(([, v]) => Number.isFinite(v)).sort((a, b) => a[1] - b[1]);
  const out = new Map<string, number>(); const n = xs.length;
  for (let i = 0; i < n;) { let j = i; while (j + 1 < n && xs[j + 1][1] === xs[i][1]) j++; const p = ((i + j) / 2 + 0.5) / n; for (let k = i; k <= j; k++) out.set(xs[k][0], p); i = j + 1; }
  return out;
}
/** The first version's score (back-test only): 50 + 50 × (momentum − disorder) from inputs already scaled 0–1. */
export function emmScore(s: Partial<Record<"growth" | "efficiency" | "complaints" | "staff", number>>): { score: number | null } {
  const f = [s.growth, s.efficiency].filter((x): x is number => Number.isFinite(x)), o = [s.complaints, s.staff].filter((x): x is number => Number.isFinite(x));
  if (!f.length || !o.length) return { score: null };
  const mo = f.reduce((a, b) => a + b, 0) / f.length, di = o.reduce((a, b) => a + b, 0) / o.length;
  return { score: Math.round(100 * (0.5 * mo + 0.5 * (1 - di))) };
}

/** A group's Organisational Health as Explore shows it: the momentum-minus-disorder median where Explore reads it (US banks), else the side the group has. */
export interface OrgHealth { score: number | null; basis: "emm" | "financial" | "operational" | null; note?: string }
export function orgHealthOf(emm: number | null | undefined, financial: number | null | undefined, operational: number | null | undefined): OrgHealth {
  if (Number.isFinite(emm)) return { score: emm as number, basis: "emm" };
  if (Number.isFinite(financial)) return { score: financial as number, basis: "financial", note: ORG_NOTE.financial };
  if (Number.isFinite(operational)) return { score: operational as number, basis: "operational", note: ORG_NOTE.operational };
  return { score: null, basis: null };
}
/** Many groups together (the front page's headline): each group's figure weighted by its number of organisations. */
export function orgTogether(groups: { n: number; org: OrgHealth }[]) {
  const vis = groups.filter((g) => g.n > 0 && g.org.score !== null);
  const n = vis.reduce((t, g) => t + g.n, 0);
  const count = (b: OrgHealth["basis"]) => vis.filter((g) => g.org.basis === b).reduce((t, g) => t + g.n, 0);
  return { score: n ? Math.round(vis.reduce((t, g) => t + g.n * (g.org.score as number), 0) / n) : null, n, emm: count("emm"), financialOnly: count("financial"), operationalOnly: count("operational") };
}
