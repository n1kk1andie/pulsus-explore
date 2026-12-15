// The cards as the share pages, images, embeds and sitemap read them: on the server, from the same served layers and US
// banks' Organisational Health as the map (lib/atlas/serve.ts), through the same reading (lib/atlas/cards.ts).
import { ALL_LAYERS, opsData } from "./serve";
import world from "./world.json";
import { allCards, cardCtx, cardSummary, coreCards, type CardRef, type CardSummary } from "./cards";

const NAMES = new Map((world as { countries: { id: string; name: string }[] }).countries.map((c) => [c.id, c.name]));
/** A country's name from its ISO number, as the map shows it. */
export const nameOf = (iso: string) => (iso === "840" ? "United States" : NAMES.get(iso) || iso);
export const CTX = cardCtx(ALL_LAYERS, opsData().org);
export const CARDS: CardRef[] = allCards(CTX, nameOf);
const BY_SLUG = new Map(CARDS.map((r) => [r.slug, r]));
/** The card an address names, read for sharing; null when there is none. */
export function cardBySlug(slug: string): CardSummary | null { const r = BY_SLUG.get(slug); return r ? cardSummary(CTX, r, nameOf) : null; }
/** The cards built ahead and listed in the sitemap: each sector's national card and each US state's. */
export const CORE_CARDS = coreCards(CTX, nameOf);
