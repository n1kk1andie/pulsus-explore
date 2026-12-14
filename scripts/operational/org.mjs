// Organisational Health for US banks: momentum minus disorder (lib/atlas/orgHealth.ts), each bank every quarter, and its
// life state from the same engine as every other reading (history.mjs, lifeRun). Only anonymous group figures leave here:
// medians, state counts and outlooks, for the US and each US state (build.mjs puts them in operational.json).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const { ORG_INPUTS, percentiles, emmScore } = await import("../../lib/atlas/orgHealth.ts");
const H = await import("./history.mjs");

const mIdx = (p) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7)) - 1;
const pOf = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
const repdte = (p) => new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0)).toISOString().slice(0, 10).replace(/-/g, "");
/** The quarters scored: the same run as the operating signals (each read against a year earlier). */
export const ORG_PERIODS = H.OP_PERIODS;
export const EFF_FILE = "fdic-efficiency-history-2020-09_2026-09.json.gz";

/** The FDIC's efficiency ratio (EEFFR) for every filer, each quarter end. */
export function fetchEfficiency({ RAW, FETCH, getJson, q }) {
  const f = join(RAW, EFF_FILE);
  if (FETCH && !existsSync(f)) {
    const F = ["CERT", "REPDTE", "EEFFR"], rows = [];
    for (const p of H.quarterEnds("2020-09", "2026-09")) {
      const r = getJson(`https://api.fdic.gov/banks/financials?${q({ filters: `REPDTE:${repdte(p)}`, fields: F.join(","), limit: "10000", format: "json" })}`);
      if (r.data.length !== r.meta.total) throw new Error(`FDIC ${p}: ${r.data.length} of ${r.meta.total}`);
      rows.push(...r.data.map((x) => F.map((k) => x.data[k] ?? null)));
    }
    writeFileSync(f, gzipSync(JSON.stringify({ source: "FDIC BankFind Suite API, /banks/financials: every filer's efficiency ratio, each quarter Sep 2020 – Sep 2026", query: `https://api.fdic.gov/banks/financials?filters=REPDTE:<each quarter end>&fields=${F.join(",")}`,
      retrieved: new Date().toISOString().slice(0, 10), columns: F, rows }), { level: 9 }));
  }
  if (!existsSync(f)) return null;
  const d = JSON.parse(gunzipSync(readFileSync(f)).toString("utf8"));
  const at = new Map();
  for (const [cert, rep, eff] of d.rows) {
    const p = String(rep).replace(/^(\d{4})(\d\d)\d\d$/, "$1-$2").replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$1");
    if (!at.has(p)) at.set(p, new Map());
    if (Number.isFinite(eff)) at.get(p).set(String(cert), eff);
  }
  return at;
}

/** Each bank's raw inputs at each quarter: growth (assets over the year, %), efficiency ratio, complaints per $1bn
 *  over the 12 months to the quarter's end (named banks only), staff change on the quarter before (%). */
export function rawInputs(fdic, eff, cfpb, banks) {
  const byQ = new Map(cfpb.quarters.map((x) => [x.quarter, x.companies]));
  const out = new Map();   // period → id → Map(cert → value)
  for (const p of ORG_PERIODS) {
    const now = fdic.get(p), then = fdic.get(pOf(mIdx(p) - 12)), prevQ = fdic.get(pOf(mIdx(p) - 3));
    const v = Object.fromEntries(ORG_INPUTS.map((d) => [d.id, new Map()]));
    for (const { cert, listedAs } of banks) {
      const a = now?.get(cert); if (!a) continue;
      const a0 = then?.get(cert)?.ASSET;
      if (a.ASSET > 0 && a0 > 0) v.growth.set(cert, (a.ASSET / a0 - 1) * 100);
      const e = eff?.get(p)?.get(cert); if (Number.isFinite(e) && e > 0 && e < 500) v.efficiency.set(cert, e);
      const s0 = prevQ?.get(cert)?.NUMEMP;
      if (a.NUMEMP > 0 && s0 > 0) v.staff.set(cert, (a.NUMEMP / s0 - 1) * 100);
      if (listedAs?.length) {
        const qs = [0, 3, 6, 9].map((k) => pOf(mIdx(p) - k));
        if (qs.every((x) => byQ.has(x)) && a.ASSET > 0) {
          let n = 0; for (const x of qs) for (const name of listedAs) n += byQ.get(x)[name]?.[0] ?? 0;
          if (n >= 50) v.complaints.set(cert, n / (a.ASSET / 1e6));
        }
      }
    }
    out.set(p, v);
  }
  return out;
}

/** Each bank's Organisational Health every quarter: each input as its percentile among the banks with it that quarter
 *  (turned so 1 is more momentum or more disorder), then emmScore. */
export function scoreSeries(raw) {
  const series = new Map();   // cert → { period: score }
  for (const [p, v] of raw) {
    const pct = Object.fromEntries(Object.entries(v).map(([id, m]) => [id, percentiles(m)]));
    const turn = { growth: (x) => x, efficiency: (x) => 1 - x, complaints: (x) => x, staff: (x) => 1 - x };
    const certs = new Set(Object.values(v).flatMap((m) => [...m.keys()]));
    for (const cert of certs) {
      const scaled = {}; for (const d of ORG_INPUTS) { const x = pct[d.id].get(cert); if (x !== undefined) scaled[d.id] = turn[d.id](x); }
      const s = emmScore(scaled).score; if (s === null) continue;
      if (!series.has(cert)) series.set(cert, {});
      series.get(cert)[p] = s;
    }
  }
  return series;
}
/** The rolling four-quarter average of a score series (as the operating states use), rounded. */
export function rolling(series, periods, k = H.OP_ROLL) {
  const out = {};
  periods.forEach((p, i) => { if (i < k - 1) return; const xs = periods.slice(i - k + 1, i + 1).map((q) => series[q]); if (xs.every(Number.isFinite)) out[p] = Math.round(xs.reduce((a, b) => a + b, 0) / k); });
  return out;
}
