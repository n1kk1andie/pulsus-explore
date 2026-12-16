// Search: a place, a US state, a sector, or a phrase ("banks in Texas", "hospitals", "UK government", "credit unions
// Florida"), matched in plain words against Explore's own lists (places, states, sectors and their everyday names).
// No AI service and no network call: everything is here, in the page. Pure, so it is tested directly (tests/search.test.mjs).

import { ALL } from "./allSectors";
import { allCards, cardSummary, type CardCtx } from "./cards";
import { SECTORS } from "./catalog";
import { findPlaceIn, fold, type Place } from "./places";
import { STATE_NAME } from "./place-names";

export type SearchTarget =
  | { kind: "card"; layerId: string; region: string | null; slug: string }
  | { kind: "sector"; sector: string }
  | { kind: "ops"; iso: string }
  | { kind: "ops-us"; state: string };
export interface SearchEntry { id: string; label: string; hint: string; hay: string; target: SearchTarget }

/** Everyday names for each sector. */
export const SECTOR_WORDS: Record<string, string[]> = {
  banks: ["banks", "bank", "banking", "lenders"],
  "credit-unions": ["credit unions", "credit union", "credit cooperatives", "cooperatives", "co ops", "coops"],
  insurance: ["insurance", "insurers", "insurer"],
  government: ["government", "agencies", "agency", "federal", "public sector"],
  hospitals: ["hospitals", "hospital", "health", "healthcare", "health care"],
};
/** Words that carry no meaning in a search ("banks in Texas"). */
const STOP = new Set(["in", "of", "the", "for", "and", "a", "an", "at", "near", "show", "me", "find"]);
const OPS_WORDS = ["operational", "operational health", "complaints"];

/** The sector a phrase names, and the phrase without it. */
export function sectorIn(text: string): { sector: string; rest: string } | null {
  const t = ` ${fold(text)} `;
  let best: { sector: string; word: string } | null = null;
  for (const [sector, words] of Object.entries(SECTOR_WORDS)) for (const w of words) if (t.includes(` ${w} `) && (!best || w.length > best.word.length)) best = { sector, word: w };
  return best ? { sector: best.sector, rest: t.replace(` ${best.word} `, " ").trim() } : null;
}
/** A search's meaningful words, folded (no case or accents), without "in", "the" and the like. */
export const wordsOf = (text: string) => fold(text).split(" ").filter((w) => w && !STOP.has(w));

/** Every card and sector, with the words that find it. `nameOf`: a country's name from its ISO number. */
export function searchIndex(c: CardCtx, nameOf: (iso: string) => string): SearchEntry[] {
  const out: SearchEntry[] = [];
  for (const s of SECTORS.filter((x) => x.status === "live")) out.push({ id: `sector:${s.id}`, label: s.label, hint: `Every place · ${s.where}`, hay: fold(`${s.label} ${(SECTOR_WORDS[s.id] || []).join(" ")}`), target: { kind: "sector", sector: s.id } });
  for (const r of allCards(c, nameOf)) {
    if (r.layerId.startsWith("sector-") && r.region !== null) continue;   // the same places as each source's own card
    const s = cardSummary(c, r, nameOf); if (!s) continue;
    const def = c.defs.find((d) => d.id === r.layerId)!;
    const l = c.layersOrg[r.layerId];
    const label = r.layerId === ALL ? (r.region === null ? "All sectors, everywhere" : `${s.place}: all sectors`)
      : r.layerId.startsWith("sector-") ? `${def.title}, every source`
      : r.region === null && l.countries.length > 1 ? def.title : `${s.place}: ${s.sector}`;
    const words = [label, def.title, r.layerId === ALL ? "all sectors organisations" : (SECTOR_WORDS[def.sector] || []).join(" ")];
    if (r.region?.startsWith("US-") || (l.regionKind === "state" && r.region)) words.push("us united states usa america");
    if (r.region === null && l.countries.length === 1) words.push(nameOf(l.countries[0]));
    if (l.countries.includes("826")) words.push("uk united kingdom britain great britain");
    if (l.countries.includes("840") && r.region === null) words.push("us usa united states america");
    out.push({ id: `card:${r.slug}`, label, hint: s.score === null ? `${s.n.toLocaleString("en-US")} ${s.sector} · too few for a median` : `Organisational Health ${s.score} · ${s.when}`, hay: fold(words.join(" ")), target: { kind: "card", layerId: r.layerId, region: r.region, slug: r.slug } });
  }
  return out;
}

