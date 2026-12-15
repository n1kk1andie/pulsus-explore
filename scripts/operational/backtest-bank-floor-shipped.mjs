// BANK FLOOR ON THE SHIPPED STAGE PATH. Analysis only: writes nothing into the app.
// The bank rows of scripts/operational/backtest-oos.mjs (every FDIC failure 2008–2026 at 1–8 quarters before, up to 50
// surviving banks of the same size band in the same quarter at 1, 2, 4 and 8), with D2 (momentum only, as that back-test)
// staged the way build.mjs ships it: rolling four-quarter average → stageMap (cut points fixed in sample) → the engine,
// read with history.mjs lifeRun's buffer (OP_BUFFER = 3) → the floor (orgHealth.ts flooredRun: no stage stays no stage).
// The stage rule is a fast re-implementation of the engine's (as backtest-cu-stability.mjs), checked against the real
// engine with --validate N. Rows: backtest-oos.mjs's, except that its Financial Health condition (an engine reading with
// all seven ratios) is read as "all seven ratios present"; the row count is printed against its 112,764.
//
//   node --experimental-strip-types --no-warnings scripts/operational/backtest-bank-floor-shipped.mjs <ops checkout> <FDIC cache> \
//        [--json out.json] [--validate 2000] [--cu cu-stability-test.json]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const H = await import("./history.mjs");
const ORG = await import("../../lib/atlas/orgHealth.ts");
const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const OUT = opt("--json") || "/home/user/qa-files/bank-floor-shipped-path.json", VALIDATE = Number(opt("--validate") || 0), CUJSON = opt("--cu");
const pos = args.filter((a, k) => !a.startsWith("--") && !["--json", "--validate", "--cu"].includes(args[k - 1]));
const OPS = resolve(pos[0] || "../ops-engine"), CACHE = resolve(pos[1] || "../btcache");
const engine = await import(pathToFileURL(join(OPS, "scripts/atlas/lib.mjs")).href);
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);
const FROM = "2008-01-01", TO = "2026-12-31", SPLIT = "2015-01-01", KS = [1, 2, 4, 8], WARN = [1, 2, 3, 4, 5, 6, 7, 8], CONTROLS = 50;

// ── as backtest-oos.mjs ──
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
const finOk = (d) => ["ROA", "ROE", "EEFFR", "NCLNLSR", "NTLNLSR", "RBC1AAJ"].every((f) => Number.isFinite(d[f])) && (d.LNLSGR > 0 ? Number.isFinite((100 * d.P3LNLS) / d.LNLSGR) : d.LNLSGR === 0 && d.P3LNLS === 0);
const qIdx = (q) => Number(q.slice(0, 4)) * 4 + Number(q.slice(4, 6)) / 3 - 1;
const qOf = (i) => { const y = Math.floor(i / 4), m = (i % 4 + 1) * 3; return `${y}${String(m).padStart(2, "0")}${m === 3 || m === 12 ? "31" : "30"}`; };
const period = (q) => `${q.slice(0, 4)}-${q.slice(4, 6)}`;
const data = new Map();
const at = (q) => {
  if (!data.has(q)) { const f = join(CACHE, `${q}-bt.json`); if (!existsSync(f)) throw new Error(`not cached: ${f}`); data.set(q, new Map(JSON.parse(readFileSync(f, "utf8")).data.map((x) => [x.data.CERT, x.data]))); }
  return data.get(q);
};
const failures = JSON.parse(readFileSync(join(CACHE, "failures-2008.json"), "utf8")).data.map((x) => x.data);
const failed = new Set(failures.map((f) => f.CERT));
const isoOf = (d) => { const [m, dd, y] = d.split("/").map(Number); return `${y}-${String(m).padStart(2, "0")}-${String(dd).padStart(2, "0")}`; };
const lastBefore = (d) => { const [m, , y] = d.split("/").map(Number); const day = new Date(Date.UTC(y, m - 1, Number(d.split("/")[1]))); let i = y * 4 + Math.floor((m - 1) / 3) - 1; while (new Date(`${qOf(i + 1).slice(0, 4)}-${qOf(i + 1).slice(4, 6)}-${qOf(i + 1).slice(6)}T00:00:00Z`) < day) i++; return i; };

