// The stage log as committed (lib/atlas/data/stage-log.json), typed. STAGE_LOG_STORED is the file exactly as stored,
// served as /data/stage-log.json; it is append-only, so entries before method D2-2026-12e keep the old key "Turnaround".
// STAGE_LOG is the same log as Explore reads it (the History page), with old stage keys mapped to new ones ("Renewal").
import raw from "./data/stage-log.json";
import type { StageLog } from "./stageLog";
import { normStageData } from "./stages";

export const STAGE_LOG_STORED = raw as unknown as StageLog;
export const STAGE_LOG: StageLog = normStageData(STAGE_LOG_STORED);
