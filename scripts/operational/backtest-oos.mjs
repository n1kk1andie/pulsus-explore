// BACK-TEST, OUT OF SAMPLE, analysis only (writes nothing into the app). Every FDIC failure from 2008 with quarterly data,
// against up to 50 surviving banks of the same size band in the same quarter (as scripts/operational/backtest-emm.mjs).
// Everything is fixed on the 2008–2014 failures only (the in-sample period), then the 2015–2026 failures are scored unseen:
//   - D2/D3's stable scaling reference: each input's median and spread over every bank-quarter 2006–2014;
//   - D2/D3's stage cut points: the in-sample surviving banks' D2 readings, healthy from their median, weak below their
//     15th percentile (mapped onto the engine's own 82 and 65, as D1 did; its transition logic unchanged);
//   - each score's flag threshold: the 20th percentile of the in-sample surviving banks' readings (pooled over 1, 2, 4
//     and 8 quarters before failure). D2/D3 also flag a Drift or Decay stage.
// Scores compared on identical populations (a row needs all of them): the plain average of the financial and operating
// scores, the financial score alone, D2 (momentum: growth, efficiency, loan quality, capital; no disorder) and D3 (D2 minus
// enforcement actions, OCC and Federal Reserve). D4 (SEC 8-K 5.02) is left out: it covered 1 failed bank of 24 in the
// 2019–2026 run, and EDGAR's per-filer lists hold only recent filings, so it would cover fewer still before 2015.
//
//   node --experimental-strip-types --no-warnings scripts/operational/backtest-oos.mjs <ops checkout> [cacheDir] [--json out.json]
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const H = await import("./history.mjs");
const SRC = await import("./backtest-sources.mjs");
// The definitions shipped in Explore (lib/atlas/orgHealth.ts): the same inputs, scaling, score and stage mapping. This run
// derives the reference, cut points and thresholds from 2006–2014 / 2008–2014, and checks they match the shipped constants.
const ORG = await import("../../lib/atlas/orgHealth.ts");

