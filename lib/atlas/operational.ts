// Operational Health in Explore: a transparent score, out of 100, for banks, credit
// unions and insurers, from complaints data their regulators publish by name. PUBLIC
// EXPLORE NAMES NO INSTITUTION: it shows only anonymous medians by country, sector and
// (for US banks) state, with groups under SHOW_MIN hidden, as for Organisational Health.
// The scores by name are built here too (scripts/operational/build.mjs) but written
// only to Pulsus Ops (atlas-institutions/operational.json.gz), which serves them to
// signed-in, paying Platform members. Unlike
// Organisational Health (financial condition, read through the Pulsus engine),
// every step here is public: the indicators, where each comes from, the fixed
// ranges each is read against, and the weights. Scores compare institutions
// within the same country only: the US and UK sources measure different things
// over different periods, so a US score and a UK score are never ranked together.
//
// For US banks, a second group of indicators sits beside the complaints: OPERATING
// SIGNALS, from regulatory filings (the FDIC's quarterly call report data): staff,
// assets per employee, domestic offices and core deposits, each over the year. They
// describe operating capacity and the bank's franchise (customers' deposits staying
// or leaving), not service quality. A bank with complaints data keeps its complaints
// indicators and adds these (GROUP_WEIGHTS); a bank without one is scored on these
// alone, and is labelled so. Past-due loans and every figure in Organisational
// Health's financial score are left out on purpose: they are financial measures.
// Pure, so the build
// (scripts/operational), the tests and the app all use this one definition.

import { RANK_MIN, SHOW_MIN } from "./bands";

/** The measures the score can use. Each is read against a fixed range, the same for every institution. */
export type IndicatorId = "rate" | "timely" | "scam";

export interface IndicatorDef {
  id: IndicatorId;
  label: string;
  weight: number;            // out of 100, before reweighting over the indicators an institution has
  better: "higher" | "lower";
  /** How the value becomes 0–100, in words (shown in the app). */
  reads: string;
}

/** The weights: complaint rate 50, timeliness 37.5, scam reimbursement 12.5 (not used yet).
 *  "Complaints upheld by the firm" was removed from the score: a firm that rejects more
 *  complaints would score higher for it. Its 20 was shared among the other three in
 *  proportion to their earlier weights (40 : 30 : 10), so complaint rate and timeliness
 *  keep the same 4 : 3 balance. The upheld rate is still shown, for information only
 *  (OpsInstitution.upheld). */
export const INDICATORS: IndicatorDef[] = [
  { id: "rate", label: "Complaints received, relative to size", weight: 50, better: "lower",
    reads: "On a log scale: 100 at the low end of the range, 50 ten times higher, 0 a hundred times higher. US: 1, 10 and 100 complaints a year per $1bn of total assets. UK: 0.5, 5 and 50 complaints per 1,000 accounts or policies, per half-year." },
  { id: "timely", label: "Complaints handled in time", weight: 37.5, better: "higher",
    reads: "A straight line. US (share of complaints with a timely company response): 95% scores 0, 100% scores 100, a range set from the spread of US institutions' own rates (reviewed each year). UK (share of complaints closed within 8 weeks): 50% scores 0, 100% scores 100." },
  { id: "scam", label: "Scam losses reimbursed", weight: 12.5, better: "higher",
    reads: "Not used yet: no per-firm source is free to reuse (see Sources). Its weight is shared among the others." },
];

/** The fewest complaints in the period for an institution to be scored. */
export const MIN_COMPLAINTS = 50;
/** The fewest indicators an institution needs to be scored. */
export const MIN_INDICATORS = 2;
/** The fewest scored institutions a group needs for a peer comparison (as for every ranking in Explore).
 *  A median is shown from SHOW_MIN, with its sample band (lib/atlas/bands.ts). */
export const OPS_MIN_GROUP = RANK_MIN;

/** US timeliness range: the share of complaints with a timely company response that
 *  reads 0, and the share that reads 100. A documented judgment, checked against the
 *  data: from the scored US institutions (50 or more complaints) in the CFPB complaints
 *  received 1 October 2025 to 30 September 2026, the 5th percentile of the timely-response rate
 *  was 97.1% and the 95th 100.0% (83 institutions; the build prints both). Setting the
 *  low end at that spread (95%) would make one point below 100% cost 20 points; the
 *  range is kept wider, from 90%, so one point costs 10 and the whole observed spread
 *  sits inside it. Fixed, so every institution is read against the same range, and
 *  reviewed once a year, when the period moves on. */
