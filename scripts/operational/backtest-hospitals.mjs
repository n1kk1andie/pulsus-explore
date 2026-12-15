// BACK-TEST, US HOSPITALS, out of sample, analysis only (writes nothing into the app). The design of
// scripts/operational/backtest-oos.mjs (US banks), in years instead of quarters:
//   Closures: CMS's Provider of Services file (Hospital & Non-Hospital Facilities, Q3 2026, the latest; every hospital CCN
//     ever certified, with its termination date and code). Kept: hospitals (category 01) terminated with code 01 (voluntary:
//     merger or closure), 03 (voluntary: risk of involuntary termination), 05 or 06 (involuntary). Left out: 02 and 04
//     (withdrawal from Medicare for other reasons), 07 (provider status change: conversion, e.g. to a critical access or rural
//     emergency hospital), and any termination that names a cross-reference or related provider number, or whose street
//     address and ZIP code are still served by an active hospital CCN (a merger or change of ownership the code does not
//     separate). Code 01 itself still mixes mergers into a system with closures; those not caught above stay in.
//   Financials: CMS's Hospital Provider Cost Report (HCRIS, one file per fiscal year begun 2011–2024), the population Explore's
//     hospital layer reads (Ops, scripts/atlas/us-hospitals.mjs: Provider Type 1, general short-term including critical access,
//     at least $1M of net patient revenue).
//   Scores: (a) Explore's hospital Financial Health as built (total margin, operating margin, return on assets, current
//     ratio, equity to assets, read through the same engine over the four fiscal years to each one); (b) a D2-style reading:
//     lib/atlas/orgHealth.ts's formula (each input against one fixed median and spread by the normal curve, equal weights,
//     momentum alone) with hospital substitutes: growth = total revenue (net patient revenue + other income) over the year;
//     efficiency = cost to revenue (total operating expense ÷ total revenue); capital = equity ratio (fund balances ÷ total
//     assets); liquidity = days cash on hand ((cash + temporary investments) ÷ daily operating expense less depreciation).
//     There is no loan-quality equivalent and no complaints side. At least three of the four inputs are needed.
//   Fixed on the 2014–2019 closures only (in sample): D2's reference (every hospital-year, fiscal years 2011–2018), its stage
//     cut points and each score's flag threshold (as the banks'); 2020–2026 closures are scored unseen.
//   Controls: up to 50 hospitals never closed, of the same bed band (Explore's: under 100, 100–299, 300 or more) in the same
//     fiscal year. Leads: 1, 2 and 3 fiscal years before closure (the last fiscal year ending before the closure date is 1).
//
//   node --experimental-strip-types --no-warnings scripts/operational/backtest-hospitals.mjs <ops checkout> [cacheDir] [--json out.json]
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const E = await import("./backtest-eval.mjs");
const ORG = await import("../../lib/atlas/orgHealth.ts");