const args = process.argv.slice(2);
const OUT = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;
const pos = args.filter((a, k) => !a.startsWith("--") && args[k - 1] !== "--json");
const OPS = resolve(pos[0] || "../ops");
const CACHE = pos[1] || join(tmpdir(), "pulsus-explore", "fdic-backtest-emm");
const engine = await import(pathToFileURL(join(OPS, "scripts/atlas/lib.mjs")).href);
const { cached, readInstitution } = engine;
const FROM = "2008-01-01", TO = "2026-12-31", SPLIT = "2015-01-01";
const KS = [1, 2, 4, 8], WARN = [1, 2, 3, 4, 5, 6, 7, 8], CONTROLS = 50;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ── as in backtest-emm.mjs ──
const APE_BAND_MEDIAN = { xs: 5.58, s: 6.47, m: 8.21, l: 11.75, xl: 11.93 };
const band = (asset) => (asset < 1e5 ? "xs" : asset < 1e6 ? "s" : asset < 1e7 ? "m" : asset < 1e8 ? "l" : "xl");
const OP = [{ id: "staff", good: 0, bad: -10 }, { id: "ape", near: true, good: 1.5, bad: 3 }, { id: "offices", good: 0, bad: -20 }, { id: "core", good: 0, bad: -10 }];
const clamp = (x) => Math.max(0, Math.min(100, x));
const sub = (d, v) => { if (d.near) { const far = Math.abs(Math.log2(Math.max(v, 1e-9))); return far <= Math.log2(d.good) + 1e-9 ? 100 : clamp(((Math.log2(d.bad) - far) / (Math.log2(d.bad) - Math.log2(d.good))) * 100); } return clamp(((v - d.bad) / (d.good - d.bad)) * 100); };
const chg = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && b > 0 ? (a / b - 1) * 100 : undefined);
function opOf(now, then) {
  if (!now || !Number.isFinite(now.ASSET)) return null;
  const v = { staff: now.NUMEMP > 0 ? chg(now.NUMEMP, then?.NUMEMP) : undefined, ape: now.ASTEMPM > 0 ? now.ASTEMPM / APE_BAND_MEDIAN[band(now.ASSET)] : undefined, offices: chg(now.OFFDOM, then?.OFFDOM), core: chg(now.COREDEP, then?.COREDEP) };
  const s = OP.filter((d) => Number.isFinite(v[d.id])).map((d) => sub(d, v[d.id]));
  return s.length >= 3 ? s.reduce((a, b) => a + b, 0) / s.length : null;
}
const METRICS = [
  { f: "ROA", id: "roa", driver: "strategy", good: 1.2, bad: 0 }, { f: "ROE", id: "roe", driver: "strategy", good: 12, bad: 0 },
  { f: "EEFFR", id: "eff", driver: "operations", good: 55, bad: 90 }, { f: "NCLNLSR", id: "ncl", driver: "risk", good: 0.5, bad: 3 },
  { id: "pd", driver: "risk", good: 0.5, bad: 2.5 },
  { f: "NTLNLSR", id: "nco", driver: "risk", good: 0.1, bad: 1 }, { f: "RBC1AAJ", id: "lev", driver: "compliance", good: 10, bad: 6 },
].map((m) => ({ ...m, name: m.id }));
const FIELDS = ["CERT", "ASSET", "NUMEMP", "ASTEMPM", "OFFDOM", "COREDEP", "ROA", "ROE", "EEFFR", "NCLNLSR", "NTLNLSR", "RBC1AAJ", "P3LNLS", "LNLSGR"];
const qIdx = (q) => Number(q.slice(0, 4)) * 4 + Number(q.slice(4, 6)) / 3 - 1;
const qOf = (i) => { const y = Math.floor(i / 4), m = (i % 4 + 1) * 3; return `${y}${String(m).padStart(2, "0")}${m === 3 || m === 12 ? "31" : "30"}`; };
const period = (q) => `${q.slice(0, 4)}-${q.slice(4, 6)}`;
const data = new Map();
const at = (q) => {
  if (!data.has(q)) data.set(q, new Map(JSON.parse(cached(CACHE, `${q}-bt.json`, `https://api.fdic.gov/banks/financials?filters=REPDTE:${q}&fields=${FIELDS.join(",")}&limit=10000&format=json`)).data.map((x) => [x.data.CERT, x.data])));
  return data.get(q);
};
const failures = JSON.parse(cached(CACHE, "failures-2008.json", `https://api.fdic.gov/banks/failures?filters=FAILDATE:%5B${FROM}%20TO%20${TO}%5D&fields=CERT,FAILDATE,QBFASSET&limit=10000&format=json`)).data.map((x) => x.data);
const failed = new Set(failures.map((f) => f.CERT));
const isoOf = (d) => { const [m, dd, y] = d.split("/").map(Number); return `${y}-${String(m).padStart(2, "0")}-${String(dd).padStart(2, "0")}`; };
const lastBefore = (d) => { const [m, , y] = d.split("/").map(Number); const day = new Date(Date.UTC(y, m - 1, Number(d.split("/")[1]))); let i = y * 4 + Math.floor((m - 1) / 3) - 1; while (new Date(`${qOf(i + 1).slice(0, 4)}-${qOf(i + 1).slice(4, 6)}-${qOf(i + 1).slice(6)}T00:00:00Z`) < day) i++; return i; };
const finCache = new Map();
function financialAt(cert, q) {
  const key = `${cert}|${q}`; if (finCache.has(key)) return finCache.get(key);
  const qs = Array.from({ length: 12 }, (_, k) => qOf(qIdx(q) - 11 + k));
  const values = {};
  for (const p of qs) { const d = at(p).get(cert); if (!d) continue;
    for (const m of METRICS) { const v = m.id === "pd" ? (d.LNLSGR > 0 ? (100 * d.P3LNLS) / d.LNLSGR : d.LNLSGR === 0 && d.P3LNLS === 0 ? 0 : undefined) : d[m.f]; if (Number.isFinite(v)) (values[m.id] ||= {})[period(p)] = v; } }
  let out = null;
  if (METRICS.filter((m) => Number.isFinite(values[m.id]?.[period(q)])).length === METRICS.length) { const r = readInstitution(values, METRICS, qs.map(period)); out = Number.isFinite(r.ohi[period(q)]) ? r.ohi[period(q)] : null; }
  finCache.set(key, out); return out;
}

