// Organisational Health: momentum minus disorder, read for each institution from published figures, with its
// life state (the same engine and states as every other reading in Explore).
//
//   Momentum   the financial side: growth and efficiency, from the FDIC's quarterly call report data.
//   Disorder   the operational side: complaints relative to size (where the CFPB publishes them for the bank), and
//              staff falling from one quarter to the next (the FDIC's NUMEMP).
//
// Each input is first scaled to the same 0–1 range within its group (its percentile among the US banks that have it
// that quarter), so no single signal swamps the others; then the two sides carry equal weight:
//
//   score = 100 × (W_fin × momentum + W_op × (1 − disorder)) / (W_fin + W_op)   →   50 + 50 × (momentum − disorder)
//
// So 50 is the middle of US banks, and the score reads where a bank stands among them. Built for US banks only (the
// only group with both sides by quarter in published data): scripts/operational/org.mjs. Every other group shows the
// side it has, alone, with a note. Explore publishes medians, state counts and outlooks of groups only, never a name.
// Pure: the build, the tests and the app use this one definition.

/** Financial (momentum) and operational (disorder) carry equal weight. */
export const ORG_SIDE_WEIGHTS = { financial: 50, operational: 50 } as const;
/** How each input is brought to the same range before it is combined: its percentile within the group that quarter. */
export const ORG_SCALING = "percentile" as const;

export interface OrgInput { id: "growth" | "efficiency" | "complaints" | "staff"; side: "financial" | "operational"; label: string; weight: number;
  /** Which way is stronger for momentum, or more disordered for disorder. */ direction: string; source: string }
/** The inputs, equal weights within each side. */
export const ORG_INPUTS: OrgInput[] = [
  { id: "growth", side: "financial", label: "Growth: total assets, change over the year", weight: 50, direction: "higher is more momentum", source: "FDIC call reports (ASSET)" },
  { id: "efficiency", side: "financial", label: "Efficiency: the efficiency ratio (non-interest expense to revenue)", weight: 50, direction: "lower is more momentum", source: "FDIC call reports (EEFFR)" },
  { id: "complaints", side: "operational", label: "Complaints received over 12 months, per $1bn of total assets", weight: 50, direction: "higher is more disorder", source: "CFPB Consumer Complaint Database (banks it publishes complaints for)" },
  { id: "staff", side: "operational", label: "Staff (FTE), change on the quarter before", weight: 50, direction: "a larger fall is more disorder", source: "FDIC call reports (NUMEMP)" },
];
/** Whether the Organisational Health life states are published. Not yet (14 Dec 2026): read by the engine from each bank's
 *  rolling four-quarter average with a 3-point buffer, only about 70% of banks kept their state from one quarter to the next
 *  (under the 75% asked of the operating states), and most read as Decay, because a percentile score sits around 50 and
 *  moves back towards it. The build still measures them and prints the mix and the persistence. */
export const ORG_STATES_SHOWN = false;
/** Said wherever momentum is explained. */
export const ORG_ENGAGEMENT_NOTE = "Staff engagement isn't publicly available, so momentum is built from financial throughput: growth and efficiency.";
/** Where a group has one side only: that side alone, with a short note. */
export const ORG_NOTE = {
  operational: "Based on operational data only; no published financial data.",
  financial: "Based on financial data only; no published operational data by quarter for this group.",
} as const;

/** Mid-rank percentiles (0–1) of a set of values; ties share their average rank. */
export function percentiles(values: Map<string, number>): Map<string, number> {
  const xs = [...values.entries()].filter(([, v]) => Number.isFinite(v)).sort((a, b) => a[1] - b[1]);
  const out = new Map<string, number>(); const n = xs.length;
  for (let i = 0; i < n;) { let j = i; while (j + 1 < n && xs[j + 1][1] === xs[i][1]) j++; const p = ((i + j) / 2 + 0.5) / n; for (let k = i; k <= j; k++) out.set(xs[k][0], p); i = j + 1; }
  return out;
}
/** One institution's score from its scaled inputs (each 0–1, already turned so that 1 is more momentum or more
 *  disorder). Needs at least one input on each side; otherwise null (one side alone is not this score). */
export function emmScore(scaled: Partial<Record<OrgInput["id"], number>>): { score: number | null; momentum?: number; disorder?: number } {
  const side = (s: OrgInput["side"]) => ORG_INPUTS.filter((d) => d.side === s && Number.isFinite(scaled[d.id]));
  const f = side("financial"), o = side("operational");
  if (!f.length || !o.length) return { score: null };
  const wavg = (ds: OrgInput[]) => ds.reduce((t, d) => t + d.weight * (scaled[d.id] as number), 0) / ds.reduce((t, d) => t + d.weight, 0);
  const momentum = wavg(f), disorder = wavg(o), W = ORG_SIDE_WEIGHTS;
  return { score: Math.round((100 * (W.financial * momentum + W.operational * (1 - disorder))) / (W.financial + W.operational)), momentum, disorder };
}

/** A group's Organisational Health as Explore shows it: the EMM median where the group has both sides, else the side it has. */
export interface OrgHealth { score: number | null; basis: "emm" | "financial" | "operational" | null; note?: string }
export function orgHealthOf(emm: number | null | undefined, financial: number | null | undefined, operational: number | null | undefined): OrgHealth {
  if (Number.isFinite(emm)) return { score: emm as number, basis: "emm" };
  if (Number.isFinite(financial)) return { score: financial as number, basis: "financial", note: ORG_NOTE.financial };
  if (Number.isFinite(operational)) return { score: operational as number, basis: "operational", note: ORG_NOTE.operational };
  return { score: null, basis: null };
}
/** Many groups together (the front page's headline): each group's figure weighted by its number of organisations, as All sectors weights its medians. */
export function orgTogether(groups: { n: number; org: OrgHealth }[]) {
  const vis = groups.filter((g) => g.n > 0 && g.org.score !== null);
  const n = vis.reduce((t, g) => t + g.n, 0);
  const count = (b: OrgHealth["basis"]) => vis.filter((g) => g.org.basis === b).reduce((t, g) => t + g.n, 0);
  return { score: n ? Math.round(vis.reduce((t, g) => t + g.n * (g.org.score as number), 0) / n) : null, n, emm: count("emm"), financialOnly: count("financial"), operationalOnly: count("operational") };
}
