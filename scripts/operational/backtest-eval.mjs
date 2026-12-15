// Shared evaluation for the out-of-sample back-tests of credit unions (backtest-cu.mjs) and hospitals (backtest-hospitals.mjs),
// analysis only. The same measures as scripts/operational/backtest-oos.mjs (US banks), written once here so both read alike:
//   AUC at each lead (the chance a failing organisation reads lower than a surviving one of the same size in the same period),
//   median warning (how many periods in a row, counting back from the last before failure, the organisation was flagged),
//   false alarms (the share of surviving organisations' readings flagged at the same threshold, averaged over the leads).
// A reading is flagged when it is at or below the score's threshold (the 20th percentile of the in-sample surviving readings),
// or, for a score with stages, when its stage is Drift or Distress (shown as Decay).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Generic client name only, never personal details. */
export const UA = "Mozilla/5.0 (compatible; research back-test)";
/** Download once into the cache (curl honours the machine's proxy settings), with retries for dropped connections. */
export function fetchOnce(cache, name, url) {
  mkdirSync(cache, { recursive: true });
  const f = join(cache, name);
  if (!existsSync(f)) {
    let err;
    for (let i = 0; i < 4; i++) { try { execFileSync("curl", ["-sSfL", "-m", "900", "-A", UA, "-o", f, url]); return f; } catch (e) { err = e; } }
    throw err;
  }
  return f;
}
export const cachedText = (cache, name, url) => readFileSync(fetchOnce(cache, name, url), "latin1");
export const cachedJson = (cache, name, make) => { mkdirSync(cache, { recursive: true }); const f = join(cache, name); if (!existsSync(f)) writeFileSync(f, JSON.stringify(make())); return JSON.parse(readFileSync(f, "utf8")); };

export const h = (s) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0; };
export const quant = (xs, p) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); return v[Math.floor((v.length - 1) * p)]; };
export const median = (xs) => { const v = [...xs].sort((a, b) => a - b), n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
export const r2 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
export function auc(cases, ctrls) { if (!cases.length || !ctrls.length) return null; let s = 0; for (const a of cases) for (const b of ctrls) s += a < b ? 1 : a === b ? 0.5 : 0; return s / (cases.length * ctrls.length); }
/** Median and spread (interquartile range ÷ 1.349) of a pool, as lib/atlas/orgHealth.ts's ORG_REF. */
export const refOfPool = (v) => { v = v.filter(Number.isFinite).sort((a, b) => a - b); const qq = (p) => v[Math.floor((v.length - 1) * p)]; return { median: qq(0.5), scale: (qq(0.75) - qq(0.25)) / 1.349, n: v.length }; };
const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
/** lib/atlas/orgHealth.ts's scaling for any input: the normal curve against a fixed median and spread, 1 = stronger. */
export const scaledBy = (v, r, better) => { if (!Number.isFinite(v)) return undefined; const p = 0.5 * (1 + erf(Math.max(-6, Math.min(6, (v - r.median) / r.scale)) / Math.SQRT2)); return better === "higher" ? p : 1 - p; };
/** D2's score (momentum only, equal weights, at least `min` inputs), for inputs other than the banks' four. */
export function d2Of(raw, ref, inputs, min = 3) {
  const m = inputs.map((d) => scaledBy(raw[d.id], ref[d.id], d.better)).filter(Number.isFinite);
  return m.length < min ? null : Math.round(100 * (m.reduce((a, b) => a + b, 0) / m.length));
}

/**
 * rows: { k, id, failed, period: "in" | "out", caseOf, [score ids]: number, state?: string }
 * scores: { id: { label, get(r), staged?: true } }, ks: leads for the AUC, warnKs: leads for the warning run.
 */
export function evaluate(rows, scores, ks, warnKs, thresholds) {
  const bad = (s) => s === "Drift" || s === "Distress";
  const flagged = (id, r) => scores[id].get(r) <= thresholds[id] || (scores[id].staged && bad(r.state));
  const sets = { in: (r) => r.period === "in", out: (r) => r.period === "out", all: () => true };
  const out = { failures: {}, byScore: {} };
  for (const [pid, inP] of Object.entries(sets)) {
    out.failures[pid] = { withRowAt1: new Set(rows.filter((r) => r.failed && r.k === 1 && inP(r)).map((r) => r.id)).size, withAnyRow: new Set(rows.filter((r) => r.failed && inP(r)).map((r) => r.id)).size };
  }
  for (const [id, S] of Object.entries(scores)) {
    const o = { label: S.label, threshold: thresholds[id] };
    for (const [pid, inP] of Object.entries(sets)) {
      const aucs = {}, fa = [];
      for (const k of ks) {
        const rs = rows.filter((r) => r.k === k && inP(r) && Number.isFinite(S.get(r))), cs = rs.filter((r) => r.failed), ct = rs.filter((r) => !r.failed);
        aucs[k] = { auc: r2(auc(cs.map(S.get), ct.map(S.get))), failed: cs.length, survived: ct.length };
        if (ct.length) fa.push(ct.filter((r) => flagged(id, r)).length / ct.length);
      }
      const ids = [...new Set(rows.filter((r) => r.failed && inP(r) && Number.isFinite(S.get(r))).map((r) => r.id))];
      const fl = new Map(); for (const r of rows) if (r.failed && inP(r) && Number.isFinite(S.get(r)) && flagged(id, r)) { if (!fl.has(r.id)) fl.set(r.id, new Set()); fl.get(r.id).add(r.k); }
      const warn = ids.map((c) => { let n = 0; while (n < warnKs.length && fl.get(c)?.has(n + 1)) n++; return n; });
      o[pid] = { auc: aucs, medianWarning: median(warn), flaggedAtAll: warn.filter((x) => x > 0).length, failed: ids.length, flaggedAt1: ids.filter((c) => fl.get(c)?.has(1)).length, falseAlarm: r2(fa.reduce((a, b) => a + b, 0) / (fa.length || 1)) };
    }
    out.byScore[id] = o;
  }
  return out;
}
/** The results table, as backtest-oos.mjs prints it. */
export function table(report, ks, unit) {
  const f2 = (x) => (x === null ? "—" : x.toFixed(2));
  const lines = [`| Score | ${["in", "out", "all"].map((p) => ks.map((k) => `${p} ${k}${unit}`).join(" | ")).join(" | ")} | warning in/out/all | false alarm in/out/all |`];
  for (const o of Object.values(report.byScore)) lines.push(`| ${o.label} | ${["in", "out", "all"].map((p) => ks.map((k) => f2(o[p].auc[k].auc)).join(" | ")).join(" | ")} | ${["in", "out", "all"].map((p) => o[p].medianWarning).join(" / ")} | ${["in", "out", "all"].map((p) => o[p].falseAlarm).join(" / ")} |`);
  return lines.join("\n");
}