// ── D2 / D3, with the reference fixed on 2006–2014 ──
const inputsAt = new Map();
function inputs(q) {
  if (inputsAt.has(q)) return inputsAt.get(q);
  const now = at(q), yr = at(qOf(qIdx(q) - 4));
  const x = { growth: new Map(), efficiency: new Map(), ncl: new Map(), lev: new Map() };
  for (const [cert, d] of now) {
    const a0 = yr.get(cert)?.ASSET; if (d.ASSET > 0 && a0 > 0) x.growth.set(cert, (d.ASSET / a0 - 1) * 100);
    if (Number.isFinite(d.EEFFR) && d.EEFFR > 0 && d.EEFFR < 500) x.efficiency.set(cert, d.EEFFR);
    if (Number.isFinite(d.NCLNLSR) && d.NCLNLSR >= 0) x.ncl.set(cert, d.NCLNLSR);
    if (Number.isFinite(d.RBC1AAJ) && d.RBC1AAJ > 0 && d.RBC1AAJ < 100) x.lev.set(cert, d.RBC1AAJ);
  }
  inputsAt.set(q, x); return x;
}
const REF_QS = Array.from({ length: 36 }, (_, k) => qOf(qIdx("20060331") + k));   // 2006 Q1 – 2014 Q4
let REF = null;
const refOf = () => {
  if (REF) return REF;
  const pool = { growth: [], efficiency: [], ncl: [], lev: [] };
  for (const q of REF_QS) { const x = inputs(q); for (const k of Object.keys(pool)) for (const v of x[k].values()) pool[k].push(v); }
  REF = Object.fromEntries(Object.entries(pool).map(([k, v]) => { v.sort((a, b) => a - b); const qq = (p) => v[Math.floor((v.length - 1) * p)]; return [k, { median: qq(0.5), scale: (qq(0.75) - qq(0.25)) / 1.349 }]; }));
  return REF;
};
// The in-sample reference, in the shipped module's shape (its keys: growth, efficiency, loanQuality, capital).
const refShaped = () => { const r = refOf(); return { growth: r.growth, efficiency: r.efficiency, loanQuality: r.ncl, capital: r.lev, complaints: ORG.ORG_REF.complaints }; };
let ENF = null;
// --fdic: D3 also counts the FDIC's own enforcement orders (scripts/operational/data/fdic-enforcement-orders.csv).
const WITH_FDIC = args.includes("--fdic");
const enf = () => (ENF ||= SRC.enforcement(CACHE, SRC.fdicInstitutions(CACHE), WITH_FDIC));
const dCache = new Map();
/** D2's reading (momentum only) and D3's (momentum minus enforcement), for a bank at a quarter. */
function dScores(cert, q) {
  const key = `${cert}|${q}`; if (dCache.has(key)) return dCache.get(key);
  const x = inputs(q);
  const r = ORG.orgScore({ growth: x.growth.get(cert), efficiency: x.efficiency.get(cert), loanQuality: x.ncl.get(cert), capital: x.lev.get(cert) }, refShaped());
  let out = null;
  if (r.score !== null) {
    const a = SRC.countBefore(enf().byCert.get(cert), q, 24);
    out = { d2: r.score, d3: Math.round(clamp(100 * r.momentum - 50 * Math.min(1, Math.min(a, 2) / 2))), actions: a };
  }
  dCache.set(key, out); return out;
}
let CUTS = null;   // [weak below, healthy from], fixed in sample
const cutMap = (v) => ORG.stageMap(v, { weak: CUTS[0], healthy: CUTS[1] });
const OH_METRIC = [{ id: "oh", name: "Organisational Health", driver: "operations", good: 100, bad: 0 }];
const stCache = new Map();
function stateOf(cert, q, which) {
  const key = `${which}|${cert}|${q}`; if (stCache.has(key)) return stCache.get(key);
  const qs = Array.from({ length: 15 }, (_, k) => qOf(qIdx(q) - 14 + k));
  const raw = qs.map((p) => dScores(cert, p)?.[which]);
  const ser = {};
  for (let i = 3; i < qs.length; i++) { const xs = raw.slice(i - 3, i + 1); if (xs.every(Number.isFinite)) ser[period(qs[i])] = Math.round(cutMap(xs.reduce((a, b) => a + b, 0) / 4)); }
  const ps = qs.slice(3).map(period);
  let st = null;
  if (Number.isFinite(ser[ps.at(-1)]) && engine.statesOk(ps.filter((p) => Number.isFinite(ser[p])))) st = readInstitution({ oh: ser }, OH_METRIC, ps).state ?? null;
  // D3 equals D2 wherever no action falls in the run: reuse D2's state.
  stCache.set(key, st); return st;
}

