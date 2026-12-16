// What each place and sector card shows, by its follow key ("us-banks:tx"): the card's title, the period, the
// Organisational Health median (the figure on the map and the card), the stage most of its organisations are
// in (Explore's display name), and how many organisations it describes. Medians and counts only, all public.
//
// The published file /data/cards.json (built at build time), which Pulsus Platform reads to check follow keys and
// to write the alert emails, and the app's follows and "since your last visit". It is read from the ONE card source,
// lib/atlas/cards.ts (cardSummary), which also gives the share pages (/p/<slug>), the embeds, "Why it moved" and
// search their figures, so an email says exactly what the card, the shared link and the embed say. Pure.
import type { AtlasLayer } from "./atlas/layers";
import { isCountryTotals } from "./atlas/layers";
import type { OrgPublic } from "./atlas/operational";
import { allCards, cardCtx, cardSummary, STAGE_LABEL } from "./atlas/cards";
import { legacyStage, stageLabel } from "./atlas/stages";

export const CARDS_VERSION = 1;
/** Explore's names for the engine's stage keys. */
export const STAGE_NAME: Record<string, string> = STAGE_LABEL;

export interface Card {
  /** The card's title, as the card shows it: "Texas, US: banks". */
  label: string;
  /** The layer's latest period ("2026-09"), and as the card writes it ("Q3 2026", "FY2025"). */
  period: string;
  periodLabel: string;
  /** The Organisational Health median the card shows, 0 to 100. */
  score: number;
  /** The stage most of its organisations are in, as its key and Explore's name; null when none is known.
   *  `stageKey`: the key from method D2-2026-12e ("Growth", "Steady", "Drift", "Distress", "Renewal").
   *  `stageId`: the key as it was before ("Turnaround" where stageKey is "Renewal"; the others the same), kept unchanged
   *  for a transition period so readers of the old field keep working. New readers use stageKey. */
  stageId: string | null;
  stageKey: string | null;
  stage: string | null;
  /** How many organisations the median describes. */
  n: number;
}
export interface CardsFile { version: number; built: string; periods: Record<string, string>; cards: Record<string, Card> }

/** Every card that can be followed: each source's own cards (not All sectors or a sector across sources), medians of
 *  institutions (never a country-totals reading), shown (not hidden), with a score. Keyed by follow key; each key has
 *  one slug (lib/atlas/cards.ts, slugOf), so a follow and a shared link name the same card. */
export function cardsOf(raw: AtlasLayer[], org: OrgPublic | undefined, countryName: (iso: string) => string, built = ""): CardsFile {
  const c = cardCtx(raw, org);
  const own = new Set(c.realDefs.filter((d) => !isCountryTotals(c.realOrg[d.id])).map((d) => d.id));
  const periods: Record<string, string> = {};
  for (const d of c.realDefs) if (own.has(d.id)) periods[d.id] = c.realOrg[d.id].asOf.slice(0, 7);
  const cards: Record<string, Card> = {};
  for (const r of allCards(c, countryName)) {
    if (!own.has(r.layerId)) continue;
    const s = cardSummary(c, r, countryName);
    if (!s || s.score === null) continue;
    cards[s.key] = { label: s.label, period: s.period, periodLabel: s.when, score: s.score, stageId: legacyStage(s.stageId), stageKey: s.stageId, stage: s.stageId ? stageLabel(s.stageId) : null, n: s.n };
  }
  return { version: CARDS_VERSION, built, periods, cards };
}
