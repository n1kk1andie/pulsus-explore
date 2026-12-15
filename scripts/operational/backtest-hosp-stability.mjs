// BACK-TEST, US HOSPITALS: why hospital stages are unstable, and which changes steady them while still catching closures.
// Analysis only: writes nothing into the app (only the --json / --md files named on the command line).
//
// The same data, closures, controls and score as scripts/operational/backtest-hospitals.mjs (CMS cost reports 2011–2024,
// Provider Type 1, ≥ $1M net patient revenue; closures from the Q3 2026 Provider of Services file; up to 50 never-closed
// controls of the same bed band and fiscal year; settings fixed on 2014–2019 closures, judged on 2020–2026 closures).
// Stages are read as the site reads them (scripts/operational/org-sectors.mjs): each hospital's yearly score mapped through
// stageMap with the sector's cut points, the engine's stage at each year via history.mjs lifeRun with the operating
// buffer (H.OP_BUFFER, 3 points), then the floor (ORG_STAGE_FLOOR 30/25) from the year's own score; "kept their stage" is
// history.mjs persistence over consecutive years.
//
// Speed: the engine costs ~14 ms a reading, too slow for dozens of variants over ~6,000 hospitals × 14 years. The engine's
// stage for one yearly series reduces to a rule (level band 82/65 on the mapped score; direction = the change from the
// last reading in the two years before, ±1; a stage only with a reading at least three years earlier), which this script
// emulates and CHECKS against the real engine (lifeRun) on a sample of hospitals (--verify N, default 250), reporting the
// agreement. Every metric below uses the emulator.
//
//   node --experimental-strip-types --no-warnings scripts/operational/backtest-hosp-stability.mjs <ops checkout> <cms cache>
//        [--json out.json] [--verify N] [--quick] [--warning | --recommended]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const E = await import("./backtest-eval.mjs");
const ORG = await import("../../lib/atlas/orgHealth.ts");
const H = await import("./history.mjs");

const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const pos = args.filter((a, k) => !a.startsWith("--") && !["--json", "--verify"].includes(args[k - 1]));
const OPS = resolve(pos[0] || "../ops"), CACHE = resolve(pos[1] || "../cache/cms");
const OUT = opt("--json"), VERIFY = Number(opt("--verify") ?? 250);
const engine = await import(pathToFileURL(join(OPS, "scripts/atlas/lib.mjs")).href);
const { csvObjects } = engine;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const SPLIT = "2020-01-01", FROM = "2014-01-01", WARN = [1, 2, 3, 4, 5], KS = [1, 2, 3], CONTROLS = 50;
const YEARS = []; for (let y = 2011; y <= 2024; y++) YEARS.push(y);
const SEC = ORG.ORG_SECTORS["us-hospitals"];
const BUFFER = H.OP_BUFFER;
const IN_T = [2015, 2019], OUT_T = [2020, 2024];   // transitions (y-1 → y) counted in sample / in the unseen years

// ═══ 1. Cost reports: every Provider Type 1 report (all of them, to see irregular ones) ═══════════════════════════════
const num = (x) => { const v = Number(x); return x === "" || x == null || !Number.isFinite(v) ? NaN : v; };
const dms = (s) => Date.parse(s);
const REP = [];
for (const y of YEARS) {
  for (const r of csvObjects(readFileSync(join(CACHE, `CostReport_${y}_Final.csv`), "latin1"))) {
    if (r["Provider Type"] !== "1") continue;
    REP.push({ ccn: r["Provider CCN"], y, b: r["Fiscal Year Begin Date"], e: r["Fiscal Year End Date"], fac: r["CCN Facility Type"],
      npr: num(r["Net Patient Revenue"]), other: num(r["Total Other Income"]), opex: num(r["Less Total Operating Expense"]), dep: num(r["Depreciation Cost"]),
      cash: num(r["Cash on Hand and in Banks"]), tinv: num(r["Temporary Investments"]), ta: num(r["Total Assets"]), fund: num(r["Total Fund Balances"]), beds: num(r["Number of Beds"]) });
  }
}
const span = (r) => (dms(r.e) - dms(r.b)) / 864e5;   // as backtest-hospitals.mjs `days` (the +1 is added for liquidity)
log(`cost reports: ${REP.length} Provider Type 1 reports, ${YEARS[0]}–${YEARS.at(-1)}`);
const byKey = new Map();
for (const r of REP) { const k = `${r.ccn}|${r.y}`; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(r); }

const within = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
/** Hospital-years under a cleaning option. clean: { annualise, combine, minDays }.
 *  As built (clean = {}): each hospital's longest report in a file year, growth on raw revenue. */
function buildYears(clean = {}) {
  const HY = new Map();   // ccn → { y: rec }
  for (const [k, rs] of byKey) {
    let best = null; for (const r of rs) if (!best || span(r) > span(best)) best = r;
    let rec = { ...best, days: span(best) + 1, nrep: rs.length };
    if (clean.combine && rs.length > 1) {
      // Several reports in one file year (a change of fiscal year end, a change of owner): if their periods do not overlap,
      // add the flows up and take the balance sheet from the one that ends last.
      const s = [...rs].sort((a, b) => dms(a.b) - dms(b.b));
      const disjoint = s.every((r, i) => i === 0 || dms(r.b) > dms(s[i - 1].e));
      if (disjoint) {
        const last = s.at(-1), sum = (f) => s.reduce((t, r) => t + (Number.isFinite(r[f]) ? r[f] : 0), 0);
        rec = { ...last, npr: sum("npr"), other: sum("other"), opex: sum("opex"), dep: sum("dep"), b: s[0].b, days: s.reduce((t, r) => t + span(r) + 1, 0), nrep: rs.length, combined: true };
      }
    }
    if (!(rec.npr >= 1e6)) continue;
    if (clean.minDays && rec.days < clean.minDays) continue;
    const [ccn, y] = k.split("|");
    if (!HY.has(ccn)) HY.set(ccn, {});
    HY.get(ccn)[y] = rec;
  }
  for (const [ccn, ys] of HY) {
    for (const y of Object.keys(ys).map(Number)) {
      const r = ys[y], p = ys[y - 1];
      const rev = r.npr + (r.other || 0), opex = r.opex, dep = r.dep || 0, cash = (r.cash || 0) + (r.tinv || 0);
      const ann = (x) => (clean.annualise ? (365 * (x.npr + (x.other || 0))) / x.days : x.npr + (x.other || 0));
      const pr = p ? ann(p) : NaN, nr = ann(r);
      r.rev = rev;
      r.x = {
        growth: nr > 0 && pr > 0 ? within((nr / pr - 1) * 100, -90, 500) : undefined,
        efficiency: rev > 0 ? within((100 * opex) / rev, 1, 500) : undefined,
        capital: r.ta > 0 ? within((100 * r.fund) / r.ta, -300, 100) : undefined,
        liquidity: opex - dep > 0 && r.days > 90 ? within(cash / ((opex - dep) / r.days), 0, 1000) : undefined,
      };
      r.flags = { short: r.days < 330, long: r.days > 400, multi: r.nrep > 1, fye: !!p && p.e.slice(0, 5) !== r.e.slice(0, 5), gap: !!p && (dms(r.b) - dms(p.e)) / 864e5 > 31 };
      r.cah = r.fac === "CAH";
    }
  }
  return HY;
}
const HY0 = buildYears();
log(`hospitals (as built): ${HY0.size}`);

