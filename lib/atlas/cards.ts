// A place/sector card, outside the map: its address (/p/<slug>), its Organisational Health line, its stage and its line,
// read exactly as the map's card reads them. The map (components/MapApp.tsx) and the share pages, images and embeds
// (app/p, app/embed) all call orgAtOf, so the figure on a shared image is the figure on the card. Medians, counts and
// stages of groups only: no institution is named. Pure, so it is tested directly (tests/share.test.mjs).

import type { AtlasGroup, AtlasLayer } from "./layers";
import { countryGroup, isCountryTotals, medianLayers } from "./layers";
import { ALL, ALL_DEF, allSectors, valueAt } from "./allSectors";
import { LAYERS, SECTORS, type LayerDef } from "./catalog";
import { ORG_ENGAGEMENT_NOTE, ORG_NOTE, orgHealthOf, orgTogether, type OrgHealth } from "./orgHealth";
import { orgFor, withOrgHealth } from "./orgLayer";
import type { LifeCounts, OrgPublic } from "./operational";
import { STATE_NAME } from "./place-names";
import { fold } from "./places";
import { stageLabel } from "./stages";

export type OrgView = Omit<OrgHealth, "basis"> & { basis: OrgHealth["basis"] | "mixed"; single: boolean; n?: number; financial?: number | null; life?: LifeCounts };
export interface CardCtx { realDefs: LayerDef[]; realOrg: Record<string, AtlasLayer>; layersOrg: Record<string, AtlasLayer>; defs: LayerDef[]; org: OrgPublic | undefined }

const n0 = (x: number) => x.toLocaleString("en-US");
/** What a sector's organisations are called. */
export const NOUN: Record<string, string> = { all: "organisations", banks: "banks", "credit-unions": "credit unions", insurance: "insurers", government: "agencies", hospitals: "hospitals", universities: "universities" };

/** The sectors read from several sources: one combined reading each ("sector-banks"). */
export function sectorDefsOf(realDefs: LayerDef[], real: Record<string, AtlasLayer>): LayerDef[] {
  return SECTORS.flatMap((x) => {
    const own = realDefs.filter((d) => d.sector === x.id && !isCountryTotals(real[d.id]));
    return own.length > 1 ? [{ id: `sector-${x.id}`, sector: x.id, title: x.label, publisher: own.map((d) => d.publisher).join("; "), asOf: "", evidence: "financial" } as LayerDef] : [];
  });
}
/** Every layer as the Organisational view reads it, with All sectors and each multi-source sector. */
export function layersOf(rr: Record<string, AtlasLayer>, realDefs: LayerDef[], sectorDefs: LayerDef[]): Record<string, AtlasLayer> {
  return {
    ...rr, [ALL]: allSectors(realDefs.map((d) => rr[d.id])),
    ...Object.fromEntries(sectorDefs.map((sd) => [sd.id, allSectors(medianLayers(realDefs.filter((d) => d.sector === sd.sector).map((d) => rr[d.id])), sd.id, sd.sector)])),
  };
}
/** The context the cards are read from, built from the served layers and US banks' Organisational Health. */
export function cardCtx(layers: AtlasLayer[], org: OrgPublic | undefined): CardCtx {
  const realOrg = Object.fromEntries(layers.map((l) => [l.layer, withOrgHealth(l, org)])) as Record<string, AtlasLayer>;
  const realDefs = LAYERS.filter((d) => realOrg[d.id]);
  const sectorDefs = sectorDefsOf(realDefs, realOrg);
  return { realDefs, realOrg, layersOrg: layersOf(realOrg, realDefs, sectorDefs), defs: [...realDefs, ...sectorDefs, ALL_DEF], org };
}

/** Organisational Health for a place where Explore reads it (US banks: momentum minus disorder; US credit unions and
 *  hospitals: momentum alone, lib/atlas/orgLayer.ts orgFor): the US as a whole, or a state. Medians only. */
const emmAt = (org: OrgPublic | undefined, layerId: string, region: string | null) => { const o = orgFor(org, layerId); return !o ? undefined : region === null ? o.national : o.regions[region]; };
/** A place's Organisational Health (lib/atlas/orgHealth.ts): for US banks, momentum minus disorder; for every other group,
 *  the side it has, alone, with a note. All sectors and a sector across sources: each group on its own, weighted by its
 *  number of organisations, as their medians are. Today's reading only: an earlier quarter shows the published score. */
