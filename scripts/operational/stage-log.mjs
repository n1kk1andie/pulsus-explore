// The stage log (lib/atlas/data/stage-log.json; lib/atlas/stageLog.ts): one dated entry per build, of group counts only
// (each sector, the US and each US state: how many in each stage; hospitals, in each score band), with the method version.
// Append-only: an entry already there is never rewritten.
//
// build.mjs appends today's entry after writing operational.json (appendStageLog). Run on its own, it reads the build's
// operational.json for US banks' and credit unions' stage counts, recomputes the sectors from the same raw files only to
// get hospitals' score bands (checking the recomputed figures match operational.json's exactly), and appends:
//
//   node --experimental-strip-types --no-warnings scripts/operational/stage-log.mjs <ops checkout> [--date=YYYY-MM-DD]
//
// The entry is dated the build's date (operational.json's `built`), or --date: the day the figures shown changed without a
// full build (for example, org-sectors.mjs run on its own when hospital stages were switched on). Never before the last entry.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const { entryFrom, appendEntry, LOG_ABOUT } = await import("../../lib/atlas/stageLog.ts");
const { ORG_METHOD_VERSION } = await import("../../lib/atlas/orgHealth.ts");

const ROOT = new URL("../../", import.meta.url).pathname;
export const LOG_FILE = join(ROOT, "lib/atlas/data/stage-log.json");

/** Append the entry for `date` from the build's `org` (whose hospital groups carry their score bands). */
export function appendStageLog(date, org, file = LOG_FILE) {
  const log = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { about: LOG_ABOUT, entries: [] };
  const r = appendEntry(log, entryFrom(date, ORG_METHOD_VERSION, org));
  if (r.added) writeFileSync(file, JSON.stringify(r.log, null, 1) + "\n");
  return r;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const RAW = join(ROOT, "data/operational/raw");
  const ops = resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) || "../ops");
  const OS = await import("./org-sectors.mjs");
  const engine = await import(pathToFileURL(join(ops, "scripts/atlas/lib.mjs")).href);
  const layers = Object.fromEntries(["us-credit-unions", "us-hospitals"].map((id) => [id, JSON.parse(readFileSync(join(ROOT, "lib/atlas/data", `${id}.json`), "utf8"))]));
  const sectors = OS.buildSectors({ RAW, FETCH: false, ops, engine, layers });
  const pub = JSON.parse(readFileSync(join(ROOT, "lib/atlas/data/operational.json"), "utf8"));
  if (JSON.stringify(sectors) !== JSON.stringify(pub.org.sectors)) throw new Error("the recomputed sectors differ from operational.json's: rebuild first");
  const date = process.argv.find((a) => a.startsWith("--date="))?.slice(7) || pub.built;
  const r = appendStageLog(date, { ...pub.org, sectors });
  console.log(r.added ? `stage log: added ${date} (${ORG_METHOD_VERSION}), ${r.log.entries.length} entries` : `stage log: ${date} is already there, kept as it was`);
}