// ═══ 2. Closures (exactly as backtest-hospitals.mjs) ═════════════════════════════════════════════════════════════════
const posRows = csvObjects(readFileSync(join(CACHE, "Hospital_and_other.DATA.Q3_2026.csv"), "latin1")).filter((r) => r.PRVDR_CTGRY_CD === "01");
const addr = (r) => `${String(r.ST_ADR || "").toUpperCase().replace(/[^A-Z0-9]/g, "")}|${String(r.ZIP_CD || "").slice(0, 5)}`;
const activeAt = new Set(posRows.filter((r) => r.PGM_TRMNTN_CD === "00").map(addr));
const KEEP = new Set(["01", "03", "05", "06"]);
const iso = (d) => { const t = new Date(d); return Number.isFinite(t.getTime()) ? t.toISOString().slice(0, 10) : null; };
const CLOSED = [];
for (const r of posRows) {
  if (r.PGM_TRMNTN_CD === "00" || !/^\d{8}$/.test(r.TRMNTN_EXPRTN_DT || "")) continue;
  const date = `${r.TRMNTN_EXPRTN_DT.slice(0, 4)}-${r.TRMNTN_EXPRTN_DT.slice(4, 6)}-${r.TRMNTN_EXPRTN_DT.slice(6, 8)}`;
  if (date < FROM || !KEEP.has(r.PGM_TRMNTN_CD)) continue;
  if ((r.CROSS_REF_PROVIDER_NUMBER || "").trim() || (r.RELATED_PROVIDER_NUMBER || "").trim()) continue;
  if (activeAt.has(addr(r))) continue;
  const h = HY0.get(r.PRVDR_NUM); if (!h) continue;
  if (Object.values(h).some((x) => iso(x.e) && iso(x.e) > `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`)) continue;
  CLOSED.push({ ccn: r.PRVDR_NUM, date, code: r.PGM_TRMNTN_CD, period: date < SPLIT ? "in" : "out" });
}
const closedSet = new Set(CLOSED.map((c) => c.ccn));
log(`closures kept: ${CLOSED.length} (in sample ${CLOSED.filter((c) => c.period === "in").length}, unseen ${CLOSED.filter((c) => c.period === "out").length})`);

// ═══ 3. Scores under a variant ═══════════════════════════════════════════════════════════════════════════════════════
const INPUTS = ORG.ORG_HOSPITAL_INPUTS;
const BETTER = Object.fromEntries(INPUTS.map((d) => [d.id, d.better]));
const ref0 = (HY, f) => E.refOfPool([...HY.values()].flatMap((ys) => Object.entries(ys).filter(([y]) => Number(y) <= 2018).map(([, r]) => f(r))));
/** Transformed raw inputs for one hospital-year. tf: { liqLog, growthCap, growth2, winsor (fractions per input), drop: [] } */
function inputsOf(ys, y, tf, Q) {
  const r = ys[y]; if (!r) return null;
  const x = { ...r.x };
  if (tf.growth2) { const p2 = ys[y - 2]; const a = r.rev, b = p2?.rev; x.growth = a > 0 && b > 0 ? within((Math.sqrt(a / b) - 1) * 100, -90, 500) : undefined; }
  if (tf.growthCap && x.growth !== undefined) x.growth = Math.max(-tf.growthCap, Math.min(tf.growthCap, x.growth));
  if (tf.liqLog && x.liquidity !== undefined) x.liquidity = Math.log1p(x.liquidity);
  if (Q) for (const k of Object.keys(Q)) if (x[k] !== undefined) x[k] = Math.max(Q[k][0], Math.min(Q[k][1], x[k]));
  for (const k of tf.drop || []) delete x[k];
  return x;
}
const scoreOf = (x, ref, inputs) => {
  // orgScore's formula, with the required number of inputs relaxed to (inputs used − 1) when an input is dropped.
  if (!x) return null;
  const m = inputs.map((d) => (x[d.id] === undefined ? undefined : E.scaledBy(x[d.id], ref[d.id], d.better))).filter(Number.isFinite);
  if (m.length < Math.min(ORG.ORG_MIN_FINANCIAL, inputs.length)) return null;
  return Math.round((100 * m.reduce((a, b) => a + b, 0)) / m.length);
};

