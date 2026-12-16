// Organisational Health: momentum minus disorder, read for each US bank from published figures, with its stage
// (Growth, Stability, Drift, Strain (Decay), Renewal; named in lib/atlas/stages.ts) from the same engine as every other reading in Explore. This is the one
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

export type OrgInputId = "growth" | "efficiency" | "roa" | "loanQuality" | "capital" | "liquidity" | "complaints";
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
 *  Q4 2012 – Q4 2014. D2-2026-12c: the stage floor (ORG_STAGE_FLOOR). D2-2026-12d, steadier stages: credit unions read
 *  return on assets in place of efficiency, each ratio averaged over four quarters, stages on a six-quarter average, new
 *  cut points and their own floor with an exit buffer; hospitals' inputs averaged over three years, growth over two
 *  years, a wider buffer and a lower healthy cut. US banks are unchanged. D2-2026-12e: the stage key Turnaround is now
 *  Renewal; no score or stage changes. */
export const ORG_METHOD_VERSION = "D2-2026-12e";
/** Every method version, newest first, with its date and what changed. D2-2026-12e changes no score and no stage: the
 *  fifth stage's key is "Renewal" (it was "Turnaround"), written so by the build and read either way (lib/atlas/stages.ts). */
export const METHOD_VERSIONS: readonly { version: string; date: string; what: string }[] = [
  { version: "D2-2026-12e", date: "2026-12-16", what: "The Renewal stage's key in the data is now Renewal, as its name. No score or stage changes." },
  { version: "D2-2026-12d", date: "2026-12-15", what: "Steadier stages for US credit unions and hospitals. US banks unchanged." },
  { version: "D2-2026-12c", date: "2026-12-15", what: "The stage floor." },
  { version: "D2-2026-12b", date: "2026-12-14", what: "The complaints reference from Q4 2012 – Q4 2014." },
];
/** The sectors with a stage floor: US banks and the two in ORG_SECTORS. */
export type OrgFloorSector = "us-banks" | "us-credit-unions" | "us-hospitals";
/** The stage floor, per sector: the stage shown is never better than the score for the period allows. Below `drift` it is
 *  at least Drift; below `decay` it is Decay (the engine's Distress). Read from the organisation's own score for the period
 *  shown (its quarterly or yearly reading), not the rolling average the engine reads. `exit`: once floored, an organisation
 *  stays floored until its score is this many points clear of the line (0: none). US banks and hospitals 30/25 with no exit
 *  buffer; credit unions 28/22 (the floor's place in survivors' scores on their 12d score) with an exit buffer of 5. Set on
 *  earlier failures and tested on later ones (ORG_FLOOR_TEST, ORG_STEADY_TEST). */
export const ORG_STAGE_FLOOR: Record<OrgFloorSector, { drift: number; decay: number; exit: number }> = {
  "us-banks": { drift: 30, decay: 25, exit: 0 },
  "us-credit-unions": { drift: 28, decay: 22, exit: 5 },
  "us-hospitals": { drift: 30, decay: 25, exit: 0 },
};
/** How bad each stage is, for the floor: Decay (Distress) worst, then Drift, then every other stage alike. */
const STAGE_SEVERITY: Record<string, number> = { Distress: 2, Drift: 1 };
export type FloorStage = "Distress" | "Drift" | null;
/** The stage the floor allows for a score: "Distress" below the sector's `decay`, "Drift" below its `drift`, else none.
 *  `was`: the floor's verdict the period before (null where there was none, or no stage or no score then). With an exit
 *  buffer, a floored organisation stays at least Drift until its score reaches `drift + exit`, and one floored at Decay
 *  stays at Decay until it reaches `decay + exit`. Without one (exit 0) `was` changes nothing. */
