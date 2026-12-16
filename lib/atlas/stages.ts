// The ONE place the five stages get their names. The engine's keys (Growth, Steady, Drift, Distress, Turnaround) stay as
// they are in the data files, the stage log, cards.json's `stageId` and every API; everything a person sees is named here.
//
// Words: "Stage" always means these five. "Health" means a score (and, where a score is placed against lines, its band:
// Healthy / Watch / Critical), never the stages. Every list, legend, card and chart shows the stages in the cycle order
// below. This is wording only: how a stage is read (scores, floors, buffers, the method version) is unchanged. Pure.

/** The engine's stage keys, in the cycle order Explore lists them: Growth → Stability → Drift → Strain (Decay) → Renewal. */
export const STAGE_KEYS = ["Growth", "Steady", "Drift", "Distress", "Turnaround"] as const;
export type StageKey = (typeof STAGE_KEYS)[number];

/** Each engine key's name as Explore shows it. */
export const STAGE_LABEL: Record<StageKey, string> & Record<string, string> = {
  Growth: "Growth",
  Steady: "Stability",
  Drift: "Drift",
  Distress: "Strain (Decay)",
  Turnaround: "Renewal",
};
/** A stage's name from its engine key (or a name already given). */
export const stageLabel = (key: string): string => STAGE_LABEL[key] ?? key;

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
  Turnaround: "recovering after a weak spell",
};

/** The score's name wherever it is shown. ("Financial Health" and "Operational Health" are its two sides.) */
export const HEALTH = "Health";
/** A health score's band against the stage lines, as Explore names it (the engine's zones: healthy, middle, weak). Not
 *  the countries' grouping (Strong / Watch / At risk), which is separate and unchanged. */
export const HEALTH_BAND: Record<"healthy" | "middle" | "weak", string> = { healthy: "Healthy", middle: "Watch", weak: "Critical" };