export const US_TIMELY_RANGE = { zero: 90, full: 100 } as const;
/** The percentiles US_TIMELY_RANGE is derived from, for the yearly review. */
export const US_TIMELY_PERCENTILES = [5, 95] as const;

/** Fixed ranges, per source. */
export const RANGES = {
  cfpb: { rate: { best: 1, unit: "complaints a year per $1bn of total assets" }, timely: US_TIMELY_RANGE },
  fca: { rate: { best: 0.5, unit: "complaints per 1,000 accounts or policies, per half-year" }, timely: { zero: 50, full: 100 } },
} as const;
export type SourceId = keyof typeof RANGES;

const clamp = (x: number) => Math.max(0, Math.min(100, x));
const r1 = (x: number) => Math.round(x * 10) / 10;

/** One indicator's value read as 0–100 against its fixed range. */
export function subScore(source: SourceId, id: IndicatorId, v: number): number {
  if (id === "rate") return clamp(100 - 50 * Math.log10(Math.max(v, 1e-9) / RANGES[source].rate.best));
  if (id === "timely") { const t = RANGES[source].timely; return clamp(((v - t.zero) / (t.full - t.zero)) * 100); }
  return clamp(v); // scam: share reimbursed, %
}

export interface OpsInstitution {
  key: string;               // "us-bank-628", "uk-fca-…"
  name: string;              // the institution's official name
  listedAs: string[];        // the name(s) it is published under by the source
  match: string;             // how the published name was matched to the institution
  country: "840" | "826";
  sector: "banks" | "credit-unions" | "insurance";
  idKind: string; id: string; // FDIC certificate, NCUA charter, FCA firm reference number…
  group?: string;            // its group, as the source gives it
  source: SourceId;
  period: string;            // the period the figures cover, in words
  complaints: number;        // complaints received (US) or opened (UK) in the period
  size?: { label: string; value: number; unit: string; source: string };
  /** The indicators' values, as percentages or rates, before they are read against the ranges. */
  ind: Partial<Record<IndicatorId, number>>;
  /** Share of complaints the firm upheld, %, where the source publishes it (the FCA does,
   *  the CFPB does not). Shown beside the score for information only: not part of it. */
  upheld?: number;
  /** Shown beside the score, not part of it. */
  context?: { label: string; value: string }[];
  /** US banks: operating signals, from regulatory filings (FDIC call reports). */
  op?: OpSignals;
}

export interface OpsScore { score: number | null; reason?: string; parts: { id: IndicatorId; value: number; sub: number; weight: number }[] }

/** The complaints group's score: the weighted mean of the indicators an institution has,
 *  their weights rescaled to add up to 100. Fewer than MIN_COMPLAINTS complaints, or fewer
 *  than MIN_INDICATORS indicators, gives no score, with the reason. */
export function complaintsScoreOf(i: Pick<OpsInstitution, "source" | "complaints" | "ind">): OpsScore {
  const parts = INDICATORS.filter((d) => Number.isFinite(i.ind[d.id])).map((d) => {
    const value = i.ind[d.id] as number;
    return { id: d.id, value, sub: r1(subScore(i.source, d.id, value)), weight: d.weight };
  });
  const total = parts.reduce((t, p) => t + p.weight, 0);
  for (const p of parts) p.weight = r1((p.weight / (total || 1)) * 100);
  if (i.complaints < MIN_COMPLAINTS) return { score: null, reason: `Fewer than ${MIN_COMPLAINTS} complaints in the period (${i.complaints}), too few to calculate.`, parts };
  if (parts.length < MIN_INDICATORS) return { score: null, reason: `Only ${parts.length} of the operational measures is published for it; at least ${MIN_INDICATORS} are needed.`, parts };
  const s = parts.reduce((t, p) => t + p.sub * p.weight, 0) / parts.reduce((t, p) => t + p.weight, 0);
  return { score: Math.round(s), parts };
}

// ── operating signals, from regulatory filings (US banks: the FDIC's call report data) ──

