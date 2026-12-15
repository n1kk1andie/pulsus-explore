// Organisational Health (D2): momentum (growth, efficiency, loan quality, capital) minus disorder (complaints, where
// present), each input read against one fixed 2006–2014 reference, the two sides with equal weight; stages from the
// rolling four-quarter average with weak below 31 and healthy from 50. One definition, shared with the back-test.
// Public Explore names no institution: only medians, lines and stage counts by place.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const O = await import("../lib/atlas/orgHealth.ts");
const { withOrgHealth } = await import("../lib/atlas/orgLayer.ts");
const root = new URL("../", import.meta.url);
const src = (f) => readFileSync(new URL(f, root), "utf8");
const ops = JSON.parse(src("lib/atlas/data/operational.json"));
const usBanks = JSON.parse(src("lib/atlas/data/us-banks.json"));

test("D2's inputs: growth, efficiency, loan quality and capital as momentum; complaints as disorder; no staff measure", () => {
  assert.deepEqual(O.ORG_INPUTS.map((d) => [d.id, d.side]), [["growth", "financial"], ["efficiency", "financial"], ["loanQuality", "financial"], ["capital", "financial"], ["complaints", "operational"]]);
  assert.ok(!O.ORG_INPUTS.some((d) => /staff|NUMEMP|headcount/i.test(`${d.id} ${d.label} ${d.source}`)), "no staff measure");
  assert.deepEqual({ ...O.ORG_SIDE_WEIGHTS }, { financial: 50, operational: 50 });
  for (const id of ["growth", "efficiency", "loanQuality", "capital", "complaints"]) assert.ok(O.ORG_REF[id].scale > 0, id);
});

test("the score: a fixed reference; momentum alone without complaints; equal halves with them", () => {
  const mid = { growth: O.ORG_REF.growth.median, efficiency: O.ORG_REF.efficiency.median, loanQuality: O.ORG_REF.loanQuality.median, capital: O.ORG_REF.capital.median };
  assert.equal(O.orgScore(mid).score, 50, "a bank at every median reads 50");
  assert.equal(O.orgScore({ ...mid, complaints: 10 ** O.ORG_REF.complaints.median }).score, 50);
  assert.ok(O.orgScore({ ...mid, loanQuality: 8 }).score < 50 && O.orgScore({ ...mid, capital: 20 }).score > 50);
  assert.ok(O.orgScore({ ...mid, complaints: 1000 }).score < O.orgScore(mid).score, "more complaints, more disorder");
  assert.equal(O.orgScore({ growth: 5, efficiency: 60 }).score, null, `at least ${O.ORG_MIN_FINANCIAL} financial inputs`);
});

test("stages: weak below 31, healthy from 50, shown, mapped onto the engine's own levels", () => {
  assert.deepEqual({ ...O.ORG_CUTS }, { weak: 31, healthy: 50 });
  assert.equal(O.ORG_STATES_SHOWN, true);
  assert.equal(O.stageMap(31), 65); assert.equal(O.stageMap(50), 82); assert.equal(O.stageMap(100), 100); assert.equal(O.stageMap(0), 0);
  const o = ops.org;
  assert.ok(o.national.life && o.national.life.n >= 20, "the US banks' stages are published");
  for (const [k, g] of Object.entries(o.regions)) {
    if (g.n < 10) { assert.equal(g.hidden, true, k); assert.equal(g.median, undefined, k); assert.equal(g.life, undefined, k); }
    if (g.life) assert.ok(g.life.n >= 20 && !g.hidden, k);
  }
  assert.equal(o.persistence.length, 4);
});

