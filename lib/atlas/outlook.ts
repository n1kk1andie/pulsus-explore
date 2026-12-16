// The outlook: each stage card's "Next reading", the chance of each stage at the next reading, averaged over a group.
//
// Learned from each sector's own history (16 December 2026). For each organisation at its latest period, the chance of each
// stage next is read from its current (published) stage with that sector's transition table, fitted to the stages its
// organisations actually moved between in the fit years (lib/atlas/data/outlook-matrices.json, made by
// scripts/operational/outlook-fit.mjs: Laplace smoothing, add 1 to every cell; the hospitals' Renewal row, with few
// transitions, blended toward the engine's own row). The engine's tilt is kept: the table's row is bent toward better or
// worse stages by Δ, the engine's own balance of momentum against strain for the organisation's reading (read by the engine,
// in the Pulsus Ops checkout the build is given: scripts/atlas/lib.mjs emmDelta), with the strength γ fitted per sector:
//
//   P(next = j | stage i, Δ) ∝ T[i][j] · exp(γ · Δ · (rank_j − rank_i) / 4)
//
// This changes the outlook only: the score, the stage and its floor are read exactly as before. Pure: the tables are passed
// in, so the build (scripts) and the tests read the same file.

export const OUTLOOK_STATES = ["Growth", "Steady", "Drift", "Distress", "Turnaround"] as const;
export type OutlookState = (typeof OUTLOOK_STATES)[number];
const RANK: Record<OutlookState, number> = { Growth: 4, Steady: 3, Turnaround: 2, Drift: 1, Distress: 0 };
export type OutlookSector = "us-banks" | "us-credit-unions" | "us-hospitals";
export const OUTLOOK_SECTORS: OutlookSector[] = ["us-banks", "us-credit-unions", "us-hospitals"];

export interface OutlookTable {
  /** Rows: from; columns: to, in OUTLOOK_STATES order. Each row sums to 1. */
  P: number[][];
  /** The tilt strength, fitted by maximum likelihood in the fit years. */
  gamma: number;
  fitYears: string; transitions: number; counts: number[][]; stagePath: string;
}
export interface OutlookMatrices { about: string; date: string; smoothing: string; states: string[]; sectors: Record<OutlookSector, OutlookTable> }

/** The chance of each stage next, from stage `cur`, the tilt at Δ (unrounded). */
export function nextDistribution(P: number[][], gamma: number, cur: OutlookState, delta: number): number[] {
  const i = OUTLOOK_STATES.indexOf(cur);
  const row = OUTLOOK_STATES.map((s, j) => (P[i][j] > 0 ? P[i][j] * Math.exp(gamma * delta * ((RANK[s] - RANK[cur]) / 4)) : 0));
  const sum = row.reduce((a, b) => a + b, 0) || 1;
  return row.map((x) => x / sum);
}
/** One organisation's outlook, in the shape the engine gave it (state → chance, to 3 decimals, chances of 0.001 or less
 *  left out), from its sector's table. */
export function trainedOutlook(t: Pick<OutlookTable, "P" | "gamma">, cur: OutlookState, delta: number): Record<string, number> {
  const p = nextDistribution(t.P, t.gamma, cur, delta), out: Record<string, number> = {};
  OUTLOOK_STATES.forEach((s, j) => { const v = Math.round(p[j] * 1000) / 1000; if (v > 0.001) out[s] = v; });
  return out;
}
/** The engine's Δ for a reading `m`, with the reading before (`m1`) and the one before that (`m2`), null where none. */
export type DeltaOf = (m: number, m1: number | null, m2: number | null) => number;
/** A run of stages (period → { state, … }) with each period's outlook read from the table: `mapped` the reading the engine
 *  reads (period → mapped value), `periods` in order, `deltaOf` the engine's Δ. The stage and everything else on each
 *  period stay as they are. */
export function withTrainedOutlook<L extends { state: string; outlook?: Record<string, number> }>(lives: Record<string, L>, mapped: Record<string, number>, periods: string[], t: Pick<OutlookTable, "P" | "gamma">, deltaOf: DeltaOf, yearly = false): Record<string, L> {
  const out: Record<string, L> = {};
  for (const [p, l] of Object.entries(lives)) {
    const k = periods.indexOf(p), m = mapped[p];
    if (k < 0 || !Number.isFinite(m) || !(OUTLOOK_STATES as readonly string[]).includes(l.state)) { out[p] = l; continue; }
    // The readings before (quarters: the last ones held; years: within the engine's window, last year or the year before).
    const prev: number[] = [];
    for (let u = k - 1; u >= 0 && prev.length < 2; u--) {
      if (yearly && k - u > (prev.length ? 3 : 2)) break;
      const v = mapped[periods[u]]; if (Number.isFinite(v)) prev.push(v);
    }
    out[p] = { ...l, outlook: trainedOutlook(t, l.state as OutlookState, deltaOf(m, prev[0] ?? null, prev[1] ?? null)) };
  }
  return out;
}