// ── rows: every failure, at 1–8 quarters before (its own), and up to 50 controls at 1, 2, 4 and 8 ──
const h = (s) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0; };
const rows = [];
const rowOf = (cert, d, q, qa, isFailed, f, k) => {
  if (!d || !Number.isFinite(d.ASSET)) return null;
  const op = opOf(d, at(qa).get(cert)); if (op === null) return null;
  const ds = dScores(cert, q); if (!ds) return null;
  const fin = financialAt(cert, q); if (fin === null) return null;
  return { k, q, cert, failed: isFailed, caseOf: isFailed ? undefined : f.CERT, period: isoOf(f.FAILDATE) < SPLIT ? "in" : "out", fin, avg: (fin + op) / 2, d2: ds.d2, d3: ds.d3, actions: ds.actions };
};
let done = 0;
for (const f of failures) {
  const last = lastBefore(f.FAILDATE);
  for (const k of WARN) {
    const qi = last - (k - 1), q = qOf(qi), qa = qOf(qi - 4);
    if (qIdx(q) - 11 < qIdx("20030331")) continue;
    let now; try { now = at(q).get(f.CERT); } catch { continue; }
    const r = rowOf(f.CERT, now, q, qa, true, f, k); if (!r) continue;
    rows.push(r);
    if (!KS.includes(k)) continue;
    const b = band(now.ASSET);
    const pool = [...at(q).values()].filter((d) => !failed.has(d.CERT) && Number.isFinite(d.ASSET) && band(d.ASSET) === b).sort((x, y) => h(`${x.CERT}-${q}-${f.CERT}`) - h(`${y.CERT}-${q}-${f.CERT}`));
    let n = 0; for (const d of pool) { if (n >= CONTROLS) break; const c = rowOf(d.CERT, d, q, qa, false, f, k); if (c) { rows.push(c); n++; } }
  }
  if (++done % 50 === 0) log(`failures read: ${done} of ${failures.length} · rows ${rows.length}`);
}
log(`rows ${rows.length}`);

// ── fix the cut points and thresholds on the in-sample period ──
const quant = (xs, p) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); return v[Math.floor((v.length - 1) * p)]; };
const inCtl = rows.filter((r) => r.period === "in" && !r.failed);
CUTS = [quant(inCtl.map((r) => r.d2), 0.15), quant(inCtl.map((r) => r.d2), 0.5)];
log(`cut points (in sample): weak below ${CUTS[0]}, healthy from ${CUTS[1]} · shipped ${JSON.stringify(ORG.ORG_CUTS)}`);
log(`reference (in sample): ${JSON.stringify(refShaped())} · shipped ${JSON.stringify(ORG.ORG_REF)}`);
const SCORES = {
  avg: { label: "Plain average (financial + operating)", get: (r) => r.avg },
  fin: { label: "Financial alone", get: (r) => r.fin },
  d2: { label: "D2: momentum (growth, efficiency, loan quality, capital), stages", get: (r) => r.d2, state: "d2" },
  d3: { label: `D3: D2 minus enforcement (${WITH_FDIC ? "FDIC, " : ""}OCC, Fed), stages`, get: (r) => r.d3, state: "d3" },
};
const TH = Object.fromEntries(Object.entries(SCORES).map(([id, S]) => [id, quant(inCtl.map(S.get), 0.2)]));
log(`flag thresholds (in sample, 20th percentile of surviving banks): ${JSON.stringify(TH)}`);
let sdone = 0;
for (const r of rows) {
  r.s2 = stateOf(r.cert, r.q, "d2");
  r.s3 = dHasActions(r.cert, r.q) ? stateOf(r.cert, r.q, "d3") : r.s2;
  if (++sdone % 20000 === 0) log(`states ${sdone} of ${rows.length}`);
}
function dHasActions(cert, q) { for (let i = 0; i < 15; i++) if (dScores(cert, qOf(qIdx(q) - i))?.actions) return true; return false; }
const bad = (s) => s === "Drift" || s === "Distress";
const flagged = (id, r) => SCORES[id].get(r) <= TH[id] || (SCORES[id].state === "d2" && bad(r.s2)) || (SCORES[id].state === "d3" && bad(r.s3));

