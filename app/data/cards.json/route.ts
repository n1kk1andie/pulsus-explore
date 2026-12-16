// /data/cards.json — what each place and sector card shows, by its follow key (lib/cards.ts): the title, the
// period, the Organisational Health median, the stage and the count. Medians and counts only, all already
// public. Built at build time. Pulsus Platform reads it (EXPLORE_CARDS_URL) to check follow keys and to
// write the alert emails, so an email says exactly what the card says.
//
// Each card's stage, three fields (lib/cards.ts, Card):
//   stage     Explore's name for it, as the card shows it: "Growth", "Stability", "Drift", "Strain (Decay)", "Renewal".
//   stageKey  its key from method D2-2026-12e: "Growth", "Steady", "Drift", "Distress" or "Renewal". Read this one.
//   stageId   its key as before D2-2026-12e, unchanged: the same as stageKey, except "Turnaround" where stageKey is
//             "Renewal". Kept for a transition period for readers of the old field; it will be removed later.
import world from "../../../lib/atlas/world.json";
import { exploreData, opsData } from "../../../lib/atlas/serve";
import { cardsOf } from "../../../lib/cards";

export const dynamic = "force-static";

export function GET() {
  const names = new Map((world as { countries: { id: string; name: string }[] }).countries.map((c) => [c.id, c.name]));
  const body = cardsOf(exploreData().layers, opsData().org, (iso) => names.get(iso) || iso, new Date().toISOString());
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" } });
}