// ═══ 4. The engine, emulated (checked against history.mjs lifeRun below) ═════════════════════════════════════════════
const classify = (lv, sl) => (lv >= 82 ? (sl > 1 ? "Growth" : "Steady") : lv >= 65 ? (sl < -1 ? "Drift" : "Steady") : sl > 1 ? "Turnaround" : "Distress");
/** mapped: { year: integer engine level }. Returns { year: { state, band, dir } } as lifeRun would, with buffer `margin`. */
function emuRun(mapped, years, margin) {
  const out = {}; let prev = null, first = null;
  for (const y of years) {
    const v = mapped[y];
    if (Number.isFinite(v) && first === null) first = y;
    let r = null;
    if (Number.isFinite(v) && first !== null && y - first >= 3) {
      const pv = Number.isFinite(mapped[y - 1]) ? mapped[y - 1] : Number.isFinite(mapped[y - 2]) ? mapped[y - 2] : null;
      const sl = pv === null ? 0 : v - pv;
      r = { state: classify(v, sl), lv: v, sl };
      if (prev && r.state !== prev.state && margin) {
        for (const d of [-margin, margin]) { const w = Math.max(0, Math.min(100, v + d)); if (classify(w, pv === null ? 0 : w - pv) === prev.state) { r = { ...r, state: prev.state, held: true }; break; } }
      }
    }
    if (r) out[y] = r;
    prev = r;
  }
  return out;
}
const SEV = (s) => (s === "Distress" ? 2 : s === "Drift" ? 1 : 0);
// Severity ladder for "big swings": Growth 0, Stability (Steady) 1, Drift and Renewal (Turnaround) 2, Decay (Distress) 3.
// A big swing is a move of two or more levels (e.g. Growth↔Drift, Stability↔Decay, Growth↔Decay).
const RANK = { Growth: 0, Steady: 1, Turnaround: 2, Drift: 2, Distress: 3 };
const floorStage = (st, score, fl) => {
  if (!st || !fl || !Number.isFinite(score)) return st;
  const f = score < fl.decay ? "Distress" : score < fl.drift ? "Drift" : null;
  return f && SEV(f) > SEV(st) ? f : st;
};

// ═══ 5. Controls: chosen once (as backtest-hospitals.mjs: same band, same fiscal year, hashed order), kept for all variants ═
const baseRef = Object.fromEntries(INPUTS.map((d) => [d.id, ref0(HY0, (r) => r.x[d.id])]));
const baseScore = (ccn, y) => scoreOf(HY0.get(ccn)?.[y]?.x, baseRef, INPUTS);
const BAND = (b) => (b < 100 ? "s" : b < 300 ? "m" : "l");
const byYear = new Map(YEARS.map((y) => [y, [...HY0].filter(([ccn, ys]) => !closedSet.has(ccn) && ys[y]).map(([ccn]) => ccn)]));
const ROWS = [];
for (const c of CLOSED) {
  const ys = HY0.get(c.ccn);
  const before = YEARS.filter((y) => ys[y] && iso(ys[y].e) < c.date);
  if (!before.length) continue;
  const y1 = before.at(-1);
  for (const k of WARN) {
    const y = y1 - (k - 1); if (!ys[y] || baseScore(c.ccn, y) === null) continue;
    ROWS.push({ id: c.ccn, y, k, failed: true, period: c.period, caseOf: c.ccn });
    if (!KS.includes(k)) continue;
    const b = BAND(ys[y].beds);
    const pool = byYear.get(y).filter((x) => BAND(HY0.get(x)[y].beds) === b).sort((p, q) => E.h(`${p}-${y}-${c.ccn}`) - E.h(`${q}-${y}-${c.ccn}`));
    let n = 0; for (const x of pool) { if (n >= CONTROLS) break; if (baseScore(x, y) !== null) { ROWS.push({ id: x, y, k, failed: false, period: c.period, caseOf: c.ccn }); n++; } }
  }
}
log(`back-test rows: ${ROWS.length}`);
// Today's hospitals, as the site reads them (the Ops named table), for the live persistence figure.
const TODAY = (() => { const f = join(OPS, "atlas-institutions/us-hospitals.json.gz"); return existsSync(f) ? JSON.parse(gunzipSync(readFileSync(f))).rows.map((r) => String(r[0])) : null; })();

// ═══ 6. One variant: stages for every hospital-year, then every metric ═══════════════════════════════════════════════
const cache = new Map();
const yearsFor = (cl) => { const k = JSON.stringify(cl || {}); if (!cache.has(k)) cache.set(k, buildYears(cl || {})); return cache.get(k); };
/** v: { id, clean, tf, smooth: { k, of: "score" | "inputs" }, floor: { drift, decay, on: "pub" | "staged" } | null, buffer, cuts } */
function runVariant(v) {
  const HY = yearsFor(v.clean), tf = v.tf || {}, inputs = INPUTS.filter((d) => !(tf.drop || []).includes(d.id));
  // Winsor limits from the in-sample pool (≤ 2018), then the reference from the transformed in-sample pool.
  let Q = null;
  if (tf.winsor) { Q = {}; for (const d of inputs) { const xs = [...HY.values()].flatMap((ys) => Object.keys(ys).filter((y) => y <= 2018).map((y) => inputsOf(ys, Number(y), { ...tf, winsor: 0 }, null)?.[d.id])); Q[d.id] = [E.quant(xs, tf.winsor), E.quant(xs, 1 - tf.winsor)]; } }
  const X = new Map();   // ccn → { y: transformed inputs }
  for (const [ccn, ys] of HY) { const o = {}; for (const y of Object.keys(ys).map(Number)) o[y] = inputsOf(ys, y, tf, Q); X.set(ccn, o); }
  if (v.smooth?.of === "inputs") {
    const K = v.smooth.k;
    for (const [ccn, o] of X) { const s = {}; for (const y of Object.keys(o).map(Number)) { const xs = []; for (let j = 0; j < K; j++) if (o[y - j]) xs.push(o[y - j]); const m = {}; for (const d of inputs) { const vals = xs.map((x) => x[d.id]).filter(Number.isFinite); if (Number.isFinite(o[y][d.id]) || vals.length) m[d.id] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : undefined; } s[y] = m; } X.set(ccn, s); }
  }
  const ref = Object.fromEntries(inputs.map((d) => [d.id, E.refOfPool([...X.values()].flatMap((o) => Object.entries(o).filter(([y]) => Number(y) <= 2018).map(([, x]) => x?.[d.id])))]));
  // Counterfactual (drivers): one input held at each hospital's own median over its years, after the reference is set.
  if (v.freeze) for (const o of X.values()) { const md = E.median(Object.values(o).map((x) => x?.[v.freeze]).filter(Number.isFinite)); for (const x of Object.values(o)) if (x && x[v.freeze] !== undefined) x[v.freeze] = md; }
  const PUB = new Map(), STG = new Map();
  for (const [ccn, o] of X) {
    const s = {}; for (const y of Object.keys(o).map(Number)) { const sc = scoreOf(o[y], ref, inputs); if (sc !== null) s[y] = sc; }
    PUB.set(ccn, s);
    if (v.smooth?.of === "score") { const K = v.smooth.k, r = {}; for (const y of Object.keys(s).map(Number)) { const xs = []; for (let j = 0; j < K; j++) xs.push(s[y - j]); if (xs.every(Number.isFinite)) r[y] = xs.reduce((a, b) => a + b, 0) / K; } STG.set(ccn, r); }
    else STG.set(ccn, s);
  }
  // Cut points: the 15th and 50th percentiles of in-sample controls' staged readings (as shipped), or v.cutP.
  const cp = v.cutP || [0.15, 0.5];
  const cuts = v.cuts || (() => { const ctl = ROWS.filter((r) => r.period === "in" && !r.failed).map((r) => STG.get(r.id)?.[r.y]); return { weak: E.quant(ctl, cp[0]), healthy: E.quant(ctl, cp[1]) }; })();
  const buffer = v.buffer ?? BUFFER;
  const fl = v.floor === undefined ? ORG.ORG_STAGE_FLOOR : v.floor;
  const STAGE = new Map(), RAWST = new Map();
  const stageRun = (ccn, years) => {
    const stg = STG.get(ccn) || {}, mapped = {};
    for (const y of years) if (Number.isFinite(stg[y])) mapped[y] = Math.round(ORG.stageMap(stg[y], cuts));
    const run = emuRun(mapped, years, buffer), out = {};
    for (const [y, r] of Object.entries(run)) { const fs = fl ? (fl.on === "staged" ? stg[y] : PUB.get(ccn)?.[y]) : null; out[y] = { ...r, raw: r.state, state: floorStage(r.state, fs, fl) }; }
    return out;
  };
  for (const ccn of HY.keys()) STAGE.set(ccn, stageRun(ccn, YEARS));
  return { v, HY, X, ref, cuts, PUB, STG, STAGE, stageRun, inputs, buffer, fl };
}

