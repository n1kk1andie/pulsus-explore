// Organisational Health for US banks: momentum minus disorder (lib/atlas/orgHealth.ts, the one definition, shared with the
// back-tests), each bank every quarter, and its stage from the same engine as every other reading (history.mjs, lifeRun).
// Only anonymous group figures leave here: medians, stage counts and outlooks, for the US and each US state.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const { orgScore, ORG_ROLL } = await import("../../lib/atlas/orgHealth.ts");
const H = await import("./history.mjs");

const mIdx = (p) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7)) - 1;
const pOf = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
const repdte = (p) => new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0)).toISOString().slice(0, 10).replace(/-/g, "");
/** The quarters scored: the same run as the operating signals (each read against a year earlier). */
export const ORG_PERIODS = H.OP_PERIODS;
export const EFF_FILE = "fdic-soundness-history-2020-09_2026-09.json.gz";

/** The FDIC's efficiency ratio (EEFFR), noncurrent loans to loans (NCLNLSR) and tier 1 leverage ratio (RBC1AAJ) for every filer, each quarter end. */
export function fetchEfficiency({ RAW, FETCH, getJson, q }) {
  const f = join(RAW, EFF_FILE);
  if (FETCH && !existsSync(f)) {
    const F = ["CERT", "REPDTE", "EEFFR", "NCLNLSR", "RBC1AAJ"], rows = [];
    for (const p of H.quarterEnds("2020-09", "2026-09")) {
      const r = getJson(`https://api.fdic.gov/banks/financials?${q({ filters: `REPDTE:${repdte(p)}`, fields: F.join(","), limit: "10000", format: "json" })}`);
      if (r.data.length !== r.meta.total) throw new Error(`FDIC ${p}: ${r.data.length} of ${r.meta.total}`);
      rows.push(...r.data.map((x) => F.map((k) => x.data[k] ?? null)));
    }
    writeFileSync(f, gzipSync(JSON.stringify({ source: "FDIC BankFind Suite API, /banks/financials: every filer's efficiency ratio, noncurrent loans to loans and tier 1 leverage ratio, each quarter Sep 2020 – Sep 2026", query: `https://api.fdic.gov/banks/financials?filters=REPDTE:<each quarter end>&fields=${F.join(",")}`,
      retrieved: new Date().toISOString().slice(0, 10), columns: F, rows }), { level: 9 }));
  }
  if (!existsSync(f)) return null;
  const d = JSON.parse(gunzipSync(readFileSync(f)).toString("utf8"));
  const at = new Map();
  for (const [cert, rep, eff, ncl, lev] of d.rows) {
    const p = String(rep).replace(/^(\d{4})(\d\d)\d\d$/, "$1-$2").replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$1");
    if (!at.has(p)) at.set(p, new Map());
    at.get(p).set(String(cert), { eff, ncl, lev });
  }
  return at;
}

/** Each bank's raw inputs at each quarter (lib/atlas/orgHealth.ts, ORG_INPUTS): growth (total assets over the year, %),
 *  efficiency ratio, noncurrent loans to loans, tier 1 leverage ratio, and complaints per $1bn over the 12 months to the
 *  quarter's end (named banks with 50 or more complaints only). Map period → cert → inputs. */
export function rawInputs(fdic, sound, cfpb, banks) {
  const byQ = new Map(cfpb.quarters.map((x) => [x.quarter, x.companies]));
  const out = new Map();
  for (const p of ORG_PERIODS) {
    const now = fdic.get(p), then = fdic.get(pOf(mIdx(p) - 12)), m = new Map();
    for (const { cert, listedAs } of banks) {
      const a = now?.get(cert); if (!a) continue;
      const x = {}, a0 = then?.get(cert)?.ASSET, s = sound?.get(p)?.get(cert);
      if (a.ASSET > 0 && a0 > 0) x.growth = (a.ASSET / a0 - 1) * 100;
      if (Number.isFinite(s?.eff) && s.eff > 0 && s.eff < 500) x.efficiency = s.eff;
      if (Number.isFinite(s?.ncl) && s.ncl >= 0) x.loanQuality = s.ncl;
      if (Number.isFinite(s?.lev) && s.lev > 0 && s.lev < 100) x.capital = s.lev;
      if (listedAs?.length) {
        const qs = [0, 3, 6, 9].map((k) => pOf(mIdx(p) - k));
        if (qs.every((q) => byQ.has(q)) && a.ASSET > 0) { let n = 0; for (const q of qs) for (const name of listedAs) n += byQ.get(q)[name]?.[0] ?? 0; if (n >= 50) x.complaints = n / (a.ASSET / 1e6); }
      }
      m.set(cert, x);
    }
    out.set(p, m);
  }
  return out;
}
/** Each bank's reading every quarter (orgScore): cert → { period: score }. */
export function scoreSeries(raw) {
  const series = new Map();
  for (const [p, m] of raw) for (const [cert, x] of m) { const s = orgScore(x).score; if (s === null) continue; if (!series.has(cert)) series.set(cert, {}); series.get(cert)[p] = s; }
  return series;
}
/** The rolling four-quarter average of a reading series (ORG_ROLL), unrounded, for the stages. */
export function rolling(series, periods, k = ORG_ROLL) {
  const out = {};
  periods.forEach((p, i) => { if (i < k - 1) return; const xs = periods.slice(i - k + 1, i + 1).map((q) => series[q]); if (xs.every(Number.isFinite)) out[p] = xs.reduce((a, b) => a + b, 0) / k; });
  return out;
}