export function floorOf(score: number | null | undefined, sector: OrgFloorSector = "us-banks", was: FloorStage = null): FloorStage {
  if (typeof score !== "number" || !Number.isFinite(score)) return null;
  const F = ORG_STAGE_FLOOR[sector], h = F.exit;
  return score < F.decay || (was === "Distress" && score < F.decay + h) ? "Distress" : score < F.drift || (was && score < F.drift + h) ? "Drift" : null;
}
/** The stage shown: the worse of the engine's stage and the floor's. No stage from the engine stays no stage (an
 *  organisation without the history for a stage gets none from the floor either); no score, no floor. */
export function flooredStage<S extends string>(stage: S | null | undefined, score: number | null | undefined, sector: OrgFloorSector = "us-banks", was: FloorStage = null): S | "Distress" | "Drift" | null {
  if (!stage) return null;
  const f = floorOf(score, sector, was);
  return f && STAGE_SEVERITY[f] > (STAGE_SEVERITY[stage] ?? 0) ? f : stage;
}
/** A run of stages by period (history.mjs lifeRun) with the sector's floor applied at each period, from the score for that
 *  period, in order: the floor's verdict carries to the next period for the exit buffer, and is cleared by a period with
 *  no stage or no score. `periods`: every period in order (needed where the sector has an exit buffer, so that a period
 *  missing from the run clears it); without it, the run's own periods. The engine's run itself (and its buffer, which
 *  reads the stage before) is left as the engine gave it. */
export function flooredRun<L extends { state: string }>(lives: Record<string, L>, scores: Record<string, number | null | undefined>, sector: OrgFloorSector = "us-banks", periods?: string[]): Record<string, L> {
  if (!periods && ORG_STAGE_FLOOR[sector].exit) throw new Error(`${sector}: the floor's exit buffer needs every period`);
  const out: Record<string, L> = {};
  let was: FloorStage = null;
  for (const p of periods ?? Object.keys(lives)) {
    const l = lives[p], s = scores[p];
    if (!l || typeof s !== "number" || !Number.isFinite(s)) { if (l) out[p] = l; was = null; continue; }
    const f = floorOf(s, sector, was); was = f;
    const st = f && STAGE_SEVERITY[f] > (STAGE_SEVERITY[l.state] ?? 0) ? f : l.state;
    out[p] = st === l.state ? l : { ...l, state: st };
  }
  if (periods) for (const p of Object.keys(lives)) if (!(p in out)) throw new Error(`${p}: a stage outside the periods given`);
  return out;
}
/** The floor's back-test (analysis, 15 Dec 2026): settings fixed on earlier failures, scored on later ones
 *  not used to set them, on the published stage path (the 3-point buffer, then the floor; no stage stays no stage). `flagged`: the share of those failures shown as Drift or worse one period before failure, before
 *  and with the floor; `survivors`: the share of similar surviving organisations shown so; `auc`: the stage's AUC one and
 *  four periods before (banks and credit unions). `inSample`: the earlier failures the settings were fixed on; `warning`:
 *  the median number of periods ahead the stage alone (Drift or worse) gave warning, before and with the floor, counting
 *  failures it never flagged as none (`warningFlagged`: counting only those it flagged, `flaggedN` of them); `yearAhead`:
 *  the share flagged at least a year ahead (hospitals, `twoYearsAhead`: at least two years ahead); `noWarning`: failures
 *  the stage never flagged, with the floor. Hospitals' warning time: consecutive years shown as Drift or worse up to one
 *  year before closure, capped at 5. The one source of these figures: the History page (/history) and the method page
 *  both read them (lib/atlas/trackRecord.ts), so the two always match. Analysis only: not a figure Explore computes. */