// ── D2 for every bank and quarter (reference fixed on 2006–2014, as backtest-oos.mjs) ──
const T0 = qIdx("20020930"), T1 = qIdx("20260930"), NQ = T1 - T0 + 1;   // growth needs the year before; the cache starts 2001 Q3
const QS = Array.from({ length: NQ }, (_, k) => qOf(T0 + k));
const inputsAt = QS.map((q) => {
  const now = at(q), yr = at(qOf(qIdx(q) - 4)), x = { growth: new Map(), efficiency: new Map(), ncl: new Map(), lev: new Map() };
  for (const [cert, d] of now) {
    const a0 = yr.get(cert)?.ASSET; if (d.ASSET > 0 && a0 > 0) x.growth.set(cert, (d.ASSET / a0 - 1) * 100);
    if (Number.isFinite(d.EEFFR) && d.EEFFR > 0 && d.EEFFR < 500) x.efficiency.set(cert, d.EEFFR);
    if (Number.isFinite(d.NCLNLSR) && d.NCLNLSR >= 0) x.ncl.set(cert, d.NCLNLSR);
    if (Number.isFinite(d.RBC1AAJ) && d.RBC1AAJ > 0 && d.RBC1AAJ < 100) x.lev.set(cert, d.RBC1AAJ);
  }
  return x;
});
const REF = (() => {
  const pool = { growth: [], efficiency: [], ncl: [], lev: [] };
  for (let t = 0; t < NQ; t++) { if (QS[t] < "20060331" || QS[t] > "20141231") continue; for (const k of Object.keys(pool)) for (const v of inputsAt[t][k].values()) pool[k].push(v); }
  return Object.fromEntries(Object.entries(pool).map(([k, v]) => { v.sort((a, b) => a - b); const qq = (p) => v[Math.floor((v.length - 1) * p)]; return [k, { median: qq(0.5), scale: (qq(0.75) - qq(0.25)) / 1.349 }]; }));
})();
const refShaped = { growth: REF.growth, efficiency: REF.efficiency, loanQuality: REF.ncl, capital: REF.lev, complaints: ORG.ORG_REF.complaints };
const CERTS = [...new Set(QS.flatMap((q) => [...at(q).keys()]))];
const CI = new Map(CERTS.map((c, i) => [c, i])), NC = CERTS.length;
const SCORE = Array.from({ length: NC }, () => new Int16Array(NQ).fill(-1));
for (let t = 0; t < NQ; t++) { const x = inputsAt[t]; for (const cert of at(QS[t]).keys()) { const r = ORG.orgScore({ growth: x.growth.get(cert), efficiency: x.efficiency.get(cert), loanQuality: x.ncl.get(cert), capital: x.lev.get(cert) }, refShaped); if (r.score !== null) SCORE[CI.get(cert)][t] = r.score; } }
log(`banks ${NC}, quarters ${QS[0]}–${QS.at(-1)}; reference ${JSON.stringify(REF)}`);

// ── rows ──
const h = (s) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0; };
const rows = [];
const rowOf = (cert, d, q, qa, isFailed, f, k) => {
  if (!d || !Number.isFinite(d.ASSET)) return null;
  if (opOf(d, at(qa).get(cert)) === null) return null;
  const t = qIdx(q) - T0, i = CI.get(cert); if (t < 0 || SCORE[i][t] < 0) return null;
  if (!finOk(d)) return null;
  return { k, t, i, cert, failed: isFailed, period: isoOf(f.FAILDATE) < SPLIT ? "in" : "out" };
};
for (const f of failures) {
  const last = lastBefore(f.FAILDATE);
  for (const k of WARN) {
    const qi = last - (k - 1), q = qOf(qi), qa = qOf(qi - 4);
    if (qIdx(q) - 11 < qIdx("20030331")) continue;
    if (qi > T1) continue;
    const now = at(q).get(f.CERT);
    const r = rowOf(f.CERT, now, q, qa, true, f, k); if (!r) continue;
    rows.push(r);
    if (!KS.includes(k)) continue;
    const b = band(now.ASSET);
    const pool = [...at(q).values()].filter((d) => !failed.has(d.CERT) && Number.isFinite(d.ASSET) && band(d.ASSET) === b).sort((x, y) => h(`${x.CERT}-${q}-${f.CERT}`) - h(`${y.CERT}-${q}-${f.CERT}`));
    let n = 0; for (const d of pool) { if (n >= CONTROLS) break; const c = rowOf(d.CERT, d, q, qa, false, f, k); if (c) { rows.push(c); n++; } }
  }
}
const quant = (xs, p) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); return v[Math.floor((v.length - 1) * p)]; };
const inCtl = rows.filter((r) => r.period === "in" && !r.failed);
const sc = (r) => SCORE[r.i][r.t];
const CUTS = [quant(inCtl.map(sc), 0.15), quant(inCtl.map(sc), 0.5)], TH = quant(inCtl.map(sc), 0.2);
log(`rows ${rows.length} (backtest-oos.mjs: 112764) · cut points ${CUTS} (shipped ${JSON.stringify(ORG.ORG_CUTS)}) · flag threshold ${TH} (backtest-oos: 35)`);