const args = process.argv.slice(2);
const OUT = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;
const pos = args.filter((a, k) => !a.startsWith("--") && args[k - 1] !== "--json");
const OPS = resolve(pos[0] || "../ops");
const CACHE = pos[1] || join(tmpdir(), "pulsus-explore", "cms-backtest");
const engine = await import(pathToFileURL(join(OPS, "scripts/atlas/lib.mjs")).href);
const { readInstitution, csvObjects } = engine;
const SPLIT = "2020-01-01", FROM = "2014-01-01", KS = [1, 2, 3], WARN = [1, 2, 3, 4, 5], CONTROLS = 50, MIN_YEARS = 3;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const BASE = "https://data.cms.gov/sites/default/files/";
const FILES = {
  2011: "2026-09/b9d68c82-8adb-46f0-9d9a-d49f2b3e9319/CostReport_2011_Final.csv",
  2012: "2026-09/1ed975f4-abc2-4e71-90c2-0d81cea4c3b8/CostReport_2012_Final.csv",
  2013: "2026-09/33bcf4f2-fbaf-4d82-b945-f9ac40896525/CostReport_2013_Final.csv",
  2014: "2026-09/64bbb8b4-55c1-410f-a676-afff804e571c/CostReport_2014_Final.csv",
  2015: "2026-09/ccf521c3-429e-4ac5-889d-e2e07d9b0b82/CostReport_2015_Final.csv",
  2016: "2026-09/e35f9c2f-8b57-44d6-9b4d-20dc1ea3d89f/CostReport_2016_Final.csv",
  2017: "2026-09/e708feb7-2645-4e94-8e97-7780f93d41a0/CostReport_2017_Final.csv",
  2018: "2026-09/e26efb20-0229-4b2a-861f-0552d9260bab/CostReport_2018_Final.csv",
  2019: "2026-09/93e2ef4e-7e38-41b8-b858-6434061194fb/CostReport_2019_Final.csv",
  2020: "2026-09/3751e76b-c99e-48d0-b1e5-0706d9eeaf4d/CostReport_2020_Final.csv",
  2021: "2026-10/8b21076c-309e-4eff-a3fe-bd11dff527ca/CostReport_2021_Final.csv",
  2022: "2026-10/1be4ec08-6d9d-4e05-b871-c4d74fe81089/CostReport_2022_Final.csv",
  2023: "2026-10/e48e1326-aeeb-4ad4-acf6-a506871b6d20/CostReport_2023_Final.csv",
  2024: "2026-10/46b1f5a0-a9dd-4431-beee-2ee7194b4135/CostReport_2024_Final.csv",
};
const POS = "2026-10/e5a8afbb-a1f4-4d3b-bdb9-3968e194da0e/Hospital_and_other.DATA.Q3_2026.csv";
const YEARS = Object.keys(FILES).map(Number);
const period = (y) => `${y}-12`;
const num = (x) => { const v = Number(x); return x === "" || x == null || !Number.isFinite(v) ? NaN : v; };
const within = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
const days = (r) => (Date.parse(r["Fiscal Year End Date"]) - Date.parse(r["Fiscal Year Begin Date"])) / 864e5;
const iso = (d) => { const t = new Date(d); return Number.isFinite(t.getTime()) ? t.toISOString().slice(0, 10) : null; };

// ── cost reports: each hospital's figures by fiscal year (as us-hospitals.mjs reads them), plus D2's inputs ──
const H = new Map();   // CCN → { beds: {y}, fye: {y}, values: { tm, om, roa, cr, eq }, d: { y: raw } }
for (const y of YEARS) {
  const text = readFileSync(E.fetchOnce(CACHE, FILES[y].split("/").pop(), BASE + FILES[y]), "latin1");
  const best = new Map();
  for (const r of csvObjects(text)) { if (r["Provider Type"] !== "1") continue; const k = r["Provider CCN"], b = best.get(k); if (!b || days(r) > days(b)) best.set(k, r); }
  for (const [ccn, r] of best) {
    const npr = num(r["Net Patient Revenue"]); if (!(npr >= 1e6)) continue;
    const other = num(r["Total Other Income"]) || 0, rev = npr + other, ni = num(r["Net Income"]), ta = num(r["Total Assets"]), cl = num(r["Total Current Liabilities"]);
    const h = H.get(ccn) || { beds: {}, fye: {}, values: { tm: {}, om: {}, roa: {}, cr: {}, eq: {} }, d: {} };
    const p = period(y), v = h.values, set = (k, x) => { if (x !== undefined) v[k][p] = x; };
    set("tm", within((100 * ni) / rev, -100, 100));
    set("om", within((100 * num(r["Net Income from Service to Patients"])) / npr, -200, 100));
    if (ta > 0) { set("roa", within((100 * ni) / ta, -50, 50)); set("eq", within((100 * num(r["Total Fund Balances"])) / ta, -300, 100)); }
    if (cl > 0) set("cr", within(num(r["Total Current Assets"]) / cl, 0, 50));
    h.beds[y] = num(r["Number of Beds"]); h.fye[y] = iso(r["Fiscal Year End Date"]);
    const opex = num(r["Less Total Operating Expense"]), dep = num(r["Depreciation Cost"]) || 0, cash = (num(r["Cash on Hand and in Banks"]) || 0) + (num(r["Temporary Investments"]) || 0);
    const fyDays = days(r) + 1;
    h.d[y] = {
      rev,
      efficiency: rev > 0 ? within((100 * opex) / rev, 1, 500) : undefined,
      capital: ta > 0 ? within((100 * num(r["Total Fund Balances"])) / ta, -300, 100) : undefined,
      liquidity: opex - dep > 0 && fyDays > 90 && Number.isFinite(cash) ? within(cash / ((opex - dep) / fyDays), 0, 1000) : undefined,
    };
    H.set(ccn, h);
  }
}
for (const h of H.values()) for (const y of Object.keys(h.d).map(Number)) { const a = h.d[y].rev, b = h.d[y - 1]?.rev; h.d[y].growth = a > 0 && b > 0 ? within((a / b - 1) * 100, -90, 500) : undefined; }
log(`cost reports: ${H.size} hospitals, fiscal years ${YEARS[0]}–${YEARS.at(-1)}`);

