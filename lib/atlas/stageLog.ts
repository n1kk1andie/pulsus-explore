// The stage log: a dated record of the stages Organisational Health shows, so anyone can check a call against what
// happened later. Group level only, as everything Explore publishes: for each sector, the US and each US state, how many
// organisations sit in each stage, with the method version that read them. Never anything about a named organisation.
// Hospitals: while their stages were not shown, the log kept how many sat in each score band instead; entries from the
// first build with hospital stages shown (ORG_HOSPITAL_STAGES_SHOWN) keep their stage counts, as for the other sectors.
// Earlier entries are never rewritten, so a hospital group has `bands` in entries before that and `states` after.
//
// One entry per build date, taken from the build's own group figures (scripts/operational/stage-log.mjs, called by
// build.mjs). The log is append-only: a new date is added at the end; an entry already in the log is never rewritten or
// removed (appendEntry refuses, and tests/stage-log.test.mjs checks the committed file against its earlier versions).
// It starts on its first date: no history before it is filled in. Pure.

import { ORG_HOSPITAL_STAGES_SHOWN } from "./orgHealth";

/** The engine's stage keys, in the order the log stores them (never changed: the log is append-only); shown as STAGE_LABEL (lib/atlas/stages.ts) names them, in its cycle order. */
export const LOG_STAGES = ["Growth", "Steady", "Turnaround", "Drift", "Distress"] as const;
export type LogStage = (typeof LOG_STAGES)[number];
/** Hospitals' score bands: fixed 20-point bands of the 0–100 score, the same every date. */
export const LOG_SCORE_BANDS = [["0-19", 0, 19], ["20-39", 20, 39], ["40-59", 40, 59], ["60-79", 60, 79], ["80-100", 80, 100]] as const;
export type LogBand = (typeof LOG_SCORE_BANDS)[number][0];
export type LogSectorId = "us-banks" | "us-credit-unions" | "us-hospitals";
export type LogKind = "stages" | "bands";
/** The sectors the log records, and which kind of count a new entry keeps for each: hospitals' score bands only with the
 *  hospital switch (ORG_HOSPITAL_STAGES_SHOWN) off. */
export const LOG_SECTORS: Record<LogSectorId, LogKind> = { "us-banks": "stages", "us-credit-unions": "stages", "us-hospitals": ORG_HOSPITAL_STAGES_SHOWN ? "stages" : "bands" };
/** Which kind of count an entry's sector has: stage counts, score bands (hospitals before their stages were shown), or
 *  neither where every group is hidden or too small. */
export function kindOf(s: LogSector): LogKind | null {
  const gs = [s.national, ...Object.values(s.regions)];
  return gs.some((g) => g.states) ? "stages" : gs.some((g) => g.bands) ? "bands" : null;
}

/** A group's counts: `n` organisations with a reading; `hidden` where there are too few to show (SHOW_MIN), as on the map;
 *  neither `states` nor `bands` where too few have a stage yet (the map shows no stages for it either). */
export interface LogGroup { n: number; hidden?: true; states?: Record<LogStage, number>; bands?: Record<LogBand, number> }
export interface LogSector { asOf: string; cadence: "quarterly" | "yearly"; national: LogGroup; regions: Record<string, LogGroup> }
export interface LogEntry { date: string; method: string; sectors: Record<LogSectorId, LogSector> }
export interface StageLog { about: string; entries: LogEntry[] }

/** How many readings fall in each score band. Readings are whole numbers 0–100. */
export function bandCounts(scores: number[]): Record<LogBand, number> {
  const out = Object.fromEntries(LOG_SCORE_BANDS.map(([k]) => [k, 0])) as Record<LogBand, number>;
  for (const s of scores) {
    if (!Number.isFinite(s)) continue;
    const b = LOG_SCORE_BANDS.find(([, lo, hi]) => s >= lo && s <= hi) ?? (s > 100 ? LOG_SCORE_BANDS[LOG_SCORE_BANDS.length - 1] : LOG_SCORE_BANDS[0]);
    out[b[0]]++;
  }
  return out;
}