/** The floor's lines as the floor's back-test (ORG_FLOOR_TEST) read them, in every sector: method D2-2026-12c. */
export const ORG_FLOOR_TEST_LINES = { drift: 30, decay: 25 } as const;
export const ORG_FLOOR_TEST = {
  "us-banks": { failures: 45, from: 2015, to: 2026, flagged: [0.63, 0.79], survivors: [0.062, 0.083], auc1: [0.878, 0.884], auc4: [0.833, 0.833],
    regulator: "FDIC", what: "failures", unit: "quarter", inSample: { failures: 519, from: 2008, to: 2014 }, warning: [3, 8] },
  "us-credit-unions": { failures: 69, from: 2015, to: 2026, flagged: [0.65, 0.77], survivors: [0.16, 0.191], auc1: [0.851, 0.860], auc4: [0.708, 0.717],
    regulator: "NCUA", what: "failures", unit: "quarter", inSample: { failures: 121, from: 2009, to: 2014 }, warning: [2, 2], warningFlagged: [3, 4], yearAhead: [0.275, 0.377], noWarning: 16 },
  "us-hospitals": { failures: 135, from: 2020, to: 2026, flagged: [0.565, 0.618], survivors: [0.265, 0.278],
    regulator: "CMS", what: "closures", unit: "year", inSample: { failures: 197, from: 2014, to: 2019 },
    warning: [1, 1], warningFlagged: [1, 1], flaggedN: [74, 81], twoYearsAhead: [0.207, 0.274] },
} as const;
/** The steadier stages' back-test (analysis, 15 Dec 2026): method D2-2026-12d for credit unions and hospitals, every
 *  setting fixed on the earlier failures only (scripts/operational/backtest-cu-stability.mjs and backtest-hosp-stability.mjs),
 *  then scored on the later ones, on the published stage path. `flagged`: failures shown as Drift or worse one period
 *  before; `auc1`/`aucLate`: the stage's AUC one period before and `aucLateAt` periods before; `survivors`: similar
 *  surviving organisations shown so; `kept`: surviving organisations keeping their stage from one period to the next in the
 *  unseen years (`keptLive`: today's hospitals, 2021–2024); `bigSwings`: moves of two or more steps; hospitals' warning as
 *  in ORG_FLOOR_TEST. Same failures and design as ORG_FLOOR_TEST. Analysis only: not a figure Explore computes. */
export const ORG_STEADY_TEST = {
  date: "2026-12-15", method: "D2-2026-12d",
  "us-credit-unions": { flagged: 0.733, auc1: 0.860, aucLate: 0.750, aucLateAt: 4, survivors: 0.151, kept: 0.974, bigSwings: 0.003 },
  "us-hospitals": { flagged: 0.595, auc1: 0.803, aucLate: 0.744, aucLateAt: 3, survivors: 0.186, kept: 0.837, keptLive: 0.836,
    warning: 1, warningFlagged: 3, flaggedN: 78, twoYearsAhead: 0.341 },
} as const;
export type OrgSteadySector = "us-credit-unions" | "us-hospitals";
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
  /** How many years growth is read over (an annual rate). How each input is averaged before it is scored: ORG_AVERAGE. */
  growthYears: number;
  /** The engine's buffer against flip-flopping, in points (history.mjs lifeRun's margin). US banks: OP_BUFFER, 3. */
  buffer: number;
  /** Whether the stages are published: only where most organisations keep their stage from one period to the next
   *  (ORG_STAGES_MIN_KEPT), and, for hospitals, only once ORG_HOSPITAL_STAGES_SHOWN is turned on. `stagesNote`: said where
   *  they are not. */
  stagesShown: boolean; stagesNote?: string;
  /** What the reading is, in plain words, for the cards. */
  plain: string; caveats: string[]; test: OrgSectorTest;
}
/** US credit unions: the NCUA's closest equivalents of the banks' inputs, with return on assets in place of efficiency
 *  (12d). Each ratio is averaged over the last four quarters before it is scored; growth is already a year's change. */
export const ORG_CU_INPUTS: OrgInput[] = [
  { id: "growth", side: "financial", label: "Growth: total assets, change over the year (%)", better: "higher", source: "NCUA call reports (5300, total assets)" },
  { id: "roa", side: "financial", label: "Return on assets: net income, annualised, to average total assets (%), averaged over the last four quarters", better: "higher", source: "NCUA call reports (5300)" },
  { id: "loanQuality", side: "financial", label: "Loan quality: delinquent loans (two months or more) to loans (%), averaged over the last four quarters", better: "lower", source: "NCUA call reports (5300)" },
  { id: "capital", side: "financial", label: "Capital: net worth ratio (%), averaged over the last four quarters", better: "higher", source: "NCUA call reports (5300)" },
];
/** Every US credit-union quarter 2006 Q1 – 2014 Q4 (NCUA call reports): median and spread, as ORG_REF, each ratio on its
 *  four-quarter average (cuAverage) as it is scored; growth as before (scripts/operational/backtest-cu-stability.mjs). */
