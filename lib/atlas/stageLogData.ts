// The stage log as committed (lib/atlas/data/stage-log.json), typed: read by the History page and /data/stage-log.json.
import raw from "./data/stage-log.json";
import type { StageLog } from "./stageLog";

export const STAGE_LOG = raw as unknown as StageLog;