export type OpIndicatorId = "staff" | "ape" | "offices" | "core";
/** The FDIC's size bands by total assets, as Explore's US banks layer uses them. */
export type SizeBand = "xs" | "s" | "m" | "l" | "xl";
export const SIZE_BANDS: { id: SizeBand; label: string; maxUsdThousands: number }[] = [
  { id: "xs", label: "Under $100M", maxUsdThousands: 1e5 }, { id: "s", label: "$100M – $1B", maxUsdThousands: 1e6 },
  { id: "m", label: "$1B – $10B", maxUsdThousands: 1e7 }, { id: "l", label: "$10B – $100B", maxUsdThousands: 1e8 }, { id: "xl", label: "Over $100B", maxUsdThousands: Infinity },
];
/** A bank's size band from its total assets (FDIC ASSET, in $ thousands). */
export const sizeBandOf = (assetUsdThousands: number): SizeBand => SIZE_BANDS.find((b) => assetUsdThousands < b.maxUsdThousands)!.id;

/** Assets per employee ($ millions, the FDIC's ASTEMPM): each size band's median, a FIXED
 *  reference. Pulsus's own figures, from the banks Explore reads, every quarter Sep 2021 –
 *  Sep 2026 (about 87,000 bank-quarters), not an industry norm. Fixed, so every bank is
 *  read against the same levels; reviewed once a year. */
export const APE_BAND_MEDIAN: Record<SizeBand, number> = { xs: 5.58, s: 6.47, m: 8.21, l: 11.75, xl: 11.93 };

export interface OpIndicatorDef {
  id: OpIndicatorId; label: string; short: string; weight: number;
  /** "higher": higher is stronger, up to its good level; "near": nearer the band's median is stronger, either way. */
  better: "higher" | "near";
  good: number; bad: number; unit: string;
  /** How the value becomes 0–100, and why these levels, in words (shown on /methodology). */
  reads: string; why: string;
}

/** Pulsus's own levels, fixed and published, chosen from the 2021–2026 distribution of the
 *  banks Explore reads (each year-on-year change pooled over every quarter, Sep 2022 – Sep 2026,
 *  about 70,600 bank-years; levels below). They are not regulatory norms or targets. Each reads
 *  0 to 100 in a straight line between its bad and good levels, as the complaints indicators do,
 *  and a value beyond the good level reads 100. Equal weights within the group. */
export const OP_INDICATORS: OpIndicatorDef[] = [
  { id: "staff", label: "Staff, change over the year", short: "Staff (FTE), year on year", weight: 25, better: "higher", good: 0, bad: -10, unit: "%",
    reads: "Full-time-equivalent staff (the FDIC's NUMEMP) now against a year earlier. No fewer staff than a year ago (0% or more) reads 100; 10% fewer or worse reads 0; a straight line between.",
    why: "The median bank's staff did not change over a year (0.0%); a third of bank-years had fewer. A tenth fell by 7.7% or more and a twentieth by 11.3% or more, so 10% fewer sits between the 5th and 10th percentiles: a cut that size is rare, and a sign of reduced operating capacity. Growth is not rewarded beyond 0%, because adding staff is not in itself a sign of health." },
  { id: "ape", label: "Assets per employee, against banks of its size", short: "Assets per employee, against its size band", weight: 25, better: "near", good: 1.5, bad: 3, unit: "× band median",
    reads: "Total assets per employee (the FDIC's ASTEMPM, $ millions) against the median for banks of its size band, a fixed reference. Within a factor of 1.5 of that median, either way, reads 100; a factor of 3 or more, either way, reads 0; a straight line between, on a log scale. Far fewer assets per employee than similar banks can mean more staff than the business needs; far more can mean too few.",
    why: "Band medians, Sep 2021 – Sep 2026: under $100M $5.58m, $100M–$1B $6.47m, $1B–$10B $8.21m, $10B–$100B $11.75m, over $100B $11.93m per employee. Three in four bank-quarters sat within a factor of 1.5 of their band's median, and 2.9% a factor of 3 or more away. Some business models (trust and custody banks, card issuers, online banks) run with few staff for their assets by design, so a low reading here is a question to ask, not a finding." },
  { id: "offices", label: "Domestic offices, net change over the year", short: "Domestic offices, year on year", weight: 25, better: "higher", good: 0, bad: -20, unit: "%",
    reads: "Domestic offices (the FDIC's OFFDOM) now against a year earlier, as a percentage. No net loss of offices (0% or more) reads 100; a net loss of a fifth (−20%) or more reads 0; a straight line between.",
    why: "Most banks keep the same number of offices over a year: 83% of bank-years had no net change and 94% no net loss. A net loss of a fifth of offices was about the 1st percentile. The net change includes offices gained or lost in mergers and sales; the FDIC's dated records of branch openings and closings are shown beside it, for context only." },
  { id: "core", label: "Core deposits, change over the year", short: "Core deposits, year on year", weight: 25, better: "higher", good: 0, bad: -10, unit: "%",
    reads: "Core deposits (the FDIC's COREDEP) now against a year earlier: whether the bank's customers' deposits are staying or leaving. No outflow (0% or more) reads 100; an outflow of 10% or more reads 0; a straight line between.",
    why: "The median bank's core deposits grew 1.7% over a year; 40% of bank-years saw some outflow. A tenth saw an outflow of 8.2% or more and a twentieth 11.7% or more, so 10% sits between them. Growth is not rewarded beyond 0%: deposits bought in an acquisition would otherwise read as customers' loyalty." },
];
/** How the complaints group and the operating group combine, when a bank has both. Complaints
 *  keep their own 50 : 37.5 balance inside their group. 75 : 25 is the owner's current lean (the
 *  operating group about a quarter of the score); a decision still open to her. The back-test of the
 *  signals against bank failures (Pulsus Ops, scripts/atlas/backtest-operating.mjs) is the evidence. */