export const ORG_CU_REF: OrgRef = {
  growth: { median: 2.69737, scale: 6.74055 },
  roa: { median: 0.35076, scale: 0.67393 },
  loanQuality: { median: 1.10744, scale: 1.29244 },
  capital: { median: 12.18821, scale: 4.87136 },
};
/** US hospitals: no loan quality; growth, cost to revenue, and two readings of capital and liquidity (Medicare cost reports). */
export const ORG_HOSPITAL_INPUTS: OrgInput[] = [
  { id: "growth", side: "financial", label: "Growth: total revenue (net patient revenue plus other income), change over the year (%)", better: "higher", source: "CMS Medicare cost reports (HCRIS)" },
  { id: "efficiency", side: "financial", label: "Efficiency: total operating expense to total revenue (%)", better: "lower", source: "CMS Medicare cost reports (HCRIS)" },
  { id: "capital", side: "financial", label: "Capital: equity ratio, fund balances to total assets (%)", better: "higher", source: "CMS Medicare cost reports (HCRIS)" },
  { id: "liquidity", side: "financial", label: "Liquidity: days cash on hand, cash and temporary investments over daily operating expense less depreciation", better: "higher", source: "CMS Medicare cost reports (HCRIS)" },
];
/** Every US hospital-year, fiscal years 2011–2018 (HCRIS): median and spread, each input on its three-year average as it
 *  is scored, growth over two years (org-sectors.mjs hospitalInputs; scripts/operational/backtest-hosp-stability.mjs). */
export const ORG_HOSPITAL_REF: OrgRef = {
  growth: { median: 3.41782, scale: 5.07681 },
  efficiency: { median: 95.82941, scale: 7.73023 },
  capital: { median: 52.69797, scale: 33.08583 },
  liquidity: { median: 25.13823, scale: 46.33123 },
};
/** Whether hospital stages are published. Off: hospital stages are read and tested but shown nowhere (not on the map, the
 *  cards, /data/cards.json, the History page or the stage log), whatever share keep their stage, until the owner decides. */
export const ORG_HOSPITAL_STAGES_SHOWN = false as boolean;
export const ORG_SECTORS: Record<OrgSectorId, OrgSector> = {
  "us-credit-unions": {
    layer: "us-credit-unions", noun: "credit union", plural: "credit unions", cadence: "quarterly", inputs: ORG_CU_INPUTS, ref: ORG_CU_REF, refYears: "2006–2014",
    // The 15th and 50th percentiles of surviving credit unions' 12d readings, 2009–2014 failures' controls; stages read
    // from a six-quarter average.
    cuts: { weak: 30, healthy: 49 }, roll: 6, growthYears: 1, buffer: 3, stagesShown: true,
    plain: "Momentum only, from NCUA quarterly filings: growth, return on assets, delinquent loans and the net worth ratio, each ratio averaged over four quarters and read against one fixed reference.",
    caveats: ["Failures are matched to the NCUA's records by name and state: the NCUA's list gives no charter numbers."],
    test: { failures: 70, failedAt1: 60, from: 2015, to: 2026, auc1: 0.87, warning: 2, falseAlarm: 0.23, unit: "quarter" },
  },
  "us-hospitals": {
    layer: "us-hospitals", noun: "hospital", plural: "hospitals", cadence: "yearly", inputs: ORG_HOSPITAL_INPUTS, ref: ORG_HOSPITAL_REF, refYears: "fiscal years 2011–2018",
    // The 15th and 35th percentiles of surviving hospitals' 12d readings, 2014–2019 closures' controls. Yearly readings: no
    // rolling; each input is averaged over three fiscal years instead.
    cuts: { weak: 31, healthy: 45 }, roll: 1, growthYears: 2, buffer: 8,
    // Read and tested, not shown: the switch (ORG_HOSPITAL_STAGES_SHOWN) is off.
    stagesShown: ORG_HOSPITAL_STAGES_SHOWN, stagesNote: "Hospital stages aren't shown yet: Explore reads and tests them, but shows hospitals' scores only.",
    plain: "Momentum only, from Medicare cost reports: revenue growth, cost to revenue, equity ratio and days cash on hand, each averaged over three years and read against one fixed reference.",
    caveats: ["Closures come from CMS termination records, which may still include some mergers.", "Cost reports are filed months after the year ends, so the figures arrive late."],
    test: { failures: 137, failedAt1: 131, from: 2020, to: 2026, auc1: 0.79, warning: 1, falseAlarm: 0.18, unit: "year" },
  },
};
/** The least share of organisations keeping their stage from one period to the next for stages to be shown. */
export const ORG_STAGES_MIN_KEPT = 0.75;

