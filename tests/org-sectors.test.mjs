// US credit unions and hospitals: Organisational Health is the same score as US banks' (orgScore), with each sector's input
// map and reference, momentum alone; the figures published beside it match the back-test reports they come from.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const O = await import("../lib/atlas/orgHealth.ts");
const { withOrgHealth, orgFor, orgMix, stageMix } = await import("../lib/atlas/orgLayer.ts");
const { withLimited } = await import("../lib/atlas/layers.ts");
const { LAYERS } = await import("../lib/atlas/catalog.ts");
const root = new URL("../", import.meta.url);
const src = (f) => readFileSync(new URL(f, root), "utf8");
const ops = JSON.parse(src("lib/atlas/data/operational.json"));
const layers = LAYERS.map((d) => withLimited(JSON.parse(src(`lib/atlas/data/${d.id}.json`))));
const REPORT = { "us-credit-unions": JSON.parse(src("scripts/operational/backtest-cu.json")), "us-hospitals": JSON.parse(src("scripts/operational/backtest-hospitals.json")) };
const SECTORS = ["us-credit-unions", "us-hospitals"];

test("the builder scores credit unions and hospitals with orgScore, each sector's input map and reference", () => {
  const b = src("scripts/operational/org-sectors.mjs");
  assert.match(b, /import\("\.\.\/\.\.\/lib\/atlas\/orgHealth\.ts"\)/);
  assert.match(b, /orgScore\(x, S\.ref, S\.inputs\)\.score/);
  assert.doesNotMatch(b, /function orgScore|erf\(/, "no second copy of the formula");
  for (const f of ["backtest-cu.mjs", "backtest-hospitals.mjs"]) assert.match(src(`scripts/operational/${f}`), /ORG\.orgScore\([^\n]*ORG\.ORG_(CU|HOSPITAL)_INPUTS\)/, f);
  assert.equal(O.ORG_SECTORS["us-credit-unions"].inputs, O.ORG_CU_INPUTS);
  assert.equal(O.ORG_SECTORS["us-hospitals"].inputs, O.ORG_HOSPITAL_INPUTS);
  for (const id of SECTORS) assert.ok(O.ORG_SECTORS[id].inputs.every((d) => d.side === "financial"), "momentum only: no complaints side");
});

test("orgScore with a sector map: equal weights on the normal curve, and the banks' reading unchanged", () => {
  const S = O.ORG_SECTORS["us-hospitals"];
  // Every input at its reference median reads 50; one input missing still reads (3 of 4); two missing does not.
  const atMedian = Object.fromEntries(S.inputs.map((d) => [d.id, S.ref[d.id].median]));
  assert.equal(O.orgScore(atMedian, S.ref, S.inputs).score, 50);
  assert.equal(O.orgScore({ ...atMedian, liquidity: undefined }, S.ref, S.inputs).score, 50);
  assert.equal(O.orgScore({ growth: 3, efficiency: 90 }, S.ref, S.inputs).score, null);
  // Liquidity is read only with the hospitals' map; a complaints figure is ignored where the map has no complaints side.
  const strong = { ...atMedian, liquidity: S.ref.liquidity.median + 3 * S.ref.liquidity.scale };
  assert.ok(O.orgScore(strong, S.ref, S.inputs).score > 60);
  assert.equal(O.orgScore({ ...atMedian, complaints: 50 }, S.ref, S.inputs).score, 50);
  const bank = { growth: 4, efficiency: 65, loanQuality: 0.8, capital: 10 };
  assert.equal(O.orgScore(bank).score, O.orgScore(bank, O.ORG_REF, O.ORG_INPUTS).score);
});

test("the shipped references and stage lines are the back-tests' in-sample ones (12d: backtest-steadier.json, tests/org-steadier.test.mjs)", () => {
  // The score test (15 Dec, 12c) read its own references; 12d's are on the averaged inputs. Growth, read the same way
  // under both, keeps the 12c credit-union reference.
  const r = REPORT["us-credit-unions"], S = O.ORG_SECTORS["us-credit-unions"];
  assert.ok(Math.abs(S.ref.growth.median - r.ref.growth.median) < 1e-4);
  assert.ok(Math.abs(S.ref.growth.scale - r.ref.growth.scale) < 1e-4);
});

test("the published test figures match the back-test reports (out of sample, score alone)", () => {
  const cu = REPORT["us-credit-unions"], h = REPORT["us-hospitals"];
  const t = O.ORG_SECTORS["us-credit-unions"].test, d = cu.byScore.d2s.out;
  assert.equal(t.failures, cu.failures.matchedOut);
  assert.equal(t.failedAt1, d.auc["1"].failed);
  assert.equal(t.auc1, d.auc["1"].auc);
  assert.equal(t.warning, d.medianWarning);
  assert.equal(t.falseAlarm, d.falseAlarm);
  assert.equal(cu.split, `${t.from}-01-01`);
  const u = O.ORG_SECTORS["us-hospitals"].test, e = h.byScore.d2s.out;
  assert.equal(u.failures, h.closures.keptOut);
  assert.equal(u.failedAt1, e.auc["1"].failed);
  assert.equal(u.auc1, e.auc["1"].auc);
  assert.equal(u.warning, e.medianWarning);
  assert.equal(u.falseAlarm, e.falseAlarm);
  assert.equal(h.split, `${u.from}-01-01`);
});

test("the methodology and the Technology page publish both sectors' tests from the one set of constants", () => {
  const m = src("components/readmore/Methodology.tsx"), tech = src("app/technology/page.tsx");
  for (const s of [m, tech]) {
    assert.match(s, /Object\.values\(ORG_SECTORS\)\.map\(\(S\) => <li key=\{S\.layer\}>/);
    assert.match(s, /S\.test\.failures[\s\S]*S\.test\.auc1 \* 100[\s\S]*S\.test\.warning[\s\S]*S\.test\.falseAlarm \* 100[\s\S]*S\.caveats/);
  }
  assert.match(m, /Warnings for these two sectors are read from the score, not the stages/);
  for (const id of SECTORS) assert.ok(O.ORG_SECTORS[id].caveats.length >= 1);
  assert.match(O.ORG_SECTORS["us-credit-unions"].caveats.join(" "), /by name/);
  assert.match(O.ORG_SECTORS["us-hospitals"].caveats.join(" "), /mergers/);
  assert.match(O.ORG_SECTORS["us-hospitals"].caveats.join(" "), /months after the year ends/);
});

test("today's populations stay the layers'; organisations without a reading are counted and left out of the median", () => {
  for (const id of SECTORS) {
    const s = ops.org.sectors[id], l = layers.find((x) => x.layer === id);
    assert.equal(s.organisations, l.national.n, `${id}: as Explore defines it`);
    assert.equal(s.national.n + s.unscored, s.organisations);
    assert.equal(s.asOf, l.asOf);
    assert.deepEqual(s.national.trend.map((x) => x.period), l.national.trend.map((x) => x.period));
    assert.equal(s.national.trend.at(-1).median, s.national.median, "the line ends on today's figure");
    assert.equal(s.national.trend.at(-1).n, s.national.n);
    assert.ok(s.national.trend.slice(0, -1).some((x) => x.n > s.national.n), "past periods count every organisation that reported then");
    if (O.ORG_SECTORS[id].stagesShown) assert.ok(s.national.life.n >= 20);
  }
  assert.equal(ops.org.sectors["us-credit-unions"].organisations, 4219);
  assert.equal(ops.org.sectors["us-hospitals"].organisations, 3896);
});

test("the map, cards and headline read credit unions and hospitals on Organisational Health, Financial Health kept beside it", () => {
  for (const id of SECTORS) {
    const raw = layers.find((x) => x.layer === id), l = withOrgHealth(raw, ops.org), s = ops.org.sectors[id];
    assert.equal(orgFor(ops.org, id), s);
    assert.equal(l.national.ohi, s.national.median);
    assert.equal(l.national.fin, raw.national.ohi, "Financial Health stays its own figure");
    if (O.ORG_SECTORS[id].stagesShown) assert.deepEqual(l.national.states, s.national.life.states);
    else assert.equal(l.national.states, undefined, `${id}: no stages on the cards`);
    for (const [k, g] of Object.entries(s.regions)) if (!g.hidden) assert.equal(l.regions[k].ohi, g.median, `${id} ${k}`);
  }
  // The headline: each group weighted by its organisations; credit unions and hospitals by those with a reading.
  const mix = orgMix(layers, ops.org, null), old = { ...ops.org }; delete old.sectors;
  const before = orgMix(layers, old, null);
  assert.equal(before.n - mix.n, SECTORS.reduce((t, id) => t + ops.org.sectors[id].unscored, 0));
  const st = stageMix(layers, ops.org);
  for (const k of Object.keys(ops.org.sectors["us-credit-unions"].national.life.states)) assert.ok(st.counts[k] >= ops.org.sectors["us-credit-unions"].national.life.states[k]);
  const cards = src("lib/atlas/cards.ts");
  assert.match(cards, /orgHealthOf\(emm, fin \? v : null, fin \? null : v, l\.layer\)/);
  assert.match(cards, /const o = orgFor\(org, layerId\)/);
});

test("hospital stages are not shown: the switch is off; credit unions' stay", () => {
  const H = O.ORG_SECTORS["us-hospitals"], C = O.ORG_SECTORS["us-credit-unions"], h = ops.org.sectors["us-hospitals"], c = ops.org.sectors["us-credit-unions"];
  const kept = (s) => s.persistence.map((x) => x.kept / x.n);
  assert.equal(H.stagesShown, false); assert.equal(C.stagesShown, true);
  assert.equal(O.ORG_HOSPITAL_STAGES_SHOWN, false, "hidden by the switch, whatever share keep their stage");
  assert.ok(kept(c).every((x) => x >= O.ORG_STAGES_MIN_KEPT), "credit unions over it");
  assert.equal(h.national.life, undefined);
  for (const g of Object.values(h.regions)) assert.equal(g.life, undefined);
  assert.ok(c.national.life);
  // The front page's stages: no hospital counts; the count line reads against the headline's organisations.
  const st = stageMix(layers, ops.org), withH = stageMix(layers, { ...ops.org, sectors: { ...ops.org.sectors, "us-hospitals": { ...h, national: { ...h.national, life: { n: 1, states: { Steady: 1 }, outlook: {} } } } } });
  assert.equal(withH.n - st.n, 1);
  assert.match(src("components/MapApp.tsx"), /Stages for \{n0\(stages\.n\)\} organisations\{stages\.n < orgNow\.n \? ` of \$\{n0\(orgNow\.n\)\}/);
  assert.equal(H.stagesNote, "Hospital stages aren't shown yet: Explore reads and tests them, but shows hospitals' scores only.");
  assert.match(src("components/readmore/Methodology.tsx"), /filter\(\(S\) => !S\.stagesShown\)\.map\(\(S\) => S\.stagesNote\)/);
});

test("the one-side note: credit unions and hospitals are momentum only, not directly comparable with US banks", () => {
  assert.match(O.ORG_NOTE.momentum, /no complaints side/);
  assert.match(O.ORG_NOTE.momentum, /not directly comparable with US banks/);
  const h = O.orgHealthOf(57, 66, null, "us-credit-unions");
  assert.equal(h.basis, "momentum"); assert.equal(h.score, 57);
  assert.ok(h.note.includes(O.ORG_NOTE.momentum));
  assert.equal(O.orgHealthOf(57, 66, null).basis, "emm", "US banks unchanged");
});

test("the trimmed raw files carry their sources and licences, and no names", () => {
  for (const f of ["ncua-org-inputs-2020-09_2026-06.json.gz", "cms-hcris-org-inputs-2016_2024.json.gz"]) {
    const d = JSON.parse(gunzipSync(readFileSync(new URL(`data/operational/raw/${f}`, root))).toString("utf8"));
    assert.match(d.licence, /US Government work/);
    assert.ok(!d.columns.some((c) => /NAME/i.test(c)), f);
    assert.equal(ops.raw[f].length, 64);
  }
});