export const GROUP_WEIGHTS = { complaints: 75, operating: 25 } as const;
/** Operating-signal LIFE STATES (not the score) are read from a rolling four-quarter average of each signal, rolling each
 *  quarter: read quarter by quarter, the states mostly tracked small changes (about half of banks kept their state from one
 *  quarter to the next). Each signal is averaged over the quarter and the three before it, and the average is scored by the
 *  same formula (scripts/operational/history.mjs). The score shown today stays the latest year's. */
export const OP_ROLL = 4;
/** And a buffer for those states: a bank's state changes only when its score sits at least this many points past the
 *  boundary, so a score sitting on a boundary does not flip back and forth. The smallest margin that keeps three in four
 *  banks in the same state from one quarter to the next (the build prints the share; /methodology shows it). */
export const OP_BUFFER = 3;
/** The fewest operating indicators a bank needs for the operating group to be scored. */
export const MIN_OP_INDICATORS = 3;

/** One operating indicator's value read as 0–100 against its fixed levels. For "ape", the value is
 *  the ratio of the bank's assets per employee to its size band's median (APE_BAND_MEDIAN). */
export function opSubScore(id: OpIndicatorId, v: number): number {
  const d = OP_INDICATORS.find((x) => x.id === id)!;
  if (d.better === "near") {
    const far = Math.abs(Math.log2(Math.max(v, 1e-9)));
    if (far <= Math.log2(d.good) + 1e-9) return 100;   // within the good range either way (no floating-point shortfall)
    return clamp(((Math.log2(d.bad) - far) / (Math.log2(d.bad) - Math.log2(d.good))) * 100);
  }
  return clamp(((v - d.bad) / (d.good - d.bad)) * 100);
}

/** A bank's figures in one quarter, as the FDIC files them (ASSET in $ thousands, ASTEMPM in $ millions). */
export interface FdicQuarter { NUMEMP?: number | null; ASTEMPM?: number | null; OFFDOM?: number | null; COREDEP?: number | null; ASSET?: number | null }
const pctChange = (now: number | null | undefined, then: number | null | undefined) =>
  (Number.isFinite(now) && Number.isFinite(then) && (then as number) > 0 ? r1(((now as number) / (then as number) - 1) * 100) : undefined);
