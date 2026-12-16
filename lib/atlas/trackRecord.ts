// The track record in words: every figure from ORG_FLOOR_TEST (lib/atlas/orgHealth.ts), formatted the one
// way, for the History page (/history) and the method page (components/readmore/Methodology.tsx), so the two always match.
// Pure.
import { HEALTH_BAND, stageLabel } from "./stages";
import { ORG_AVERAGE, ORG_FLOOR_TEST, ORG_FLOOR_TEST_LINES, ORG_SECTORS, ORG_STAGE_FLOOR, ORG_STEADY_TEST, ORG_TRACK_SECTORS, type OrgSteadySector, type OrgTrackSector } from "./orgHealth";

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
  const t = ORG_FLOOR_TEST[id] as (typeof ORG_FLOOR_TEST)[OrgTrackSector] & { warning?: readonly [number, number]; warningFlagged?: readonly [number, number]; flaggedN?: readonly [number, number]; yearAhead?: readonly [number, number]; twoYearsAhead?: readonly [number, number] };
  const N = TRACK_NAME[id], hosp = id === "us-hospitals";
  const rows: TrackRow[] = [
    { label: hosp ? `Closures flagged one ${t.unit} before` : `Failures caught: shown as Drift or worse one ${t.unit} before`, before: pct(t.flagged[0]), after: pct(t.flagged[1]) },
    { label: `Healthy ${N.plural} flagged the same way`, before: pct1(t.survivors[0]), after: pct1(t.survivors[1]) },
  ];
  if (t.warning) rows.push({ label: `Median warning from the stage alone`, before: per(t.warning[0], t.unit), after: per(t.warning[1], t.unit) });
  if (t.warningFlagged) rows.push({ label: `Median warning, counting only those flagged`, before: per(t.warningFlagged[0], t.unit) + (t.flaggedN ? ` (${t.flaggedN[0]})` : ""), after: per(t.warningFlagged[1], t.unit) + (t.flaggedN ? ` (${t.flaggedN[1]})` : "") });
  if (t.yearAhead) rows.push({ label: `Flagged at least a year ahead`, before: pct1(t.yearAhead[0]), after: pct1(t.yearAhead[1]) });
  if (t.twoYearsAhead) rows.push({ label: `Flagged at least two years ahead`, before: pct1(t.twoYearsAhead[0]), after: pct1(t.twoYearsAhead[1]) });
  return rows;
}

/** Said plainly: failures the stage never flagged (where the analysis counted them). */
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

// ── The steadier stages (method D2-2026-12d): credit unions and hospitals ─────────────────────────────────────────────
/** The sectors the steadier stages' test covers, in the order they are listed. */
export const STEADY_SECTORS: readonly OrgSteadySector[] = ["us-credit-unions", "us-hospitals"];
/** Its date, name and method version, as the History page and the method page give them. */
export const STEADY_TITLE = "steadier stages";
export const STEADY_DATE = ORG_STEADY_TEST.date;
export const STEADY_METHOD = ORG_STEADY_TEST.method;
/** The floor's lines as the floor's back-test read them (30/25 in every sector, method 12c). */
export const FLOOR_TEST_LINES = ORG_FLOOR_TEST_LINES;
/** What changed for each sector, in plain words, from the shared constants (lib/atlas/orgHealth.ts). */
export function steadyChanges(id: OrgSteadySector): string[] {
  const S = ORG_SECTORS[id], F = ORG_STAGE_FLOOR[id], A = ORG_AVERAGE[id];
  if (id === "us-credit-unions") return [
    `Each ratio (return on assets, delinquent loans, the net worth ratio) is averaged over the last ${A.periods} quarters before it is scored, so one odd quarter moves the score less. Growth is already a change over the year.`,
    "Return on assets (net income, annualised, to average total assets) is read in place of efficiency.",
    `The stage is read from a ${S.roll}-quarter average of the score, not a four-quarter one.`,
    `Stage lines: ${HEALTH_BAND.healthy} from ${S.cuts.healthy}, ${HEALTH_BAND.weak} below ${S.cuts.weak}, the middle and the lowest 15% of similar surviving credit unions' scores in 2009–2014.`,
    `The floor keeps its place among surviving credit unions' scores: below ${F.drift} at least Drift, below ${F.decay} ${stageLabel("Distress")}. Once floored, a credit union stays floored until its score is ${F.exit} points clear of the line.`,
  ];
  return [
    `Each input is averaged over the last ${A.periods} fiscal years a hospital filed for (the year itself and up to two before it), so one unusual cost report moves the score less.`,
    `Growth is the annual rate over ${S.growthYears} years, not one.`,
    `A change of stage stands only if the score moves more than ${S.buffer} points past the line (${ORG_SECTORS["us-credit-unions"].buffer} for banks and credit unions).`,
    `Stage lines: ${HEALTH_BAND.healthy} from ${S.cuts.healthy}, ${HEALTH_BAND.weak} below ${S.cuts.weak}. The floor stays ${F.drift}/${F.decay}. Cost reports are read as filed.`,
  ];
}
/** The steadier stages' figures for a sector, one value each (no "before": the earlier figures are the floor test's). */
export function steadyRows(id: OrgSteadySector): TrackRow[] {
  const t = ORG_STEADY_TEST[id] as (typeof ORG_STEADY_TEST)[OrgSteadySector] & { bigSwings?: number; keptLive?: number; warning?: number; warningFlagged?: number; flaggedN?: number; twoYearsAhead?: number };
  const F = ORG_FLOOR_TEST[id], N = TRACK_NAME[id], hosp = id === "us-hospitals", u = F.unit;
  const rows: { label: string; value: string }[] = [
    { label: hosp ? `Closures flagged one ${u} before` : `Failures caught: shown as Drift or worse one ${u} before`, value: pct1(t.flagged) },
    { label: `Stage AUC one and ${t.aucLateAt === 4 ? "four" : "three"} ${u}s before`, value: `${t.auc1.toFixed(3)} / ${t.aucLate.toFixed(3)}` },
    { label: `Healthy ${N.plural} flagged the same way`, value: pct1(t.survivors) },
    { label: hosp ? `Hospitals keeping their stage from one year to the next, ${F.from}–2024` : `Surviving credit unions keeping their stage from one quarter to the next, ${F.from}–${F.to}`, value: pct1(t.kept) },
  ];
  if (t.keptLive !== undefined) rows.push({ label: "Today's hospitals keeping their stage, 2021–2024", value: pct1(t.keptLive) });
  if (t.bigSwings !== undefined) rows.push({ label: "Moves of two or more stages at once", value: pct1(t.bigSwings) });
  if (t.warning !== undefined) rows.push({ label: "Median warning from the stage alone", value: per(t.warning, u) });
  if (t.warningFlagged !== undefined) rows.push({ label: "Median warning, counting only those flagged", value: per(t.warningFlagged, u) + (t.flaggedN ? ` (${t.flaggedN})` : "") });
  if (t.twoYearsAhead !== undefined) rows.push({ label: "Flagged at least two years ahead", value: pct1(t.twoYearsAhead) });
  return rows.map((r) => ({ label: r.label, before: "", after: r.value }));
}
/** The method page's sentence on the steadier stages' test for a sector. */
export function steadySentence(id: OrgSteadySector): string {
  const F = ORG_FLOOR_TEST[id], N = TRACK_NAME[id], r = steadyRows(id);
  return `${N.name} (${F.failures} ${F.what}, ${F.from}–${F.to}): ${r.map((x) => `${x.label[0].toLowerCase()}${x.label.slice(1)}, ${x.after}`).join("; ")}`;
}

export { ORG_TRACK_SECTORS };
