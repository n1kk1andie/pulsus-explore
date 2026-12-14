// BACK-TEST, analysis only (writes nothing into the app): how early do two candidate Organisational Health scores
// flag US banks that later failed, at 1 to 8 quarters before failure?
//   (a) EMM: momentum minus disorder (lib/atlas/orgHealth.ts), with its life state from the engine.
//   (b) a plain equal-weight average of the financial score and the operating-signal score.
// The approach and failure list follow Pulsus Ops, scripts/atlas/backtest-operating.mjs (FDIC failures 2019–2026, up to
// 50 surviving banks per failure from the same size band and quarter, AUC with lower readings riskier), copied here so the
// Ops repo is only read. Its engine (scripts/atlas/lib.mjs) is loaded from the Ops checkout given, read only.
//
//   node --experimental-strip-types --no-warnings scripts/operational/backtest-emm.mjs <ops checkout> [cacheDir] [--json out.json]
//
// Limits: complaints data covers only the largest banks, none of which failed in the period, so disorder here is staff
// falling from one quarter to the next alone; the percentiles are taken among every FDIC filer each quarter; a single
// reading's state (rolling four-quarter average, no buffer, which needs the run before it).
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const { percentiles, emmScore } = await import("../../lib/atlas/orgHealth.ts");

const args = process.argv.slice(2);
const OUT = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;
const pos = args.filter((a, k) => !a.startsWith("--") && args[k - 1] !== "--json");
const OPS = resolve(pos[0] || "../ops");
const CACHE = pos[1] || join(tmpdir(), "pulsus-explore", "fdic-backtest-emm");
const { cached, readInstitution } = await import(pathToFileURL(join(OPS, "scripts/atlas/lib.mjs")).href);
const engine = await import(pathToFileURL(join(OPS, "scripts/atlas/lib.mjs")).href);
const FROM = "2019-01-01", TO = "2026-12-31";
const KS = [1, 2, 3, 4, 5, 6, 7, 8], SHOW = [1, 2, 4, 8];
const CONTROLS = 50;
const FLAG = 0.2;   // flagged: in the lowest fifth of the surviving banks' readings that quarter

// ── as in backtest-operating.mjs: operating signals and the financial score ──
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
const failures = JSON.parse(cached(CACHE, "failures.json", `https://api.fdic.gov/banks/failures?filters=FAILDATE:%5B${FROM}%20TO%20${TO}%5D&fields=CERT,FAILDATE,QBFASSET&limit=1000&format=json`)).data.map((x) => x.data);
const failed = new Set(failures.map((f) => f.CERT));
const lastBefore = (d) => { const [m, , y] = d.split("/").map(Number); const day = new Date(Date.UTC(y, m - 1, Number(d.split("/")[1]))); let i = y * 4 + Math.floor((m - 1) / 3) - 1; while (new Date(`${qOf(i + 1).slice(0, 4)}-${qOf(i + 1).slice(4, 6)}-${qOf(i + 1).slice(6)}T00:00:00Z`) < day) i++; return i; };
function financialAt(cert, q) {
  const qs = Array.from({ length: 12 }, (_, k) => qOf(qIdx(q) - 11 + k));
  const values = {};
  for (const p of qs) { const d = at(p).get(cert); if (!d) continue;
    for (const m of METRICS) { const v = m.id === "pd" ? (d.LNLSGR > 0 ? (100 * d.P3LNLS) / d.LNLSGR : d.LNLSGR === 0 && d.P3LNLS === 0 ? 0 : undefined) : d[m.f]; if (Number.isFinite(v)) (values[m.id] ||= {})[period(p)] = v; } }
  if (METRICS.filter((m) => Number.isFinite(values[m.id]?.[period(q)])).length < METRICS.length) return null;
  const r = readInstitution(values, METRICS, qs.map(period));
  return Number.isFinite(r.ohi[period(q)]) ? r.ohi[period(q)] : null;
}

// ── (a) EMM, as lib/atlas/orgHealth.ts reads it: every filer's percentiles at a quarter ──
const emmAt = new Map();   // q → Map(cert → score)
function emmQuarter(q) {
  if (emmAt.has(q)) return emmAt.get(q);
  const now = at(q), yr = at(qOf(qIdx(q) - 4)), pq = at(qOf(qIdx(q) - 1));
  const g = new Map(), e = new Map(), s = new Map();
  for (const [cert, d] of now) {
    const a0 = yr.get(cert)?.ASSET; if (d.ASSET > 0 && a0 > 0) g.set(cert, (d.ASSET / a0 - 1) * 100);
    if (Number.isFinite(d.EEFFR) && d.EEFFR > 0 && d.EEFFR < 500) e.set(cert, d.EEFFR);
    const s0 = pq.get(cert)?.NUMEMP; if (d.NUMEMP > 0 && s0 > 0) s.set(cert, (d.NUMEMP / s0 - 1) * 100);
  }
  const pg = percentiles(g), pe = percentiles(e), ps = percentiles(s), out = new Map();
  for (const cert of now.keys()) { const x = emmScore({ growth: pg.get(cert), efficiency: pe.has(cert) ? 1 - pe.get(cert) : undefined, staff: ps.has(cert) ? 1 - ps.get(cert) : undefined }).score; if (x !== null) out.set(cert, x); }
  emmAt.set(q, out); return out;
}
const OH_METRIC = [{ id: "oh", name: "Organisational Health", driver: "operations", good: 100, bad: 0 }];
const RANK = { Growth: 4, Steady: 3, Turnaround: 2, Drift: 1, Distress: 0 };
/** The EMM life state at q: the engine on the rolling four-quarter average of the bank's EMM readings over the 12 quarters to q. */
function emmState(cert, q) {
  const qs = Array.from({ length: 15 }, (_, k) => qOf(qIdx(q) - 14 + k));
  const raw = qs.map((p) => emmQuarter(p).get(cert));
  const ser = {};
  for (let i = 3; i < qs.length; i++) { const xs = raw.slice(i - 3, i + 1); if (xs.every(Number.isFinite)) ser[period(qs[i])] = Math.round(xs.reduce((a, b) => a + b, 0) / 4); }
  const ps = qs.slice(3).map(period);
  if (!Number.isFinite(ser[ps.at(-1)]) || !engine.statesOk(ps.filter((p) => Number.isFinite(ser[p])))) return null;
  return readInstitution({ oh: ser }, OH_METRIC, ps).state ?? null;
}

