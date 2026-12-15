// STAGE STABILITY BACK-TEST, US CREDIT UNIONS. Analysis only: writes nothing into the app.
//
// Question: which changes make credit-union stages (Growth, Stability (engine "Steady"), Drift, Decay (engine "Distress"),
// Renewal (engine "Turnaround")) steadier, with fewer big swings and fewer survivors flagged, while still catching failures
// early? Every setting is chosen on the 2009–2014 failures (in sample) and then scored on the 2015–2026 failures (unseen).
//
// Same data, failures and row design as scripts/operational/backtest-cu.mjs (the cached NCUA 5300 quarters, its matched
// failures in backtest-cu-failures.json, each failure at 1–8 quarters before, up to 50 never-failed controls of the same
// asset band in the same quarter at 1, 2, 4 and 8 quarters). Stages are computed with a fast re-implementation of the
// engine's rule (scripts/atlas/lib.mjs readInstitution → lib/synthesis/institutional.ts computeEmm): the band of the
// mapped rolling reading (82 healthy / 65 watch) and its change since the previous quarter (> +1 improving, < −1
// worsening), plus history.mjs lifeRun's buffer. `--validate N` checks it against the real engine on N rows.
//
//   node --experimental-strip-types --no-warnings scripts/operational/backtest-cu-stability.mjs <ops checkout> <cacheDir> \
//        [--json out.json] [--validate 2000]
// Needs <cacheDir>/derived (from backtest-cu.mjs) and <cacheDir>/derived-stab (backtest-cu-extra-accts.mjs, ACCT_551).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const E = await import("./backtest-eval.mjs");
const ORG = await import("../../lib/atlas/orgHealth.ts");

const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const OUT = opt("--json"), VALIDATE = Number(opt("--validate") || 0);
const pos = args.filter((a, k) => !a.startsWith("--") && !["--json", "--validate"].includes(args[k - 1]));
const OPS = resolve(pos[0] || "../ops-engine"), CACHE = resolve(pos[1] || "../cache/ncua");
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);
const SPLIT = "2015-01-01", KS = [1, 2, 4, 8], WARN = [1, 2, 3, 4, 5, 6, 7, 8], CONTROLS = 50;