// Persistence as history.mjs persistence: of hospitals with a stage in both years, how many kept it.
function persist(R, ids, ys, keep = () => true) {
  let n = 0, kept = 0, big = 0; const per = [];
  for (let y = ys[0]; y <= ys[1]; y++) {
    let nn = 0, kk = 0;
    for (const id of ids) { const run = R.STAGE.get(id); const a = run?.[y - 1], b = run?.[y]; if (!a || !b || !keep(id, y)) continue; nn++; if (a.state === b.state) kk++; else if (Math.abs(RANK[a.state] - RANK[b.state]) >= 2) big++; }
    n += nn; kept += kk; per.push({ from: y - 1, to: y, n: nn, kept: kk, pct: nn ? kk / nn : null });
  }
  return { n, kept: n ? kept / n : null, big: n ? big / n : null, changes: n ? (n - kept) / n : null, per };
}
const smallOf = (R, id, y, rule) => { const r = R.HY.get(id)?.[y]; if (!r) return false; return (rule.cah && r.cah) || (rule.beds && r.beds < rule.beds); };

function aucHi(cases, ctrls) { if (!cases.length || !ctrls.length) return null; let s = 0; for (const a of cases) for (const b of ctrls) s += a > b ? 1 : a === b ? 0.5 : 0; return s / (cases.length * ctrls.length); }
function metrics(R, exclude = null) {
  const out = {};
  const keepRow = (r) => !exclude || !smallOf(R, r.id, r.y, exclude);
  for (const per of ["in", "out"]) {
    const rows = ROWS.filter((r) => r.period === per && keepRow(r));
    const sevOf = (r) => SEV(R.STAGE.get(r.id)?.[r.y]?.state);
    const pubOf = (r) => R.PUB.get(r.id)?.[r.y];
    const o = {};
    for (const k of [1, 3]) {
      const rs = rows.filter((r) => r.k === k && Number.isFinite(pubOf(r)));
      const risk = (r) => sevOf(r) * 1000 + (100 - pubOf(r));
      o[`auc${k}`] = aucHi(rs.filter((r) => r.failed).map(risk), rs.filter((r) => !r.failed).map(risk));
      o[`scoreAuc${k}`] = aucHi(rs.filter((r) => r.failed).map((r) => -pubOf(r)), rs.filter((r) => !r.failed).map((r) => -pubOf(r)));
    }
    const c1 = rows.filter((r) => r.k === 1 && r.failed), t1 = rows.filter((r) => r.k === 1 && !r.failed);
    o.closures = c1.length;
    o.catch = c1.filter((r) => sevOf(r) >= 1).length / c1.length;
    o.catchDecay = c1.filter((r) => sevOf(r) >= 2).length / c1.length;
    o.survivors = t1.filter((r) => sevOf(r) >= 1).length / t1.length;
    o.survivorsDecay = t1.filter((r) => sevOf(r) >= 2).length / t1.length;
    o.noStage1 = c1.filter((r) => !R.STAGE.get(r.id)?.[r.y]).length;
    // Closures with no warning at all: never Drift or worse at any lead 1–5 years.
    const ids = [...new Set(rows.filter((r) => r.failed).map((r) => r.id))];
    o.closuresAny = ids.length;
    o.noWarning = ids.filter((id) => !rows.some((r) => r.failed && r.id === id && sevOf(r) >= 1)).length;
    out[per] = o;
  }
  const all = [...R.HY.keys()], keepP = exclude ? (id, y) => !smallOf(R, id, y, exclude) && !smallOf(R, id, y - 1, exclude) : () => true;
  out.persistIn = persist(R, all, IN_T, keepP);
  out.persistOut = persist(R, all, OUT_T, keepP);
  if (TODAY) {
    // Live: today's hospitals, years 2017–2024 only (as org-sectors.mjs), transitions 2020→2024.
    const today = TODAY.filter((id) => Number.isFinite(R.PUB.get(id)?.[2024]));
    const LIVE = { STAGE: new Map(today.map((id) => [id, R.stageRun(id, YEARS.filter((y) => y >= 2017))])) };
    out.persistLive = persist(LIVE, today, [2021, 2024], keepP);
    out.persistLive.hospitals = today.length;
    const dist = {}; for (const id of today) { const st = LIVE.STAGE.get(id)[2024]?.state; if (st) dist[st] = (dist[st] || 0) + 1; }
    out.stages2024 = dist;
    out.persistTodayFullHistory = persist(R, today, [2021, 2024], keepP);
  }
  return out;
}
const pc = (x) => (x == null ? "—" : `${(100 * x).toFixed(1)}%`), f3 = (x) => (x == null ? "—" : x.toFixed(3));
const line = (id, m) => `${id.padEnd(34)} IN catch ${pc(m.in.catch)} auc1 ${f3(m.in.auc1)} auc3 ${f3(m.in.auc3)} surv ${pc(m.in.survivors)} kept ${pc(m.persistIn.kept)} big ${pc(m.persistIn.big)} | OUT catch ${pc(m.out.catch)} auc1 ${f3(m.out.auc1)} auc3 ${f3(m.out.auc3)} surv ${pc(m.out.survivors)} kept ${pc(m.persistOut.kept)} big ${pc(m.persistOut.big)} noWarn ${m.out.noWarning}/${m.out.closuresAny} | live ${pc(m.persistLive?.kept)}`;