const h = (s) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0; };
const rows = [];
for (const f of failures) {
  const last = lastBefore(f.FAILDATE);
  for (const k of KS) {
    const qi = last - (k - 1), q = qOf(qi), qa = qOf(qi - 4);
    const now = at(q).get(f.CERT); if (!now || !Number.isFinite(now.ASSET)) continue;
    const b = band(now.ASSET);
    const one = (cert, d, isFailed) => {
      const op = opOf(d, at(qa).get(cert)), fin = financialAt(cert, q), emm = emmQuarter(q).get(cert);
      if (op === null || fin === null || !Number.isFinite(emm)) return false;
      const st = emmState(cert, q);
      rows.push({ k, q, cert, failed: isFailed, caseOf: isFailed ? undefined : f.CERT, emm, state: st, avg: (fin + op) / 2, fin, op });
      return true;
    };
    if (!one(f.CERT, now, true)) continue;
    const pool = [...at(q).values()].filter((d) => !failed.has(d.CERT) && Number.isFinite(d.ASSET) && band(d.ASSET) === b).sort((x, y) => h(`${x.CERT}-${q}-${f.CERT}`) - h(`${y.CERT}-${q}-${f.CERT}`));
    let n = 0; for (const d of pool) { if (n >= CONTROLS) break; if (one(d.CERT, d, false)) n++; }
  }
}
function auc(cases, ctrls) { if (!cases.length || !ctrls.length) return null; let s = 0; for (const a of cases) for (const b of ctrls) s += a < b ? 1 : a === b ? 0.5 : 0; return s / (cases.length * ctrls.length); }
const r2 = (x) => (x === null ? null : Math.round(x * 100) / 100);
const quant = (xs, p) => { const v = [...xs].sort((a, b) => a - b); return v[Math.floor((v.length - 1) * p)]; };
const median = (xs) => { const v = [...xs].sort((a, b) => a - b), n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
// Flagged at a quarter: the reading in the lowest fifth of that failure's surviving banks' readings; for (a), or a state of Drift or Distress.
const SCORES = {
  emm: { label: "(a) EMM: momentum minus disorder, plus state", get: (r) => r.emm, flagAlso: (r) => r.state === "Drift" || r.state === "Distress" },
  emmScoreOnly: { label: "(a) EMM score alone (no state)", get: (r) => r.emm },
  emmState: { label: "(a) EMM state alone (Growth 4 … Distress 0)", get: (r) => (r.state ? RANK[r.state] : null) },
  avg: { label: "(b) equal-weight average of financial and operating scores", get: (r) => r.avg },
  fin: { label: "financial score alone (reference)", get: (r) => r.fin },
};
const report = { failures: failures.length, controlsPerFailure: CONTROLS, flag: `lowest ${FLAG * 100}% of the surviving banks' readings that quarter`, byScore: {} };
for (const [id, S] of Object.entries(SCORES)) {
  const byK = {};
  const flagged = new Map();   // cert → Set(k)
  for (const k of KS) {
    const rs = rows.filter((r) => r.k === k && S.get(r) !== null && Number.isFinite(S.get(r)));
    const cs = rs.filter((r) => r.failed), ct = rs.filter((r) => !r.failed);
    byK[k] = { failed: cs.length, survived: ct.length, auc: r2(auc(cs.map(S.get), ct.map(S.get))) };
    for (const c of cs) {
      const mine = ct.filter((r) => r.caseOf === c.cert).map(S.get); if (!mine.length) continue;
      if (S.get(c) <= quant(mine, FLAG) || S.flagAlso?.(c)) { if (!flagged.has(c.cert)) flagged.set(c.cert, new Set()); flagged.get(c.cert).add(k); }
    }
  }
  // Quarters of warning: how many quarters in a row, counting back from the last before failure, the bank was flagged.
  const certs = [...new Set(rows.filter((r) => r.failed && r.k === 1).map((r) => r.cert))];
  const warn = certs.map((c) => { let n = 0; while (flagged.get(c)?.has(n + 1)) n++; return n; });
  report.byScore[id] = { label: S.label, auc: Object.fromEntries(SHOW.map((k) => [k, byK[k]])), aucAll: byK, warning: { banks: certs.length, medianQuarters: median(warn), flaggedAtAll: warn.filter((x) => x > 0).length } };
}
console.log(`FDIC failures ${FROM} – ${TO}: ${failures.length}; up to ${CONTROLS} surviving banks each, same size band and quarter; flag: ${report.flag}.`);
console.log(`| Score | AUC 1q | AUC 2q | AUC 4q | AUC 8q | Median quarters of warning | Failed banks (1q) |`);
for (const x of Object.values(report.byScore)) console.log(`| ${x.label} | ${SHOW.map((k) => `${x.auc[k].auc} (${x.auc[k].failed}/${x.auc[k].survived})`).join(" | ")} | ${x.warning.medianQuarters} (flagged at all: ${x.warning.flaggedAtAll}) | ${x.warning.banks} |`);
if (OUT) writeFileSync(OUT, JSON.stringify(report, null, 1));