function auc(cases, ctrls) { if (!cases.length || !ctrls.length) return null; let s = 0; for (const a of cases) for (const b of ctrls) s += a < b ? 1 : a === b ? 0.5 : 0; return s / (cases.length * ctrls.length); }
const r2 = (x) => (x === null || x === undefined ? null : Math.round(x * 100) / 100);
const median = (xs) => { const v = [...xs].sort((a, b) => a - b), n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
const report = { failures: { all: failures.length }, controlsPerFailure: CONTROLS, cuts: CUTS, thresholds: TH, ref: refOf(), byScore: {} };
const sets = { in: (r) => r.period === "in", out: (r) => r.period === "out", all: () => true };
for (const [pid, inP] of Object.entries(sets)) {
  const fails = new Set(rows.filter((r) => r.failed && r.k === 1 && inP(r)).map((r) => r.cert));
  report.failures[pid] = { withRowAt1q: fails.size, withAnyRow: new Set(rows.filter((r) => r.failed && inP(r)).map((r) => r.cert)).size };
}
for (const [id, S] of Object.entries(SCORES)) {
  const o = { label: S.label };
  for (const [pid, inP] of Object.entries(sets)) {
    const aucs = {}, fa = [];
    for (const k of KS) {
      const rs = rows.filter((r) => r.k === k && inP(r)), cs = rs.filter((r) => r.failed), ct = rs.filter((r) => !r.failed);
      aucs[k] = { auc: r2(auc(cs.map(S.get), ct.map(S.get))), failed: cs.length, survived: ct.length };
      if (ct.length) fa.push(ct.filter((r) => flagged(id, r)).length / ct.length);
    }
    const certs = [...new Set(rows.filter((r) => r.failed && inP(r)).map((r) => r.cert))];
    const fl = new Map(); for (const r of rows) if (r.failed && inP(r) && flagged(id, r)) { if (!fl.has(r.cert)) fl.set(r.cert, new Set()); fl.get(r.cert).add(r.k); }
    const warn = certs.map((c) => { let n = 0; while (fl.get(c)?.has(n + 1)) n++; return n; });
    o[pid] = { auc: aucs, medianWarning: median(warn), flaggedAtAll: warn.filter((x) => x > 0).length, failedBanks: certs.length, falseAlarm: r2(fa.reduce((a, b) => a + b, 0) / (fa.length || 1)) };
  }
  report.byScore[id] = o;
}
// coverage of enforcement in the rows
{
  const cov = (inP) => { const f = new Set(), s = new Set(); for (const r of rows) if (inP(r) && r.actions > 0) (r.failed ? f : s).add(r.cert); return { failedWith: f.size, survivedWith: s.size, failedTotal: new Set(rows.filter((r) => r.failed && inP(r)).map((r) => r.cert)).size, survivedTotal: new Set(rows.filter((r) => !r.failed && inP(r)).map((r) => r.cert)).size }; };
  report.enforcement = { ...enf().stats, in: cov(sets.in), out: cov(sets.out) };
}
// ── today: D2/D3 stage shares and persistence, with the in-sample settings ──
{
  const LAST = "20260930", PS = Array.from({ length: 18 }, (_, k) => qOf(qIdx(LAST) - 17 + k));
  const SHOWN = { Growth: "Growth", Steady: "Stability", Drift: "Drift", Distress: "Decay", Turnaround: "Renewal" };
  report.today = {};
  for (const which of ["d2", "d3"]) {
    const runs = [...at(LAST).keys()].map((c) => {
      const raw = Array.from({ length: 21 }, (_, k) => qOf(qIdx(LAST) - 20 + k)).map((q) => dScores(c, q)?.[which]);
      const ser = {}; for (let i = 3; i < raw.length; i++) { const xs = raw.slice(i - 3, i + 1); if (xs.every(Number.isFinite)) ser[period(qOf(qIdx(LAST) - 20 + i))] = Math.round(cutMap(xs.reduce((a, b) => a + b, 0) / 4)); }
      if (!Number.isFinite(ser[period(LAST)])) return null;
      return H.lifeRun(engine, ser, PS.map(period), period(PS[0]), H.OP_BUFFER);
    }).filter(Boolean);
    const now = runs.map((r) => r[period(LAST)]).filter(Boolean);
    report.today[which] = { banks: now.length, mix: Object.fromEntries(Object.entries(SHOWN).map(([k, lab]) => [lab, Math.round((100 * now.filter((x) => x.state === k).length) / now.length)])), persistence: H.persistence(runs, PS.map(period)).slice(-4).map((x) => Math.round((1000 * x.kept) / x.n) / 10) };
    log(`today ${which}: ${JSON.stringify(report.today[which])}`);
  }
}
const f2 = (x) => (x === null ? "—" : x.toFixed(2));
console.log(`\nFailures: ${JSON.stringify(report.failures)} · cut points ${CUTS} · thresholds ${JSON.stringify(TH)}`);
console.log("| Score | in 1q | 2q | 4q | 8q | out 1q | 2q | 4q | 8q | all 1q | 2q | 4q | 8q | warning in/out/all | false alarm in/out/all |");
for (const o of Object.values(report.byScore)) console.log(`| ${o.label} | ${["in", "out", "all"].map((p) => KS.map((k) => f2(o[p].auc[k].auc)).join(" | ")).join(" | ")} | ${["in", "out", "all"].map((p) => o[p].medianWarning).join(" / ")} | ${["in", "out", "all"].map((p) => o[p].falseAlarm).join(" / ")} |`);
console.log(`enforcement: ${JSON.stringify(report.enforcement)}`);
if (OUT) writeFileSync(OUT, JSON.stringify(report, null, 1));