/** The operating indicators from a bank's latest quarter and the same quarter a year earlier. */
export function opIndicators(now: FdicQuarter, yearAgo: FdicQuarter | undefined) {
  const band = Number.isFinite(now.ASSET) ? sizeBandOf(now.ASSET as number) : undefined;
  const ape = band && Number.isFinite(now.ASTEMPM) && (now.ASTEMPM as number) > 0 ? Math.round(((now.ASTEMPM as number) / APE_BAND_MEDIAN[band]) * 1000) / 1000 : undefined;
  return {
    band,
    ind: Object.fromEntries(Object.entries({
      staff: (now.NUMEMP ?? 0) > 0 ? pctChange(now.NUMEMP, yearAgo?.NUMEMP) : undefined,
      ape,
      offices: pctChange(now.OFFDOM, yearAgo?.OFFDOM),
      core: pctChange(now.COREDEP, yearAgo?.COREDEP),
    }).filter(([, v]) => v !== undefined)) as Partial<Record<OpIndicatorId, number>>,
    /** Assets per employee itself, $ millions, shown beside its reading. */
    astempm: Number.isFinite(now.ASTEMPM) ? Math.round((now.ASTEMPM as number) * 100) / 100 : undefined,
  };
}

/** A bank's operating signals, as built: the indicators, its size band, the period, and the
 *  FDIC's dated branch openings and closings in the same year (context only, not scored). */
export interface OpSignals {
  period: string;            // in words: "Year to 30 September 2026 (FDIC call reports)"
  band: SizeBand;
  ind: Partial<Record<OpIndicatorId, number>>;
  astempm?: number;          // assets per employee, $ millions
  opened?: number; closed?: number;   // FDIC structure changes 711 and 721 in the year: context only
}

export interface OpScore { score: number | null; reason?: string; parts: { id: OpIndicatorId; value: number; sub: number; weight: number }[] }
/** The operating group's score: the mean of its indicators' readings, weights rescaled over those it has. */
export function operatingScoreOf(op: Pick<OpSignals, "ind"> | undefined): OpScore {
  if (!op) return { score: null, reason: "No operating signals: these come from FDIC call reports, for FDIC-insured banks only.", parts: [] };
  const parts = OP_INDICATORS.filter((d) => Number.isFinite(op.ind[d.id])).map((d) => ({ id: d.id, value: op.ind[d.id] as number, sub: r1(opSubScore(d.id, op.ind[d.id] as number)), weight: d.weight }));
  const total = parts.reduce((t, p) => t + p.weight, 0);
  for (const p of parts) p.weight = r1((p.weight / (total || 1)) * 100);
  if (parts.length < MIN_OP_INDICATORS) return { score: null, reason: `Only ${parts.length} of the ${OP_INDICATORS.length} operating signals can be read for it; at least ${MIN_OP_INDICATORS} are needed.`, parts };
  return { score: Math.round(parts.reduce((t, p) => t + p.sub * p.weight, 0) / parts.reduce((t, p) => t + p.weight, 0)), parts };
}

/** What a score is read from: both groups, complaints only, or operating signals only. */
export type Basis = "both" | "complaints" | "operating";
export interface FullScore extends OpsScore { basis: Basis | null; complaints: OpsScore; operating: OpScore }
/** The Operational Health score. With both groups: GROUP_WEIGHTS (complaints 60, operating 40);
 *  with one, that one alone. `parts` stays the complaints group's (as before). */
export function scoreOf(i: Pick<OpsInstitution, "source" | "complaints" | "ind"> & { op?: OpSignals }): FullScore {
  const c = complaintsScoreOf(i), o = operatingScoreOf(i.op);
  if (c.score !== null && o.score !== null) {
    const w = GROUP_WEIGHTS, s = (c.score * w.complaints + o.score * w.operating) / (w.complaints + w.operating);
    return { ...c, score: Math.round(s), basis: "both", complaints: c, operating: o };
  }
  if (c.score !== null) return { ...c, basis: "complaints", complaints: c, operating: o };
  if (o.score !== null) return { ...c, score: o.score, reason: undefined, basis: "operating", complaints: c, operating: o };
  return { ...c, basis: null, complaints: c, operating: o };
}

/** A place's Operational Health for US banks: the median of every bank's score there (named or not;
 *  no bank is named), with how many are read from both groups, and each operating indicator's median.
 *  Built by scripts/operational/build.mjs into operational.json (usBanks). */
