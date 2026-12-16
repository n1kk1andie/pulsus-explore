// The outlook's transition tables (lib/atlas/outlook.ts): fitted per sector from the stages its organisations actually moved
// between, and tested on later years not used to fit them. Writes lib/atlas/data/outlook-matrices.json (with --write) and
// prints the test. Analysis, 16 December 2026. Changes no score and no stage: only the outlook reads these tables.
//
// Each sector's PUBLISHED stage path (lib/atlas/orgHealth.ts, method ORG_METHOD_VERSION), rebuilt from the publishers'
// historical files: its inputs, orgScore on the sector's fixed reference, the rolling average (ORG_ROLL; the sector's roll),
// stageMap with the sector's cut points, the engine's stage rule (band 82/65, slope ±1, three years of readings first) with
// the buffer (banks OP_BUFFER; the sector's), then the floor (ORG_STAGE_FLOOR, with the credit unions' exit buffer). The
// engine's rule is emulated here (as scripts/operational/backtest-*-stability.mjs, checked against the engine there).
//   US banks        FDIC call reports (BankFind), every bank 2002–2026, momentum (the 2008–2014 fit years have no CFPB
//                   complaints side); fit 2008 Q1 – 2014 Q4; test 2015 Q1 – 2026 Q3.
//   Credit unions   NCUA 5300 call reports 2004–2026; fit 2009 Q1 – 2014 Q4; test 2015 Q1 – 2026 Q3.
//   Hospitals       CMS HCRIS cost reports, file years 2011–2024; fit 2014–2019; test 2020–2024.
// The table: transition counts in the fit years, Laplace smoothing (add 1 to every cell); a row with fewer than
// SHRINK_BELOW transitions blended toward the engine's own (hand-set) row with weight n / (n + SHRINK_K). Then γ, the tilt's
// strength, by maximum likelihood (0 to 5 by 0.01) with the table held.
//
// Δ, the tilt's reading, is the engine's own (scripts/atlas/lib.mjs emmDelta in the Pulsus Ops checkout given).
//   node --experimental-strip-types --no-warnings scripts/operational/outlook-fit.mjs <ops checkout> <fdic cache> <ncua cache> <cms cache> [--write]
// The caches: the FDIC quarters as <q>-bt.json (BankFind /banks/financials, fields CERT, ASSET, EEFFR, NCLNLSR, RBC1AAJ),
// the NCUA quarters as derived/q-<period>.json (scripts/operational/backtest-cu.mjs), the CMS CostReport_<year>_Final.csv files.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const ORG = await import("../../lib/atlas/orgHealth.ts");
const { OP_BUFFER } = await import("../../lib/atlas/operational.ts");
const OL = await import("../../lib/atlas/outlook.ts");

const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith("--"));
const OPS = resolve(pos[0]), FDIC = resolve(pos[1]), NCUA = resolve(pos[2]), CMS = resolve(pos[3]), WRITE = args.includes("--write");
const engine = await import(pathToFileURL(join(OPS, "scripts/atlas/lib.mjs")).href);
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);
const ROOT = new URL("../../", import.meta.url).pathname;
const S = OL.OUTLOOK_STATES, ix = (s) => S.indexOf(s), r3 = (x) => Math.round(x * 1000) / 1000;
/** The engine's own (hand-set) table and tilt (Pulsus Ops: its P0 and EMM_GAMMA). */
const P0_ROWS = { Growth: { Growth: 0.60, Steady: 0.30, Drift: 0.08, Distress: 0.02 }, Steady: { Growth: 0.20, Steady: 0.55, Drift: 0.20, Distress: 0.05 }, Drift: { Steady: 0.25, Drift: 0.45, Distress: 0.22, Turnaround: 0.08 }, Distress: { Distress: 0.55, Drift: 0.15, Turnaround: 0.30 }, Turnaround: { Steady: 0.35, Growth: 0.10, Turnaround: 0.35, Drift: 0.20 } };
export const P0 = S.map((i) => S.map((j) => P0_ROWS[i][j] ?? 0)), GAMMA0 = 1.6;
export const SHRINK_BELOW = 300, SHRINK_K = 100;

