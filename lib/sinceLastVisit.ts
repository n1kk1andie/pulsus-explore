// "What changed since your last visit", kept on this device only (localStorage "pz-seen"); no server.
// Stored: the latest period seen, and for each card viewed or followed, its score, stage and period then.
// On a return after a new quarter: a banner ("Updated with Q4 2026 since your last visit") and a
// "changed" badge on each card whose stage changed or whose score moved CHANGE_STEP or more, with the
// old and new values. "Mark as seen" takes today's figures as the new starting point. Pure apart from
// the storage passed in, so it is tested directly.

export const SEEN_KEY = "pz-seen";
export const CHANGE_STEP = 3;
export const MAX_CARDS = 60;

export interface CardFigure { score: number | null; stage: string | null; period: string }
export interface Seen { period: string | null; cards: Record<string, CardFigure> }
export interface Change { from: CardFigure; to: CardFigure; stageChanged: boolean; scoreMoved: boolean }

type Store = Pick<Storage, "getItem" | "setItem"> | null;
const empty = (): Seen => ({ period: null, cards: {} });
const isFig = (v: unknown): v is CardFigure => !!v && typeof v === "object" && typeof (v as CardFigure).period === "string";

export function readSeen(s: Store): Seen {
  try {
    const v = JSON.parse(s?.getItem(SEEN_KEY) || "null") as Partial<Seen> | null;
    if (!v || typeof v !== "object") return empty();
    const cards: Record<string, CardFigure> = {};
    for (const [k, f] of Object.entries(v.cards ?? {})) if (isFig(f)) cards[k] = { score: typeof f.score === "number" ? f.score : null, stage: typeof f.stage === "string" ? f.stage : null, period: f.period };
    return { period: typeof v.period === "string" ? v.period : null, cards };
  } catch { return empty(); }
}
export function writeSeen(s: Store, v: Seen): void {
  const keys = Object.keys(v.cards);
  const cards = keys.length > MAX_CARDS ? Object.fromEntries(keys.slice(-MAX_CARDS).map((k) => [k, v.cards[k]])) : v.cards;
  try { s?.setItem(SEEN_KEY, JSON.stringify({ period: v.period, cards })); } catch { /* this visit only */ }
}

/** The stage most of a group's organisations are in, from the counts a card shows. Ties go by this fixed order of engine
 *  keys, the same as lib/atlas/cards.ts topStage, so no stage changes; it is not the order stages are listed in. */
const ORDER = ["Growth", "Steady", "Turnaround", "Drift", "Distress"];
export function stageOf(states: Record<string, number> | undefined): string | null {
  if (!states) return null;
  let best: string | null = null, n = 0;
  for (const id of ORDER) if ((states[id] ?? 0) > n) { best = id; n = states[id]; }
  return best;
}

/** The first visit sets the period; later visits keep the old one until "Mark as seen", so the banner can show. */
export function startVisit(seen: Seen, latest: string): { seen: Seen; newPeriod: string | null } {
  if (!seen.period) return { seen: { ...seen, period: latest }, newPeriod: null };
  return { seen, newPeriod: latest > seen.period ? latest : null };
}

/** A card was viewed or followed: remember its figures, unless an older reading is waiting to be compared. */
export function noteCard(seen: Seen, key: string, now: CardFigure): Seen {
  const was = seen.cards[key];
  if (was && was.period < now.period) return seen;   // keep the old one: the badge shows the change
  if (was && was.period === now.period && was.score === now.score && was.stage === now.stage) return seen;
  const { [key]: _drop, ...rest } = seen.cards;
  return { ...seen, cards: { ...rest, [key]: now } };
}

/** What changed for a card since it was last seen, or null. */
export function changeOf(was: CardFigure | undefined, now: CardFigure): Change | null {
  if (!was || was.period >= now.period) return null;
  const stageChanged = !!was.stage && !!now.stage && was.stage !== now.stage;
  const scoreMoved = was.score !== null && now.score !== null && Math.abs(now.score - was.score) >= CHANGE_STEP;
  return stageChanged || scoreMoved ? { from: was, to: now, stageChanged, scoreMoved } : null;
}

/** "Mark as seen": today's period, and today's figures for every card remembered. */
export function markSeen(seen: Seen, latest: string, current: (key: string) => CardFigure | null): Seen {
  const cards: Record<string, CardFigure> = {};
  for (const k of Object.keys(seen.cards)) cards[k] = current(k) ?? seen.cards[k];
  return { period: latest, cards };
}

/** "Q4 2026" for "2026-12"; a year stays a year. */
export const periodWords = (p: string) => (/^\d{4}-\d{2}/.test(p) ? `Q${Math.ceil(Number(p.slice(5, 7)) / 3)} ${p.slice(0, 4)}` : p);