// ═══ 7. Baseline, checks against the real engine and the shipped settings ════════════════════════════════════════════
const BASE = { id: "baseline (floor 30/25)", floor: { ...ORG.ORG_STAGE_FLOOR, on: "pub" } };
const R0 = runVariant(BASE);
log(`baseline reference ${JSON.stringify(Object.fromEntries(Object.entries(R0.ref).map(([k, r]) => [k, [E.r2(r.median), E.r2(r.scale)]])))} · shipped ${JSON.stringify(Object.fromEntries(Object.entries(ORG.ORG_HOSPITAL_REF).map(([k, r]) => [k, [E.r2(r.median), E.r2(r.scale)]])))}`);
log(`baseline cuts ${JSON.stringify(R0.cuts)} · shipped ${JSON.stringify(SEC.cuts)}`);
// The floor: the emulator's floor equals ORG.flooredStage at 30/25.
for (const [ccn, run] of R0.STAGE) for (const [y, r] of Object.entries(run)) if (ORG.flooredStage(r.raw, R0.PUB.get(ccn)[y]) !== r.state) throw new Error(`floor mismatch ${ccn} ${y}`);
// The engine: the real lifeRun on a sample of hospitals (mapped series as the site builds them), against the emulator.
const verify = { hospitals: 0, readings: 0, agree: 0 };
if (VERIFY > 0) {
  const P = YEARS.map((y) => `${y}-12`), ids = [...R0.HY.keys()].sort((a, b) => E.h(`v${a}`) - E.h(`v${b}`)).slice(0, VERIFY);
  for (const id of ids) {
    const stg = R0.STG.get(id) || {}, mapped = {};
    for (const [y, s] of Object.entries(stg)) mapped[`${y}-12`] = Math.round(ORG.stageMap(s, R0.cuts));
    if (!Object.keys(mapped).length) continue;
    const real = H.lifeRun(engine, mapped, P, P[0], BUFFER), emu = R0.STAGE.get(id);
    verify.hospitals++;
    for (const y of YEARS) { const a = real[`${y}-12`]?.state ?? null, b = emu[y]?.raw ?? null; if (a === null && b === null) continue; verify.readings++; if (a === b) verify.agree++; }
  }
  log(`engine check: the emulator matches history.mjs lifeRun for ${verify.agree}/${verify.readings} hospital-years (${verify.hospitals} hospitals)`);
}

// The recommended setting (in-sample choice of the full run below), for --warning and --recommended.
const REC = { id: "recommended", smooth: { k: 3, of: "inputs" }, tf: { growth2: true }, clean: {}, buffer: 8, floor: { drift: 30, decay: 25, on: "pub" }, cutP: [0.15, 0.35] };
// --recommended: the recommended setting alone, without the full grid of combinations (which takes hours): its metrics,
// cut points and reference, in the shape of the full report's `recommended` (the --json file).
if (args.includes("--recommended")) {
  const R = runVariant(REC), m = metrics(R);
  log(line(REC.id, m));
  const rep = { run: new Date().toISOString().slice(0, 10), split: SPLIT, closures: { kept: CLOSED.length, in: CLOSED.filter((c) => c.period === "in").length, out: CLOSED.filter((c) => c.period === "out").length },
    recommended: { id: REC.id, v: { smooth: REC.smooth, tf: REC.tf, clean: REC.clean, buffer: REC.buffer, floor: REC.floor, cutP: REC.cutP }, cuts: R.cuts, ref: R.ref, m } };
  if (OUT) writeFileSync(OUT, JSON.stringify(rep, null, 1) + "\n");
  process.exit(0);
}
// Warning time (--warning): consecutive years shown Drift or worse immediately before closure (leads 1–5, counting back
// from lead 1; a missing reading or no stage ends the run), 0 for closures never flagged at lead 1.
if (args.includes("--warning")) {
  const med = (xs) => E.median(xs);
  const warnOf = (R, per) => {
    const ids = [...new Set(ROWS.filter((r) => r.failed && r.period === per).map((r) => r.id))];
    const runs = ids.map((id) => { let n = 0; for (const k of WARN) { const r = ROWS.find((x) => x.failed && x.id === id && x.k === k); if (!r || SEV(R.STAGE.get(id)?.[r.y]?.state) < 1) break; n++; } return n; });
    const fl = runs.filter((n) => n > 0);
    return { closures: ids.length, median: med(runs), mean: E.r2(runs.reduce((a, b) => a + b, 0) / runs.length), flaggedAt1: fl.length, medianFlagged: med(fl), atLeast2: runs.filter((n) => n >= 2).length / ids.length, dist: [0, 1, 2, 3, 4, 5].map((k) => runs.filter((n) => n === k).length) };
  };
  const out = {};
  for (const [id, v] of [["shipped, no floor", { floor: null }], ["shipped, floor 30/25", BASE], ["recommended", REC]]) { const R = runVariant(v); out[id] = { in: warnOf(R, "in"), out: warnOf(R, "out") }; console.log(id, JSON.stringify(out[id])); }
  if (OUT) writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
  process.exit(0);
}