// ── The inputs as each sector reads them (12d): one definition for the build, the back-tests and Pulsus Platform's port ──
const inside = (v: number, lo: number, hi: number) => (Number.isFinite(v) && v > lo && v < hi ? v : undefined);
/** A credit union's return on assets (%): year-to-date net income (ACCT_661A), annualised over the `month` the quarter ends
 *  in, over average total assets (ACCT_010): this quarter's and the prior December's, as the NCUA's own ratios average
 *  them, or this quarter's alone where the prior December is missing. Undefined without assets, or outside −50% to 50%. */
export function cuRoa(netIncomeYtd: number | null | undefined, month: number, assets: number | null | undefined, assetsPriorDec?: number | null): number | undefined {
  if (!(typeof assets === "number" && assets > 0) || typeof netIncomeYtd !== "number" || !Number.isFinite(netIncomeYtd)) return undefined;
  const avg = typeof assetsPriorDec === "number" && assetsPriorDec > 0 ? (assets + assetsPriorDec) / 2 : assets;
  return inside((100 * ((netIncomeYtd * 12) / month)) / avg, -50, 50);
}
/** An input averaged over a period and the ones before it, `xs` newest first (one per period, undefined where the period
 *  has no value or no filing). Credit unions (`needNow`, at least 2 of the last 4 quarters): undefined without this
 *  quarter's own value. Hospitals (at least 1 of the last 3 years): the years present among y−2..y, the year itself being
 *  a filing (its own value may be missing). */
export function trailingMean(xs: (number | null | undefined)[], opts: { needNow: boolean; min: number }): number | undefined {
  if (opts.needNow && !(typeof xs[0] === "number" && Number.isFinite(xs[0]))) return undefined;
  const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  if (v.length < opts.min) return undefined;
  let s = 0; for (const x of v) s += x;
  return s / v.length;
}
/** How each sector averages: credit unions over the last 4 quarters with this quarter's value and at least 2; hospitals
 *  over the years present among the last 3. */
export const ORG_AVERAGE: Record<OrgSectorId, { periods: number; needNow: boolean; min: number; growth: boolean }> = {
  "us-credit-unions": { periods: 4, needNow: true, min: 2, growth: false },
  "us-hospitals": { periods: 3, needNow: false, min: 1, growth: true },
};
/** Growth as an annual rate over `years` (%): (now ÷ then)^(1/years) − 1, from the revenue `years` years before. */
export function annualGrowth(now: number | null | undefined, then: number | null | undefined, years: number): number | undefined {
  if (!(typeof now === "number" && now > 0 && typeof then === "number" && then > 0)) return undefined;
  const r = now / then, g = (years === 1 ? r : years === 2 ? Math.sqrt(r) : r ** (1 / years)) - 1;
  const x = g * 100;
  return Number.isFinite(x) && x >= -90 && x <= 500 ? x : undefined;
}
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
