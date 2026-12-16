// US banks, credit unions and hospitals on the map and in the cards follow Organisational Health (lib/atlas/orgHealth.ts):
// their layers' groups take the Organisational Health medians, line and stages (US banks: momentum minus disorder; credit
// unions and hospitals: momentum alone, org.sectors), and keep the financial score beside them (`fin`), so the map, the
// directory and the cards all show the same figure for a place. Pure, so it is tested directly.
import type { AtlasGroup, AtlasLayer } from "./layers";
import { valueAt } from "./allSectors";
import type { OrgFigure, OrgPublic } from "./operational";
import { normStage } from "./stages";

/** The Organisational Health figures read for a layer: US banks' (org itself), or a credit-union or hospital layer's
 *  (org.sectors); none for any other layer. */
export function orgFor(org: OrgPublic | undefined, layer: string): { national: OrgFigure; regions: Record<string, OrgFigure> } | undefined {
  if (!org) return undefined;
  if (layer === "us-banks") return org;
  return org.sectors?.[layer];
}

type OrgGroup = OrgFigure;
/** One group: Organisational Health's figure, line and stages, and the financial score kept as `fin`. */
export function orgGroupOf(g: AtlasGroup | undefined, o: OrgGroup | undefined): AtlasGroup {
  const fin = g && !g.hidden ? g.ohi : undefined;
  if (!o) return { ...(g ?? { n: 0 }), hidden: true, ohi: undefined, trend: undefined, states: undefined, outlook: undefined, ...(fin !== undefined ? { fin } : {}) };
  if (o.hidden || o.median === undefined) return { n: o.n, hidden: true, ...(fin !== undefined ? { fin } : {}) };
  const { limited: _l, ...rest } = g ?? { n: o.n };
  return {
    ...rest, n: o.n, hidden: false, ohi: o.median, oh: undefined,
    trend: (o.trend ?? []).filter((t) => t.median !== null).map((t) => ({ period: t.period, ohi: t.median, oh: null, ...(t.n !== undefined ? { n: t.n } : {}) })),
    states: o.life?.states, outlook: o.life?.outlook,
    ...(fin !== undefined ? { fin } : {}),
  };
}
/** The us-banks, us-credit-unions and us-hospitals layers read as Organisational Health; any other layer unchanged. */
export function withOrgHealth(l: AtlasLayer, org: OrgPublic | undefined): AtlasLayer {
  const o = orgFor(org, l.layer);
  if (!o) return l;
  return { ...l, national: orgGroupOf(l.national, o.national as OrgGroup), regions: Object.fromEntries(Object.keys({ ...l.regions, ...o.regions }).map((k) => [k, orgGroupOf(l.regions[k], o.regions[k] as OrgGroup)])) };
}

/** The map's three lenses, in the order the switch shows them; Organisational is the default. `param`: the address's ?lens=. */
export const LENSES = [
  { id: "ohi", label: "Organisational", param: "" },
  { id: "fin", label: "Financial", param: "financial" },
  { id: "ops", label: "Operational", param: "operational" },
] as const;
export type LensId = (typeof LENSES)[number]["id"];
/** The lens a link asks for (?lens=financial or ?lens=operational); otherwise Organisational. */
export const lensFromSearch = (search: string): LensId => { const p = new URLSearchParams(search).get("lens"); return LENSES.find((x) => x.param && x.param === p)?.id ?? "ohi"; };
/** What a group shows in the Financial lens when the current method uses no financial measures for it (government agencies). */
export const NO_FINANCIAL = "Financial measures aren't used for government agencies yet.";
/** A layer as the Financial lens reads it: its published financial score (as built, before Organisational Health); a layer
 *  read from operational measures (evidence other than "financial") has no financial score, so every group is greyed. */
export function financialView(l: AtlasLayer, evidence: string): AtlasLayer {
  if (evidence === "financial") return l;
  const grey = (g: AtlasGroup): AtlasGroup => ({ n: g.n, hidden: true, nofin: true, ...(g.area ? { area: g.area, members: g.members } : {}) });
  return { ...l, national: grey(l.national), regions: Object.fromEntries(Object.entries(l.regions).map(([k, g]) => [k, grey(g)])), ...(l.states ? { states: Object.fromEntries(Object.entries(l.states).map(([k, g]) => [k, grey(g)])) } : {}) };
}

/** The front page's Organisational Health, mixed as the headline is: US banks on momentum minus disorder (their median),
 *  credit unions and hospitals on momentum alone, every other group on the side it has, each weighted by its number of organisations. `at`: a quarter (YYYY-MM), read
 *  from each group's own line (US banks' line is Organisational Health's, lib/atlas/orgLayer.ts); null: today. */
export function orgMix(raw: AtlasLayer[], org: OrgPublic | undefined, at: string | null): { score: number | null; n: number } {
  let n = 0, t = 0;
  for (const l0 of raw) {
    if (l0.kind === "country-totals") continue;
    const of = orgFor(org, l0.layer);
    const g = (of ? withOrgHealth(l0, org) : l0).national;
    let v: number | undefined, w = g.n;
    if (of && at === null) { const o = of.national; v = o.hidden ? undefined : o.median; w = o.n; }
    else {
      v = valueAt(g, "ohi", at);
      // A past quarter: weighted by how many organisations reported then (every one, including those that later closed).
      if (at !== null && v !== undefined) { const pts = (g.trend || []).filter((t) => t.period <= at && t.ohi !== null); const pt = pts[pts.length - 1]; if (pt?.n) w = pt.n; }
    }
    if (v === undefined || !Number.isFinite(v)) continue;
    n += w; t += w * v;
  }
  return { score: n ? Math.round(t / n) : null, n };
}
/** Organisational Health quarter by quarter for the front page's line: from the first quarter US banks have a reading, to
 *  today, whose point is the headline itself (orgMix with at null). */
export function orgSeries(raw: AtlasLayer[], org: OrgPublic | undefined): { period: string; v: number; n: number }[] {
  const us = org?.national.trend?.filter((x) => x.median !== null).map((x) => x.period) ?? [];
  const out = us.slice(0, -1).map((p) => { const m = orgMix(raw, org, p); return { period: p, v: m.score, n: m.n }; }).filter((x): x is { period: string; v: number; n: number } => x.v !== null);
  const now = orgMix(raw, org, null);
  if (us.length && now.score !== null) out.push({ period: us[us.length - 1], v: now.score, n: now.n });
  return out;
}

/** The front page's stages: how many organisations sit in each stage, mixed as the headline is. US banks, credit unions
 *  and hospitals carry their Organisational Health stages; every other group the stages of its own side's scores, where it has them (each one read
 *  from the organisation's own run of scores). Groups with no stage for each organisation (too short a history, or a
 *  country-level reading) are left out, never filled in; `n` says how many organisations the shares cover. */
export function stageMix(raw: AtlasLayer[], org: OrgPublic | undefined): { n: number; counts: Record<string, number> } {
  const counts: Record<string, number> = {};
  let n = 0;
  for (const l of raw) {
    if (l.kind === "country-totals") continue;
    const of = orgFor(org, l.layer);
    const st = of ? of.national.life?.states : l.national.states;
    if (!st) continue;
    for (const [k0, v] of Object.entries(st)) { const k = normStage(k0); counts[k] = (counts[k] ?? 0) + v; n += v; }
  }
  return { n, counts };
}