// ── closures from the Provider of Services file ──
const posRows = csvObjects(readFileSync(E.fetchOnce(CACHE, POS.split("/").pop(), BASE + POS), "latin1")).filter((r) => r.PRVDR_CTGRY_CD === "01");
const addr = (r) => `${String(r.ST_ADR || "").toUpperCase().replace(/[^A-Z0-9]/g, "")}|${String(r.ZIP_CD || "").slice(0, 5)}`;
const activeAt = new Set(posRows.filter((r) => r.PGM_TRMNTN_CD === "00").map(addr));
const KEEP = new Set(["01", "03", "05", "06"]);
const terms = posRows.filter((r) => r.PGM_TRMNTN_CD !== "00" && /^\d{8}$/.test(r.TRMNTN_EXPRTN_DT || ""));
const why = {};
const count = (k) => { why[k] = (why[k] || 0) + 1; };
const CLOSED = [];
for (const r of terms) {
  const date = `${r.TRMNTN_EXPRTN_DT.slice(0, 4)}-${r.TRMNTN_EXPRTN_DT.slice(4, 6)}-${r.TRMNTN_EXPRTN_DT.slice(6, 8)}`;
  if (date < FROM) continue;
  if (!KEEP.has(r.PGM_TRMNTN_CD)) { count(`code ${r.PGM_TRMNTN_CD} (left out)`); continue; }
  if ((r.CROSS_REF_PROVIDER_NUMBER || "").trim() || (r.RELATED_PROVIDER_NUMBER || "").trim()) { count("cross-reference or related provider (merger, left out)"); continue; }
  if (activeAt.has(addr(r))) { count("address still served by an active CCN (left out)"); continue; }
  const h = H.get(r.PRVDR_NUM);
  if (!h) { count("no cost report in Explore's population (left out)"); continue; }
  // A hospital still filing two fiscal years after the closure date did not close then.
  if (Object.values(h.fye).some((d) => d && d > `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`)) { count("still filing after the date (left out)"); continue; }
  count(`kept: code ${r.PGM_TRMNTN_CD}`);
  CLOSED.push({ ccn: r.PRVDR_NUM, date, code: r.PGM_TRMNTN_CD });
}
const closed = new Set(CLOSED.map((c) => c.ccn));
log(`POS: ${terms.length} hospital terminations, ${CLOSED.length} closures kept from ${FROM}: ${JSON.stringify(why)}`);
writeFileSync(new URL("./backtest-hospitals-closures.json", import.meta.url), JSON.stringify({ source: BASE + POS, licence: "US Government work (17 U.S.C. § 105), public domain", note: "CMS Certification Numbers of the closures kept (see backtest-hospitals.mjs); names not kept.", closures: CLOSED }, null, 1) + "\n");

