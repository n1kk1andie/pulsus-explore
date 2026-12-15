// Analysis only: reads extra 5300 accounts (ACCT_551, YTD recoveries on charged-off loans) from the cached NCUA zips
// into <cache>/derived-stab/x-<quarter>.json (cu -> [ACCT_551]). No download: the zips must already be in <cache>.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const CACHE = process.argv[2]; const OUT = join(CACHE, "derived-stab"); mkdirSync(OUT, { recursive: true });
const { parseCsv } = await import(process.argv[3]);
const ACCTS = ["ACCT_551"];
const files = readdirSync(CACHE);
const qIdx = (p) => Number(p.slice(0, 4)) * 4 + Number(p.slice(5, 7)) / 3 - 1, qOf = (i) => `${Math.floor(i / 4)}-${String((i % 4 + 1) * 3).padStart(2, "0")}`;
for (let i = qIdx("2004-03"); i <= qIdx("2026-09"); i++) {
  const p = qOf(i), ym = p.replace("-", ""), f = join(OUT, `x-${p}.json`); if (existsSync(f)) continue;
  const zip = files.find((n) => n.toLowerCase() === `qcr${ym}.zip` || n.toLowerCase() === `call-report-data-${p}.zip`) || (p === "2013-06" ? "5300Data0613Final.zip" : null);
  if (!zip) { console.log("missing", p); continue; }
  const z = join(CACHE, zip), names = execFileSync("unzip", ["-Z1", z]).toString("utf8").split(/\r?\n/), by = {};
  for (const n of names.filter((x) => /^fs220[a-z]?\.txt$/i.test(x))) {
    const rows = parseCsv(execFileSync("unzip", ["-p", z, n], { maxBuffer: 1 << 29 }).toString("latin1")); const head = rows[0].map((x) => x.trim().toUpperCase());
    const at = ACCTS.map((a) => head.indexOf(a)); if (at.every((k) => k < 0)) continue; const cuI = head.indexOf("CU_NUMBER");
    for (const r of rows.slice(1)) { if (r.length < 2) continue; const cu = r[cuI].trim(); by[cu] ||= ACCTS.map(() => null); at.forEach((k, j) => { if (k >= 0 && by[cu][j] === null && r[k] !== "" && Number.isFinite(Number(r[k]))) by[cu][j] = Number(r[k]); }); }
  }
  writeFileSync(f, JSON.stringify(by)); console.log(p, Object.keys(by).length);
}
