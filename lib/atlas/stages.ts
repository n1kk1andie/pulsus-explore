// The ONE place the five stages get their keys and names.
//
// Keys: Growth, Steady, Drift, Distress, Renewal. From method D2-2026-12e the fifth stage's key is "Renewal"; it was
// "Turnaround". The rename is additive: every reader of a stage key goes through normStage (or normStageCounts /
// normStageData), which accepts both, so stored history (the stage log's earlier entries, the layer files synced from
// Pulsus Ops, visitors' saved browser data) is mapped on read and never rewritten. Where Explore serves a stage key
// to others (cards.json), the old key stays alongside the new one for a transition period (stageLegacy).
//
// Words: "Stage" always means these five. "Organisational Health" is the 0–100 score, never the stages; "Health" is used
// only for a score or its band against the stage lines (Healthy / Watch / Critical). Every list, legend, card and chart
// shows the stages in the cycle order below. Pure.

/** The stage keys, in the cycle order Explore lists them: Growth → Stability → Drift → Strain (Decay) → Renewal. */
export const STAGE_KEYS = ["Growth", "Steady", "Drift", "Distress", "Renewal"] as const;
export type StageKey = (typeof STAGE_KEYS)[number];

/** Old keys still found in stored data, and the key each now is. */
export const STAGE_ALIASES: Readonly<Record<string, StageKey>> = { Turnaround: "Renewal" };
/** A stage key as Explore reads it: an old key mapped to its new one ("Turnaround" → "Renewal"); any other value unchanged. */
export const normStage = <K extends string | null | undefined>(key: K): K => (key == null ? key : ((STAGE_ALIASES[key as string] ?? key) as K));
/** The key a stage had before D2-2026-12e ("Renewal" → "Turnaround"), for consumers still reading the old field. */
export const legacyStage = (key: string | null): string | null => (key === "Renewal" ? "Turnaround" : key);
/** Counts or shares keyed by stage, with old keys mapped to new ones (summed if a row somehow has both). */
export function normStageCounts<M extends Record<string, number> | null | undefined>(m: M): M {
  if (!m || typeof m !== "object") return m;
  if (!Object.keys(m).some((k) => k in STAGE_ALIASES)) return m;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(m as Record<string, number>)) { const n = normStage(k); out[n] = n in out ? out[n] + v : v; }
  return out as M;
}
/** Any data (a layer, operational.json, a stage-log entry, a saved visit) with every old stage key mapped: object keys
 *  (stage counts and outlooks) and the values of `state` / `stage` / `stageId` fields. A new object where anything
 *  changed; the input is never modified. */
export function normStageData<T>(x: T): T {
  if (Array.isArray(x)) { let changed = false; const a = x.map((v) => { const n = normStageData(v); if (n !== v) changed = true; return n; }); return (changed ? a : x) as T; }
  if (!x || typeof x !== "object") return x;
  let changed = false;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    let nk = k, nv: unknown = v;
    if (k in STAGE_ALIASES) { nk = STAGE_ALIASES[k]; changed = true; }
    if (typeof v === "string" && (k === "state" || k === "stage" || k === "stageId") && v in STAGE_ALIASES) { nv = STAGE_ALIASES[v]; changed = true; }
    else if (v && typeof v === "object") { nv = normStageData(v); if (nv !== v) changed = true; }
    out[nk] = nk in out && typeof out[nk] === "number" && typeof nv === "number" ? (out[nk] as number) + nv : nv;
  }
  return (changed ? out : x) as T;
}

/** Each stage key's name as Explore shows it. */
export const STAGE_LABEL: Record<StageKey, string> & Record<string, string> = {
  Growth: "Growth",
  Steady: "Stability",
  Drift: "Drift",
  Distress: "Strain (Decay)",
  Renewal: "Renewal",
};
/** A stage's name from its key, old or new (or a name already given). */
export const stageLabel = (key: string): string => { const k = normStage(key); return STAGE_LABEL[k] ?? k; };

/** The five, in cycle order, as names. */
export const STAGE_NAMES: readonly string[] = STAGE_KEYS.map((k) => STAGE_LABEL[k]);
/** The five in a sentence: "Growth, Stability, Drift, Strain (Decay) and Renewal". */
export const STAGE_LIST = `${STAGE_NAMES.slice(0, -1).join(", ")} and ${STAGE_NAMES[STAGE_NAMES.length - 1]}`;
/** The five as a cycle: "Growth → Stability → Drift → Strain (Decay) → Renewal ↺". */
export const STAGE_CYCLE = `${STAGE_NAMES.join(" → ")} ↺`;

/** What each stage means, in plain words. */
export const STAGE_SAY: Record<StageKey, string> = {
  Growth: "getting stronger",
  Steady: "holding its level",
  Drift: "slipping",
  Distress: "under strain",
  Renewal: "recovering after a weak spell",
};

/** "The stage most of a group's organisations are in": ties go by this fixed order, kept from before the cycle order
 *  (Growth, Steady, then the fifth stage, Drift, Distress) so no card's stage changes. Not the order stages are listed in. */
export const STAGE_TIE_ORDER: readonly StageKey[] = ["Growth", "Steady", "Renewal", "Drift", "Distress"];
/** The stage most of a group's organisations are in, from its counts (old or new keys); null when none. */
export function topStage(states: Record<string, number> | null | undefined): StageKey | null {
  const st = normStageCounts(states) as Record<string, number> | null | undefined;
  if (!st) return null;
  let best: StageKey | null = null, n = 0;
  for (const id of STAGE_TIE_ORDER) if ((st[id] ?? 0) > n) { best = id; n = st[id]; }
  return best;
}

/** A health score's band against the stage lines, as Explore names it (the engine's zones: healthy, middle, weak). Not
 *  the countries' grouping (Strong / Watch / At risk), which is separate and unchanged. */
export const HEALTH_BAND: Record<"healthy" | "middle" | "weak", string> = { healthy: "Healthy", middle: "Watch", weak: "Critical" };