// ═══ 8. Drivers of instability (baseline) ════════════════════════════════════════════════════════════════════════════
function drivers(R) {
  const all = [...R.HY.keys()], T = [IN_T[0], OUT_T[1]];
  const D = { transitions: 0, changed: 0, kinds: {}, inputs: {}, irregular: {}, outliers: {}, nearCut: {} };
  const bandOf = (lv) => (lv >= 82 ? "h" : lv >= 65 ? "w" : "c");
  const varIn = Object.fromEntries(R.inputs.map((d) => [d.id, []])), dScore = [];
  let irrN = 0, irrKept = 0, cleanN = 0, cleanKept = 0, outN = 0, outKept = 0, irrChanged = 0, outChanged = 0;
  const lead = {}, leadAll = {};
  for (const id of all) {
    const run = R.STAGE.get(id), X = R.X.get(id), ys = R.HY.get(id);
    for (let y = T[0]; y <= T[1]; y++) {
      const a = run?.[y - 1], b = run?.[y]; if (!a || !b) continue;
      D.transitions++;
      const changed = a.state !== b.state;
      // Each input's part of the score (orgParts' scaling: 100 × scaled ÷ inputs used), and its year-on-year change.
      const part = (x) => { if (!x) return null; const m = R.inputs.map((d) => [d.id, x[d.id] === undefined ? undefined : E.scaledBy(x[d.id], R.ref[d.id], d.better)]).filter(([, s]) => Number.isFinite(s)); return Object.fromEntries(m.map(([k, s]) => [k, (100 * s) / m.length])); };
      const p0 = part(X[y - 1]), p1 = part(X[y]);
      let top = null, topV = 0;
      if (p0 && p1) { for (const d of R.inputs) if (p0[d.id] !== undefined && p1[d.id] !== undefined) { const dv = p1[d.id] - p0[d.id]; varIn[d.id].push(dv); if (Math.abs(dv) > topV) { topV = Math.abs(dv); top = d.id; } } dScore.push(R.PUB.get(id)[y] - R.PUB.get(id)[y - 1]); }
      if (top) { leadAll[top] = (leadAll[top] || 0) + 1; if (changed) lead[top] = (lead[top] || 0) + 1; }
      const irr = [ys[y], ys[y - 1]].some((r) => r && Object.values(r.flags).some(Boolean));
      if (irr) { irrN++; if (!changed) irrKept++; else irrChanged++; } else { cleanN++; if (!changed) cleanKept++; }
      const isOut = [X[y], X[y - 1]].some((x) => x && R.inputs.some((d) => Number.isFinite(x[d.id]) && Math.abs((x[d.id] - R.ref[d.id].median) / R.ref[d.id].scale) > 3));
      if (isOut) { outN++; if (!changed) outKept++; else outChanged++; }
      if (!changed) continue;
      D.changed++;
      // What kind of change: the floor alone; a level band crossed (near a cut: both years within 5 engine points of the cut
      // crossed); or the direction alone (same band, the year-on-year change flipped past ±1).
      let kind;
      if (a.raw === b.raw) kind = "floor only (engine stage unchanged)";
      else if (bandOf(a.lv) !== bandOf(b.lv)) {
        const cut = (bandOf(a.lv) === "h" || bandOf(b.lv) === "h") && (bandOf(a.lv) !== "c" && bandOf(b.lv) !== "c") ? 82 : bandOf(a.lv) === "c" || bandOf(b.lv) === "c" ? 65 : 82;
        kind = Math.abs(a.lv - cut) <= 5 && Math.abs(b.lv - cut) <= 5 ? "level band crossed, both years within 5 engine points of the cut" : "level band crossed, larger move";
      } else kind = "direction only (same level band)";
      D.kinds[kind] = (D.kinds[kind] || 0) + 1;
    }
  }
  const sd = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length); };
  const cov = (a, b) => { const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length; return a.reduce((t, x, i) => t + (x - ma) * (b[i] - mb), 0) / a.length; };
  // Share of the year-on-year variance of the score each input carries (cov(Δpart, Δsum of parts) ÷ var(Δsum)); only
  // transitions where all inputs are present, so the shares add up to 1.
  D.inputSd = Object.fromEntries(Object.entries(varIn).map(([k, xs]) => [k, E.r2(sd(xs))]));
  D.scoreSd = E.r2(sd(dScore));
  D.largestMoverInChanges = lead; D.largestMoverInAll = leadAll;
  D.irregular = { transitions: irrN, kept: irrKept / irrN, changedShare: irrChanged / D.changed, cleanKept: cleanKept / cleanN, shareOfTransitions: irrN / D.transitions };
  D.outliers = { transitions: outN, kept: outKept / outN, changedShare: outChanged / D.changed, shareOfTransitions: outN / D.transitions };
  return D;
}
/** Variance shares via a hospital-year table where all inputs are present. */
function varianceShares(R) {
  const ids = R.inputs.map((d) => d.id), dp = Object.fromEntries(ids.map((k) => [k, []])), tot = [];
  for (const id of R.HY.keys()) { const X = R.X.get(id); for (let y = IN_T[0]; y <= OUT_T[1]; y++) { const a = X[y - 1], b = X[y]; if (!a || !b || ids.some((k) => !Number.isFinite(a[k]) || !Number.isFinite(b[k]))) continue; let t = 0; for (const k of ids) { const d = (100 * (E.scaledBy(b[k], R.ref[k], BETTER[k]) - E.scaledBy(a[k], R.ref[k], BETTER[k]))) / ids.length; dp[k].push(d); t += d; } tot.push(t); } }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, vt = mean(tot.map((x) => (x - mean(tot)) ** 2));
  return Object.fromEntries(ids.map((k) => { const m = mean(dp[k]), mt = mean(tot); return [k, { share: E.r2(dp[k].reduce((s, x, i) => s + (x - m) * (tot[i] - mt), 0) / dp[k].length / vt), sd: E.r2(Math.sqrt(mean(dp[k].map((x) => (x - m) ** 2)))) }]; }));
}
// ═══ 9. Variants ═════════════════════════════════════════════════════════════════════════════════════════════════════
const FL = { drift: 30, decay: 25, on: "pub" };
const results = [];
const add = (v) => { const R = runVariant(v); const m = metrics(R); const row = { id: v.id, group: v.group, v: { ...v, id: undefined, group: undefined }, cuts: R.cuts, m }; results.push(row); log(line(v.id, m)); return { R, row }; };

const r0 = add({ ...BASE, group: "baseline" });
const r0nf = add({ id: "baseline without floor", group: "baseline", floor: null });
const r0nb = add({ id: "baseline, engine buffer 0", group: "drivers", floor: FL, buffer: 0 });