export function orgAtOf(c: CardCtx, layerId: string, region: string | null, atP: string | null): OrgView {
  const def = c.defs.find((d) => d.id === layerId);
  const one = (d: LayerDef, l: AtlasLayer, g: AtlasGroup | null | undefined, r: string | null) => {
    const v = g?.fin !== undefined && atP === null ? g.fin : valueAt(g ?? undefined, "ohi", atP), fin = d.evidence === "financial";
    const e = atP === null ? emmAt(c.org, l.layer, r) : undefined;
    // An earlier quarter of US banks, credit unions or hospitals: the layer's own line is already Organisational Health's (lib/atlas/orgLayer.ts).
    const past = atP !== null && orgFor(c.org, l.layer) ? valueAt(g ?? undefined, "ohi", atP) : undefined;
    const emm = past !== undefined ? past : e && !e.hidden ? e.median : null;
    return { n: emm !== null && emm !== undefined ? (e?.n ?? g!.n) : v === undefined ? 0 : g!.n, org: orgHealthOf(emm, fin ? v : null, fin ? null : v, l.layer), fin: fin ? v ?? null : null, life: e?.life };
  };
  if (layerId !== ALL && !layerId.startsWith("sector-")) {
    const l = c.layersOrg[layerId]; if (!def || !l) return { score: null, basis: null, single: true };
    const x = one(def, l, region === null ? l.national : l.regions[region], region);
    return { ...x.org, single: true, n: x.n, life: x.life };
  }
  const members = c.realDefs.filter((d) => (layerId === ALL || `sector-${d.sector}` === layerId) && !isCountryTotals(c.realOrg[d.id]));
  const parts = members.map((d) => {
    const l = c.realOrg[d.id];
    if (region === null) return one(d, l, l.national, null);
    if (region.startsWith("US-")) return l.regionKind === "state" && l.countries.includes("840") ? one(d, l, l.regions[region.slice(3)], region.slice(3)) : null;
    // A layer read by state covers its one country as a whole: its national group (as All sectors reads it).
    return one(d, l, countryGroup(l, region), l.regionKind === "state" ? null : region);
  }).filter((p): p is NonNullable<typeof p> => !!p && p.n > 0 && p.org.score !== null);
  const t = orgTogether(parts);
  const fin = parts.filter((p) => p.fin !== null), finN = fin.reduce((a, p) => a + p.n, 0);
  const financial = finN ? Math.round(fin.reduce((a, p) => a + p.n * (p.fin as number), 0) / finN) : null;
  const basis = !t.n ? null : t.financialOnly === t.n ? "financial" : t.operationalOnly === t.n ? "operational" : t.emm === t.n ? "emm" : t.momentum === t.n ? "momentum" : "mixed";
  const note = basis === "financial" ? ORG_NOTE.financial : basis === "operational" ? ORG_NOTE.operational : basis === "momentum" ? ORG_NOTE.momentum : basis === "mixed"
    ? `Each group read on its own, then weighted by its number of organisations: ${[t.emm && `${n0(t.emm)} US banks on momentum minus disorder`, t.momentum && `${n0(t.momentum)} US credit unions and hospitals on momentum alone (no complaints side)`, t.financialOnly && `${n0(t.financialOnly)} organisations on financial data only`, t.operationalOnly && `${n0(t.operationalOnly)} on operational data only (financial measures aren't used for government agencies yet)`].filter(Boolean).join(", ")}. ${t.emm || t.momentum ? ORG_ENGAGEMENT_NOTE : ""}` : undefined;
  return { score: t.score, basis, note, single: false, n: t.n, financial };
}

// ── addresses ──────────────────────────────────────────────────────────────
const dash = (s: string) => fold(s).replace(/ /g, "-");
/** A card's address word: "us-banks" (a layer as a whole), "us-tx-banks" (a US state), "us-tx-all-sectors",
 *  "germany-eu-banks" (a country or area in a layer across countries). `nameOf`: a country's name from its ISO number. */
export function slugOf(l: Pick<AtlasLayer, "layer" | "regionKind" | "countries" | "regions">, region: string | null, nameOf: (iso: string) => string): string {
  if (region === null) return l.layer;
  // A one-country layer's own country (the same figures as the layer as a whole, under its place's name).
  if (l.regionKind === "country" && l.countries.length === 1 && l.countries[0] === region) return `${region === "840" ? "united-states" : dash(nameOf(region))}-${l.layer}`;
  if (region.startsWith("US-")) return `us-${region.slice(3).toLowerCase()}-${l.layer}`;
  if (l.regionKind === "state" && l.countries[0] === "840") return `us-${region.toLowerCase()}-${l.layer.replace(/^us-/, "")}`;
  if (region === "840") return `us-${l.layer}`;
  return `${dash(l.regions[region]?.area || nameOf(region))}-${l.layer}`;
}
/** A card's follow key, as Pulsus Platform reads it and /data/cards.json publishes it: "<layer>:<region>" in lower case,
 *  "all" for the layer as a whole ("us-banks:tx", "eu-banks:276", "co-banks:all"). One to one with its slug. */
export const cardKey = (layerId: string, region: string | null) => `${layerId}:${(region ?? "all").toLowerCase()}`;
export interface CardRef { slug: string; layerId: string; region: string | null }
/** Every card's address: each layer as a whole and each of its places. */
export function allCards(c: CardCtx, nameOf: (iso: string) => string): CardRef[] {
  const out: CardRef[] = [], seen = new Set<string>();
  for (const d of c.defs) {
    const l = c.layersOrg[d.id]; if (!l) continue;
    for (const region of [null, ...Object.keys(l.regions)]) {
      const slug = slugOf(l, region, nameOf); if (seen.has(slug)) continue;
      seen.add(slug); out.push({ slug, layerId: d.id, region });
    }
  }
  return out;
}
/** The shareable subset that is built ahead and listed in the sitemap: each layer's and sector's national card and each
 *  US state's (a sector read across sources has the same US states as its US source, so those are not repeated). */
export const isCoreCard = (r: CardRef) => r.region === null || (!r.layerId.startsWith("sector-") && (r.region.startsWith("US-") || /^us-[a-z]{2}-/.test(r.slug)));

/** The core cards that show a figure: built ahead, and listed in the sitemap. */
export const coreCards = (c: CardCtx, nameOf: (iso: string) => string) => allCards(c, nameOf).filter((r) => isCoreCard(r) && cardSummary(c, r, nameOf)?.score != null);

// ── what a card says ────────────────────────────────────────────────────────
/** Stage keys (the engine's) and how Explore names them: the one label map, lib/atlas/stages.ts. */
export { STAGE_LABEL } from "./stages";
export const quarterOf = (p: string) => `Q${Math.ceil(Number(p.slice(5, 7)) / 3)} ${p.slice(0, 4)}`;
export const periodOf = (l: { cadence?: string }, p: string) => (l.cadence === "yearly" ? `FY${p.slice(0, 4)}` : quarterOf(p));
export interface CardSummary {
  slug: string; layerId: string; region: string | null;
  /** The follow key ("us-banks:tx"), and the card's title as the map's card shows it ("Texas, US: banks"). */
  key: string; label: string;
  /** "Texas", "United States", "Europe" … and the sector's plain name ("banks"), for pictures and embeds. */
  place: string; sector: string; title: string;
  score: number | null; basis: OrgView["basis"]; n: number;
  /** The stage most of its organisations are in (the engine's key and Explore's name), with its share; null when none. */
  stageId: string | null;
  stage: { label: string; share: number; n: number } | null;
  /** The layer's latest period ("2026-09") and as the card writes it ("Q3 2026"). */
  period: string; when: string; trend: number[];
}
/** A place's name on a picture or embed. */
export function placeName(l: AtlasLayer, region: string | null, nameOf: (iso: string) => string): string {
  if (region === null) return l.countries.length === 1 ? (l.countries[0] === "840" ? "United States" : nameOf(l.countries[0])) : l.layer === ALL || l.layer.startsWith("sector-") ? "Everywhere in Explore" : l.scope.split(" (")[0].replace(/'s largest.*$/, "");
  if (region.startsWith("US-")) return STATE_NAME[region.slice(3)] || region.slice(3);
  if (l.regionKind === "state") return STATE_NAME[region] || region;
  if (region === "840") return "United States";
  return l.regions[region]?.area || nameOf(region);
}
/** A US state as the cards name it: "Alaska, US" (so states and countries can't be mistaken in one list). */
export const stateLabel = (code: string) => { const n = STATE_NAME[code] || code; return n.startsWith("US ") ? n : `${n}, US`; };
/** The card's title, as the map's card shows it (components/MapApp.tsx reads it from here): "Texas, US: banks", "Colombian
 *  banks", "United States of America: banks". `nameOf`: the map's country names. */
export function cardLabel(l: AtlasLayer, def: LayerDef, region: string | null, nameOf: (iso: string) => string): string {
  const noun = NOUN[def.sector] ?? "organisations";
  if (region === null) return l.regionKind === "state" ? `${nameOf(l.countries[0])}: ${noun}` : def.title;
  const place = region.startsWith("US-") ? stateLabel(region.slice(3)) : l.regionKind === "state" ? stateLabel(region) : l.regions[region]?.area || nameOf(region);
  return isCountryTotals(l) ? `${place}: insurance, country totals` : `${place}: ${noun}`;
}
/** The stage most of a group's organisations are in, from the counts a card shows. Ties go by this fixed order of engine
 *  keys, kept as it was so no card's stage changes; it is not the order stages are listed in (lib/atlas/stages.ts). */
const STAGE_ORDER = ["Growth", "Steady", "Turnaround", "Drift", "Distress"];
export function topStage(states: Record<string, number> | undefined): string | null {
  if (!states) return null;
  let best: string | null = null, n = 0;
  for (const id of STAGE_ORDER) if ((states[id] ?? 0) > n) { best = id; n = states[id]; }
  return best;
}
export function cardSummary(c: CardCtx, ref: CardRef, nameOf: (iso: string) => string): CardSummary | null {
  const l = c.layersOrg[ref.layerId], def = c.defs.find((d) => d.id === ref.layerId);
  if (!l || !def) return null;
  // A one-country layer's own country reads the layer as a whole, as its card does.
  const single = ref.region !== null && l.regionKind === "country" && l.countries.length === 1 && l.countries[0] === ref.region;
  const g: AtlasGroup | undefined = ref.region === null || single ? l.national : l.regions[ref.region];
  if (!g) return null;
  const o = orgAtOf(c, ref.layerId, single ? null : ref.region, null);
  const st = g.states;
  const tot = st ? Object.values(st).reduce((a, b) => a + b, 0) : 0;
  const stageId = topStage(st);
  const place = placeName(l, single ? null : ref.region, nameOf), sector = NOUN[def.sector] ?? "organisations";
  return {
    ...ref, key: cardKey(ref.layerId, ref.region), label: cardLabel(l, def, ref.region, nameOf),
    place, sector, title: `${place}: ${sector}`,
    score: o.score, basis: o.basis, n: o.n ?? g.n,
    stageId, stage: stageId && tot ? { label: stageLabel(stageId), share: Math.round((100 * st![stageId]) / tot), n: tot } : null,
    period: l.asOf.slice(0, 7), when: periodOf(l, l.asOf),
    trend: (g.trend || []).map((t) => t.ohi).filter((v): v is number => v !== null && Number.isFinite(v)),
  };
}
/** A group's stage in words: "Most in Stability" when more than half are there, else "Largest group: Stability". */
export const stageWords = (st: { label: string; share: number }) => (st.share > 50 ? `Most in ${st.label}` : `Largest group: ${st.label}`);
/** The words of a shared card: "Texas · banks · Organisational Health 63 · Most in Stability · Q3 2026". */
export function cardLine(s: CardSummary): string {
  return [s.place, s.sector, s.score === null ? "Organisational Health not shown (too few for a median)" : `Organisational Health ${s.score}`, s.stage ? stageWords(s.stage) : null, s.when].filter(Boolean).join(" · ");
}
/** The site's address. */
export const SITE = "https://explore.pulsus.tech";
export const shareUrl = (slug: string) => `${SITE}/p/${slug}`;
export const embedUrl = (slug: string) => `${SITE}/embed/${slug}`;
/** The snippet a site pastes to show a card. */
export const embedSnippet = (slug: string, title: string, theme: "light" | "dark" = "light") =>
  `<iframe src="${embedUrl(slug)}${theme === "dark" ? "?theme=dark" : ""}" title="${title.replace(/"/g, "&quot;")}: Organisational Health, Pulsus Explore" width="320" height="220" style="border:0;max-width:100%" loading="lazy"></iframe>`;