/** The one card a phrase names, if it names a place and/or a sector Explore reads ("banks in Texas" → Texas's banks). */
export function bestMatch(text: string, c: CardCtx, idx: SearchEntry[]): SearchEntry | null {
  const sec = sectorIn(text);
  const placeHit = findPlaceIn(sec ? sec.rest : text);
  const place: Place | null = placeHit?.place ?? null;
  const ops = OPS_WORDS.some((w) => ` ${fold(text)} `.includes(` ${w} `));
  const card = (layerId: string, region: string | null) => idx.find((e) => e.target.kind === "card" && e.target.layerId === layerId && e.target.region === region) ?? null;
  const layerFor = (sector: string, pred: (countries: string[], kind: string) => boolean) => c.realDefs.find((d) => d.sector === sector && pred(c.realOrg[d.id].countries, c.realOrg[d.id].regionKind));
  if (ops && place && (place.kind === "country" && (place.iso === "840" || place.iso === "826"))) return { id: `ops:${place.iso}`, label: `${place.iso === "840" ? "United States" : "United Kingdom"}: Operational Health`, hint: "From complaints data · medians only", hay: "", target: { kind: "ops", iso: place.iso } };
  if (ops && place?.kind === "state") return { id: `ops-us:${place.code}`, label: `${STATE_NAME[place.code]}: banks, Operational Health`, hint: "Operating signals from FDIC filings · medians only", hay: "", target: { kind: "ops-us", state: place.code } };
  if (place?.kind === "state") {
    if (sec) { const d = layerFor(sec.sector, (cs, k) => k === "state" && cs.includes("840")); if (d) return card(d.id, place.code); }
    return card(ALL, `US-${place.code}`);
  }
  if (place?.kind === "country") {
    if (sec) {
      const d = layerFor(sec.sector, (cs) => cs.includes(place.iso));
      if (d) { const l = c.realOrg[d.id]; return l.countries.length === 1 ? card(d.id, null) : card(d.id, l.regions[place.iso] && !l.regions[place.iso].hidden ? place.iso : l.areas?.[place.iso] ?? place.iso) ?? card(d.id, null); }
      return null;
    }
    return card(ALL, place.iso);
  }
  if (place?.kind === "region") {
    if (sec) { const d = layerFor(sec.sector, (cs) => cs.length > 1 && cs.some((x) => place.isos.includes(x))); if (d) return card(d.id, null); }
    return null;
  }
  if (sec && !wordsOf(sec.rest).length) return idx.find((e) => e.id === `sector:${sec.sector}`) ?? null;
  return null;
}

/** Suggestions as someone types: the card the phrase names first, then every entry holding all its words, places whose
 *  name starts with what was typed before the rest. At most `limit`. */
export function searchFor(text: string, c: CardCtx, idx: SearchEntry[], limit = 8): SearchEntry[] {
  const ws = wordsOf(text); if (!ws.length) return [];
  const best = bestMatch(text, c, idx);
  const q = ws.join(" ");
  const hits = idx.filter((e) => ws.every((w) => e.hay.includes(w)) && e.id !== best?.id)
    .map((e) => ({ e, rank: fold(e.label).startsWith(q) ? 0 : ` ${e.hay}`.includes(` ${ws[0]}`) ? 1 : 2 }))
    .sort((a, b) => a.rank - b.rank || (a.e.target.kind === "sector" ? -1 : 0) - (b.e.target.kind === "sector" ? -1 : 0) || a.e.label.length - b.e.label.length);
  return [...(best ? [best] : []), ...hits.map((h) => h.e)].slice(0, limit);
}
/** Shown before anything is typed. */
export const SEARCH_EXAMPLES = ["Banks in Texas", "Hospitals", "UK government", "Credit unions Florida", "Germany"];
