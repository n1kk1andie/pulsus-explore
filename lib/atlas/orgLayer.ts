// US banks on the map and in the cards follow Organisational Health (lib/atlas/orgHealth.ts): the us-banks layer's groups
// take the momentum-minus-disorder medians, line and stages, and keep the financial score beside them (`fin`), so the
// map, the directory and the cards all show the same figure for a place. Pure, so it is tested directly.
import type { AtlasGroup, AtlasLayer } from "./layers";
import type { OrgFigure, OrgPublic } from "./operational";

type OrgGroup = OrgFigure;
/** One group: Organisational Health's figure, line and stages, and the financial score kept as `fin`. */
export function orgGroupOf(g: AtlasGroup | undefined, o: OrgGroup | undefined): AtlasGroup {
  const fin = g && !g.hidden ? g.ohi : undefined;
  if (!o) return { ...(g ?? { n: 0 }), hidden: true, ohi: undefined, trend: undefined, states: undefined, outlook: undefined, ...(fin !== undefined ? { fin } : {}) };
  if (o.hidden || o.median === undefined) return { n: o.n, hidden: true, ...(fin !== undefined ? { fin } : {}) };
  const { limited: _l, ...rest } = g ?? { n: o.n };
  return {
    ...rest, n: o.n, hidden: false, ohi: o.median, oh: undefined,
    trend: (o.trend ?? []).filter((t) => t.median !== null).map((t) => ({ period: t.period, ohi: t.median, oh: null })),
    states: o.life?.states, outlook: o.life?.outlook,
    ...(fin !== undefined ? { fin } : {}),
  };
}
/** The us-banks layer read as Organisational Health; any other layer unchanged. */
export function withOrgHealth(l: AtlasLayer, org: OrgPublic | undefined): AtlasLayer {
  if (l.layer !== "us-banks" || !org) return l;
  return { ...l, national: orgGroupOf(l.national, org.national as OrgGroup), regions: Object.fromEntries(Object.keys({ ...l.regions, ...org.regions }).map((k) => [k, orgGroupOf(l.regions[k], org.regions[k] as OrgGroup)])) };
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
/** What a group shows in the Financial lens when its source publishes no financial data (government agencies). */
export const NO_FINANCIAL = "No published financial data.";
/** A layer as the Financial lens reads it: its published financial score (as built, before Organisational Health); a layer
 *  read from operational measures (evidence other than "financial") has no financial score, so every group is greyed. */
export function financialView(l: AtlasLayer, evidence: string): AtlasLayer {
  if (evidence === "financial") return l;
  const grey = (g: AtlasGroup): AtlasGroup => ({ n: g.n, hidden: true, nofin: true, ...(g.area ? { area: g.area, members: g.members } : {}) });
  return { ...l, national: grey(l.national), regions: Object.fromEntries(Object.entries(l.regions).map(([k, g]) => [k, grey(g)])), ...(l.states ? { states: Object.fromEntries(Object.entries(l.states).map(([k, g]) => [k, grey(g)])) } : {}) };
}
