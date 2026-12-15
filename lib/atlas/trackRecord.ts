// The track record in words: every figure from ORG_FLOOR_TEST (lib/atlas/orgHealth.ts), formatted the one
// way, for the History page (/history) and the method page (components/readmore/Methodology.tsx), so the two always match.
// Pure.
import { ORG_FLOOR_TEST, ORG_TRACK_SECTORS, type OrgTrackSector } from "./orgHealth";

/** A share in whole percent: 0.565 → "57%". */
export const pct = (x: number) => `${Math.round(Number((x * 100).toFixed(6)))}%`;   // 0.565 × 100 is 56.4999…: rounded as written
/** A share to one decimal, dropping ".0": 0.062 → "6.2%", 0.16 → "16%". */
export const pct1 = (x: number) => `${(x * 100).toFixed(1).replace(/\.0$/, "")}%`;
const per = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** What the History page and the method page call each sector. */
export const TRACK_NAME: Record<OrgTrackSector, { tab: string; name: string; plural: string; noun: string }> = {
  "us-banks": { tab: "Banks", name: "US banks", plural: "banks", noun: "bank" },
  "us-credit-unions": { tab: "Credit unions", name: "US credit unions", plural: "credit unions", noun: "credit union" },
  "us-hospitals": { tab: "Hospitals", name: "US hospitals", plural: "hospitals", noun: "hospital" },
};

/** The design, in the same words wherever it is said. */
/** Why the floor test's counts can be a little lower than the score test's (70 vs 69 credit unions, 137 vs 135 hospitals). */
export const TRACK_COUNT_NOTE = "The stage test counts only failures with a score in the quarters (hospitals: years) before failure.";
export const TRACK_DESIGN = "Settings fixed on earlier failures, scored on later ones they hadn't seen.";

/** What was tested, the period and the design, in one line each. */
export function testOf(id: OrgTrackSector) {
  const t = ORG_FLOOR_TEST[id], N = TRACK_NAME[id];
  const inS = t.inSample as { failures?: number; from: number; to: number };
  const earlier = `${inS.failures ? `${inS.failures} ` : ""}${t.what} ${inS.from}–${inS.to}`;
  return {
    what: `${N.name}: ${t.regulator} ${t.what}`,
    earlier,
    later: `${t.failures} unseen ${t.what} ${t.from}–${t.to}`,
    line: `${N.name}, ${t.regulator} ${t.what}: settings fixed on ${earlier}, then scored on ${t.failures} ${t.what} from ${t.from} to ${t.to} they hadn't seen.`,
  };
}

export interface TrackRow { label: string; before: string; after: string }
/** The figures on the published stage path (the 3-point buffer, then the floor), before → with the floor. */
export function trackRows(id: OrgTrackSector): TrackRow[] {
  const t = ORG_FLOOR_TEST[id] as (typeof ORG_FLOOR_TEST)[OrgTrackSector] & { warning?: readonly [number, number]; warningFlagged?: readonly [number, number]; yearAhead?: readonly [number, number] };
  const N = TRACK_NAME[id], hosp = id === "us-hospitals";
  const rows: TrackRow[] = [
    { label: hosp ? `Closures flagged one ${t.unit} before` : `Failures caught: shown as Drift or worse one ${t.unit} before`, before: pct(t.flagged[0]), after: pct(t.flagged[1]) },
    { label: `Healthy ${N.plural} flagged the same way`, before: pct1(t.survivors[0]), after: pct1(t.survivors[1]) },
  ];
  if (t.warning) rows.push({ label: `Median warning from the stage alone`, before: per(t.warning[0], t.unit), after: per(t.warning[1], t.unit) });
  if (t.warningFlagged) rows.push({ label: `Median warning, counting only those flagged`, before: per(t.warningFlagged[0], t.unit), after: per(t.warningFlagged[1], t.unit) });
  if (t.yearAhead) rows.push({ label: `Flagged at least a year ahead`, before: pct1(t.yearAhead[0]), after: pct1(t.yearAhead[1]) });
  return rows;
}

/** Said plainly: failures the stage never flagged (where QA counted them). */
export function noWarningOf(id: OrgTrackSector): string | null {
  const t = ORG_FLOOR_TEST[id] as { noWarning?: number; failures: number; what: string };
  return t.noWarning === undefined ? null : `Some failures give no warning: ${t.noWarning} of the ${t.failures} ${TRACK_NAME[id].noun} ${t.what} gave no warning beforehand, as you'd expect with sudden failures such as fraud.`;
}

/** The method page's paragraph on the floor's test: every sector's figures in one sentence each. */
export function floorSentence(id: OrgTrackSector): string {
  const t = ORG_FLOOR_TEST[id] as (typeof ORG_FLOOR_TEST)[OrgTrackSector] & { auc1?: readonly [number, number]; auc4?: readonly [number, number] };
  const N = TRACK_NAME[id], r = trackRows(id);
  const extra = r.slice(2).map((x) => `${x.label.toLowerCase()}, ${x.before} → ${x.after}`).join("; ");
  return `${N.name} (${t.failures} ${t.what}, ${t.from}–${t.to}): ${r[0].before} → ${r[0].after}, with ${r[1].before} → ${r[1].after} of similar surviving ${N.plural} also shown so`
    + (t.auc1 && t.auc4 ? `; stage AUC one and four ${t.unit}s before, ${t.auc1[0]}/${t.auc4[0]} → ${t.auc1[1]}/${t.auc4[1]}` : " (hospital stages are not shown)")
    + (extra ? `; ${extra}` : "");
}

export { ORG_TRACK_SECTORS };