// Drivers on the baseline
const DRV = drivers(r0.R);
DRV.varianceShares = varianceShares(r0.R);
// Counterfactual freezes: each input held at its hospital's own median (removes that input's year-to-year noise).
DRV.freeze = {};
for (const d of INPUTS) {
  const R = runVariant({ ...BASE, id: `freeze ${d.id}`, freeze: d.id });
  const m = metrics(R); DRV.freeze[d.id] = { keptIn: m.persistIn.kept, keptOut: m.persistOut.kept, live: m.persistLive?.kept, catchIn: m.in.catch, auc1In: m.in.auc1 };
  log(`  freeze ${d.id}: kept in ${pc(m.persistIn.kept)} out ${pc(m.persistOut.kept)} live ${pc(m.persistLive?.kept)}`);
}
// Cut clustering: share of hospital-years within ±3 engine points of a band edge (65, 82), vs a flat spread (6 of ~100 points each).
{ let n = 0, near65 = 0, near82 = 0; for (const run of r0.R.STAGE.values()) for (const r of Object.values(run)) { n++; if (Math.abs(r.lv - 65) <= 3) near65++; if (Math.abs(r.lv - 82) <= 3) near82++; } DRV.nearCuts = { readings: n, near65: near65 / n, near82: near82 / n }; }
// Direction: the share of readings whose year-on-year change is within ±3 engine points (the engine's direction line is ±1).
{ let n = 0, small = 0; for (const run of r0.R.STAGE.values()) for (const r of Object.values(run)) { n++; if (Math.abs(r.sl) <= 3) small++; } DRV.smallMoves = small / n; }
log(`drivers: ${JSON.stringify(DRV.kinds)} · varShares ${JSON.stringify(DRV.varianceShares)}`);

// Variant 1: floors (hospital-specific, from in-sample survivors)
const ctlPub = ROWS.filter((r) => r.period === "in" && !r.failed && r.k === 1).map((r) => r0.R.PUB.get(r.id)?.[r.y]);
const pctl = (p) => E.quant(ctlPub, p);
const FLOORS = [[20, 15], [25, 20], [30, 25], [35, 25], [35, 30], [40, 30]];
const pf = [[0.10, 0.05], [0.15, 0.075], [0.075, 0.035]].map(([a, b]) => [pctl(a), pctl(b), `${a * 100}th/${b * 100}th pct of in-sample survivors`]);
for (const [d, x, why] of [...FLOORS.map(([d, x]) => [d, x, ""]), ...pf]) add({ id: `V1 floor ${d}/${x}${why ? ` (${why})` : ""}`, group: "V1 floor", floor: { drift: d, decay: x, on: "pub" } });
// Variant 2: smoothing
for (const k of [2, 3]) {
  add({ id: `V2 score ${k}-yr average`, group: "V2 smoothing", smooth: { k, of: "score" }, floor: FL });
  add({ id: `V2 score ${k}-yr average, floor on average`, group: "V2 smoothing", smooth: { k, of: "score" }, floor: { ...FL, on: "staged" } });
  add({ id: `V2 inputs ${k}-yr average`, group: "V2 smoothing", smooth: { k, of: "inputs" }, floor: FL });
}
// Variant 3: robust inputs
add({ id: "V3 winsorise 1%/99%", group: "V3 robust", tf: { winsor: 0.01 }, floor: FL });
add({ id: "V3 winsorise 5%/95%", group: "V3 robust", tf: { winsor: 0.05 }, floor: FL });
add({ id: "V3 liquidity log(1+days)", group: "V3 robust", tf: { liqLog: true }, floor: FL });
add({ id: "V3 growth capped ±10%", group: "V3 robust", tf: { growthCap: 10 }, floor: FL });
add({ id: "V3 growth over 2 years (annual rate)", group: "V3 robust", tf: { growth2: true }, floor: FL });
add({ id: "V3 drop growth", group: "V3 robust", tf: { drop: ["growth"] }, floor: FL });
add({ id: "V3 drop liquidity", group: "V3 robust", tf: { drop: ["liquidity"] }, floor: FL });
add({ id: "V3 drop efficiency", group: "V3 robust", tf: { drop: ["efficiency"] }, floor: FL });
// Variant 4: clean the cost reports
add({ id: "V4 annualise revenue for growth", group: "V4 clean", clean: { annualise: true }, floor: FL });
add({ id: "V4 annualise + combine split years", group: "V4 clean", clean: { annualise: true, combine: true }, floor: FL });
add({ id: "V4 drop periods under 300 days", group: "V4 clean", clean: { minDays: 300 }, floor: FL });
// Variant 6: wider buffer
for (const b of [5, 8, 10, 15]) add({ id: `V6 engine buffer ${b}`, group: "V6 buffer", buffer: b, floor: FL });

// Variant 7 (driver check): cut points away from where hospitals cluster (the healthy cut is the survivors' median).
for (const cp of [[0.15, 0.35], [0.15, 0.25], [0.10, 0.35], [0.20, 0.50]]) add({ id: `V7 cut points at ${cp[0] * 100}th/${cp[1] * 100}th pct`, group: "V7 cuts", cutP: cp, floor: FL });

// Variant 5: small hospitals labelled lower confidence (metrics without them; stages unchanged)
const SMALL = [{ id: "beds < 25", beds: 25 }, { id: "beds < 50", beds: 50 }, { id: "critical access", cah: true }, { id: "critical access or beds < 50", cah: true, beds: 50 }];
const smallRes = SMALL.map((s) => {
  const m = metrics(r0.R, s), today = (TODAY || []).filter((id) => Number.isFinite(r0.R.PUB.get(id)?.[2024]));
  const nToday = today.filter((id) => smallOf(r0.R, id, 2024, s)).length;
  log(line(`V5 baseline without ${s.id}`, m) + ` · labelled ${nToday}/${today.length}`);
  return { id: s.id, rule: s, labelledToday: nToday, today: today.length, m };
});

// ═══ 10. Choice, in sample only ══════════════════════════════════════════════════════════════════════════════════════
// Rule (fixed before looking at unseen figures): stage AUC at 1 and 3 years each no worse than the baseline's − 0.01, catch
// no worse than the baseline's − 3 points, survivors flagged no more than + 3 points, all in sample; then the highest
// in-sample persistence.
const B = r0.row.m.in;
const ok = (m) => m.in.auc1 >= B.auc1 - 0.01 && m.in.auc3 >= B.auc3 - 0.01 && m.in.catch >= B.catch - 0.03 && m.in.survivors <= B.survivors + 0.03;
const bestOf = (g) => results.filter((r) => r.group === g && ok(r.m)).sort((a, b) => b.m.persistIn.kept - a.m.persistIn.kept)[0] ?? null;
const winners = Object.fromEntries(["V1 floor", "V2 smoothing", "V3 robust", "V4 clean", "V6 buffer", "V7 cuts"].map((g) => [g, bestOf(g)?.id ?? null]));
log(`best alone (in sample, within the guard rails): ${JSON.stringify(winners)}`);