// ── quarters ──
const qIdx = (p) => Number(p.slice(0, 4)) * 4 + Number(p.slice(5, 7)) / 3 - 1;
const qOf = (i) => `${Math.floor(i / 4)}-${String((i % 4 + 1) * 3).padStart(2, "0")}`;
const FIRST = "2004-03", LAST = "2026-09", Q0 = qIdx(FIRST), NQ = qIdx(LAST) - Q0 + 1;
const QUARTERS = Array.from({ length: NQ }, (_, k) => qOf(Q0 + k));
const endOf = (p) => new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0)).toISOString().slice(0, 10);
const ACCTS = ["ACCT_010", "ACCT_025B", "ACCT_041B", "ACCT_661A", "ACCT_997", "ACCT_550", "ACCT_671", "ACCT_115", "ACCT_117", "ACCT_350"];
const A = Object.fromEntries(ACCTS.map((a, i) => [a, i]));
const data = QUARTERS.map((p) => { const f = join(CACHE, "derived", `q-${p}.json`); if (!existsSync(f)) throw new Error(`missing ${f}: run backtest-cu.mjs first`); return JSON.parse(readFileSync(f, "utf8")); });
const extra = QUARTERS.map((p) => { const f = join(CACHE, "derived-stab", `x-${p}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; });
log(`quarters ${NQ}, ACCT_551 for ${extra.filter(Boolean).length}`);

// ── every credit union's raw inputs by quarter ──
const CUS = [...new Set(data.flatMap((d) => Object.keys(d)))];
const CI = new Map(CUS.map((c, i) => [c, i]));
const NC = CUS.length;
const mk = () => Array.from({ length: NC }, () => new Float64Array(NQ).fill(NaN));
const RAW = { assets: mk(), growth: mk(), efficiency: mk(), loanQuality: mk(), capital: mk(), roa: mk(), nco: mk(), ncoGross: mk(), finOk: mk(),
  // year-to-date flows, for trailing-four-quarter (TTM) versions
  ytdOpex: mk(), ytdRev: mk(), ytdNi: mk(), ytdNco: mk(), loans: mk() };
for (let t = 0; t < NQ; t++) {
  const months = Number(QUARTERS[t].slice(5, 7)), yearly = (x) => (x * 12) / months;
  const decT = t - months / 3; // the prior December's quarter index
  for (const [cu, v] of Object.entries(data[t])) {
    const i = CI.get(cu), n = (a) => v[A[a]], assets = n("ACCT_010"), loans = n("ACCT_025B");
    if (!(assets > 0)) continue;
    RAW.assets[i][t] = assets;
    const a0 = t >= 4 ? data[t - 4][cu]?.[A.ACCT_010] : undefined;
    if (a0 > 0) RAW.growth[i][t] = (assets / a0 - 1) * 100;
    const rev = n("ACCT_115") - n("ACCT_350") + n("ACCT_117");
    if (rev > 0 && Number.isFinite(n("ACCT_671"))) { const e = (100 * n("ACCT_671")) / rev; if (e > 0 && e < 500) RAW.efficiency[i][t] = e; }
    if (loans > 0 && n("ACCT_041B") >= 0) RAW.loanQuality[i][t] = (100 * n("ACCT_041B")) / loans;
    if (Number.isFinite(n("ACCT_997"))) { const c = (100 * n("ACCT_997")) / assets; if (c > -50 && c < 100) RAW.capital[i][t] = c; }
    // ROA: annualised YTD net income over average assets (this quarter and the prior December, as NCUA's FPR averages).
    const aDec = decT >= 0 ? data[decT][cu]?.[A.ACCT_010] : undefined, avgA = aDec > 0 ? (assets + aDec) / 2 : assets;
    if (Number.isFinite(n("ACCT_661A"))) { const r = (100 * yearly(n("ACCT_661A"))) / avgA; if (r > -50 && r < 50) RAW.roa[i][t] = r; }
    // Net charge-offs: (YTD charge-offs ACCT_550 − YTD recoveries ACCT_551), annualised, over average loans.
    const lDec = decT >= 0 ? data[decT][cu]?.[A.ACCT_025B] : undefined, avgL = lDec > 0 && loans > 0 ? (loans + lDec) / 2 : loans;
    const rec = extra[t]?.[cu]?.[0];
    if (avgL > 0 && Number.isFinite(n("ACCT_550"))) {
      RAW.ncoGross[i][t] = (100 * yearly(n("ACCT_550"))) / avgL;
      if (Number.isFinite(rec)) { const r = (100 * yearly(n("ACCT_550") - rec)) / avgL; if (r > -50 && r < 100) RAW.nco[i][t] = r; }
    }
    RAW.loans[i][t] = loans;
    if (Number.isFinite(n("ACCT_671"))) RAW.ytdOpex[i][t] = n("ACCT_671");
    RAW.ytdRev[i][t] = rev; RAW.ytdNi[i][t] = n("ACCT_661A");
    if (Number.isFinite(n("ACCT_550")) && Number.isFinite(rec)) RAW.ytdNco[i][t] = n("ACCT_550") - rec;
    // backtest-cu.mjs's row condition: Financial Health (as built) has a reading, i.e. all five of its ratios exist.
    RAW.finOk[i][t] = Number.isFinite(n("ACCT_661A")) && Number.isFinite(n("ACCT_997")) && loans > 0 && Number.isFinite(n("ACCT_041B")) && Number.isFinite(n("ACCT_550")) && Number.isFinite(n("ACCT_671")) ? 1 : 0;
  }
}
// Quarterly flows from year-to-date figures (Q1 = YTD; later quarters = YTD − previous YTD), summed over four quarters.
function ttm(ytd, i, t) {
  let s = 0;
  for (let k = 0; k < 4; k++) {
    const u = t - k; if (u < 0) return NaN;
    const m = Number(QUARTERS[u].slice(5, 7)), cur = ytd[i][u];
    if (!Number.isFinite(cur)) return NaN;
    if (m === 3) s += cur; else { const prev = ytd[i][u - 1]; if (!Number.isFinite(prev)) return NaN; s += cur - prev; }
  }
  return s;
}
const TTM = { efficiency: mk(), roa: mk(), nco: mk() };
for (let i = 0; i < NC; i++) for (let t = 4; t < NQ; t++) {
  if (!(RAW.assets[i][t] > 0)) continue;
  const op = ttm(RAW.ytdOpex, i, t), rv = ttm(RAW.ytdRev, i, t), ni = ttm(RAW.ytdNi, i, t), nc = ttm(RAW.ytdNco, i, t);
  if (rv > 0 && Number.isFinite(op)) { const e = (100 * op) / rv; if (e > 0 && e < 500) TTM.efficiency[i][t] = e; }
  const a4 = RAW.assets[i][t - 4], avgA = a4 > 0 ? (RAW.assets[i][t] + a4) / 2 : NaN;
  if (Number.isFinite(ni) && avgA > 0) { const r = (100 * ni) / avgA; if (r > -50 && r < 50) TTM.roa[i][t] = r; }
  const l4 = RAW.loans[i][t - 4], avgL = l4 > 0 && RAW.loans[i][t] > 0 ? (RAW.loans[i][t] + l4) / 2 : NaN;
  if (Number.isFinite(nc) && avgL > 0) { const r = (100 * nc) / avgL; if (r > -50 && r < 100) TTM.nco[i][t] = r; }
}
const AVG4 = {};
for (const id of ["efficiency", "loanQuality", "capital", "roa", "nco"]) {
  AVG4[id] = mk();
  for (let i = 0; i < NC; i++) for (let t = 0; t < NQ; t++) {
    if (!Number.isFinite(RAW[id][i][t])) continue;
    let s = 0, n = 0; for (let k = 0; k < 4 && t - k >= 0; k++) { const x = RAW[id][i][t - k]; if (Number.isFinite(x)) { s += x; n++; } }
    if (n >= 2) AVG4[id][i][t] = s / n;
  }
}
log(`credit unions ${NC}; inputs built`);

// ── failures (backtest-cu.mjs's match) and rows ──
const FAILS = JSON.parse(readFileSync(new URL("./backtest-cu-failures.json", import.meta.url), "utf8")).failures;
const failed = new Set(FAILS.map((f) => f.cu));
const lastBefore = (date) => { let i = Q0; while (i + 1 <= qIdx(LAST) && endOf(qOf(i + 1)) < date) i++; return i - Q0; };
const BAND = (a) => (a < 1e7 ? "<10M" : a < 1e8 ? "10-100M" : a < 1e9 ? "100M-1B" : a < 1e10 ? "1-10B" : ">10B");
// The baseline score decides whether a row exists (as backtest-cu.mjs's rowOf); every variant is scored on the same rows.
const DIRS = { growth: "higher", efficiency: "lower", loanQuality: "lower", capital: "higher", roa: "higher", nco: "lower" };
const REF_T = QUARTERS.map((p, t) => [p, t]).filter(([p]) => p >= "2006-03" && p <= "2014-12").map(([, t]) => t);
function refOf(src) {
  const out = {};
  for (const [id, arr] of Object.entries(src)) { const pool = []; for (let i = 0; i < NC; i++) for (const t of REF_T) { const x = arr[i][t]; if (Number.isFinite(x)) pool.push(x); } out[id] = E.refOfPool(pool); }
  return out;
}
/** A variant's quarterly score for every credit union and quarter (Int16, −1 = none). */
function scoresOf(src, ref, min) {
  const ids = Object.keys(src), out = Array.from({ length: NC }, () => new Int16Array(NQ).fill(-1));
  for (let i = 0; i < NC; i++) for (let t = 0; t < NQ; t++) {
    let s = 0, n = 0;
    for (const id of ids) { const v = E.scaledBy(src[id][i][t], ref[id], DIRS[id]); if (Number.isFinite(v)) { s += v; n++; } }
    if (n >= min) out[i][t] = Math.round((100 * s) / n);
  }
  return out;
}
const BASE_SRC = { growth: RAW.growth, efficiency: RAW.efficiency, loanQuality: RAW.loanQuality, capital: RAW.capital };
const BASE_REF = refOf(BASE_SRC);
const BASE_SCORE = scoresOf(BASE_SRC, BASE_REF, 3);
// Check: the shipped orgScore gives the same reading.
{ let n = 0, bad = 0; for (let i = 0; i < NC; i += 37) for (let t = 0; t < NQ; t += 5) { const r = ORG.orgScore({ growth: RAW.growth[i][t], efficiency: RAW.efficiency[i][t], loanQuality: RAW.loanQuality[i][t], capital: RAW.capital[i][t] }, { ...BASE_REF }, ORG.ORG_CU_INPUTS).score; const m = BASE_SCORE[i][t] < 0 ? null : BASE_SCORE[i][t]; n++; if (r !== m && !(r === null && m === null)) bad++; } log(`orgScore check: ${bad} of ${n} differ`); }

const rows = [];
const rowOk = (i, t) => RAW.finOk[i][t] === 1 && BASE_SCORE[i][t] >= 0;
for (const f of FAILS) {
  const last = lastBefore(f.date), fi = CI.get(f.cu), period = f.date < SPLIT ? "in" : "out";
  for (const k of WARN) {
    const t = last - (k - 1); if (QUARTERS[t] < "2006-12") continue;
    if (!data[t][f.cu] || !rowOk(fi, t)) continue;
    rows.push({ k, t, i: fi, failed: true, period, cu: f.cu, date: f.date, type: f.type });
    if (!KS.includes(k)) continue;
    const b = BAND(data[t][f.cu][A.ACCT_010]), q = QUARTERS[t];
    const pool = Object.entries(data[t]).filter(([cu, v]) => !failed.has(cu) && v[A.ACCT_010] > 0 && BAND(v[A.ACCT_010]) === b).map(([cu]) => cu).sort((x, y) => E.h(`${x}-${q}-${f.cu}`) - E.h(`${y}-${q}-${f.cu}`));
    let n = 0; for (const cu of pool) { if (n >= CONTROLS) break; const ci = CI.get(cu); if (rowOk(ci, t)) { rows.push({ k, t, i: ci, failed: false, period, cu, caseOf: f.cu }); n++; } }
  }
}
log(`rows ${rows.length} (backtest-cu.mjs had 37877) · failures ${FAILS.length}: in ${FAILS.filter((f) => f.date < SPLIT).length}, out ${FAILS.filter((f) => f.date >= SPLIT).length}`);

// ── the stage engine, fast (validated against scripts/atlas/lib.mjs with --validate) ──
const SEV = { Distress: 2, Drift: 1 };
const LEVEL = { Growth: 0, Steady: 1, Drift: 2, Turnaround: 2, Distress: 3 };
const rawState = (m, mp) => { const slope = mp === null ? 0 : m - mp; return m >= 82 ? (slope > 1 ? "Growth" : "Steady") : m >= 65 ? (slope < -1 ? "Drift" : "Steady") : slope > 1 ? "Turnaround" : "Distress"; };
const clamp = (x) => Math.max(0, Math.min(100, x));
/** One credit union's stage at every quarter: rolling `roll`-quarter average of the score, mapped (stageMap) with `cuts`,
 *  the engine's rule, history.mjs lifeRun's buffer, then the floor (from the quarterly score, or `floorOn` "roll"). */
function stageRun(score, v) {
  const out = new Array(NQ).fill(null), mapped = new Array(NQ).fill(null), rolled = new Array(NQ).fill(null);
  for (let t = v.roll - 1; t < NQ; t++) { let s = 0, ok = true; for (let k = 0; k < v.roll; k++) { const x = score[t - k]; if (x < 0) { ok = false; break; } s += x; } if (ok) { rolled[t] = s / v.roll; mapped[t] = Math.round(ORG.stageMap(s / v.roll, { weak: v.cuts[0], healthy: v.cuts[1] })); } }
  let first = -1, mp = null, prev = null;
  for (let t = 0; t < NQ; t++) {
    const m = mapped[t];
    if (m === null) { prev = null; continue; }
    if (first < 0) first = t;
    let st = null;
    // statesOk: three years of readings (the first reading at least 11 quarters back).
    if (t - first >= 11) {
      st = rawState(m, mp);
      if (prev && st !== prev && v.buffer) for (const d of [-v.buffer, v.buffer]) if (rawState(clamp(m + d), mp) === prev) { st = prev; break; }
    }
    mp = m; prev = st; out[t] = st;
  }
  // the floor (orgHealth.ts flooredStage): never better than the floor allows; no stage stays no stage.
  const floorWas = new Array(NQ).fill(null);
  if (v.floor) for (let t = 0; t < NQ; t++) {
    if (!out[t]) continue;
    const x = v.floorOn === "roll" ? rolled[t] : v.floorOn === "roll2" ? (score[t] >= 0 && score[t - 1] >= 0 ? (score[t] + score[t - 1]) / 2 : null) : score[t] >= 0 ? score[t] : null;
    if (x === null) continue;
    // floorHyst: once the floor has applied, it stays until the score is `floorHyst` points clear of its line.
    const h = v.floorHyst || 0, was = t > 0 ? floorWas[t - 1] : null;
    const f = x < v.floor.decay || (was === "Distress" && x < v.floor.decay + h) ? "Distress" : x < v.floor.drift || (was && x < v.floor.drift + h) ? "Drift" : null;
    floorWas[t] = f;
    if (f && SEV[f] > (SEV[out[t]] ?? 0)) out[t] = f;
  }
  return { stage: out, rolled };
}

// ── evaluation ──
const auc = (a, b) => { let s = 0; for (const x of a) for (const y of b) s += x > y ? 1 : x === y ? 0.5 : 0; return a.length && b.length ? s / (a.length * b.length) : null; };
const r3 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);
const PERIOD_T = { in: [qIdx("2009-03") - Q0, qIdx("2014-12") - Q0], out: [qIdx("2015-03") - Q0, NQ - 1], recent: [NQ - 8, NQ - 1] };
function stability(stages, keep, [t0, t1]) {
  let pairs = 0, same = 0, big = 0, flagged = 0, n = 0; const trans = {};
  for (let i = 0; i < NC; i++) {
    if (!keep(i)) continue; const s = stages[i]; if (!s) continue;
    for (let t = Math.max(1, t0); t <= t1; t++) {
      const a = s[t - 1], b = s[t]; if (!a || !b) continue;
      if (!keep(i, t)) continue;
      pairs++; if (a === b) same++; else { trans[`${a}>${b}`] = (trans[`${a}>${b}`] || 0) + 1; if (Math.abs(LEVEL[a] - LEVEL[b]) >= 2) big++; }
    }
    for (let t = t0; t <= t1; t++) if (s[t] && keep(i, t)) { n++; if (SEV[s[t]]) flagged++; }
  }
  return { pairs, persistence: r3(same / pairs), bigSwings: r3(big / pairs), bigSwingsOfChanges: r3(big / (pairs - same)), changesPerYear: r3((4 * (pairs - same)) / pairs), flaggedShare: r3(flagged / n), topChanges: Object.entries(trans).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, c]) => [k, r3(c / pairs)]) };
}
function evaluate(stages, score, minAssets = 0) {
  const big = (i, t) => !(RAW.assets[i][t] < minAssets);
  const sev = (r) => SEV[stages[r.i]?.[r.t]] ?? 0, sc = (r) => score[r.i][r.t];
  const out = {};
  for (const per of ["in", "out"]) {
    const P = rows.filter((r) => r.period === per && big(r.i, r.t)), o = {};
    const risk = (r) => sev(r) * 1000 + (sc(r) >= 0 ? 100 - sc(r) : 0);
    for (const k of [1, 4]) { const rs = P.filter((r) => r.k === k); o[`auc${k}`] = r3(auc(rs.filter((r) => r.failed).map(risk), rs.filter((r) => !r.failed).map(risk))); o[`scoreAuc${k}`] = r3(auc(rs.filter((r) => r.failed && sc(r) >= 0).map((r) => -sc(r)), rs.filter((r) => !r.failed && sc(r) >= 0).map((r) => -sc(r)))); }
    const f1 = P.filter((r) => r.failed && r.k === 1);
    o.failures = new Set(P.filter((r) => r.failed).map((r) => r.cu)).size; o.failuresAt1 = f1.length;
    o.catch1 = r3(f1.filter((r) => sev(r) >= 1).length / f1.length);
    o.decay1 = r3(f1.filter((r) => sev(r) >= 2).length / f1.length);
    const ctl = P.filter((r) => !r.failed);
    o.survivorsFlagged = r3(ctl.filter((r) => sev(r) >= 1).length / ctl.length); o.survivorsDecay = r3(ctl.filter((r) => sev(r) >= 2).length / ctl.length);
    const fl = new Map(); for (const r of P) if (r.failed && sev(r) >= 1) { if (!fl.has(r.cu)) fl.set(r.cu, new Set()); fl.get(r.cu).add(r.k); }
    const ids = [...new Set(P.filter((r) => r.failed).map((r) => r.cu))];
    const run = ids.map((c) => { let n = 0; while (fl.get(c)?.has(n + 1)) n++; return n; });
    o.medianWarning = E.median(run); o.medianWarningFlaggedOnly = E.median(run.filter((x) => x > 0)); o.flaggedFailures = run.filter((x) => x > 0).length; o.warned4plus = r3(run.filter((x) => x >= 4).length / run.length); o.neverFlagged = ids.filter((c) => !fl.has(c)).length;
    o.neverFlaggedIds = ids.filter((c) => !fl.has(c));
    out[per] = o;
  }
  const survivor = (i, t) => !failed.has(CUS[i]) && (t === undefined || big(i, t));
  out.stability = { in: stability(stages, survivor, PERIOD_T.in), out: stability(stages, survivor, PERIOD_T.out), recentAll: stability(stages, (i, t) => t === undefined || big(i, t), PERIOD_T.recent) };
  return out;
}

// ── variants ──
const inCtl = rows.filter((r) => r.period === "in" && !r.failed);
const pctOf = (score, x) => inCtl.filter((r) => score[r.i][r.t] >= 0 && score[r.i][r.t] < x).length / inCtl.filter((r) => score[r.i][r.t] >= 0).length;
const qAt = (score, p) => E.quant(inCtl.map((r) => score[r.i][r.t]).filter((x) => x >= 0), p);
const BASE_CUTS = [qAt(BASE_SCORE, 0.15), qAt(BASE_SCORE, 0.5)];
// The shared floor 30/25 as shares of in-sample survivors' readings, so a variant with another score gets the same strictness.
const FLOOR_P = { drift: pctOf(BASE_SCORE, 30), decay: pctOf(BASE_SCORE, 25) };
log(`cut points ${BASE_CUTS} (shipped 32/49) · floor 30/25 = in-sample survivors' p${(100 * FLOOR_P.drift).toFixed(1)} / p${(100 * FLOOR_P.decay).toFixed(1)}`);
const scoreCache = new Map();
function scoreFor(v) {
  const key = `${v.inputs.join(",")}|${v.smooth}|${v.nco || "net"}`;
  if (scoreCache.has(key)) return scoreCache.get(key);
  const src = {};
  for (const id of v.inputs) {
    const base = id === "nco" && v.nco === "gross" ? RAW.ncoGross : RAW[id];
    src[id] = id === "growth" ? RAW.growth : v.smooth === "avg4" ? AVG4[id] : v.smooth === "ttm" ? (TTM[id] || AVG4[id]) : base;
  }
  const ref = refOf(src), score = v.inputs.join() === BASE.inputs.join() && v.smooth === "none" ? BASE_SCORE : scoresOf(src, ref, v.inputs.length - 1);
  const r = { score, ref }; scoreCache.set(key, r); return r;
}
const BASE = { inputs: ["growth", "efficiency", "loanQuality", "capital"], smooth: "none", roll: 4, cutsP: [0.15, 0.5], buffer: 3, floor: "shared", floorOn: "raw" };
function run(v0) {
  const v = { ...BASE, ...v0 };
  const { score, ref } = scoreFor(v);
  const cuts = v.cuts || (score === BASE_SCORE && v.cutsP[0] === 0.15 && v.cutsP[1] === 0.5 ? BASE_CUTS : [qAt(score, v.cutsP[0]), qAt(score, v.cutsP[1])]);
  let floor = null;
  if (v.floor === "shared") floor = score === BASE_SCORE ? { drift: 30, decay: 25 } : { drift: qAt(score, FLOOR_P.drift), decay: qAt(score, FLOOR_P.decay) };
  else if (v.floor && typeof v.floor === "object" && "decayP" in v.floor) floor = { drift: v.floor.drift === "weak" ? cuts[0] : qAt(score, v.floor.driftP), decay: qAt(score, v.floor.decayP) };
  else if (v.floor) floor = v.floor;
  const vv = { ...v, cuts, floor };
  const stages = score.map((s) => stageRun(s, vv).stage);
  const res = evaluate(stages, score);
  const small = {}; for (const m of [1e7, 2e7]) small[m === 1e7 ? "without<10M" : "without<20M"] = evaluate(stages, score, m);
  return { id: v.id, label: v.label, settings: { inputs: v.inputs, smooth: v.smooth, roll: v.roll, cuts, buffer: v.buffer, floor, floorOn: v.floor ? v.floorOn : null }, ref: score !== BASE_SCORE ? ref : undefined, ...res, small, _stages: stages, _score: score };
}

// ── optional: check the fast stage rule against the real engine ──
if (VALIDATE) {
  const engine = await import(pathToFileURL(join(OPS, "scripts/atlas/lib.mjs")).href);
  const H = await import("./history.mjs");
  const OH = [{ id: "oh", name: "Organisational Health", driver: "operations", good: 100, bad: 0 }];
  const vv = { ...BASE, cuts: BASE_CUTS, floor: null };
  // (a) backtest-cu.mjs's stateOf (no buffer), on a sample of rows.
  let n = 0, same = 0; const fast0 = new Map();
  const sample = rows.filter((r, k) => E.h(`v${k}`) % Math.max(1, Math.floor(rows.length / VALIDATE)) === 0).slice(0, VALIDATE);
  for (const r of sample) {
    const ps = Array.from({ length: 12 }, (_, k) => r.t - 11 + k), ser = {};
    for (const t of ps) { if (t < 3) continue; const xs = [0, 1, 2, 3].map((k) => BASE_SCORE[r.i][t - k]); if (xs.every((x) => x >= 0)) ser[QUARTERS[t]] = Math.round(ORG.stageMap(xs.reduce((a, b) => a + b, 0) / 4, { weak: BASE_CUTS[0], healthy: BASE_CUTS[1] })); }
    const pq = ps.filter((t) => t >= 0).map((t) => QUARTERS[t]);
    let eng = null; if (Number.isFinite(ser[QUARTERS[r.t]]) && engine.statesOk(pq.filter((p) => Number.isFinite(ser[p])))) eng = engine.readInstitution({ oh: ser }, OH, pq).state ?? null;
    // the fast rule over the same 12-quarter window
    const sc = new Int16Array(NQ).fill(-1); for (let t = Math.max(0, r.t - 14); t <= r.t; t++) sc[t] = BASE_SCORE[r.i][t];
    const st = stageRun(sc, { ...vv, buffer: 0 }).stage[r.t];
    n++; if ((eng ?? null) === (st ?? null)) same++; else if (n - same <= 5) log(`  differs: cu ${r.cu} ${QUARTERS[r.t]} engine ${eng} fast ${st}`);
  }
  log(`validate (a) stateOf, no buffer: ${same}/${n} agree`);
  // (b) history.mjs lifeRun with buffer 3, over 2015–2026 for a sample of credit unions.
  const periods = QUARTERS.slice(qIdx("2012-03") - Q0);
  let m = 0, ok = 0; const cus = CUS.map((_, i) => i).filter((i) => E.h(`c${i}`) % 60 === 0).slice(0, Math.max(30, Math.round(VALIDATE / 40)));
  for (const i of cus) {
    const mapped = {}; for (const p of periods) { const t = QUARTERS.indexOf(p); const xs = [0, 1, 2, 3].map((k) => BASE_SCORE[i][t - k]); if (xs.every((x) => x >= 0)) mapped[p] = Math.round(ORG.stageMap(xs.reduce((a, b) => a + b, 0) / 4, { weak: BASE_CUTS[0], healthy: BASE_CUTS[1] })); }
    if (!Object.keys(mapped).length) continue;
    const lives = H.lifeRun(engine, mapped, periods, periods[3], 3);
    const sc = new Int16Array(NQ).fill(-1); for (let t = qIdx("2012-03") - Q0 - 3; t < NQ; t++) sc[t] = BASE_SCORE[i][t];
    const fast = stageRun(sc, { ...vv, buffer: 3 }).stage;
    for (const p of periods.slice(3)) { const t = QUARTERS.indexOf(p); m++; if ((lives[p]?.state ?? null) === (fast[t] ?? null)) ok++; }
  }
  log(`validate (b) lifeRun, buffer 3: ${ok}/${m} credit-union quarters agree`);
}

// ── the runs ──
const V = [];
const add = (id, label, v, group) => V.push({ id, label, group, ...v });
add("noFloor", "Current, no floor (reference)", { floor: null }, "reference");
add("baseline", "BASELINE: current + floor 30/25 (shipped path, buffer 3)", {}, "baseline");
add("noBufferFloor", "Back-test engine path (no buffer) + floor 30/25, as ORG_FLOOR_TEST", { buffer: 0 }, "reference");
add("noBufferNoFloor", "Back-test engine path (no buffer), no floor", { buffer: 0, floor: null }, "reference");
// 1. per-sector floor
for (const dp of [0.05, 0.1]) add(`floorWeak_p${dp * 100}`, `1. Floor: Drift below weak cut, Decay below survivors' p${dp * 100}`, { floor: { drift: "weak", decayP: dp } }, "1 floor");
for (const [d, x] of [[0.1, 0.05], [0.08, 0.04], [0.12, 0.06]]) add(`floor_p${d * 100}_p${x * 100}`, `1. Floor: Drift below p${d * 100}, Decay below p${x * 100} of survivors`, { floor: { driftP: d, decayP: x } }, "1 floor");
add("floorOnRoll", "1b. Floor 30/25 read on the rolling average, not the quarter", { floorOn: "roll" }, "1 floor");
add("floorHyst3", "1c. Floor 30/25 with a 3-point exit buffer (leaves Drift/Decay floor only at 33/28)", { floorHyst: 3 }, "1 floor");
add("floorHyst5", "1c. Floor 30/25 with a 5-point exit buffer", { floorHyst: 5 }, "1 floor");
add("floorOnRoll2", "1b. Floor 30/25 read on the two-quarter average", { floorOn: "roll2" }, "1 floor");
// 2. smoothed inputs
add("smoothAvg4", "2. Inputs averaged over 4 quarters (growth annual already)", { smooth: "avg4" }, "2 smoothing");
add("smoothTTM", "2b. Trailing-four-quarter flows (efficiency TTM; delinquency, capital 4q average)", { smooth: "ttm" }, "2 smoothing");
// 3. NCUA measures
add("plusRoa", "3. + ROA (annualised net income ÷ average assets)", { inputs: ["growth", "efficiency", "loanQuality", "capital", "roa"] }, "3 inputs");
add("plusNco", "3. + net charge-off ratio ((550−551) annualised ÷ average loans)", { inputs: ["growth", "efficiency", "loanQuality", "capital", "nco"] }, "3 inputs");
add("plusRoaNco", "3. + ROA + net charge-offs", { inputs: ["growth", "efficiency", "loanQuality", "capital", "roa", "nco"] }, "3 inputs");
add("plusNcoGross", "3. + gross charge-off ratio (550 alone, as briefed)", { inputs: ["growth", "efficiency", "loanQuality", "capital", "nco"], nco: "gross" }, "3 inputs");
add("roaForEff", "3. ROA in place of efficiency", { inputs: ["growth", "roa", "loanQuality", "capital"] }, "3 inputs");
// 5. other drivers
for (const b of [0, 5, 8]) if (b) add(`buffer${b}`, `5. Engine buffer ${b} points (shipped 3)`, { buffer: b }, "5 other");
add("roll6", "5. Rolling 6 quarters (shipped 4)", { roll: 6 }, "5 other");
add("roll5", "5. Rolling 5 quarters (shipped 4)", { roll: 5 }, "5 other");
add("roll8", "5. Rolling 8 quarters", { roll: 8 }, "5 other");
add("cuts10_50", "5. Cut points at survivors' p10/p50 (shipped p15/p50)", { cutsP: [0.1, 0.5] }, "5 other");
add("cuts15_40", "5. Cut points p15/p40 (healthy cut lower)", { cutsP: [0.15, 0.4] }, "5 other");
add("cuts15_30", "5. Cut points p15/p30 (healthy cut much lower)", { cutsP: [0.15, 0.3] }, "5 other");
const results = [];
for (const v of V) { const r = run(v); r.group = v.group; results.push(r); log(`${v.id}: in catch ${r.in.catch1} auc ${r.in.auc1}/${r.in.auc4} surv ${r.in.survivorsFlagged} · persist ${r.stability.in.persistence} big ${r.stability.in.bigSwings} | out catch ${r.out.catch1} auc ${r.out.auc1}/${r.out.auc4} surv ${r.out.survivorsFlagged} persist ${r.stability.out.persistence}`); }

// ── combinations: the in-sample winners of each family, then every pairing of them ──
const base = results.find((r) => r.id === "baseline");
const okIn = (r) => r.in.catch1 >= base.in.catch1 - 1e-9 && r.in.auc1 >= base.in.auc1 - 0.005 && r.in.auc4 >= base.in.auc4 - 0.005 && r.in.survivorsFlagged <= base.in.survivorsFlagged + 1e-9;
const better = (a, b) => (a.stability.in.persistence - b.stability.in.persistence) || (b.stability.in.bigSwings - a.stability.in.bigSwings);
const famBest = {};
for (const r of results.filter((r) => /^[1235]/.test(r.group))) { const g = r.group[0]; const stab = r.stability.in.persistence > base.stability.in.persistence || r.stability.in.bigSwings < base.stability.in.bigSwings; if (okIn(r) && stab && (!famBest[g] || better(r, famBest[g]) > 0)) famBest[g] = r; }
log(`in-sample winners by family: ${JSON.stringify(Object.fromEntries(Object.entries(famBest).map(([g, r]) => [g, r.id])))}`);
const vOf = (id) => V.find((v) => v.id === id);
// Combinations: every stability source (smoothing, longer rolling) with every floor that keeps or raises the catch, each
// cut-point setting and each input set that held its AUC in sample. A full grid, so no pairing is skipped; the pick is
// still made on in-sample results only (and with this many settings tried, a small in-sample edge is partly luck).
const cand = { stability: ["roll5", "roll6", "roll8", "smoothAvg4", "smoothTTM", "smoothAvg4+roll6", "smoothTTM+roll6", "smoothTTM+roll5"], floor: ["shared", "floorWeak_p5", "floorHyst3", "floorHyst5", "floor_p12_p6"], cuts: ["p15/50", "p15/40"], inputs: ["base", "roaForEff"] };
log(`combination grid: ${JSON.stringify(cand)}`);
const strip = ({ id, label, group, ...x }) => x;
const combos = [];
for (const st of cand.stability) for (const fl of cand.floor) for (const ct of cand.cuts) for (const inp of cand.inputs) {
  const v = Object.assign({}, ...st.split("+").map((id) => strip(vOf(id))));
  if (fl !== "shared") Object.assign(v, strip(vOf(fl)));
  if (ct === "p15/40") v.cutsP = [0.15, 0.4];
  if (inp === "roaForEff") v.inputs = vOf("roaForEff").inputs;
  const id = `combo:${[st, fl, ct, inp].join("|")}`; combos.push({ id, label: `Combination: ${[st, fl === "shared" ? "floor 30/25" : fl, `cuts ${ct}`, inp === "base" ? "4 inputs" : "ROA for efficiency"].join(" + ")}`, group: "combo", ...v });
}
log(`combinations to run: ${combos.length}`);
for (const v of combos) { const r = run(v); r.group = "combo"; results.push(r); }
const pass = results.filter((r) => r.id !== "baseline" && r.group !== "reference" && okIn(r));
const rec = pass.sort((a, b) => better(b, a))[0] || base;
log(`recommended (in-sample rule): ${rec.id}`);

// ── what drives instability (measured on the baseline) ──
function drivers() {
  const out = {};
  const st = base._stages, sc = base._score;
  // (a) changes by kind, surviving CUs, unseen period
  out.baselineTopChanges = base.stability.out.topChanges;
  // (b) how many stage changes the floor itself causes: compare with no floor
  const nf = results.find((r) => r.id === "noFloor");
  out.floorEffect = { persistenceIn: [nf.stability.in.persistence, base.stability.in.persistence], persistenceOut: [nf.stability.out.persistence, base.stability.out.persistence], bigSwingsOut: [nf.stability.out.bigSwings, base.stability.out.bigSwings] };
  // (c) seasonality: persistence by the quarter moved into, surviving CUs 2015–2026, and the quarterly score's move by quarter
  const byQ = { "03": [0, 0], "06": [0, 0], "09": [0, 0], "12": [0, 0] }, dScore = { "03": [], "06": [], "09": [], "12": [] };
  const inpQ = { efficiency: { "03": [], "06": [], "09": [], "12": [] }, loanQuality: { "03": [], "06": [], "09": [], "12": [] }, capital: { "03": [], "06": [], "09": [], "12": [] }, growth: { "03": [], "06": [], "09": [], "12": [] } };
  for (let i = 0; i < NC; i++) { if (failed.has(CUS[i])) continue; for (let t = PERIOD_T.out[0]; t <= PERIOD_T.out[1]; t++) {
    const m = QUARTERS[t].slice(5, 7);
    if (st[i][t] && st[i][t - 1]) { byQ[m][0]++; if (st[i][t] === st[i][t - 1]) byQ[m][1]++; }
    if (sc[i][t] >= 0 && sc[i][t - 1] >= 0 && E.h(`${i}${t}`) % 4 === 0) dScore[m].push(Math.abs(sc[i][t] - sc[i][t - 1]));
    if (E.h(`s${i}${t}`) % 8 === 0) for (const id of Object.keys(inpQ)) { const a = E.scaledBy(RAW[id][i][t], BASE_REF[id], DIRS[id]), b = E.scaledBy(RAW[id][i][t - 1], BASE_REF[id], DIRS[id]); if (Number.isFinite(a) && Number.isFinite(b)) inpQ[id][m].push(Math.abs(a - b) * 25); }
  } }
  out.persistenceByQuarterMovedInto = Object.fromEntries(Object.entries(byQ).map(([m, [n, k]]) => [m, r3(k / n)]));
  out.meanAbsScoreMoveByQuarter = Object.fromEntries(Object.entries(dScore).map(([m, xs]) => [m, r3(xs.reduce((a, b) => a + b, 0) / xs.length)]));
  // each input's share of the quarterly score's move (points of score: 25 × the scaled input's move, as each carries a quarter)
  out.meanAbsInputMovePoints = Object.fromEntries(Object.entries(inpQ).map(([id, o]) => [id, Object.fromEntries(Object.entries(o).map(([m, xs]) => [m, r3(xs.reduce((a, b) => a + b, 0) / xs.length)]))]));
  // (d) by size: persistence and flagged share by asset band, surviving CUs 2015–2026
  const bands = {};
  for (let i = 0; i < NC; i++) { if (failed.has(CUS[i])) continue; for (let t = PERIOD_T.out[0]; t <= PERIOD_T.out[1]; t++) { const a = st[i][t - 1], b = st[i][t]; if (!a || !b) continue; const bd = RAW.assets[i][t] < 1e7 ? "<10M" : RAW.assets[i][t] < 2e7 ? "10-20M" : RAW.assets[i][t] < 1e8 ? "20-100M" : RAW.assets[i][t] < 1e9 ? "100M-1B" : ">1B"; bands[bd] ||= { n: 0, kept: 0, big: 0, flagged: 0 }; bands[bd].n++; if (a === b) bands[bd].kept++; if (Math.abs(LEVEL[a] - LEVEL[b]) >= 2) bands[bd].big++; if (SEV[b]) bands[bd].flagged++; } }
  out.bySize = Object.fromEntries(Object.entries(bands).map(([k, o]) => [k, { pairs: o.n, persistence: r3(o.kept / o.n), bigSwings: r3(o.big / o.n), flagged: r3(o.flagged / o.n) }]));
  // (e) where the rolling reading sits: share of surviving CU-quarters within 3 mapped points of a band edge (65 or 82)
  return out;
}
const drv = drivers();
// small credit unions: how many would carry a lower-confidence label, latest quarter
const latestT = NQ - 1, nowCUs = CUS.map((_, i) => i).filter((i) => RAW.assets[i][latestT] > 0 && base._stages[i][latestT]);
const smallCount = { quarter: LAST, withStage: nowCUs.length, under10M: nowCUs.filter((i) => RAW.assets[i][latestT] < 1e7).length, under20M: nowCUs.filter((i) => RAW.assets[i][latestT] < 2e7).length };
const fmtNever = (r) => { const ids = r.out.neverFlaggedIds; const f = FAILS.filter((x) => ids.includes(x.cu)); return { count: ids.length, of: r.out.failures, withNoStageAtAnyLead: ids.filter((c) => rows.every((x) => x.cu !== c || !x.failed || !r._stages[x.i][x.t])).length, noReadingAt1q: ids.filter((c) => !rows.some((x) => x.cu === c && x.failed && x.k === 1)).length, byType: f.reduce((o, x) => ((o[x.type] = (o[x.type] || 0) + 1), o), {}), smallUnder10M: f.filter((x) => { const t = lastBefore(x.date); return RAW.assets[CI.get(x.cu)][t] < 1e7; }).length, scoreAt1: f.map((x) => { const t = lastBefore(x.date); const s = BASE_SCORE[CI.get(x.cu)][t]; return s >= 0 ? s : null; }) }; };
const clean = (r) => { const { _stages, _score, ...x } = r; for (const p of ["in", "out"]) delete x[p].neverFlaggedIds; for (const s of Object.values(x.small)) for (const p of ["in", "out"]) delete s[p].neverFlaggedIds; return x; };
const report = {
  run: new Date().toISOString().slice(0, 10), analysisOnly: true, split: SPLIT, quarters: [FIRST, LAST], rows: rows.length,
  failures: { in: FAILS.filter((f) => f.date < SPLIT).length, out: FAILS.filter((f) => f.date >= SPLIT).length },
  definitions: {
    catch1: "share of failed CUs (with a reading 1 quarter before) shown Drift or Decay then", auc: "stage-ranked AUC: Decay > Drift > other stages, ties broken by the quarterly score (lower = riskier)",
    survivorsFlagged: "share of matched surviving control rows (all leads 1,2,4,8) shown Drift or Decay", medianWarning: "median consecutive quarters shown Drift or worse, counting back from 1 quarter before failure (max 8)",
    persistence: "share of quarter-to-quarter pairs (both with a stage) keeping the same stage", bigSwings: "share of pairs moving two or more levels on Growth 0, Stability 1, Drift/Renewal 2, Decay 3 (includes every Growth↔Decay)",
    changesPerYear: "average number of stage changes per CU per year (4 × changes ÷ pairs)", stabilityWindows: "in: never-failed CUs 2009Q1–2014Q4; out: never-failed CUs 2015Q1–2026Q3; recentAll: every CU, transitions into the last 8 quarters (2024Q4–2026Q3)",
    selection: "recommended = highest in-sample persistence (then fewest big swings) among settings with in-sample catch ≥ baseline, AUC 1q and 4q ≥ baseline − 0.005, survivors flagged ≤ baseline",
  },
  cutsBaseline: BASE_CUTS, refBaseline: BASE_REF, sharedFloorAsPercentiles: FLOOR_P, smallCreditUnions: smallCount,
  instabilityDrivers: drv, familyWinners: Object.fromEntries(Object.entries(famBest).map(([g, r]) => [g, r.id])), combinationCandidates: cand,
  recommended: rec.id, noWarningUnseen: { baseline: fmtNever(base), recommended: fmtNever(rec) },
  results: results.map(clean),
};
const outFile = OUT || "/home/user/qa-files/cu-stability-test.json";
writeFileSync(outFile, JSON.stringify(report, null, 1) + "\n");
log(`wrote ${outFile}`);

// ── a printed table (stdout) ──
const noStage = Object.fromEntries(["in", "out"].map((p) => { const f1 = rows.filter((r) => r.failed && r.k === 1 && r.period === p); return [p, { failedAt1: f1.length, withoutStage: f1.filter((r) => !base._stages[r.i][r.t]).length }]; }));
report.failedAt1WithoutStage = noStage;
writeFileSync(outFile, JSON.stringify(report, null, 1) + "\n");
const pc = (x) => (x === null || x === undefined ? "—" : (100 * x).toFixed(1));
const f3 = (x) => (x === null || x === undefined ? "—" : x.toFixed(3));
const line = (r) => `| ${r.id} | ${pc(r.in.catch1)} | ${f3(r.in.auc1)} | ${f3(r.in.auc4)} | ${pc(r.in.survivorsFlagged)} | ${r.in.medianWarning} | ${pc(r.stability.in.persistence)} | ${pc(r.stability.in.bigSwings)} | ${f3(r.stability.in.changesPerYear)} || ${pc(r.out.catch1)} | ${f3(r.out.auc1)} | ${f3(r.out.auc4)} | ${pc(r.out.survivorsFlagged)} | ${r.out.medianWarning} | ${pc(r.stability.out.persistence)} | ${pc(r.stability.out.bigSwings)} | ${f3(r.stability.out.changesPerYear)} || ${pc(r.stability.recentAll.persistence)} | ${pc(r.stability.recentAll.bigSwings)} | ${f3(r.stability.recentAll.changesPerYear)} |`;
console.log("| variant | IN catch% | auc1 | auc4 | surv% | warn | persist% | big% | chg/yr || OUT catch% | auc1 | auc4 | surv% | warn | persist% | big% | chg/yr || RECENT persist% | big% | chg/yr |");
for (const r of results.filter((r) => r.group !== "combo")) console.log(line(r));
for (const r of results.filter((r) => r.group === "combo").sort((a, b) => better(b, a)).slice(0, 12)) console.log(line(r) + (okIn(r) ? " ✓" : ""));
console.log(`recommended ${rec.id}; failed at 1q without a stage (baseline): ${JSON.stringify(noStage)}`);