// ── the published stage path, emulated ──
const classify = (m, sl) => (m >= 82 ? (sl > 1 ? "Growth" : "Steady") : m >= 65 ? (sl < -1 ? "Drift" : "Steady") : sl > 1 ? "Turnaround" : "Distress");
const SEV = { Distress: 2, Drift: 1 };
function pathOf(scores, { roll, cuts, buffer, floor, yearly }) {
  const N = scores.length, mapped = new Array(N).fill(null);
  for (let t = roll - 1; t < N; t++) { const xs = scores.slice(t - roll + 1, t + 1); if (xs.every((x) => x !== null)) mapped[t] = Math.round(ORG.stageMap(xs.reduce((a, b) => a + b, 0) / roll, cuts)); }
  const eng = new Array(N).fill(null);
  let first = -1, prev = null;
  for (let t = 0; t < N; t++) {
    const m = mapped[t];
    if (m === null) { prev = null; continue; }
    if (first < 0) first = t;
    let mp = null;
    if (yearly) mp = t >= 1 && mapped[t - 1] !== null ? mapped[t - 1] : t >= 2 && mapped[t - 2] !== null ? mapped[t - 2] : null;
    else for (let u = t - 1; u >= 0; u--) if (mapped[u] !== null) { mp = mapped[u]; break; }
    let st = null;
    if (t - first >= (yearly ? 3 : 11)) {
      st = classify(m, mp === null ? 0 : m - mp);
      if (prev && st !== prev && buffer) for (const d of [-buffer, buffer]) { const w = Math.max(0, Math.min(100, m + d)); if (classify(w, mp === null ? 0 : w - mp) === prev) { st = prev; break; } }
    }
    eng[t] = st; prev = st;
  }
  const out = new Array(N).fill(null); let was = null;
  for (let t = 0; t < N; t++) {
    if (!eng[t]) { was = null; continue; }
    const x = scores[t];
    if (x === null) { was = null; out[t] = eng[t]; continue; }
    const f = x < floor.decay || (was === "Distress" && x < floor.decay + floor.exit) ? "Distress" : x < floor.drift || (was && x < floor.drift + floor.exit) ? "Drift" : null;
    was = f; out[t] = f && SEV[f] > (SEV[eng[t]] ?? 0) ? f : eng[t];
  }
  // Δ at each period, as lib/atlas/outlook.ts withTrainedOutlook reads it.
  const periods = scores.map((_, i) => String(i));
  const lives = Object.fromEntries(out.map((s, i) => [String(i), s]).filter(([, s]) => s).map(([p, s]) => [p, { state: s }]));
  const mrec = Object.fromEntries(mapped.map((m, i) => [String(i), m]).filter(([, m]) => m !== null));
  const delta = new Array(N).fill(null);
  for (const p of Object.keys(lives)) { const k = Number(p); const prevs = []; for (let u = k - 1; u >= 0 && prevs.length < 2; u--) { if (yearly && k - u > (prevs.length ? 3 : 2)) break; if (mapped[u] !== null) prevs.push(mapped[u]); } delta[k] = engine.emmDelta(mapped[k], prevs[0] ?? null, prevs[1] ?? null); }
  void periods; void mrec;
  return { stage: out, delta };
}

