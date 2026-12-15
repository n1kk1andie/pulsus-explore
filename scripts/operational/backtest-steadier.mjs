// The steadier stages (method D2-2026-12d), analysis only: the figures Explore publishes from the stability back-tests,
// condensed from their reports into scripts/operational/backtest-steadier.json, which tests/org-steadier.test.mjs checks
// the shipped constants against (lib/atlas/orgHealth.ts: ORG_CU_REF, the sectors' cut points, the floor, ORG_STEADY_TEST
// and the hospitals' warning in ORG_FLOOR_TEST). Writes nothing into the app.
//
//   node scripts/operational/backtest-cu-extra-accts.mjs <ncua cache> <ops checkout>/scripts/atlas/lib.mjs
//   node --experimental-strip-types --no-warnings scripts/operational/backtest-cu-stability.mjs <ops checkout> <ncua cache> --json cu.json
//   node --experimental-strip-types --no-warnings scripts/operational/backtest-hosp-stability.mjs <ops checkout> <cms cache> --recommended --json hosp.json
//     (or the full run, without --recommended: the same `recommended`, after the whole grid of settings, which takes hours)
//   node --experimental-strip-types --no-warnings scripts/operational/backtest-hosp-stability.mjs <ops checkout> <cms cache> --warning --json warn.json
//   node scripts/operational/backtest-steadier.mjs cu.json hosp.json warn.json
// (the NCUA cache from backtest-cu.mjs, the CMS cache from backtest-hospitals.mjs; both scripts read lib/atlas/orgHealth.ts
// as it was when they were written, at 12c: run them from that commit's tree.)
import { readFileSync, writeFileSync } from "node:fs";

const [cuFile, hFile, wFile] = process.argv.slice(2);
const cu = JSON.parse(readFileSync(cuFile, "utf8")), h = JSON.parse(readFileSync(hFile, "utf8")), w = JSON.parse(readFileSync(wFile, "utf8"));
const r3 = (x) => (x === null || x === undefined ? null : Math.round(x * 1000) / 1000);
const c = cu.results.find((r) => r.id === cu.recommended), base = cu.results.find((r) => r.id === "baseline");
const pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));
const cuOut = (r) => ({ ...pick(r.out, ["failures", "failuresAt1", "catch1", "auc1", "auc4", "survivorsFlagged", "medianWarning", "neverFlagged"]), persistence: r.stability.out.persistence, bigSwings: r.stability.out.bigSwings });
const hm = (m, p) => ({ closures: m[p].closures, catch: r3(m[p].catch), auc1: r3(m[p].auc1), auc3: r3(m[p].auc3), survivors: r3(m[p].survivors) });
const rec = h.recommended;
const warn = (x) => ({ closures: x.closures, median: x.median, medianFlagged: x.medianFlagged, flaggedAt1: x.flaggedAt1, atLeast2: r3(x.atLeast2) });
const out = {
  about: "The stability back-tests behind method D2-2026-12d (analysis only, 15 Dec 2026): settings chosen on earlier failures only, scored on later ones. Condensed by scripts/operational/backtest-steadier.mjs from the reports of backtest-cu-stability.mjs and backtest-hosp-stability.mjs. Group figures only; no organisation is named.",
  "us-credit-unions": {
    recommended: cu.recommended, settings: c.settings, ref: c.ref, split: cu.split,
    failures: cu.failures, in: { ...cuOut({ out: c.in, stability: { out: c.stability.in } }) }, out: cuOut(c), baselineOut: cuOut(base),
  },
  "us-hospitals": {
    recommended: rec.id, settings: rec.v, cuts: rec.cuts, ref: rec.ref, split: h.split, closures: h.closures,
    in: { ...hm(rec.m, "in"), kept: r3(rec.m.persistIn.kept) }, out: { ...hm(rec.m, "out"), kept: r3(rec.m.persistOut.kept), noWarning: rec.m.out.noWarning }, keptLive: r3(rec.m.persistLive?.kept),
    warning: Object.fromEntries(Object.entries(w).map(([k, x]) => [k, { in: warn(x.in), out: warn(x.out) }])),
  },
};
writeFileSync(new URL("./backtest-steadier.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out, null, 1));
