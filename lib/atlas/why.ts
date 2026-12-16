// "Why it moved": a card's Organisational Health against the same quarter a year earlier, and, for US banks, credit unions
// and hospitals, each input's group median then and now, ranked by what its change adds (worked out at build time by the
// shipped method on those medians, scripts/operational/org.mjs → whyGroup and org-sectors.mjs → sectorWhy; aggregates only). Pure, so it is tested directly (tests/why.test.mjs).

import type { AtlasGroup } from "./layers";
import type { OrgInputId } from "./orgHealth";

export interface WhyGroup { then: string; now: string; score: { then: number | null; now: number | null }; n: number;
  inputs: Partial<Record<OrgInputId, { then: number; now: number; n: number }>>; contrib: Partial<Record<OrgInputId, number>> }
export interface WhyExtras { why: { national: WhyGroup; regions: Record<string, WhyGroup> };
  /** US credit unions' and hospitals' (momentum alone, their own inputs), by layer. */
  sectors?: Record<string, { why: { national: WhyGroup; regions: Record<string, WhyGroup> } }> }

type Words = Partial<Record<OrgInputId, { name: string; measure: string; fmt: (v: number) => string }>>;
const pct1 = (v: number) => `${v.toFixed(1)}%`;
const WORDS: Words = {
  growth: { name: "Growth", measure: "asset growth over the year", fmt: pct1 },
  efficiency: { name: "Efficiency", measure: "efficiency ratio", fmt: pct1 },
  loanQuality: { name: "Loan quality", measure: "noncurrent loans", fmt: (v) => `${v.toFixed(2)}%` },
  capital: { name: "Capital", measure: "tier 1 leverage", fmt: pct1 },
  complaints: { name: "Complaints", measure: "complaints per $1bn of assets", fmt: (v) => v.toFixed(1) },
};
/** Each sector's own measures (lib/atlas/orgHealth.ts, ORG_SECTORS), and what its organisations are called. */
const SECTOR_WORDS: Record<string, { words: Words; noun: string }> = {
  "us-credit-unions": { noun: "credit unions", words: {
    growth: { name: "Growth", measure: "asset growth over the year", fmt: pct1 },
    roa: { name: "Return on assets", measure: "return on assets, four-quarter average", fmt: (v) => `${v.toFixed(2)}%` },
    loanQuality: { name: "Loan quality", measure: "delinquent loans, four-quarter average", fmt: (v) => `${v.toFixed(2)}%` },
    capital: { name: "Capital", measure: "net worth ratio, four-quarter average", fmt: pct1 },
  } },
  "us-hospitals": { noun: "hospitals", words: {
    growth: { name: "Growth", measure: "revenue growth a year over two years, three-year average", fmt: pct1 },
    efficiency: { name: "Efficiency", measure: "cost to revenue", fmt: pct1 },
    capital: { name: "Capital", measure: "equity ratio", fmt: pct1 },
    liquidity: { name: "Liquidity", measure: "days cash on hand", fmt: (v) => `${Math.round(v)} days` },
  } },
};
export const WHY_ORDER: OrgInputId[] = ["growth", "efficiency", "roa", "loanQuality", "capital", "liquidity", "complaints"];
/** Under this many points either way, an input is said to have held its level. */
export const STEADY = 0.05;

export interface WhyLine { id: OrgInputId; text: string; contrib: number | null; then?: number; now?: number }
export interface WhyView {
  /** The change in the card's figure, then and now (quarters as YYYY-MM). Null: no reading a year earlier. */
  change: { from: number; to: number; since: string; until: string } | null;
  lines: WhyLine[];
  /** Said under the lines: how the parts were worked out, or why there are none. */
  note: string;
}
const q = (p: string) => `Q${Math.ceil(Number(p.slice(5, 7)) / 3)} ${p.slice(0, 4)}`;

/** The lines, each input in plain words, ranked by what it added to the change: those that moved the figure the way it
 *  went first (largest first), then those that pulled the other way, then those that held their level. */
export function whyLines(w: WhyGroup, words: Words = WORDS): WhyLine[] {
  const dir = w.score.then !== null && w.score.now !== null ? Math.sign(w.score.now - w.score.then) : 0;
  const rows = WHY_ORDER.filter((id) => w.inputs[id] && words[id]).map((id) => ({ id, i: w.inputs[id]!, c: w.contrib[id] ?? null }));
  const key = (c: number | null) => (c === null || Math.abs(c) < STEADY ? 2 : dir !== 0 && Math.sign(c) !== dir ? 1 : 0);
  rows.sort((a, b) => key(a.c) - key(b.c) || Math.abs(b.c ?? 0) - Math.abs(a.c ?? 0));
  let first = true;
  return rows.map(({ id, i, c }) => {
    const W = words[id]!, vals = `${W.measure} ${W.fmt(i.then)} → ${W.fmt(i.now)}`;
    if (c === null) return { id, text: `${W.name}: ${vals}`, contrib: null, then: i.then, now: i.now };
    const steady = Math.abs(c) < STEADY;
    const verb = steady ? "held its level" : c > 0 ? "improved" : "weakened";
    const most = !steady && first ? " most" : ""; if (!steady) first = false;
    return { id, text: `${W.name} ${verb}${most} (${vals})`, contrib: c, then: i.then, now: i.now };
  });
}

