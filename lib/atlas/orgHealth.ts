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

export type OrgInputId = "growth" | "efficiency" | "loanQuality" | "capital" | "liquidity" | "complaints";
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
export type OrgRef = Partial<Record<OrgInputId, { median: number; scale: number }>>;
export const ORG_REF: OrgRef = {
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
/** The method's version. Any change to a definition here that changes a reading or a stage is a new version; Pulsus
 *  Platform's port (lib/atlas/emmD2.ts, METHOD_VERSION) carries the same one. D2-2026-12b: the complaints reference from
 *  Q4 2012 – Q4 2014. D2-2026-12c: the stage floor (ORG_STAGE_FLOOR). */
export const ORG_METHOD_VERSION = "D2-2026-12c";
/** The stage floor: the stage shown is never better than the score for the period allows. Below `drift` it is at least
 *  Drift; below `decay` it is Decay (the engine's Distress). Read from the organisation's own score for the period shown
 *  (its quarterly or yearly reading), not the rolling average the engine reads. The same for every sector; the score, the
 *  cut points and the inputs are unchanged. Set on earlier failures and tested on later ones (ORG_FLOOR_TEST). */
export const ORG_STAGE_FLOOR = { drift: 30, decay: 25 } as const;
/** How bad each stage is, for the floor: Decay (Distress) worst, then Drift, then every other stage alike. */
const STAGE_SEVERITY: Record<string, number> = { Distress: 2, Drift: 1 };
/** The stage the floor allows for a score: "Distress" below ORG_STAGE_FLOOR.decay, "Drift" below .drift, else none. */
export function floorOf(score: number | null | undefined): "Distress" | "Drift" | null {
  if (typeof score !== "number" || !Number.isFinite(score)) return null;
  return score < ORG_STAGE_FLOOR.decay ? "Distress" : score < ORG_STAGE_FLOOR.drift ? "Drift" : null;
}
/** The stage shown: the worse of the engine's stage and the floor's. No stage from the engine stays no stage (an
 *  organisation without the history for a stage gets none from the floor either); no score, no floor. */
export function flooredStage<S extends string>(stage: S | null | undefined, score: number | null | undefined): S | "Distress" | "Drift" | null {
  if (!stage) return null;
  const f = floorOf(score);
  return f && STAGE_SEVERITY[f] > (STAGE_SEVERITY[stage] ?? 0) ? f : stage;
}
/** A run of stages by period (history.mjs lifeRun) with the floor applied at each period, from the score for that period.
 *  The engine's run itself (and its buffer, which reads the stage before) is left as the engine gave it. */
export function flooredRun<L extends { state: string }>(lives: Record<string, L>, scores: Record<string, number | null | undefined>): Record<string, L> {
  const out: Record<string, L> = {};
  for (const [p, l] of Object.entries(lives)) { const st = flooredStage(l.state, scores[p]); out[p] = st === l.state ? l : { ...l, state: st as string }; }
  return out;
}
/** The floor's back-test (analysis, 15 Dec 2026): settings fixed on earlier failures, scored on later ones
 *  not used to set them, on the published stage path (the 3-point buffer, then the floor; no stage stays no stage). `flagged`: the share of those failures shown as Drift or worse one period before failure, before
 *  and with the floor; `survivors`: the share of similar surviving organisations shown so; `auc`: the stage's AUC one and
 *  four periods before (banks and credit unions). `inSample`: the earlier failures the settings were fixed on; `warning`:
 *  the median number of periods ahead the stage alone (Drift or worse) gave warning, before and with the floor, counting
 *  failures it never flagged as none (`warningFlagged`: counting only those it flagged); `yearAhead`: the share flagged at
 *  least a year ahead; `noWarning`: failures the stage never flagged, with the floor. Hospitals' warning time is left out
 *  until QA provides it. The one source of these figures: the History page (/history) and the method page both read them
 *  (lib/atlas/trackRecord.ts), so the two always match. Analysis only: not a figure Explore computes. */
export const ORG_FLOOR_TEST = {
  "us-banks": { failures: 45, from: 2015, to: 2026, flagged: [0.63, 0.79], survivors: [0.062, 0.083], auc1: [0.878, 0.884], auc4: [0.833, 0.833],
    regulator: "FDIC", what: "failures", unit: "quarter", inSample: { failures: 519, from: 2008, to: 2014 }, warning: [3, 8] },
  "us-credit-unions": { failures: 69, from: 2015, to: 2026, flagged: [0.65, 0.77], survivors: [0.16, 0.191], auc1: [0.851, 0.860], auc4: [0.708, 0.717],
    regulator: "NCUA", what: "failures", unit: "quarter", inSample: { failures: 121, from: 2009, to: 2014 }, warning: [2, 2], warningFlagged: [3, 4], yearAhead: [0.275, 0.377], noWarning: 16 },
  "us-hospitals": { failures: 135, from: 2020, to: 2026, flagged: [0.565, 0.618], survivors: [0.265, 0.278],
    regulator: "CMS", what: "closures", unit: "year", inSample: { failures: 197, from: 2014, to: 2019 } },
} as const;
/** The track record's sectors, in the order the History page and the method page list them. */
export const ORG_TRACK_SECTORS = ["us-banks", "us-credit-unions", "us-hospitals"] as const;
export type OrgTrackSector = (typeof ORG_TRACK_SECTORS)[number];
/** The test on failures it had not seen (scripts/operational/backtest-oos.mjs, 14 Dec 2026): US bank failures 2015–2026,
 *  each against up to 50 surviving banks of the same size in the same quarter. `auc1`: one quarter before failure, the
 *  chance a failing bank reads lower than a similar surviving one (of `failedAt1` failures with a reading then);
 *  `warning`: the median number of quarters in a row it was flagged before failing; `falseAlarm`: the share of the
 *  surviving banks flagged at the same threshold. */
export const ORG_TEST = { failures: 45, failedAt1: 38, from: 2015, to: 2026, auc1: 0.89, warning: 8, falseAlarm: 0.12 } as const;

// ── Credit unions and hospitals: the same score (orgScore), momentum alone, with each sector's input map ───────────────
// Fixed the same way as the banks' (scripts/operational/backtest-cu.mjs and backtest-hospitals.mjs, 15 Dec 2026): each
// input's reference from the in-sample years only, the stage lines from in-sample surviving organisations' readings, then
// tested on later failures it had not seen. There is no complaints side for either (the CFPB publishes complaints for few
// credit unions, and none for hospitals), so each is one side only and not directly comparable with US banks' two sides.
export type OrgSectorId = "us-credit-unions" | "us-hospitals";
export interface OrgSectorTest {
  /** Failures (credit unions) or closures (hospitals) in the unseen period, and how many had a reading one period before. */
  failures: number; failedAt1: number; from: number; to: number;
  /** One period before failure: the chance a failing organisation read lower than a similar surviving one. */
  auc1: number;
  /** The median number of periods in a row the score flagged a failing organisation (score alone, no stages). */
  warning: number;
  /** The share of similar surviving organisations flagged at the same level (score alone). */
  falseAlarm: number;
  unit: "quarter" | "year";
}
export interface OrgSector {
  layer: OrgSectorId; noun: string; plural: string; cadence: "quarterly" | "yearly";
  inputs: OrgInput[]; ref: OrgRef; cuts: { weak: number; healthy: number }; roll: number; refYears: string;
  /** Whether the stages are published: only where most organisations keep their stage from one period to the next
   *  (ORG_STAGES_MIN_KEPT). `stagesNote`: said where they are not. */
  stagesShown: boolean; stagesNote?: string;
  /** What the reading is, in plain words, for the cards. */
  plain: string; caveats: string[]; test: OrgSectorTest;
}
/** US credit unions: the NCUA's closest equivalents of the banks' four inputs. */
export const ORG_CU_INPUTS: OrgInput[] = [
  { id: "growth", side: "financial", label: "Growth: total assets, change over the year (%)", better: "higher", source: "NCUA call reports (5300, total assets)" },
  { id: "efficiency", side: "financial", label: "Efficiency: non-interest expense to net interest income plus non-interest income (%)", better: "lower", source: "NCUA call reports (5300)" },
  { id: "loanQuality", side: "financial", label: "Loan quality: delinquent loans (two months or more) to loans (%)", better: "lower", source: "NCUA call reports (5300)" },
  { id: "capital", side: "financial", label: "Capital: net worth ratio (%)", better: "higher", source: "NCUA call reports (5300)" },
];
/** Every US credit-union quarter 2006 Q1 – 2014 Q4 (NCUA call reports): median and spread, as ORG_REF. */
export const ORG_CU_REF: OrgRef = {
  growth: { median: 2.69737, scale: 6.74055 },
  efficiency: { median: 84.51577, scale: 15.07842 },
  loanQuality: { median: 1.03839, scale: 1.34381 },
  capital: { median: 12.13028, scale: 4.89751 },
};
/** US hospitals: no loan quality; growth, cost to revenue, and two readings of capital and liquidity (Medicare cost reports). */
export const ORG_HOSPITAL_INPUTS: OrgInput[] = [
  { id: "growth", side: "financial", label: "Growth: total revenue (net patient revenue plus other income), change over the year (%)", better: "higher", source: "CMS Medicare cost reports (HCRIS)" },
  { id: "efficiency", side: "financial", label: "Efficiency: total operating expense to total revenue (%)", better: "lower", source: "CMS Medicare cost reports (HCRIS)" },
  { id: "capital", side: "financial", label: "Capital: equity ratio, fund balances to total assets (%)", better: "higher", source: "CMS Medicare cost reports (HCRIS)" },
  { id: "liquidity", side: "financial", label: "Liquidity: days cash on hand, cash and temporary investments over daily operating expense less depreciation", better: "higher", source: "CMS Medicare cost reports (HCRIS)" },
];
/** Every US hospital-year, fiscal years 2011–2018 (HCRIS): median and spread. */
export const ORG_HOSPITAL_REF: OrgRef = {
  growth: { median: 3.46346, scale: 7.98034 },
  efficiency: { median: 95.69521, scale: 8.49057 },
  capital: { median: 53.42454, scale: 33.94768 },
  liquidity: { median: 24.11148, scale: 48.95961 },
};
export const ORG_SECTORS: Record<OrgSectorId, OrgSector> = {
  "us-credit-unions": {
    layer: "us-credit-unions", noun: "credit union", plural: "credit unions", cadence: "quarterly", inputs: ORG_CU_INPUTS, ref: ORG_CU_REF, refYears: "2006–2014",
    // The 15th and 50th percentiles of surviving credit unions' readings, 2009–2014 failures' controls.
    cuts: { weak: 32, healthy: 49 }, roll: 4, stagesShown: true,
    plain: "Momentum only, from NCUA quarterly filings: growth, efficiency, delinquent loans and the net worth ratio, each read against one fixed reference.",
    caveats: ["Failures are matched to the NCUA's records by name and state: the NCUA's list gives no charter numbers."],
    test: { failures: 70, failedAt1: 60, from: 2015, to: 2026, auc1: 0.87, warning: 2, falseAlarm: 0.23, unit: "quarter" },
  },
  "us-hospitals": {
    layer: "us-hospitals", noun: "hospital", plural: "hospitals", cadence: "yearly", inputs: ORG_HOSPITAL_INPUTS, ref: ORG_HOSPITAL_REF, refYears: "fiscal years 2011–2018",
    // The 15th and 50th percentiles of surviving hospitals' readings, 2014–2019 closures' controls. Yearly readings: no rolling.
    cuts: { weak: 31, healthy: 53 }, roll: 1,
    // Measured, not shown: 34–46% of hospitals kept their stage from one year to the next (2021–2024), under ORG_STAGES_MIN_KEPT.
    stagesShown: false, stagesNote: "Hospital stages aren't shown: hospitals report once a year, and their stage changes too often to be reliable.",
    plain: "Momentum only, from Medicare cost reports: revenue growth, cost to revenue, equity ratio and days cash on hand, each read against one fixed reference.",
    caveats: ["Closures come from CMS termination records, which may still include some mergers.", "Cost reports are filed months after the year ends, so the figures arrive late."],
    test: { failures: 137, failedAt1: 131, from: 2020, to: 2026, auc1: 0.79, warning: 1, falseAlarm: 0.18, unit: "year" },
  },
};
/** The least share of organisations keeping their stage from one period to the next for stages to be shown. */
export const ORG_STAGES_MIN_KEPT = 0.75;
export const isOrgSector = (id: string): id is OrgSectorId => id in ORG_SECTORS;

/** Said wherever momentum is explained. */
export const ORG_ENGAGEMENT_NOTE = "Staff engagement isn't public, so momentum is built from financial throughput and soundness.";
/** Government agencies' Organisational Health, said plainly wherever it is shown. */
export const GOV_NOTE = "For government agencies this is a limited operational measure (for example, how promptly information requests are answered), not a full reading of organisational health.";
/** Where a group has one side only: that side alone, with a short note. */
export const ORG_NOTE = {
  operational: "Based on operational data only, so not directly comparable with scores that combine both sides. Financial measures aren't used for government agencies yet.",
  financial: "Based on financial data only, so not directly comparable with scores that combine both sides.",
  momentum: "Momentum only (no complaints side), so not directly comparable with US banks' score, which adds complaints where the CFPB publishes them.",
} as const;

const erf = (x: number) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
/** An input's value read against its fixed reference, 0–1, turned so that 1 is stronger (momentum) or more disordered (complaints).
 *  `inputs`: the sector's input map (ORG_INPUTS for US banks, ORG_SECTORS[…].inputs for the others). */
export function scaled(id: OrgInputId, v: number, ref: OrgRef = ORG_REF, inputs: OrgInput[] = ORG_INPUTS): number | undefined {
  const d = inputs.find((x) => x.id === id), r = ref[id];
  if (!d || !r || !Number.isFinite(v) || (d.log && v <= 0)) return undefined;
  const x = d.log ? Math.log10(v) : v;
  const p = 0.5 * (1 + erf(Math.max(-6, Math.min(6, (x - r.median) / r.scale)) / Math.SQRT2));
  if (id === "complaints") return p;   // more complaints, more disorder
  return d.better === "higher" ? p : 1 - p;
}
/** An organisation's reading from its raw inputs (any may be missing). Null with fewer than ORG_MIN_FINANCIAL financial inputs.
 *  The one definition for every sector: US banks with their defaults; credit unions and hospitals with their own input map
 *  and reference (ORG_SECTORS), momentum alone. */
export function orgScore(raw: Partial<Record<OrgInputId, number>>, ref: OrgRef = ORG_REF, inputs: OrgInput[] = ORG_INPUTS): { score: number | null; momentum?: number; disorder?: number } {
  const m = inputs.filter((d) => d.side === "financial").map((d) => (raw[d.id] === undefined ? undefined : scaled(d.id, raw[d.id] as number, ref, inputs))).filter((x): x is number => Number.isFinite(x));
  if (m.length < ORG_MIN_FINANCIAL) return { score: null };
  const momentum = m.reduce((a, b) => a + b, 0) / m.length;
  const disorder = raw.complaints === undefined || !inputs.some((d) => d.id === "complaints") ? undefined : scaled("complaints", raw.complaints, ref, inputs);
  if (disorder === undefined) return { score: Math.round(100 * momentum), momentum };
  const W = ORG_SIDE_WEIGHTS;
  return { score: Math.round((100 * (W.financial * momentum + W.operational * (1 - disorder))) / (W.financial + W.operational)), momentum, disorder };
}
/** The same reading split into what each input adds, in points out of 100 (orgScore's own scaling and weights, unrounded):
 *  the parts sum to the score before rounding. Null where orgScore gives no reading. Used to say why a reading moved
 *  (each input's part now minus its part a year earlier) and to show a reading's make-up; it changes nothing in orgScore. */
export function orgParts(raw: Partial<Record<OrgInputId, number>>, ref: OrgRef = ORG_REF, inputs: OrgInput[] = ORG_INPUTS): Partial<Record<OrgInputId, number>> | null {
  const fin = inputs.filter((d) => d.side === "financial").map((d) => [d.id, raw[d.id] === undefined ? undefined : scaled(d.id, raw[d.id] as number, ref, inputs)] as const)
    .filter((x): x is readonly [OrgInputId, number] => Number.isFinite(x[1]));
  if (fin.length < ORG_MIN_FINANCIAL) return null;
  const disorder = raw.complaints === undefined || !inputs.some((d) => d.id === "complaints") ? undefined : scaled("complaints", raw.complaints, ref, inputs);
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

/** A group's Organisational Health as Explore shows it: the momentum-minus-disorder median where Explore reads it (US banks), the
 *  momentum-only median for credit unions and hospitals, else the side the group has. */
export interface OrgHealth { score: number | null; basis: "emm" | "momentum" | "financial" | "operational" | null; note?: string }
/** `sector`: a credit-union or hospital group, whose `emm` is its momentum-only reading (ORG_SECTORS), with its note. */
export function orgHealthOf(emm: number | null | undefined, financial: number | null | undefined, operational: number | null | undefined, sector?: string): OrgHealth {
  if (Number.isFinite(emm) && sector && isOrgSector(sector)) return { score: emm as number, basis: "momentum", note: `${ORG_SECTORS[sector].plain} ${ORG_NOTE.momentum}` };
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
  return { score: n ? Math.round(vis.reduce((t, g) => t + g.n * (g.org.score as number), 0) / n) : null, n, emm: count("emm"), momentum: count("momentum"), financialOnly: count("financial"), operationalOnly: count("operational") };
}