// ── stages (as backtest-cu-stability.mjs) ──
const SEV = { Distress: 2, Drift: 1 }, LEVEL = { Growth: 0, Steady: 1, Drift: 2, Turnaround: 2, Distress: 3 };
const rawState = (m, mp) => { const slope = mp === null ? 0 : m - mp; return m >= 82 ? (slope > 1 ? "Growth" : "Steady") : m >= 65 ? (slope < -1 ? "Drift" : "Steady") : slope > 1 ? "Turnaround" : "Distress"; };
function stageRun(score, v) {
  const out = new Array(NQ).fill(null), mapped = new Array(NQ).fill(null);
  for (let t = 3; t < NQ; t++) { let s = 0, ok = true; for (let k = 0; k < 4; k++) { const x = score[t - k]; if (x < 0) { ok = false; break; } s += x; } if (ok) mapped[t] = Math.round(ORG.stageMap(s / 4, { weak: CUTS[0], healthy: CUTS[1] })); }
  let first = -1, mp = null, prev = null;
  for (let t = 0; t < NQ; t++) {
    const m = mapped[t]; if (m === null) { prev = null; continue; }
    if (first < 0) first = t;
    let st = null;
    if (t - first >= 11) { st = rawState(m, mp); if (prev && st !== prev && v.buffer) for (const d of [-v.buffer, v.buffer]) if (rawState(clamp(m + d), mp) === prev) { st = prev; break; } }
    mp = m; prev = st; out[t] = st;
  }
  const was = new Array(NQ).fill(null);
  if (v.floor) for (let t = 0; t < NQ; t++) {
    if (!out[t] && !v.floorNoStage) continue;
    const x = score[t] >= 0 ? score[t] : null; if (x === null) continue;
    const hy = v.hyst || 0, w = t > 0 ? was[t - 1] : null;
    const f = x < v.floor.decay || (w === "Distress" && x < v.floor.decay + hy) ? "Distress" : x < v.floor.drift || (w && x < v.floor.drift + hy) ? "Drift" : null;
    was[t] = f;
    if (f && SEV[f] > (SEV[out[t]] ?? 0)) out[t] = f;
  }
  return out;
}

if (VALIDATE) {
  const OH = [{ id: "oh", name: "Organisational Health", driver: "operations", good: 100, bad: 0 }];
  let n = 0, same = 0;
  const step = Math.max(1, Math.floor(rows.length / VALIDATE));
  for (let k = 0; k < rows.length && n < VALIDATE; k += step) {
    const r = rows[k], ps = Array.from({ length: 12 }, (_, j) => r.t - 11 + j), ser = {};
    for (const t of ps) { if (t < 3) continue; const xs = [0, 1, 2, 3].map((j) => SCORE[r.i][t - j]); if (xs.every((x) => x >= 0)) ser[period(QS[t])] = Math.round(ORG.stageMap(xs.reduce((a, b) => a + b, 0) / 4, { weak: CUTS[0], healthy: CUTS[1] })); }
    const pq = ps.filter((t) => t >= 0).map((t) => period(QS[t]));
    let eng = null; if (Number.isFinite(ser[period(QS[r.t])]) && engine.statesOk(pq.filter((p) => Number.isFinite(ser[p])))) eng = engine.readInstitution({ oh: ser }, OH, pq).state ?? null;
    const s = new Int16Array(NQ).fill(-1); for (let t = Math.max(0, r.t - 14); t <= r.t; t++) s[t] = SCORE[r.i][t];
    n++; if ((eng ?? null) === (stageRun(s, { buffer: 0 })[r.t] ?? null)) same++;
  }
  log(`validate (a) no buffer: ${same}/${n} agree`);
  const periods = QS.slice(qIdx("20150331") - T0).map(period);
  let m = 0, ok = 0;
  for (const i of CERTS.map((_, i) => i).filter((i) => h(`b${i}`) % 80 === 0).slice(0, 60)) {
    const mapped = {}; for (const p of periods) { const t = QS.findIndex((q) => period(q) === p); const xs = [0, 1, 2, 3].map((j) => SCORE[i][t - j]); if (xs.every((x) => x >= 0)) mapped[p] = Math.round(ORG.stageMap(xs.reduce((a, b) => a + b, 0) / 4, { weak: CUTS[0], healthy: CUTS[1] })); }
    if (!Object.keys(mapped).length) continue;
    const lives = H.lifeRun(engine, mapped, periods, periods[3], H.OP_BUFFER);
    const s = new Int16Array(NQ).fill(-1); for (let t = qIdx("20150331") - T0 - 3; t < NQ; t++) s[t] = SCORE[i][t];
    const fast = stageRun(s, { buffer: H.OP_BUFFER });
    for (const p of periods.slice(3)) { const t = QS.findIndex((q) => period(q) === p); m++; if ((lives[p]?.state ?? null) === (fast[t] ?? null)) ok++; }
  }
  log(`validate (b) lifeRun buffer ${H.OP_BUFFER}: ${ok}/${m} agree`);
}