export interface UsBanksGroup {
  n: number;                 // banks with a score
  read: number;              // banks Explore reads here
  hidden: boolean;           // fewer than SHOW_MIN with a score: no median
  median?: number;
  withComplaints?: number;   // of n, read from complaints too (the named banks)
  ind?: Partial<Record<OpIndicatorId, number>>;   // medians of the operating indicators
  astempm?: number;          // median assets per employee, $ millions
  opened?: number; closed?: number;   // FDIC branch openings and closings in the year, by these banks (context only)
  /** Each basis on its own, never blended into one headline: the complaints group's scores (banks with
   *  complaints data) and the operating group's (FDIC filings). A count and a median; under SHOW_MIN, the count alone. */
  complaints?: BasisFigure; operating?: BasisFigure;
}
/** One basis's figure for a place: how many banks it reads, and their median (with at least SHOW_MIN).
 *  `life`: where they stand on this basis, read by the same engine as Organisational Health from each
 *  institution's own run of scores over at least three years (OpsHistory). Only for 20 or more with states. */
export interface BasisFigure { n: number; median?: number; hidden?: true; life?: LifeCounts }
/** How many sit in each life state (shown as Growth, Stability, Renewal (Turnaround), Drift, Decay; keyed by the engine's names) and the average outlook
 *  for the next reading. Counts and an average only, never a name; never for a group under 20. */
export interface LifeCounts { n: number; states: Record<string, number>; outlook: Record<string, number> }
/** The runs of readings the life states are read from, per basis: first and last period (YYYY-MM). */
export interface OpsHistory {
  engine: string;
  complaints: { from: string; to: string; cadence: "quarterly"; what: string };
  /** `rolling`, `buffer`: the operating states' rolling average (quarters) and buffer (points); `persistence`: of the banks with
   *  a state at two consecutive quarter ends, how many kept it (the last four quarters). */
  operating: { from: string; to: string; cadence: "quarterly"; what: string; rolling?: number; buffer?: number; persistence?: { from: string; to: string; n: number; kept: number }[] };
  uk: { from: string; to: string; cadence: "half-yearly"; what: string } | null;
}
export interface UsBanksOps { period: string; asOf: string; national: UsBanksGroup; regions: Record<string, UsBanksGroup> }

/** The FDIC, as the source of the operating signals: public domain, with its conditions. */
export const OP_SOURCE = {
  publisher: "Federal Deposit Insurance Corporation (US)", dataset: "BankFind Suite: quarterly financial data and structure change history",
  url: "https://api.fdic.gov/banks/docs/", licence: "Public domain (US government work; “Unrestricted” in the FDIC’s data catalog)", licenceUrl: "https://www.fdic.gov/data.json",
  attribution: "Source: FDIC BankFind Suite (call report data and structure change history). The operating signals and their readings are Pulsus’s own calculation; the FDIC does not endorse them, and Pulsus is not affiliated with the FDIC.",
  fields: "NUMEMP (full-time-equivalent employees), ASTEMPM (assets per employee), OFFDOM (domestic offices), COREDEP (core deposits) and ASSET (total assets, for the size band), from /banks/financials; branch openings (change code 711) and closings (721), from /banks/history",
  checked: "2026-12-14",
} as const;

const medianOf = (xs: number[]) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b); const n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null;
};

export interface OpsGroup { n: number; listed: number; hidden: boolean; median?: number; ind?: Partial<Record<IndicatorId, number>>; /** Median upheld rate, %, for information only (not scored). */ upheld?: number }

/** What public Explore receives: anonymous groups only, never an institution. */
export type OpsSectorKey = "banks" | "credit-unions" | "insurance" | "all";
export interface OpsPublicGroup extends OpsGroup {
  /** The complaints source (one per country), for the indicators' labels. */
  source?: SourceId;
  /** Of n, how many are scored from complaints and operating signals together, and how many from operating signals alone. */
  both?: number; operatingOnly?: number;
  /** The same group read on complaints data alone (the front page headline, comparable across countries). */
  complaintsBasis?: BasisFigure;
}
export interface OpsPublic {
  built: string; cfpbWindow: [string, string]; cfpbLicenceInApi?: string; raw: Record<string, string>;
  /** By country (ISO numeric), then sector ("all": every sector there). Only where complaints data covers some institutions. */
  groups: Record<string, Partial<Record<OpsSectorKey, OpsPublicGroup>>>;
  usBanks: UsBanksOps;
  history?: OpsHistory;
  /** US banks' Organisational Health (lib/atlas/orgHealth.ts: momentum minus disorder), as medians and life-state counts:
   *  the US and each state, under SHOW_MIN the count alone, states only for 20 or more. No institution is named. */
  org?: OrgPublic;
}
export interface OrgPublic { asOf: string; national: OrgFigure; regions: Record<string, OrgFigure>;
  inputs: Record<string, { n: number; median: number | null }>; persistence: { from: string; to: string; n: number; kept: number }[];
  history: { from: string; to: string; rolling: number; buffer: number };
  /** US credit unions' and hospitals' Organisational Health (momentum alone, lib/atlas/orgHealth.ts ORG_SECTORS), by layer:
   *  scripts/operational/org-sectors.mjs. `organisations`: today's, as the layer reads them; `unscored`: of those, how many
   *  lack three of the four inputs today (left out of every median). */
  sectors?: Record<string, OrgSectorPublic> }