// ── (a) Financial Health as built ──
const METRICS = [
  { id: "tm", name: "Total margin", driver: "strategy", good: 5, bad: -3 },
  { id: "om", name: "Operating margin", driver: "operations", good: 3, bad: -10 },
  { id: "roa", name: "Return on assets", driver: "strategy", good: 5, bad: -2 },
  { id: "cr", name: "Current ratio", driver: "compliance", good: 2, bad: 1, unit: "×" },
  { id: "eq", name: "Equity to assets", driver: "compliance", good: 50, bad: 10 },
];
const finCache = new Map();
function financialAt(ccn, y) {
  const key = `${ccn}|${y}`; if (finCache.has(key)) return finCache.get(key);
  const h = H.get(ccn), ps = [y - 3, y - 2, y - 1, y].filter((x) => x >= YEARS[0]).map(period);
  const have = ps.filter((p) => METRICS.some((m) => Number.isFinite(h.values[m.id][p]))).length;
  const atNow = METRICS.filter((m) => Number.isFinite(h.values[m.id][period(y)])).length;
  let out = null;
  if (have >= MIN_YEARS && atNow >= 4) { const r = readInstitution(h.values, METRICS, ps); out = Number.isFinite(r.ohi[period(y)]) ? r.ohi[period(y)] : null; }
  finCache.set(key, out); return out;
}

// ── (b) D2-style, reference fixed on fiscal years 2011–2018 ──
const INPUTS = [{ id: "growth", better: "higher" }, { id: "efficiency", better: "lower" }, { id: "capital", better: "higher" }, { id: "liquidity", better: "higher" }];
const REF = Object.fromEntries(INPUTS.map((d) => [d.id, E.refOfPool([...H.values()].flatMap((h) => Object.entries(h.d).filter(([y]) => y <= 2018).map(([, x]) => x[d.id])))]));
// The shipped score (lib/atlas/orgHealth.ts, orgScore) with the hospitals' input map; the reference derived here, in sample.
if (JSON.stringify(INPUTS.map((d) => [d.id, d.better])) !== JSON.stringify(ORG.ORG_HOSPITAL_INPUTS.map((d) => [d.id, d.better]))) throw new Error("hospital inputs differ from the shipped map");
log(`reference (in sample): ${JSON.stringify(REF)} · shipped ${JSON.stringify(ORG.ORG_HOSPITAL_REF)}`);
const d2At = (ccn, y) => { const x = H.get(ccn)?.d[y]; return x ? ORG.orgScore(x, REF, ORG.ORG_HOSPITAL_INPUTS).score : null; };
let CUTS = null;
const OH_METRIC = [{ id: "oh", name: "Organisational Health", driver: "operations", good: 100, bad: 0 }];
function stateOf(ccn, y) {
  const ser = {}; for (const t of [y - 3, y - 2, y - 1, y]) { const v = d2At(ccn, t); if (Number.isFinite(v)) ser[period(t)] = Math.round(ORG.stageMap(v, { weak: CUTS[0], healthy: CUTS[1] })); }
  const ps = [y - 3, y - 2, y - 1, y].map(period);
  if (Number.isFinite(ser[period(y)]) && engine.statesOk(ps.filter((p) => Number.isFinite(ser[p])))) return readInstitution({ oh: ser }, OH_METRIC, ps).state ?? null;
  return null;
}