// ── evaluation ──
const auc = (a, b) => { let s = 0; for (const x of a) for (const y of b) s += x > y ? 1 : x === y ? 0.5 : 0; return a.length && b.length ? s / (a.length * b.length) : null; };
const r3 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);
const median = (xs) => { const v = [...xs].sort((a, b) => a - b), n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
const WIN = { in: [qIdx("20080331") - T0, qIdx("20141231") - T0], out: [qIdx("20150331") - T0, NQ - 1], recent: [NQ - 8, NQ - 1] };
function stability(st, keep, [t0, t1]) {
  let pairs = 0, same = 0, big = 0, fl = 0, n = 0;
  for (let i = 0; i < NC; i++) { if (!keep(i)) continue; for (let t = t0; t <= t1; t++) { const a = st[i][t - 1], b = st[i][t]; if (b) { n++; if (SEV[b]) fl++; } if (!a || !b) continue; pairs++; if (a === b) same++; else if (Math.abs(LEVEL[a] - LEVEL[b]) >= 2) big++; } }
  return { pairs, persistence: r3(same / pairs), bigSwings: r3(big / pairs), changesPerYear: r3((4 * (pairs - same)) / pairs), flaggedShare: r3(fl / n) };
}
function evaluate(st) {
  const sev = (r) => SEV[st[r.i][r.t]] ?? 0, out = {};
  for (const per of ["in", "out"]) {
    const P = rows.filter((r) => r.period === per), o = {}, risk = (r) => sev(r) * 1000 + 100 - sc(r);
    for (const k of KS) { const rs = P.filter((r) => r.k === k); o[`stageAuc${k}`] = r3(auc(rs.filter((r) => r.failed).map(risk), rs.filter((r) => !r.failed).map(risk))); o[`scoreAuc${k}`] = r3(auc(rs.filter((r) => r.failed).map((r) => -sc(r)), rs.filter((r) => !r.failed).map((r) => -sc(r)))); }
    const f1 = P.filter((r) => r.failed && r.k === 1);
    o.failures = new Set(P.filter((r) => r.failed).map((r) => r.cert)).size; o.failuresAt1 = f1.length; o.withoutStageAt1 = f1.filter((r) => !st[r.i][r.t]).length;
    o.catch1 = r3(f1.filter((r) => sev(r) >= 1).length / f1.length);
    const ctl = P.filter((r) => !r.failed);
    o.survivorsFlagged = r3(ctl.filter((r) => sev(r) >= 1).length / ctl.length);
    // backtest-oos.mjs's measures: flagged = score ≤ threshold or stage Drift/Decay; false alarm averaged over the leads.
    const both = (r) => sc(r) <= TH || sev(r) >= 1;
    o.falseAlarm = r3(KS.map((k) => { const c = ctl.filter((r) => r.k === k); return c.filter(both).length / c.length; }).reduce((a, b) => a + b, 0) / KS.length);
    const certs = [...new Set(P.filter((r) => r.failed).map((r) => r.cert))];
    const runOf = (fn) => { const m = new Map(); for (const r of P) if (r.failed && fn(r)) { if (!m.has(r.cert)) m.set(r.cert, new Set()); m.get(r.cert).add(r.k); } return certs.map((c) => { let n = 0; while (m.get(c)?.has(n + 1)) n++; return n; }); };
    o.medianWarningStage = median(runOf((r) => sev(r) >= 1)); o.medianWarningStageOrScore = median(runOf(both));
    o.neverFlaggedStage = runOf((r) => sev(r) >= 1).filter((x) => x === 0).length;
    out[per] = o;
  }
  const surv = (i) => !failed.has(CERTS[i]);
  out.stability = { in: stability(st, surv, WIN.in), out: stability(st, surv, WIN.out), recentAll: stability(st, () => true, WIN.recent) };
  return out;
}
const V = [
  { id: "noBufferNoFloor", label: "Back-test path (no buffer), no floor — as ORG_TEST", buffer: 0 },
  { id: "noBufferFloor", label: "Back-test path (no buffer), floor 30/25, stageless rows left alone", buffer: 0, floor: { drift: 30, decay: 25 } },
  { id: "noBufferFloorAll", label: "Back-test path (no buffer), floor 30/25 also on stageless rows — as floor-eval.mjs", buffer: 0, floor: { drift: 30, decay: 25 }, floorNoStage: true },
  { id: "shippedNoFloor", label: "SHIPPED path (buffer 3), no floor", buffer: 3 },
  { id: "shippedFloor", label: "SHIPPED path (buffer 3), floor 30/25", buffer: 3, floor: { drift: 30, decay: 25 } },
  { id: "shippedFloorHyst5", label: "SHIPPED path (buffer 3), floor 30/25 + 5-point exit buffer", buffer: 3, floor: { drift: 30, decay: 25 }, hyst: 5 },
];
const results = [];
for (const v of V) { const st = SCORE.map((s) => stageRun(s, v)); const r = { id: v.id, label: v.label, ...evaluate(st) }; results.push(r); log(`${v.id}: in ${JSON.stringify(r.in)} | out ${JSON.stringify(r.out)} | stab ${JSON.stringify(r.stability)}`); }
const R = Object.fromEntries(results.map((r) => [r.id, r]));
const pair = (a, b, f) => [f(R[a]), f(R[b])];
const floorTest = {
  "us-banks": { failures: R.shippedFloor.out.failures, from: 2015, to: 2026, flagged: pair("shippedNoFloor", "shippedFloor", (r) => r.out.catch1), survivors: pair("shippedNoFloor", "shippedFloor", (r) => r.out.survivorsFlagged), auc1: pair("shippedNoFloor", "shippedFloor", (r) => r.out.stageAuc1), auc4: pair("shippedNoFloor", "shippedFloor", (r) => r.out.stageAuc4) },
};
if (CUJSON && existsSync(CUJSON)) {
  const cu = JSON.parse(readFileSync(CUJSON, "utf8")), c0 = cu.results.find((r) => r.id === "noFloor"), c1 = cu.results.find((r) => r.id === "baseline");
  floorTest["us-credit-unions"] = { failures: c1.out.failures, from: 2015, to: 2026, flagged: [c0.out.catch1, c1.out.catch1], survivors: [c0.out.survivorsFlagged, c1.out.survivorsFlagged], auc1: [c0.out.auc1, c1.out.auc1], auc4: [c0.out.auc4, c1.out.auc4] };
}
const orgTest = { failures: R.shippedFloor.out.failures, failedAt1: R.shippedFloor.out.failuresAt1, from: 2015, to: 2026, auc1ScoreAlone: R.shippedFloor.out.scoreAuc1,
  warning: { noBufferNoFloor: R.noBufferNoFloor.out.medianWarningStageOrScore, shippedNoFloor: R.shippedNoFloor.out.medianWarningStageOrScore, shippedFloor: R.shippedFloor.out.medianWarningStageOrScore },
  falseAlarm: { noBufferNoFloor: R.noBufferNoFloor.out.falseAlarm, shippedNoFloor: R.shippedNoFloor.out.falseAlarm, shippedFloor: R.shippedFloor.out.falseAlarm } };
const report = { run: new Date().toISOString().slice(0, 10), analysisOnly: true, rows: rows.length, cuts: CUTS, threshold: TH, ref: REF,
  note: "D2 momentum only (no complaints side), as backtest-oos.mjs; the shipped bank score adds complaints where the CFPB publishes them. Stage-ranked AUC: Decay > Drift > others, ties by score. Survivors flagged: matched controls at leads 1, 2, 4, 8 shown Drift or Decay. falseAlarm / medianWarningStageOrScore: backtest-oos.mjs's definitions (score ≤ threshold or stage Drift/Decay). Stability: never-failed banks 2008–2014 (in) and 2015–2026Q3 (out); recentAll: every bank, last 8 quarters.",
  correctedOrgFloorTest: floorTest, orgTestOnPaths: orgTest, results };
writeFileSync(OUT, JSON.stringify(report, null, 1) + "\n");
log(`wrote ${OUT}`);
console.log(JSON.stringify({ floorTest, orgTest }, null, 1));