// Combinations: a grid over the levers, judged by the same rule.
const combos = [];
const SM = [null, { k: 2, of: "score" }, { k: 3, of: "score" }, { k: 2, of: "inputs" }, { k: 3, of: "inputs" }];
const TF = [{}, { growth2: true }, { liqLog: true }, { growthCap: 10 }, { growth2: true, liqLog: true }];
const CL = [{}, { annualise: true, combine: true }];
const BU = [3, 5, 8, 10, 15];
const CP = [[0.15, 0.5], [0.15, 0.35]];
const FLS = [FL, { ...FL, on: "staged" }, { drift: 35, decay: 30, on: "pub" }, null];
const QUICK = args.includes("--quick");
for (const sm of QUICK ? SM.slice(0, 2) : SM) for (const tf of QUICK ? TF.slice(0, 1) : TF) for (const cl of CL) for (const bu of BU) for (const fl of FLS) for (const cp of CP) {
  if (!sm && fl?.on === "staged") continue;
  const id = `C ${sm ? `${sm.of} ${sm.k}y` : "no smoothing"} · ${Object.keys(tf).join("+") || "inputs as built"} · ${cl.annualise ? "clean" : "as filed"} · buffer ${bu} · floor ${fl ? `${fl.drift}/${fl.decay}${fl.on === "staged" ? " on smoothed" : ""}` : "none"} · cuts ${cp[0] * 100}/${cp[1] * 100}`;
  const R = runVariant({ id, smooth: sm, tf, clean: cl, buffer: bu, floor: fl, cutP: cp });
  const m = metrics(R);
  combos.push({ id, group: "combination", v: { smooth: sm, tf, clean: cl, buffer: bu, floor: fl, cutP: cp }, cuts: R.cuts, m });
}
log(`combinations: ${combos.length}`);
const okCombos = combos.filter((r) => ok(r.m)).sort((a, b) => b.m.persistIn.kept - a.m.persistIn.kept);
const reach = combos.filter((r) => r.m.persistIn.kept >= 0.75);
const recommended = okCombos[0] ?? null;
const bestAny = [...combos].sort((a, b) => b.m.persistIn.kept - a.m.persistIn.kept)[0];
if (recommended) log("RECOMMENDED (in sample): " + line(recommended.id, recommended.m));
log("most stable of all combinations (no guard rails): " + line(bestAny.id, bestAny.m));
okCombos.slice(0, 10).forEach((r) => log("  ok: " + line(r.id, r.m)));

// The recommended setting through the real engine for the live figure (today's hospitals, 2017–2024, as org-sectors.mjs).
let recVerify = null;
if (recommended && VERIFY > 0) {
  const R = runVariant({ id: recommended.id, ...recommended.v });
  const P = YEARS.filter((y) => y >= 2017).map((y) => `${y}-12`), ids = [...R.HY.keys()].sort((a, b) => E.h(`v${a}`) - E.h(`v${b}`)).slice(0, VERIFY);
  let n = 0, agree = 0;
  for (const id of ids) {
    const stg = R.STG.get(id) || {}, mapped = {};
    for (const [y, s] of Object.entries(stg)) if (Number(y) >= 2017) mapped[`${y}-12`] = Math.round(ORG.stageMap(s, R.cuts));
    if (!Object.keys(mapped).length) continue;
    const real = H.lifeRun(engine, mapped, P, P[0], R.buffer), emu = R.stageRun(id, YEARS.filter((y) => y >= 2017));
    for (const p of P) { const a = real[p]?.state ?? null, b = emu[Number(p.slice(0, 4))]?.raw ?? null; if (a === null && b === null) continue; n++; if (a === b) agree++; }
  }
  recVerify = { readings: n, agree };
  log(`engine check (recommended, live window): ${agree}/${n}`);
}
const recSmall = recommended ? SMALL.map((s) => { const R = runVariant({ id: recommended.id, ...recommended.v }); return { id: s.id, m: metrics(R, s) }; }) : null;

// ═══ 11. Out ═════════════════════════════════════════════════════════════════════════════════════════════════════════
const report = {
  run: new Date().toISOString().slice(0, 10), split: SPLIT, closures: { kept: CLOSED.length, in: CLOSED.filter((c) => c.period === "in").length, out: CLOSED.filter((c) => c.period === "out").length },
  rows: ROWS.length, persistenceBar: ORG.ORG_STAGES_MIN_KEPT, engineCheck: verify, engineCheckRecommended: recVerify,
  baseline: { ref: R0.ref, cuts: R0.cuts, floor: ORG.ORG_STAGE_FLOOR, buffer: BUFFER },
  selectionRule: "In sample only: stage AUC at 1 and 3 years each ≥ baseline − 0.01, catch ≥ baseline − 3 points, survivors flagged ≤ baseline + 3 points; then the highest in-sample persistence (2014→2019 transitions, all hospitals).",
  drivers: DRV, variants: results, small: smallRes, winnersAlone: winners,
  combinations: combos.map((c) => ({ id: c.id, ok: ok(c.m), cuts: c.cuts, in: { catch: c.m.in.catch, auc1: c.m.in.auc1, auc3: c.m.in.auc3, survivors: c.m.in.survivors, kept: c.m.persistIn.kept, big: c.m.persistIn.big }, out: { catch: c.m.out.catch, auc1: c.m.out.auc1, auc3: c.m.out.auc3, survivors: c.m.out.survivors, kept: c.m.persistOut.kept, big: c.m.persistOut.big, noWarning: c.m.out.noWarning }, live: c.m.persistLive?.kept })),
  recommended, recommendedSmall: recSmall, mostStableAny: bestAny, reach75InSample: reach.length,
  okCount: okCombos.length, topOk: okCombos.slice(0, 15).map((r) => r.id),
};
if (OUT) writeFileSync(OUT, JSON.stringify(report, null, 1) + "\n");
log("done");
