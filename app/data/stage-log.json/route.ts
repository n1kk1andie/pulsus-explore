// /data/stage-log.json — the stage log in full (lib/atlas/stageLog.ts): for each date, the number of organisations in each
// stage (US hospitals: in each score band) for the US and each US state, with the method version. Group counts only;
// no organisation is named. Append-only: past entries are never changed. Built at build time; anyone may read it.
// Served exactly as stored: entries before method D2-2026-12e carry the fifth stage's old key "Turnaround", later ones
// "Renewal" (the same stage; lib/atlas/stages.ts normStage maps one to the other).
import { STAGE_LOG_STORED as STAGE_LOG } from "../../../lib/atlas/stageLogData";

export const dynamic = "force-static";

export function GET() {
  return Response.json(STAGE_LOG, { headers: { "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*", "Content-Disposition": "inline; filename=\"pulsus-explore-stage-log.json\"" } });
}