/** A reading's change over the year: the latest point against the one a year before (a yearly source: the step before). */
export function yearMove(g: AtlasGroup | undefined): WhyView["change"] {
  const t = (g?.trend || []).filter((p) => p.ohi !== null);
  if (t.length < 2) return null;
  const last = t[t.length - 1];
  const target = `${Number(last.period.slice(0, 4)) - 1}${last.period.slice(4)}`;
  const prev = [...t].reverse().find((p) => p.period <= target);
  return prev && prev !== last ? { from: prev.ohi as number, to: last.ohi as number, since: prev.period, until: last.period } : null;
}

/** What a card's "Why it moved" says. US banks, credit unions and hospitals (the US and each state) have the inputs; every
 *  other group has its own line only, so the change is shown and the breakdown is said to be unavailable. */
export function whyFor(x: WhyExtras | null, layerId: string, region: string | null, g: AtlasGroup | undefined): WhyView {
  const sec = SECTOR_WORDS[layerId], src = layerId === "us-banks" ? x?.why : sec ? x?.sectors?.[layerId]?.why : undefined;
  const w = src ? (region === null ? src.national : src.regions[region]) : undefined;
  if (w && sec) {
    const yearly = layerId === "us-hospitals", when = (p: string) => (yearly ? `FY${p.slice(0, 4)}` : q(p));
    const lines = whyLines(w, sec.words);
    const change = w.score.then !== null && w.score.now !== null ? { from: w.score.then, to: w.score.now, since: w.then, until: w.now } : null;
    if (!change && !lines.length) return { change: null, lines: [], note: `No reading a year earlier, and no inputs with enough ${sec.noun} to show.` };
    const missing = WHY_ORDER.filter((id) => sec.words[id] && !w.inputs[id]).map((id) => sec.words[id]!.name.toLowerCase());
    return {
      change, lines,
      note: `Each input's median across the ${sec.noun} here, ${when(w.then)} and ${when(w.now)}, ranked by what its change adds to the score, in points, by the published method read on these medians (momentum alone: there is no complaints side). The points describe the medians, so they need not add up to the change in the median score.${missing.length ? ` Not shown: ${missing.join(", ")} (too few ${sec.noun} here have it to show a median).` : ""}`,
    };
  }
  if (w) {
    const lines = whyLines(w);
    const change = w.score.then !== null && w.score.now !== null ? { from: w.score.then, to: w.score.now, since: w.then, until: w.now } : null;
    if (!change && !lines.length) return { change: null, lines: [], note: "No reading a year earlier, and no inputs with enough banks to show." };
    const missing = WHY_ORDER.filter((id) => WORDS[id] && !w.inputs[id]).map((id) => WORDS[id]!.name.toLowerCase());
    return {
      change, lines,
      note: `Each input's median across the banks here, ${q(w.then)} and ${q(w.now)}, ranked by what its change adds to the score, in points, by the published method read on these medians (complaints weighted by the share of banks here with complaints data). The points describe the medians, so they need not add up to the change in the median score.${missing.length ? ` Not shown: ${missing.join(", ")} (too few banks here have it to show a median).` : ""}`,
    };
  }
  const change = yearMove(g);
  return { change, lines: [], note: change ? "No breakdown by input is published for this group: the change is read from its own line." : "No reading a year earlier to compare with, and no breakdown by input is published for this group." };
}
/** The change in words: "Down 3 points, 64 → 61 (Q3 2025 to Q3 2026)". */
export function changeWords(c: NonNullable<WhyView["change"]>, yearly = false): string {
  const d = c.to - c.from, when = yearly ? `FY${c.since.slice(0, 4)} to FY${c.until.slice(0, 4)}` : `${q(c.since)} to ${q(c.until)}`;
  return `${d === 0 ? "Unchanged" : d > 0 ? `Up ${d} ${d === 1 ? "point" : "points"}` : `Down ${-d} ${d === -1 ? "point" : "points"}`}, ${c.from} → ${c.to} (${when})`;
}