// ── fitting and testing ──
const nextDist = (P, g, cur, d) => OL.nextDistribution(P, g, cur, d);
const EPS = 1e-6;
const logLik = (P, tr, g) => tr.reduce((a, t) => a + Math.log(Math.max(EPS, nextDist(P, g, t.cur, t.delta)[ix(t.next)])), 0);
function fit(tr) {
  const C = S.map(() => S.map(() => 0)); for (const t of tr) C[ix(t.cur)][ix(t.next)]++;
  const shrunk = [];
  const P = C.map((row, i) => {
    const n = row.reduce((a, b) => a + b, 0), lap = row.map((c) => (c + 1) / (n + S.length));
    if (n >= SHRINK_BELOW) return lap;
    const w = n / (n + SHRINK_K), out = lap.map((x, j) => w * x + (1 - w) * P0[i][j]);
    shrunk.push({ row: S[i], transitions: n, k: SHRINK_K, weight: r3(w), fitted: lap.map(r3), handSet: P0[i], result: out.map(r3) });
    return out;
  });
  let best = { gamma: 0, ll: -Infinity };
  for (let g = 0; g <= 5 + 1e-9; g += 0.01) { const ll = logLik(P, tr, g); if (ll > best.ll) best = { gamma: Math.round(g * 100) / 100, ll }; }
  return { C, P, gamma: best.gamma, ll: best.ll, llUntilted: logLik(P, tr, 0), shrunk };
}
function test(models, tr) {
  const out = {};
  for (const [id, f] of Object.entries(models)) {
    let hit = 0, moved = 0, mh = 0, ll = 0, br = 0;
    for (const t of tr) { const p = f(t), j = ix(t.next), top = S[p.indexOf(Math.max(...p))]; if (top === t.next) hit++; if (t.next !== t.cur) { moved++; if (top === t.next) mh++; } ll -= Math.log(Math.max(EPS, p[j])); br += p.reduce((a, x, k) => a + (x - (k === j ? 1 : 0)) ** 2, 0); }
    const n = tr.length || 1; out[id] = { n: tr.length, accuracy: r3(hit / n), accuracyWhereChanged: r3(mh / (moved || 1)), changed: moved, logLoss: r3(ll / n), brier: r3(br / n) };
  }
  return out;
}
function sector(id, { periods, orgs, method, fitR, testR }) {
  const tr = [];
  for (const sc of orgs.values()) { const { stage, delta } = pathOf(sc, method); for (let t = 0; t + 1 < periods.length; t++) if (stage[t] && stage[t + 1]) tr.push({ p: periods[t], q: periods[t + 1], cur: stage[t], next: stage[t + 1], delta: delta[t] }); }
  const inR = (t, [a, b]) => t.p >= a && t.q <= b;
  const TF = tr.filter((t) => inR(t, fitR)), TT = tr.filter((t) => inR(t, testR));
  const F = fit(TF), stay = TF.filter((t) => t.cur === t.next).length / TF.length;
  const res = test({
    handSet: (t) => nextDist(P0, GAMMA0, t.cur, t.delta),
    trained: (t) => nextDist(F.P, F.gamma, t.cur, t.delta),
    persistence: (t) => S.map((s) => (s === t.cur ? stay : (1 - stay) / 4)),
  }, TT);
  log(`${id}: fit ${TF.length} (${fitR.join(" – ")}), γ̂ ${F.gamma}; test ${TT.length}: ${JSON.stringify(res)}`);
  return { F, stay, res, nFit: TF.length };
}

const out = { about: "The outlook's transition tables (lib/atlas/outlook.ts), one per sector, fitted to the stages its organisations actually moved between in the fit years and tested on later years. Made by scripts/operational/outlook-fit.mjs. The score and the stage do not read these.", date: "2026-12-16", smoothing: "Laplace: add 1 to every cell; a row with fewer than " + SHRINK_BELOW + " transitions blended toward the engine's own row with weight n / (n + " + SHRINK_K + ")", gammaFit: "maximum likelihood, 0 to 5 by 0.01, the table held", states: [...S], handSet: { P: P0, gamma: GAMMA0, source: "the engine's own table and tilt (Pulsus Ops: P0 and EMM_GAMMA)" }, sectors: {} };
const put = (id, r, fitYears, testYears, stagePath) => { out.sectors[id] = { P: r.F.P, gamma: r.F.gamma, fitYears, transitions: r.nFit, counts: r.F.C, stagePath, shrunk: r.F.shrink ?? r.F.shrunk, logLik: { gammaHat: Math.round(r.F.ll * 10) / 10, untilted: Math.round(r.F.llUntilted * 10) / 10 }, test: { years: testYears, persistenceStay: r3(r.stay), ...r.res } }; };

