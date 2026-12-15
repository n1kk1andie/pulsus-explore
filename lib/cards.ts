// What each place and sector card shows, by its follow key ("us-banks:tx"): the card's title, the period, the
// Organisational Health median (the figure on the map and the card), the stage most of its organisations are
// in (Explore's display name), and how many organisations it describes. Medians and counts only, all public.
//
// One source for the app (components/MapApp.tsx: which cards can be followed, their labels and the "since
// your last visit" figures) and for the published file /data/cards.json (built at build time), which Pulsus
// Platform reads to check follow keys and to write the alert emails, so an email says exactly what the card
// says. Pure.
import type { AtlasGroup, AtlasLayer } from "./atlas/layers";
import { isCountryTotals } from "./atlas/layers";
import type { OrgPublic } from "./atlas/operational";
import { withOrgHealth } from "./atlas/orgLayer";
import { valueAt } from "./atlas/allSectors";
import { LAYERS } from "./atlas/catalog";
import { STATE_NAME } from "./atlas/place-names";
import { stageOf } from "./sinceLastVisit";
import { targetKey } from "./follow";

export const CARDS_VERSION = 1;
/** Explore's names for the engine's stage keys. */
export const STAGE_NAME: Record<string, string> = { Growth: "Growth", Steady: "Stability", Turnaround: "Renewal (Turnaround)", Drift: "Drift", Distress: "Decay" };
const NOUN: Record<string, string> = { banks: "banks", "credit-unions": "credit unions", insurance: "insurers", government: "agencies", hospitals: "hospitals", universities: "universities" };

export interface Card {
  /** The card's title, as the card shows it: "Texas, US: banks". */
  label: string;
  /** The layer's latest period ("2026-09"), and as the card writes it ("Q3 2026", "FY2025"). */
  period: string;
  periodLabel: string;
  /** The Organisational Health median the card shows, 0 to 100. */
  score: number;
  /** The stage most of its organisations are in: the engine's key and Explore's name; null when none is known. */
  stageId: string | null;
  stage: string | null;
  /** How many organisations the median describes. */
  n: number;
}
export interface CardsFile { version: number; built: string; periods: Record<string, string>; cards: Record<string, Card> }

const quarter = (p: string) => `Q${Math.ceil(Number(p.slice(5, 7)) / 3)} ${p.slice(0, 4)}`;
const when = (l: Pick<AtlasLayer, "cadence">, p: string) => (l.cadence === "yearly" ? `FY${p.slice(0, 4)}` : quarter(p));
const stateName = (code: string) => { const n = STATE_NAME[code] || code; return n.startsWith("US ") ? n : `${n}, US`; };

/** Every card that can be followed: medians of institutions (never a country-totals reading), shown (not hidden), with a score. */
export function cardsOf(raw: AtlasLayer[], org: OrgPublic | undefined, countryName: (iso: string) => string, built = ""): CardsFile {
  const cards: Record<string, Card> = {};
  const periods: Record<string, string> = {};
  for (const def of LAYERS) {
    const r = raw.find((x) => x.layer === def.id);
    if (!r || isCountryTotals(r)) continue;
    const l = withOrgHealth(r, org);
    const period = l.asOf.slice(0, 7);
    periods[def.id] = period;
    const noun = NOUN[def.sector] ?? "organisations";
    const add = (region: string | null, g: AtlasGroup | undefined, label: string) => {
      const score = valueAt(g, "ohi", null);
      if (!g || g.hidden || score === undefined || score === null) return;
      const stageId = stageOf((g as AtlasGroup & { states?: Record<string, number> }).states);
      cards[targetKey(def.id, region)] = { label, period, periodLabel: when(l, period), score, stageId, stage: stageId ? STAGE_NAME[stageId] ?? stageId : null, n: g.n };
    };
    add(null, l.national, l.regionKind === "state" ? `${countryName(l.countries[0])}: ${noun}` : def.title);
    for (const [k, g] of Object.entries(l.regions)) {
      const single = l.regionKind === "country" && l.countries.length === 1 && l.countries[0] === k;
      const place = l.regionKind === "state" ? stateName(k) : g.area || countryName(k);
      add(k, single ? l.national : g, `${place}: ${noun}`);
    }
  }
  return { version: CARDS_VERSION, built, periods, cards };
}