type BuiltGroup = { n: number; hidden?: boolean; life?: { n: number; states: Record<string, number> }; bands?: Record<string, number> };
type BuiltSector = { asOf: string; cadence?: "quarterly" | "yearly"; national: BuiltGroup; regions: Record<string, BuiltGroup> };
/** A group's log counts from the build's group: the stage counts only (no outlook, median or anything else), or the score bands. */
function groupOf(g: BuiltGroup, kind: "stages" | "bands"): LogGroup {
  if (g.hidden) return { n: g.n, hidden: true };
  if (kind === "stages") {
    if (!g.life) return { n: g.n };   // shown, but too few with a stage yet: the count alone, as on the map
    return { n: g.life.n, states: Object.fromEntries(LOG_STAGES.map((k) => [k, g.life!.states[k] ?? 0])) as Record<LogStage, number> };
  }
  if (!g.bands) throw new Error("a shown hospital group without score bands");
  const bands = Object.fromEntries(LOG_SCORE_BANDS.map(([k]) => [k, g.bands![k] ?? 0])) as Record<LogBand, number>;
  return { n: Object.values(bands).reduce((a, b) => a + b, 0), bands };
}
/** Today's entry from the build's group figures: `org` is operational.json's `org` (US banks), with `sectors` (credit unions
 *  and hospitals); hospitals' groups carry their score bands. `date`: the build date; `method`: ORG_METHOD_VERSION. */
export function entryFrom(date: string, method: string, org: BuiltSector & { sectors: Record<string, BuiltSector> }): LogEntry {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`not a date: ${date}`);
  const src: Record<LogSectorId, BuiltSector> = { "us-banks": { ...org, cadence: "quarterly" }, "us-credit-unions": org.sectors["us-credit-unions"], "us-hospitals": org.sectors["us-hospitals"] };
  const sectors = {} as Record<LogSectorId, LogSector>;
  for (const id of Object.keys(LOG_SECTORS) as LogSectorId[]) {
    const s = src[id], kind = LOG_SECTORS[id];
    if (!s) throw new Error(`${id}: missing from the build`);
    sectors[id] = { asOf: s.asOf, cadence: s.cadence ?? "quarterly", national: groupOf(s.national, kind),
      regions: Object.fromEntries(Object.keys(s.regions).sort().map((k) => [k, groupOf(s.regions[k], kind)])) };
  }
  return { date, method, sectors };
}

/** The log with `entry` added at the end. Never rewrites: an entry for the same date already there is kept as it was (the
 *  log is returned unchanged); a date before the last entry's is refused. */
export function appendEntry(log: StageLog, entry: LogEntry): { log: StageLog; added: boolean } {
  const last = log.entries[log.entries.length - 1];
  if (last && entry.date === last.date) return { log, added: false };
  if (last && entry.date < last.date) throw new Error(`the stage log is append-only: ${entry.date} is before its last entry, ${last.date}`);
  return { log: { ...log, entries: [...log.entries, entry] }, added: true };
}
/** Whether `after` keeps every entry of `before`, unchanged and in order, at its start. */
export function isAppendOnly(before: StageLog, after: StageLog): boolean {
  if (after.entries.length < before.entries.length) return false;
  return before.entries.every((e, i) => JSON.stringify(e) === JSON.stringify(after.entries[i]));
}

/** A count as a share of the group, in whole percent. */
export const shareOf = (k: number, n: number) => (n > 0 ? Math.round((100 * k) / n) : 0);

export const LOG_ABOUT = "Pulsus Explore's stage log: for each date, the number of organisations in each stage (US hospitals, until their stages were shown: in each score band) for the US and each US state, with the method version. Group counts only; no organisation is named. Append-only: past entries are never changed. It starts on its first date.";