export interface OrgSectorPublic { asOf: string; cadence: "quarterly" | "yearly"; organisations: number; unscored: number;
  national: OrgFigure; regions: Record<string, OrgFigure>; inputs: Record<string, { n: number; median: number | null }>;
  persistence: { from: string; to: string; n: number; kept: number }[]; history: { from: string; to: string; rolling: number; buffer: number; past: number } }
/** A place's Organisational Health: its median, its line (each quarter's median) and its stages. */
export interface OrgFigure extends BasisFigure { trend?: { period: string; n?: number; median: number | null }[] }
/** Where the names are: Pulsus Platform, for its members. Shown wherever Explore used to name institutions. */
export const NAMED_ON_PLATFORM = "Named banks, credit unions and insurers are available to Pulsus Platform members.";

/** A group's Operational Health: the median of its scored institutions, only with at least SHOW_MIN of them
 *  (10–19: a limited sample, never compared; lib/atlas/bands.ts). */
export function opsGroup(all: OpsInstitution[], country: string | null, sector: string | null): OpsGroup {
  // Never across countries: a group with no country is only ever one country's (see the header).
  if (!country && new Set(all.map((i) => i.country)).size > 1) throw new Error("opsGroup: scores compare institutions within one country only");
  const rows = all.filter((i) => (!country || i.country === country) && (!sector || sector === "all" || i.sector === sector));
  const scored = rows.map((i) => ({ i, s: scoreOf(i) })).filter((x) => x.s.score !== null);
  if (scored.length < SHOW_MIN) return { n: scored.length, listed: rows.length, hidden: true };
  // One source per group: medians of indicators read on different scales are not mixed.
  const sources = new Set(scored.map((x) => x.i.source));
  // The complaints indicators' medians: over the institutions scored on complaints (not those scored on operating signals alone).
  const byComplaints = scored.filter((x) => x.s.complaints.score !== null);
  const ind: Partial<Record<IndicatorId, number>> = {};
  if (sources.size === 1) for (const d of INDICATORS) { const m = medianOf(byComplaints.map((x) => x.i.ind[d.id] as number)); if (m !== null) ind[d.id] = r1(m); }
  const up = sources.size === 1 ? medianOf(byComplaints.map((x) => x.i.upheld as number)) : null;
  return { n: scored.length, listed: rows.length, hidden: false, median: Math.round(medianOf(scored.map((x) => x.s.score as number))!), ind, ...(up !== null ? { upheld: r1(up) } : {}) };
}

// ── the building blocks the build uses, kept here so the tests rebuild from raw the same way ──

/** CFPB: from a company's complaints in the period (records, or the publisher's own counts). */
export function cfpbIndicators(c: { total: number; timelyYes: number; timelyNo: number }, assetsUsdMillions: number | undefined) {
  const answered = c.timelyYes + c.timelyNo;
  return {
    rate: assetsUsdMillions ? r1(c.total / (assetsUsdMillions / 1000)) : undefined,
    timely: answered ? r1((c.timelyYes / answered) * 100) : undefined,
  };
}

/** FCA: one firm's row of the firm-level file (products: per-product values; total: the Grand Total column). */
export interface FcaRow { opened: Record<string, number>; closed: Record<string, number>; within3: Record<string, number>; after3within8: Record<string, number>; upheld: Record<string, number>; per1000: Record<string, number> }
/** Closed within 8 weeks = closed within 3 days + closed after 3 days but within 8 weeks (the FCA publishes both).
 *  `upheld` is returned for information only: the build keeps it out of `ind`, so it is not scored. */
