// BACK-TEST, US CREDIT UNIONS, out of sample, analysis only (writes nothing into the app). The design of
// scripts/operational/backtest-oos.mjs (US banks), applied to credit unions:
//   Failures: the NCUA's public list of conservatorships and liquidations (ncua.gov/support-services/conservatorships-liquidations),
//     keeping "Involuntary Liquidation" and "Merger With NCUA Assistance" (the failures that cost the Share Insurance Fund);
//     conservatorships alone, voluntary liquidations and conservatorships released are left out. The list begins in 2009. It
//     gives names and places, not charter numbers, so each is matched to the NCUA charter number whose last call report falls
//     in the six quarters up to the failure, by state and name (scripts/operational/backtest-cu-failures.json keeps the ids).
//   Financials: the NCUA's quarterly call report (5300) data, every quarter 2004 Q1 – 2026 Q3.
//   Scores: (a) Explore's credit union Financial Health as built (Ops, scripts/atlas/us-credit-unions.mjs: return on assets,
//     net worth ratio, delinquent loans, charge-offs, operating expenses to assets, read through the same engine over the
//     twelve quarters to each quarter end); (b) D2 as shipped for banks (lib/atlas/orgHealth.ts, orgScore) with the NCUA's
//     closest inputs: growth = total assets over the year (ACCT_010), efficiency = non-interest expense ÷ (net interest income
//     + non-interest income) (ACCT_671 ÷ (ACCT_115 − ACCT_350 + ACCT_117)), loan quality = delinquent loans ÷ loans (ACCT_041B
//     ÷ ACCT_025B, two months or more past due), capital = net worth ratio (ACCT_997 ÷ ACCT_010). There is no complaints side
//     (the CFPB publishes complaints for few credit unions), so D2 is momentum alone, as for banks without complaints.
//   Fixed on the 2009–2014 failures only (in sample): D2's scaling reference (each input's median and spread over every
//     credit-union quarter 2006–2014), its stage cut points (15th and 50th percentiles of in-sample survivors' readings), and
//     each score's flag threshold (20th percentile of in-sample survivors' readings). 2015–2026 failures are scored unseen.
//   Controls: up to 50 credit unions that never failed, of the same asset band (decades, as the banks': under $10M, $10–100M,
//     $100M–1B, $1–10B, over $10B) in the same quarter.
//
//   node --experimental-strip-types --no-warnings scripts/operational/backtest-cu.mjs <ops checkout> [cacheDir] [--json out.json]
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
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
const CACHE = pos[1] || join(tmpdir(), "pulsus-explore", "ncua-backtest");
const engine = await import(pathToFileURL(join(OPS, "scripts/atlas/lib.mjs")).href);
const { readInstitution, parseCsv } = engine;
const SPLIT = "2015-01-01", KS = [1, 2, 4, 8], WARN = [1, 2, 3, 4, 5, 6, 7, 8], CONTROLS = 50;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ── quarters ──
const qIdx = (p) => Number(p.slice(0, 4)) * 4 + Number(p.slice(5, 7)) / 3 - 1;
const qOf = (i) => `${Math.floor(i / 4)}-${String((i % 4 + 1) * 3).padStart(2, "0")}`;
const FIRST = "2004-03", LAST = "2026-09";
const QUARTERS = Array.from({ length: qIdx(LAST) - qIdx(FIRST) + 1 }, (_, k) => qOf(qIdx(FIRST) + k));
const endOf = (p) => new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0)).toISOString().slice(0, 10);
/** The NCUA's file for each quarter, as its Quarterly Call Report Data page links them. */
const zipOf = (p) => {
  const ym = p.replace("-", "");
  if (p === "2010-06" || p === "2010-12") return `data-apps/QCR${ym}.Zip`;
  if (p === "2013-06") return "data-apps/5300Data0613Final.zip";
  if (p <= "2015-03") return `data-apps/QCR${ym}.zip`;
  if (p <= "2015-12") return `analysis/Call-Report-Data-${p}.zip`;
  return `analysis/call-report-data-${p}.zip`;
};
const ACCTS = ["ACCT_010", "ACCT_025B", "ACCT_041B", "ACCT_661A", "ACCT_997", "ACCT_550", "ACCT_671", "ACCT_115", "ACCT_117", "ACCT_350"];
/** One quarter, reduced to what the scores read: cu → [the accounts above…, state, normalised name, city]. Cached derived. */
function quarter(p) {
  return E.cachedJson(join(CACHE, "derived"), `q-${p}.json`, () => {
    const zip = E.fetchOnce(CACHE, zipOf(p).split("/").pop(), `https://ncua.gov/files/publications/${zipOf(p)}`);
    const names = execFileSync("unzip", ["-Z1", zip]).toString("utf8").split(/\r?\n/);
    const read = (n) => { const rows = parseCsv(execFileSync("unzip", ["-p", zip, n], { maxBuffer: 1 << 29 }).toString("latin1")); return { head: rows[0].map((x) => x.trim().toUpperCase()), rows: rows.slice(1).filter((r) => r.length > 1) }; };
    const by = new Map();
    for (const n of names.filter((x) => /^fs220[a-z]?\.txt$/i.test(x))) {
      const t = read(n); const at = ACCTS.map((a) => t.head.indexOf(a)); if (at.every((i) => i < 0)) continue;
      const cuI = t.head.indexOf("CU_NUMBER");
      for (const r of t.rows) { const cu = r[cuI].trim(); if (!by.has(cu)) by.set(cu, ACCTS.map(() => null)); const v = by.get(cu); at.forEach((i, j) => { if (i >= 0 && v[j] === null && r[i] !== "" && Number.isFinite(Number(r[i]))) v[j] = Number(r[i]); }); }
    }
    const f = read(names.find((x) => /^foicu\.txt$/i.test(x))); const I = (k) => f.head.indexOf(k);
    const out = {};
    for (const r of f.rows) { const cu = r[I("CU_NUMBER")].trim(); if (by.has(cu)) out[cu] = [...by.get(cu), r[I("STATE")].trim(), norm(r[I("CU_NAME")]), norm(r[I("CITY")])]; }
    return out;
  });
}
const norm = (s) => String(s || "").toUpperCase().replace(/&/g, " AND ").replace(/[’'`.,()/#-]/g, " ")
  .replace(/\b(FEDERAL|CREDIT|UNION|FCU|CU|THE|INC|ASSOCIATION|ASSN)\b/g, " ").replace(/\s+/g, " ").trim();
const A = Object.fromEntries(ACCTS.map((a, i) => [a, i]));
const ST = ACCTS.length, NAME = ACCTS.length + 1, CITY = ACCTS.length + 2;
const data = new Map();
const at = (p) => { if (!data.has(p)) data.set(p, quarter(p)); return data.get(p); };
for (const p of QUARTERS) at(p);
log(`quarters read: ${QUARTERS.length} (${FIRST} – ${LAST})`);

// ── failures ──
const STATES = { Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE", "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY", "Puerto Rico": "PR", Guam: "GU", "Virgin Islands": "VI" };
const LIST = "https://ncua.gov/support-services/conservatorships-liquidations";
function ncuaList() {
  const rows = [];
  for (let page = 0; page < 20; page++) {
    const html = E.cachedText(CACHE, `ncua-liquidations-${page}.html`, page ? `${LIST}?page=${page}` : LIST);
    const t = html.match(/<table[\s\S]*?<\/table>/); if (!t) break;
    const txt = (c) => c.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&rsquo;/g, "'").replace(/\s+/g, " ").trim();
    const here = [...t[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].slice(1).map((m) => [...m[0].matchAll(/<t[hd][\s\S]*?<\/t[hd]>/g)].map((c) => txt(c[0]))).filter((r) => r.length === 7);
    if (!here.length) break;
    rows.push(...here);
  }
  const seen = new Set();
  return rows.filter((r) => { const k = r.join("|"); if (seen.has(k)) return false; seen.add(k); return true; })
    .map(([year, date, type, name, city, state, status]) => { const [m, d, y] = date.split("/"); return { date: `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`, type, name, city, state: STATES[state] || state, status }; });
}
const list = ncuaList();
const FAIL_TYPES = new Set(["Involuntary Liquidation", "Merger With NCUA Assistance"]);
const events = list.filter((r) => FAIL_TYPES.has(r.type));
log(`NCUA list: ${list.length} entries, ${events.length} failures (involuntary liquidations and assisted mergers), ${events.at(-1)?.date} – ${events[0]?.date}`);
// Each credit union's filings: the quarters it filed, its state and names.
const filed = new Map();
for (const p of QUARTERS) for (const [cu, v] of Object.entries(at(p))) { if (!filed.has(cu)) filed.set(cu, { first: p, last: p, names: new Set(), cities: new Set(), state: v[ST] }); const f = filed.get(cu); f.last = p; f.state = v[ST]; f.names.add(v[NAME]); f.cities.add(v[CITY]); }
const lastBefore = (date) => { let i = qIdx(QUARTERS[0]); while (i + 1 <= qIdx(LAST) && endOf(qOf(i + 1)) < date) i++; return i; };
const tokens = (s) => new Set(s.split(" ").filter((w) => w.length > 1));
const jac = (a, b) => { const x = tokens(a), y = tokens(b); let n = 0; for (const w of x) if (y.has(w)) n++; return n / (x.size + y.size - n || 1); };
const failures = [], unmatched = [];
for (const e of events) {
  const li = lastBefore(e.date), nm = norm(e.name), city = norm(e.city);
  const cands = [...filed].filter(([, f]) => f.state === e.state && qIdx(f.last) <= li + 1 && qIdx(f.last) >= li - 5);
  let best = null, score = 0;
  for (const [cu, f] of cands) {
    const s = Math.max(...[...f.names].map((n) => (n === nm ? 2 : jac(n, nm)))) + ([...f.cities].includes(city) ? 0.25 : 0);
    if (s > score) { score = s; best = cu; }
  }
  if (best && score >= 0.75) failures.push({ cu: best, date: e.date, type: e.type === "Merger With NCUA Assistance" ? "assisted merger" : "involuntary liquidation", state: e.state, exact: score >= 2 });
  else unmatched.push({ date: e.date, type: e.type, state: e.state });
}
// One failure per credit union: its first.
const byCu = new Map(); for (const f of failures.sort((a, b) => a.date.localeCompare(b.date))) if (!byCu.has(f.cu)) byCu.set(f.cu, f);
const FAILS = [...byCu.values()];
const failed = new Set(FAILS.map((f) => f.cu));
log(`matched ${failures.length} of ${events.length} (${failures.filter((f) => f.exact).length} by exact name); ${FAILS.length} credit unions; unmatched ${unmatched.length}`);
writeFileSync(new URL("./backtest-cu-failures.json", import.meta.url), JSON.stringify({ source: LIST, licence: "US Government work (17 U.S.C. § 105), public domain", note: "NCUA charter numbers matched by name, state and last call report; names not kept.", failures: FAILS.map(({ cu, date, type, state }) => ({ cu, date, type, state })), unmatched }, null, 1) + "\n");

// ── (a) Financial Health as built (Ops, scripts/atlas/us-credit-unions.mjs) ──
const METRICS = [
  { id: "roa", name: "Return on assets", driver: "strategy", good: 1, bad: 0 },
  { id: "nw", name: "Net worth ratio", driver: "compliance", good: 11, bad: 7 },
  { id: "dq", name: "Delinquent loans", driver: "risk", good: 0.5, bad: 3 },
  { id: "nco", name: "Net charge-offs", driver: "risk", good: 0.2, bad: 1.2 },
  { id: "opex", name: "Operating expenses to assets", driver: "operations", good: 2.5, bad: 4.5 },
];
const ratios = (v, p) => {
  const n = (a) => v[A[a]], assets = n("ACCT_010"), loans = n("ACCT_025B"), months = Number(p.slice(5, 7)), yearly = (x) => (x * 12) / months, o = {};
  if (!(assets > 0)) return o;
  if (Number.isFinite(n("ACCT_661A"))) o.roa = (100 * yearly(n("ACCT_661A"))) / assets;
  if (Number.isFinite(n("ACCT_997"))) o.nw = (100 * n("ACCT_997")) / assets;
  if (loans > 0 && Number.isFinite(n("ACCT_041B"))) o.dq = (100 * n("ACCT_041B")) / loans;
  if (loans > 0 && Number.isFinite(n("ACCT_550"))) o.nco = (100 * yearly(n("ACCT_550"))) / loans;
  if (Number.isFinite(n("ACCT_671"))) o.opex = (100 * yearly(n("ACCT_671"))) / assets;
  return o;
};
const finCache = new Map();
function financialAt(cu, q) {
  const key = `${cu}|${q}`; if (finCache.has(key)) return finCache.get(key);
  const qs = Array.from({ length: 12 }, (_, k) => qOf(qIdx(q) - 11 + k)).filter((p) => p >= FIRST);
  const values = {};
  for (const p of qs) { const d = at(p)[cu]; if (!d) continue; for (const [m, x] of Object.entries(ratios(d, p))) if (Number.isFinite(x)) (values[m] ||= {})[p] = x; }
  let out = null;
  if (METRICS.every((m) => Number.isFinite(values[m.id]?.[q]))) { const r = readInstitution(values, METRICS, qs); out = Number.isFinite(r.ohi[q]) ? r.ohi[q] : null; }
  finCache.set(key, out); return out;
}

// ── (b) D2, with the reference fixed on 2006–2014 ──
const inputsAt = new Map();
function inputs(q) {
  if (inputsAt.has(q)) return inputsAt.get(q);
  const now = at(q), yr = qIdx(q) - 4 >= qIdx(FIRST) ? at(qOf(qIdx(q) - 4)) : {};
  const x = { growth: new Map(), efficiency: new Map(), loanQuality: new Map(), capital: new Map() };
  for (const [cu, v] of Object.entries(now)) {
    const n = (a) => v[A[a]], assets = n("ACCT_010"), a0 = yr[cu]?.[A.ACCT_010];
    if (assets > 0 && a0 > 0) x.growth.set(cu, (assets / a0 - 1) * 100);
    const rev = n("ACCT_115") - n("ACCT_350") + n("ACCT_117");
    if (rev > 0 && Number.isFinite(n("ACCT_671"))) { const e = (100 * n("ACCT_671")) / rev; if (e > 0 && e < 500) x.efficiency.set(cu, e); }
    if (n("ACCT_025B") > 0 && n("ACCT_041B") >= 0) x.loanQuality.set(cu, (100 * n("ACCT_041B")) / n("ACCT_025B"));
    if (assets > 0 && Number.isFinite(n("ACCT_997"))) { const c = (100 * n("ACCT_997")) / assets; if (c > -50 && c < 100) x.capital.set(cu, c); }
  }
  inputsAt.set(q, x); return x;
}
const REF_QS = QUARTERS.filter((p) => p >= "2006-03" && p <= "2014-12");
let REF = null;
const refOf = () => {
  if (REF) return REF;
  const pool = { growth: [], efficiency: [], loanQuality: [], capital: [] };
  for (const q of REF_QS) { const x = inputs(q); for (const k of Object.keys(pool)) for (const v of x[k].values()) pool[k].push(v); }
  REF = Object.fromEntries(Object.entries(pool).map(([k, v]) => [k, E.refOfPool(v)]));
  return REF;
};
const refShaped = () => ({ ...refOf(), complaints: ORG.ORG_REF.complaints });
const dCache = new Map();
function d2At(cu, q) {
  const key = `${cu}|${q}`; if (dCache.has(key)) return dCache.get(key);
  if (q < FIRST) return null;
  const x = inputs(q);
  const r = ORG.orgScore({ growth: x.growth.get(cu), efficiency: x.efficiency.get(cu), loanQuality: x.loanQuality.get(cu), capital: x.capital.get(cu) }, refShaped(), ORG.ORG_CU_INPUTS);
  dCache.set(key, r.score); return r.score;
}
let CUTS = null;
const OH_METRIC = [{ id: "oh", name: "Organisational Health", driver: "operations", good: 100, bad: 0 }];
function stateOf(cu, q) {
  const qs = Array.from({ length: 15 }, (_, k) => qOf(qIdx(q) - 14 + k));
  const raw = qs.map((p) => d2At(cu, p)), ser = {};
  for (let i = 3; i < qs.length; i++) { const xs = raw.slice(i - 3, i + 1); if (xs.every(Number.isFinite)) ser[qs[i]] = Math.round(ORG.stageMap(xs.reduce((a, b) => a + b, 0) / 4, { weak: CUTS[0], healthy: CUTS[1] })); }
  const ps = qs.slice(3);
  if (Number.isFinite(ser[q]) && engine.statesOk(ps.filter((p) => Number.isFinite(ser[p])))) return readInstitution({ oh: ser }, OH_METRIC, ps).state ?? null;
  return null;
}

// ── rows: every failure at 1–8 quarters before, and up to 50 controls at 1, 2, 4 and 8 ──
const BAND = (a) => (a < 1e7 ? "<10M" : a < 1e8 ? "10-100M" : a < 1e9 ? "100M-1B" : a < 1e10 ? "1-10B" : ">10B");
const rows = [];
const rowOf = (cu, q, isFailed, f, k) => {
  const fin = financialAt(cu, q); if (fin === null) return null;
  const d2 = d2At(cu, q); if (d2 === null) return null;
  return { k, q, id: cu, failed: isFailed, caseOf: isFailed ? undefined : f.cu, period: f.date < SPLIT ? "in" : "out", fin, d2 };
};
let done = 0;
for (const f of FAILS) {
  const last = lastBefore(f.date);
  for (const k of WARN) {
    const q = qOf(last - (k - 1)); if (q < "2006-12") continue;
    const now = at(q)[f.cu]; if (!now) continue;
    const r = rowOf(f.cu, q, true, f, k); if (!r) continue;
    rows.push(r);
    if (!KS.includes(k)) continue;
    const b = BAND(now[A.ACCT_010]);
    const pool = Object.entries(at(q)).filter(([cu, v]) => !failed.has(cu) && v[A.ACCT_010] > 0 && BAND(v[A.ACCT_010]) === b).map(([cu]) => cu).sort((x, y) => E.h(`${x}-${q}-${f.cu}`) - E.h(`${y}-${q}-${f.cu}`));
    let n = 0; for (const cu of pool) { if (n >= CONTROLS) break; const c = rowOf(cu, q, false, f, k); if (c) { rows.push(c); n++; } }
  }
  if (++done % 25 === 0) log(`failures read: ${done} of ${FAILS.length} · rows ${rows.length}`);
}
log(`rows ${rows.length}`);

const inCtl = rows.filter((r) => r.period === "in" && !r.failed);
CUTS = [E.quant(inCtl.map((r) => r.d2), 0.15), E.quant(inCtl.map((r) => r.d2), 0.5)];
for (const r of rows) r.state = stateOf(r.id, r.q);
log(`reference (in sample): ${JSON.stringify(refOf())} · shipped ${JSON.stringify(ORG.ORG_CU_REF)} · cut points ${CUTS} · shipped ${JSON.stringify(ORG.ORG_SECTORS["us-credit-unions"].cuts)}`);
const SCORES = {
  fin: { label: "Financial Health (as built)", get: (r) => r.fin },
  d2: { label: "D2: momentum (growth, efficiency, delinquency, net worth), stages", get: (r) => r.d2, staged: true },
  d2s: { label: "D2 score alone (no stages)", get: (r) => r.d2 },
};
const TH = Object.fromEntries(Object.entries(SCORES).map(([id, S]) => [id, E.quant(inCtl.map(S.get), 0.2)]));
const ev = E.evaluate(rows, SCORES, KS, WARN, TH);
const report = {
  run: new Date().toISOString().slice(0, 10), quarters: [FIRST, LAST], split: SPLIT, controlsPerFailure: CONTROLS,
  failures: { listed: events.length, matchedIn: FAILS.filter((f) => f.date < SPLIT).length, matchedOut: FAILS.filter((f) => f.date >= SPLIT).length, byType: Object.fromEntries([...FAIL_TYPES].map((t) => [t, events.filter((e) => e.type === t).length])), matched: failures.length, creditUnions: FAILS.length, in: FAILS.filter((f) => f.date < SPLIT).length, out: FAILS.filter((f) => f.date >= SPLIT).length, unmatched: unmatched.length, ...ev.failures },
  ref: refOf(), cuts: CUTS, thresholds: TH, byScore: ev.byScore,
  sources: [
    { what: "NCUA conservatorships and liquidations", url: LIST, licence: "US Government work (17 U.S.C. § 105), public domain" },
    { what: "NCUA quarterly call report data (5300), 2004 Q1 – 2026 Q3", url: "https://ncua.gov/analysis/credit-union-corporate-call-report-data/quarterly-data", licence: "US Government work (17 U.S.C. § 105), public domain" },
  ],
};
console.log(`\nFailures: ${JSON.stringify(report.failures)}\nreference ${JSON.stringify(report.ref)} · cut points ${CUTS} · thresholds ${JSON.stringify(TH)}`);
console.log(E.table(report, KS, "q"));
for (const [id, o] of Object.entries(report.byScore)) console.log(id, ["in", "out", "all"].map((p) => `${p}: flagged at 1q ${o[p].flaggedAt1}/${o[p].failed}, ever ${o[p].flaggedAtAll}`).join(" · "));
if (OUT) writeFileSync(OUT, JSON.stringify(report, null, 1) + "\n");