test("one definition: the back-test reads the shipped module", () => {
  const bt = src("scripts/operational/backtest-oos.mjs");
  assert.match(bt, /import\("\.\.\/\.\.\/lib\/atlas\/orgHealth\.ts"\)/);
  assert.match(bt, /ORG\.orgScore\(/); assert.match(bt, /ORG\.stageMap\(/);
  assert.match(src("scripts/operational/org.mjs"), /orgScore/);
});

test("map and card agree for US banks: the layer the map colours carries the same medians the cards show", () => {
  const l = withOrgHealth(usBanks, ops.org);
  assert.equal(l.national.ohi, ops.org.national.median);
  for (const [k, g] of Object.entries(ops.org.regions)) {
    if (g.hidden) { assert.equal(l.regions[k].hidden, true, k); continue; }
    assert.equal(l.regions[k].ohi, g.median, k);
    assert.equal(l.regions[k].n, g.n, k);
    assert.equal(l.regions[k].fin, usBanks.regions[k]?.hidden ? undefined : usBanks.regions[k]?.ohi, `${k}: the financial score kept beside it`);
  }
  // Layers without Organisational Health figures are unchanged (US credit unions and hospitals have theirs: tests/org-sectors.test.mjs).
  const eu = JSON.parse(src("lib/atlas/data/eu-banks.json"));
  assert.equal(withOrgHealth(eu, ops.org), eu);
  // The card reads the same figure: orgAt (lib/atlas/cards.ts, orgAtOf, which the map, share pages and embeds all call)
  // takes the medians from ops.org (emmAt, through orgFor).
  assert.match(src("lib/atlas/cards.ts"), /const emmAt = \(org: OrgPublic \| undefined, layerId: string, region: string \| null\) => \{ const o = orgFor\(org, layerId\); return !o \? undefined : region === null \? o\.national : o\.regions\[region\]; \};/);
  assert.match(src("components/MapApp.tsx"), /const orgAt = \(layerId: string, region: string \| null, atP: string \| null\): OrgView => orgAtOf\(cctx, layerId, region, atP\);/);
});

test("one side only: that side alone, with the note", () => {
  assert.deepEqual(O.orgHealthOf(null, null, 52), { score: 52, basis: "operational", note: O.ORG_NOTE.operational });
  assert.equal(O.ORG_NOTE.operational, "Based on operational data only, so not directly comparable with scores that combine both sides. Financial measures aren't used for government agencies yet.");
  assert.equal(O.ORG_NOTE.financial, "Based on financial data only, so not directly comparable with scores that combine both sides.");
  assert.equal(O.orgHealthOf(null, 70, null).basis, "financial");
  const t = O.orgTogether([{ n: 100, org: O.orgHealthOf(50, 80, null) }, { n: 300, org: O.orgHealthOf(null, 70, null) }]);
  assert.equal(t.score, Math.round((50 * 100 + 70 * 300) / 400));
});

test("the front page and the method page: the tagline, the parts shown separately, the notes, the plain test sentence", () => {
  const app = src("components/MapApp.tsx"), meth = src("components/readmore/Methodology.tsx");
  assert.match(app, /<small className="xa-what">Organisational health\. Measured\.<\/small>/);
  assert.match(app, /const orgNow = orgMix\(data\.layers, ops\.org, null\);/);
  assert.match(app, /<h3><button type="button" className="xa-fc-go xa-fc-stretch" onClick=\{\(\) => goLens\("fin"\)\}>Financial Health</);
  assert.match(app, /<dt>Financial Health<\/dt>/);
  assert.match(app, /\{ORG_ENGAGEMENT_NOTE\}/);
  assert.equal(O.ORG_ENGAGEMENT_NOTE, "Staff engagement isn't public, so momentum is built from financial throughput and soundness.");
  assert.match(meth, /\{ id: "organisational", title: <>Organisational Health: momentum minus disorder<\/>/);
  assert.match(meth, /that were not used to set it up/);
  assert.deepEqual({ ...O.ORG_TEST }, { failures: 45, failedAt1: 38, from: 2015, to: 2026, auc1: 0.89, warning: 8, falseAlarm: 0.15 });
  for (const f of ["components/MapApp.tsx", "components/Ops.tsx", "components/readmore/Methodology.tsx", "app/technology/page.tsx", "lib/atlas/orgHealth.ts", "lib/atlas/orgLayer.ts"]) {
    assert.doesNotMatch(src(f), /\b(certified|compliant|proven|validated)\b/i, f);
  }
  for (const f of ["lib/atlas/orgHealth.ts", "lib/atlas/orgLayer.ts", "components/readmore/Methodology.tsx"]) assert.doesNotMatch(src(f), /patent/i, `${f}: the new method adds no patent wording`);
});