export function fcaIndicators(f: { totalOpened: number; within3: number | null; after3within8: number | null; upheld: number | null; per1000: Record<string, number>; opened: Record<string, number> }) {
  // Complaints per 1,000 accounts across the firm's products: each product's accounts are
  // backed out of its own rate (opened ÷ rate × 1,000), then all opened ÷ all accounts × 1,000.
  let o = 0, acc = 0;
  for (const [p, rate] of Object.entries(f.per1000)) { const op = f.opened[p]; if (rate > 0 && op > 0) { o += op; acc += (op / rate) * 1000; } }
  const w8 = f.within3 === null && f.after3within8 === null ? undefined : ((f.within3 ?? 0) + (f.after3within8 ?? 0)) * 100;
  return {
    rate: acc ? Math.round((o / acc) * 1000 * 100) / 100 : undefined,
    timely: w8 === undefined ? undefined : r1(Math.min(100, w8)),
    upheld: f.upheld === null ? undefined : r1(f.upheld * 100),
  };
}

// ── sources: each publisher's licence and attribution, as checked on its own pages ──

export interface OpsSource {
  id: string; publisher: string; dataset: string; url: string;
  used: boolean; licence: string; licenceUrl?: string; attribution: string;
  caveat: string; period?: string; checked: string; why?: string;
}
export const OPS_SOURCES: OpsSource[] = [
  { id: "cfpb", publisher: "Consumer Financial Protection Bureau (US)", dataset: "Consumer Complaint Database", url: "https://www.consumerfinance.gov/data-research/consumer-complaints/",
    used: true, licence: "Public domain (US government work; the complaint API states CC0)", licenceUrl: "https://www.consumerfinance.gov/privacy/website-privacy-policy/",
    attribution: "Source: Consumer Financial Protection Bureau, Consumer Complaint Database. Pulsus is not affiliated with or endorsed by the CFPB.",
    caveat: "This database is not a statistical sample of consumers’ experiences in the marketplace, therefore these complaints are not representative of all consumers’ experiences with a financial product or company. When looking at complaint volume about a company or product, consider company size and market share. (CFPB)",
    period: "Complaints received 1 October 2025 to 30 September 2026", checked: "2026-12-14" },
  { id: "fca", publisher: "Financial Conduct Authority (UK)", dataset: "Firm-level complaints data, 2026 H1", url: "https://www.fca.org.uk/data/complaints-data/firm-level",
    used: true, licence: "Open Government Licence v3.0", licenceUrl: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    attribution: "Contains public sector information licensed under the Open Government Licence v3.0. Source: Financial Conduct Authority, firm-level complaints data. Use of the data does not imply endorsement by the FCA.",
    caveat: "Complaints data should not be used on its own to assess a firm’s overall performance. The figures are based on data reported by firms; reporting inaccuracies or inconsistencies may remain between firms. (FCA)",
    period: "Each firm’s six-month reporting period ending in the first half of 2026", checked: "2026-11-16" },
  { id: "fos", publisher: "Financial Ombudsman Service (UK)", dataset: "Half-yearly business complaints data", url: "https://www.financial-ombudsman.org.uk/businesses/resolving-complaint/our-insight",
    used: false, licence: "Not openly licensed: its legal notice reserves copyright and requires prior permission to reproduce material on another website", licenceUrl: "https://www.financial-ombudsman.org.uk/legal-policy",
    attribution: "", caveat: "", checked: "2026-11-16",
    why: "No open licence is stated on the data page, the file or the legal notice, so it is not free to reuse commercially. Not used; it could be added with the Ombudsman’s written permission." },
  { id: "psr", publisher: "Payment Systems Regulator (UK)", dataset: "APP fraud performance data", url: "https://www.psr.org.uk/information-for-consumers/app-fraud-performance-data/",
    used: false, licence: "Personal or in-firm use only; its copyright terms forbid using the data to feed a comparison table or website", licenceUrl: "https://www.psr.org.uk/copyright/",
    attribution: "", caveat: "", checked: "2026-11-16",
    why: "Not free to reuse, and the per-firm figures end in October 2024 (published as PDF); the newer reimbursement dashboard is market-wide, not per firm. Not used, so the scam-reimbursement measure is empty." },
];