// ── rows ──
const BAND = (b) => (b < 100 ? "s" : b < 300 ? "m" : "l");
const rows = [];
const rowOf = (ccn, y, isFailed, c, k) => {
  const fin = financialAt(ccn, y), d2 = d2At(ccn, y);
  if (fin === null && d2 === null) return null;
  return { k, y, id: ccn, failed: isFailed, caseOf: isFailed ? undefined : c.ccn, period: c.date < SPLIT ? "in" : "out", fin: fin ?? NaN, d2: d2 ?? NaN };
};
const byYear = new Map(YEARS.map((y) => [y, [...H].filter(([ccn, h]) => !closed.has(ccn) && h.d[y]).map(([ccn]) => ccn)]));
for (const c of CLOSED) {
  const h = H.get(c.ccn);
  const before = YEARS.filter((y) => h.fye[y] && h.fye[y] < c.date);
  if (!before.length) continue;
  const y1 = before.at(-1);
  for (const k of WARN) {
    const y = y1 - (k - 1); if (!h.d[y]) continue;
    const r = rowOf(c.ccn, y, true, c, k); if (!r) continue;
    rows.push(r);
    if (!KS.includes(k)) continue;
    const b = BAND(h.beds[y]);
    const pool = byYear.get(y).filter((x) => BAND(H.get(x).beds[y]) === b).sort((p, q) => E.h(`${p}-${y}-${c.ccn}`) - E.h(`${q}-${y}-${c.ccn}`));
    let n = 0; for (const x of pool) { if (n >= CONTROLS) break; const cr = rowOf(x, y, false, c, k); if (cr) { rows.push(cr); n++; } }
  }
}
log(`rows ${rows.length}`);
const inCtl = rows.filter((r) => r.period === "in" && !r.failed);
CUTS = [E.quant(inCtl.map((r) => r.d2), 0.15), E.quant(inCtl.map((r) => r.d2), 0.5)];
for (const r of rows) r.state = Number.isFinite(r.d2) ? stateOf(r.id, r.y) : null;
const SCORES = {
  fin: { label: "Financial Health (as built)", get: (r) => r.fin },
  d2: { label: "D2-style: growth, cost to revenue, equity ratio, days cash; stages", get: (r) => r.d2, staged: true },
  d2s: { label: "D2-style score alone (no stages)", get: (r) => r.d2 },
};
const TH = Object.fromEntries(Object.entries(SCORES).map(([id, S]) => [id, E.quant(inCtl.map(S.get), 0.2)]));
const ev = E.evaluate(rows, SCORES, KS, WARN, TH);
const report = {
  run: new Date().toISOString().slice(0, 10), fiscalYears: [YEARS[0], YEARS.at(-1)], split: SPLIT, controlsPerClosure: CONTROLS,
  closures: { terminationsSince2014: terms.filter((r) => r.TRMNTN_EXPRTN_DT >= FROM.replace(/-/g, "")).length, kept: CLOSED.length, keptIn: CLOSED.filter((c) => c.date < SPLIT).length, keptOut: CLOSED.filter((c) => c.date >= SPLIT).length, why, ...ev.failures },
  ref: REF, cuts: CUTS, thresholds: TH, byScore: ev.byScore,
  sources: [
    { what: "CMS Provider of Services File, Hospital & Non-Hospital Facilities, Q3 2026", url: BASE + POS, licence: "US Government work (17 U.S.C. § 105), public domain" },
    { what: "CMS Hospital Provider Cost Report (HCRIS), fiscal years 2011–2024", url: "https://data.cms.gov/provider-compliance/cost-report/hospital-provider-cost-report", licence: "US Government work (17 U.S.C. § 105), public domain" },
  ],
};
console.log(`\nClosures: ${JSON.stringify(report.closures)}\nreference ${JSON.stringify(REF)} · cut points ${CUTS} · thresholds ${JSON.stringify(TH)}`);
console.log(E.table(report, KS, "y"));
for (const [id, o] of Object.entries(report.byScore)) console.log(id, ["in", "out", "all"].map((p) => `${p}: flagged at 1y ${o[p].flaggedAt1}/${o[p].failed}, ever ${o[p].flaggedAtAll}`).join(" · "));
if (OUT) writeFileSync(OUT, JSON.stringify(report, null, 1) + "\n");
