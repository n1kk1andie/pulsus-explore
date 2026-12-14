// Organisational Health: momentum (financial: growth, efficiency) minus disorder (operational: complaints, staff
// falling quarter to quarter), each input scaled to percentiles within the group, the sides with equal weight, and
// each bank's life state from the engine. Built for US banks; every other group shows the side it has, with a note.
// Public Explore names no institution: only medians and state counts by place.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const { ORG_STATES_SHOWN, ORG_SIDE_WEIGHTS, ORG_INPUTS, ORG_NOTE, ORG_ENGAGEMENT_NOTE, percentiles, emmScore, orgHealthOf, orgTogether } = await import("../lib/atlas/orgHealth.ts");
const root = new URL("../", import.meta.url);
const src = (f) => readFileSync(new URL(f, root), "utf8");
const ops = JSON.parse(src("lib/atlas/data/operational.json"));

test("the weights and scaling are named constants: financial and operational, equal", () => {
  assert.deepEqual({ ...ORG_SIDE_WEIGHTS }, { financial: 50, operational: 50 });
  assert.deepEqual(ORG_INPUTS.map((d) => [d.id, d.side]), [["growth", "financial"], ["efficiency", "financial"], ["complaints", "operational"], ["staff", "operational"]]);
});

test("percentiles: mid-rank, ties shared, 0–1", () => {
  const p = percentiles(new Map([["a", 1], ["b", 2], ["c", 2], ["d", 9]]));
  assert.deepEqual([...p.values()], [0.125, 0.5, 0.5, 0.875]);
});

test("momentum minus disorder: 50 + 50 × (momentum − disorder); both sides needed", () => {
  assert.equal(emmScore({ growth: 1, efficiency: 1, staff: 0 }).score, 100);
  assert.equal(emmScore({ growth: 0, efficiency: 0, staff: 1, complaints: 1 }).score, 0);
  assert.equal(emmScore({ growth: 0.5, efficiency: 0.5, staff: 0.5 }).score, 50);
  assert.equal(emmScore({ growth: 0.8, efficiency: 0.6, staff: 0.2 }).score, Math.round(50 + 50 * (0.7 - 0.2)));
  assert.equal(emmScore({ growth: 0.8 }).score, null, "one side alone is not this score");
});

test("one side only: that side alone, with the note", () => {
  assert.deepEqual(orgHealthOf(null, null, 52), { score: 52, basis: "operational", note: ORG_NOTE.operational });
  assert.equal(ORG_NOTE.operational, "Based on operational data only; no published financial data.");
  assert.equal(orgHealthOf(null, 70, null).basis, "financial");
  assert.equal(orgHealthOf(48, 70, null).score, 48);
  const t = orgTogether([{ n: 100, org: orgHealthOf(50, 80, null) }, { n: 300, org: orgHealthOf(null, 70, null) }]);
  assert.equal(t.score, Math.round((50 * 100 + 70 * 300) / 400));
});

test("the published figures: medians and counts by place, never a name; states only for 20 or more", () => {
  const o = ops.org;
  assert.ok(o && o.national.n > 3000 && Number.isInteger(o.national.median));
  for (const [k, g] of Object.entries(o.regions)) {
    if (g.n < 10) { assert.equal(g.hidden, true, k); assert.equal(g.median, undefined, k); }
    if (g.life) assert.ok(g.life.n >= 20 && !g.hidden, k);
    assert.deepEqual(Object.keys(g).filter((x) => !["n", "median", "hidden", "life"].includes(x)), [], k);
  }
  // The states are measured but not published yet (ORG_STATES_SHOWN): under three in four banks keep their state.
  assert.equal(ORG_STATES_SHOWN, false);
  assert.equal(o.national.life, undefined);
  assert.equal(o.persistence.length, 4);
  for (const x of o.persistence) assert.ok(x.n > 3000 && x.kept <= x.n);
});

test("the front page: the line under the score; the headline; Financial and Operational shown separately; the engagement note", () => {
  const app = src("components/MapApp.tsx");
  assert.match(app, /<small className="xa-what">Organisational health\. Measured\.<\/small>/);
  assert.doesNotMatch(app, /How financially sound organisations are/);
  assert.match(app, /const orgNow = orgAt\(ALL, null, null\);/);
  assert.match(app, /Financial Health <b/);
  assert.match(app, /<dt>Financial Health<\/dt>/);
  assert.match(app, /\{ORG_ENGAGEMENT_NOTE\}/);
  assert.equal(ORG_ENGAGEMENT_NOTE, "Staff engagement isn't publicly available, so momentum is built from financial throughput: growth and efficiency.");
  for (const f of ["components/MapApp.tsx", "components/Ops.tsx", "app/methodology/page.tsx", "app/technology/page.tsx", "lib/atlas/orgHealth.ts"]) {
    assert.doesNotMatch(src(f), /\b(certified|compliant|proven)\b/i, f);
  }
  for (const f of ["components/MapApp.tsx", "components/Ops.tsx", "app/methodology/page.tsx", "app/technology/page.tsx", "app/map.css", "lib/atlas/orgHealth.ts"]) assert.doesNotMatch(src(f), /patent/i, f);
  assert.match(src("app/methodology/page.tsx"), /id="organisational"/);
});