// ═══ US banks ═══
{
  const QS = []; for (let y = 2002; y <= 2026; y++) for (const m of ["0331", "0630", "0930", "1231"]) { const q = `${y}${m}`; if (q <= "20260930") QS.push(q); }
  const data = QS.map((q) => new Map(JSON.parse(readFileSync(join(FDIC, `${q}-bt.json`), "utf8")).data.map((x) => [x.data.CERT, x.data])));
  const certs = new Set(data.flatMap((d) => [...d.keys()])), orgs = new Map();
  for (const c of certs) {
    const sc = QS.map((_, t) => { const d = data[t].get(c); if (!d) return null; const x = {}; const a0 = t >= 4 ? data[t - 4].get(c)?.ASSET : undefined;
      if (d.ASSET > 0 && a0 > 0) x.growth = (d.ASSET / a0 - 1) * 100;
      if (Number.isFinite(d.EEFFR) && d.EEFFR > 0 && d.EEFFR < 500) x.efficiency = d.EEFFR;
      if (Number.isFinite(d.NCLNLSR) && d.NCLNLSR >= 0) x.loanQuality = d.NCLNLSR;
      if (Number.isFinite(d.RBC1AAJ) && d.RBC1AAJ > 0 && d.RBC1AAJ < 100) x.capital = d.RBC1AAJ;
      return ORG.orgScore(x).score; });
    if (sc.some((x) => x !== null)) orgs.set(c, sc);
  }
  const periods = QS.map((q) => `${q.slice(0, 4)}-${q.slice(4, 6)}`);
  const r = sector("us-banks", { periods, orgs, method: { roll: ORG.ORG_ROLL, cuts: ORG.ORG_CUTS, buffer: OP_BUFFER, floor: ORG.ORG_STAGE_FLOOR["us-banks"], yearly: false }, fitR: ["2008-03", "2014-12"], testR: ["2015-03", "2026-09"] });
  put("us-banks", r, "2008 Q1 – 2014 Q4", "2015 Q1 – 2026 Q3", `every US bank (FDIC call reports), momentum; rolling ${ORG.ORG_ROLL}, cuts ${ORG.ORG_CUTS.weak}/${ORG.ORG_CUTS.healthy}, buffer ${OP_BUFFER}, floor 30/25`);
}
// ═══ credit unions ═══
{
  const QS = []; for (let y = 2004; y <= 2026; y++) for (const m of ["03", "06", "09", "12"]) { const p = `${y}-${m}`; if (p <= "2026-09") QS.push(p); }
  const A = { ACCT_010: 0, ACCT_025B: 1, ACCT_041B: 2, ACCT_661A: 3, ACCT_997: 4 };
  const data = QS.map((p) => JSON.parse(readFileSync(join(NCUA, "derived", `q-${p}.json`), "utf8")));
  const S_ = ORG.ORG_SECTORS["us-credit-unions"], AV = ORG.ORG_AVERAGE["us-credit-unions"], orgs = new Map();
  for (const cu of new Set(data.flatMap((d) => Object.keys(d)))) {
    const raw = QS.map((p, t) => { const v = data[t][cu]; if (!v) return null; const n = (k) => v[A[k]], assets = n("ACCT_010"); if (!(assets > 0)) return null;
      const month = Number(p.slice(5, 7)), dec = t - month / 3, a0 = t >= 4 ? data[t - 4][cu]?.[A.ACCT_010] : undefined, x = {};
      if (a0 > 0) x.growth = (assets / a0 - 1) * 100;
      const roa = ORG.cuRoa(n("ACCT_661A"), month, assets, dec >= 0 ? data[dec][cu]?.[A.ACCT_010] : undefined); if (roa !== undefined) x.roa = roa;
      if (n("ACCT_025B") > 0 && n("ACCT_041B") >= 0) x.loanQuality = (100 * n("ACCT_041B")) / n("ACCT_025B");
      if (Number.isFinite(n("ACCT_997")) && n("ACCT_997") !== null) { const c = (100 * n("ACCT_997")) / assets; if (c > -50 && c < 100) x.capital = c; }
      return x; });
    const sc = QS.map((_, t) => { const now = raw[t]; if (!now) return null; const y = {};
      for (const d of S_.inputs) { const v = d.id === "growth" && !AV.growth ? now.growth : ORG.trailingMean([0, 1, 2, 3].slice(0, AV.periods).map((k) => (t - k >= 0 ? raw[t - k]?.[d.id] : undefined)), AV); if (v !== undefined) y[d.id] = v; }
      return ORG.orgScore(y, S_.ref, S_.inputs).score; });
    if (sc.some((x) => x !== null)) orgs.set(cu, sc);
  }
  const r = sector("us-credit-unions", { periods: QS, orgs, method: { roll: S_.roll, cuts: S_.cuts, buffer: S_.buffer, floor: ORG.ORG_STAGE_FLOOR["us-credit-unions"], yearly: false }, fitR: ["2009-03", "2014-12"], testR: ["2015-03", "2026-09"] });
  put("us-credit-unions", r, "2009 Q1 – 2014 Q4", "2015 Q1 – 2026 Q3", `every US credit union (NCUA 5300); rolling ${S_.roll}, cuts ${S_.cuts.weak}/${S_.cuts.healthy}, buffer ${S_.buffer}, floor 28/22 with a 5-point exit`);
}
// ═══ hospitals ═══
{
  const csv = (text) => { const rows = []; let row = [], f = "", q = false; for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f.replace(/\r$/, "")); rows.push(row); row = []; f = ""; } else f += c; } if (f || row.length) { row.push(f); rows.push(row); } const [h, ...rs] = rows; return rs.filter((r) => r.length > 1).map((r) => Object.fromEntries(h.map((k, i) => [k.trim(), r[i]]))); };
  const num = (x) => { const v = Number(x); return x === "" || x == null || !Number.isFinite(v) ? null : v; };
  const span = (r) => (Date.parse(r.e) - Date.parse(r.b)) / 864e5;
  const YEARS = []; for (let y = 2011; y <= 2024; y++) YEARS.push(y);
  const best = new Map();
  for (const y of YEARS) for (const r of csv(readFileSync(join(CMS, `CostReport_${y}_Final.csv`), "latin1"))) {
    if (r["Provider Type"] !== "1") continue;
    const rec = { ccn: r["Provider CCN"], b: r["Fiscal Year Begin Date"], e: r["Fiscal Year End Date"], npr: num(r["Net Patient Revenue"]), other: num(r["Total Other Income"]), opex: num(r["Less Total Operating Expense"]), dep: num(r["Depreciation Cost"]), cash: num(r["Cash on Hand and in Banks"]), tinv: num(r["Temporary Investments"]), ta: num(r["Total Assets"]), fund: num(r["Total Fund Balances"]) };
    const k = `${rec.ccn}|${y}`, cur = best.get(k); if (!cur || span(rec) > span(cur)) best.set(k, rec);
  }
  const within = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
  const S_ = ORG.ORG_SECTORS["us-hospitals"], AV = ORG.ORG_AVERAGE["us-hospitals"], GY = S_.growthYears, orgs = new Map();
  for (const ccn of new Set([...best.values()].map((r) => r.ccn))) {
    const recs = YEARS.map((y) => { const r = best.get(`${ccn}|${y}`); return r && r.npr >= 1e6 ? r : null; });
    const rev = (r) => (r ? r.npr + (r.other || 0) : NaN);
    const raw = recs.map((r, i) => { if (!r) return null; const x = {}, now = rev(r), opex = r.opex, dep = r.dep || 0, days = span(r) + 1, cash = (r.cash || 0) + (r.tinv || 0);
      const gr = ORG.annualGrowth(now, rev(i >= GY ? recs[i - GY] : null), GY); if (gr !== undefined) x.growth = gr;
      const ef = now > 0 && Number.isFinite(opex) ? within((100 * opex) / now, 1, 500) : undefined; if (ef !== undefined) x.efficiency = ef;
      const ca = r.ta > 0 && Number.isFinite(r.fund) ? within((100 * r.fund) / r.ta, -300, 100) : undefined; if (ca !== undefined) x.capital = ca;
      const li = opex - dep > 0 && days > 90 ? within(cash / ((opex - dep) / days), 0, 1000) : undefined; if (li !== undefined) x.liquidity = li;
      return x; });
    const sc = YEARS.map((_, i) => { if (!raw[i]) return null; const y = {};
      for (const d of S_.inputs) { const v = d.id === "growth" && !AV.growth ? raw[i].growth : ORG.trailingMean([0, 1, 2].slice(0, AV.periods).map((k) => (i - k >= 0 ? raw[i - k]?.[d.id] : undefined)), AV); if (v !== undefined) y[d.id] = v; }
      return ORG.orgScore(y, S_.ref, S_.inputs).score; });
    if (sc.some((x) => x !== null)) orgs.set(ccn, sc);
  }
  const r = sector("us-hospitals", { periods: YEARS.map((y) => `${y}-12`), orgs, method: { roll: S_.roll, cuts: S_.cuts, buffer: S_.buffer, floor: ORG.ORG_STAGE_FLOOR["us-hospitals"], yearly: true }, fitR: ["2014-12", "2019-12"], testR: ["2020-12", "2024-12"] });
  put("us-hospitals", r, "fiscal years 2014–2019", "2020–2024", `every US hospital (HCRIS, Provider Type 1, ≥ $1M net patient revenue); cuts ${S_.cuts.weak}/${S_.cuts.healthy}, buffer ${S_.buffer}, floor 30/25`);
}
for (const s of Object.values(out.sectors)) { s.P = s.P.map((row) => { const v = row.map((x) => Math.round(x * 1e6) / 1e6); const d = 1 - v.reduce((a, b) => a + b, 0); const k = v.indexOf(Math.max(...v)); v[k] = Math.round((v[k] + d) * 1e6) / 1e6; return v; }); }
console.log(JSON.stringify(Object.fromEntries(Object.entries(out.sectors).map(([k, s]) => [k, { gamma: s.gamma, transitions: s.transitions, shrunk: s.shrunk, test: s.test }])), null, 1));
if (WRITE) { writeFileSync(join(ROOT, "lib/atlas/data/outlook-matrices.json"), JSON.stringify(out, null, 1) + "\n"); log("written lib/atlas/data/outlook-matrices.json"); }
