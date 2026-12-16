// The front page's line follows Organisational Health, mixed as the headline is, and ends on the headline itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const { orgMix, orgSeries, stageMix } = await import("../lib/atlas/orgLayer.ts");
const { withLimited } = await import("../lib/atlas/layers.ts");
const { LAYERS } = await import("../lib/atlas/catalog.ts");
const root = new URL("../", import.meta.url);
const src = (f) => readFileSync(new URL(f, root), "utf8");
const ops = JSON.parse(src("lib/atlas/data/operational.json"));
const layers = LAYERS.map((d) => withLimited(JSON.parse(src(`lib/atlas/data/${d.id}.json`))));

test("the line's last point is the headline, exactly", () => {
  const s = orgSeries(layers, ops.org), now = orgMix(layers, ops.org, null);
  assert.ok(s.length >= 12, "at least three years of quarters");
  assert.equal(s.at(-1).v, now.score);
  assert.equal(s.at(-1).period, ops.org.asOf);
  assert.equal(s[0].period, ops.org.national.trend.find((x) => x.median !== null).period, "starts where US banks have a reading");
  for (const x of s) assert.ok(Number.isInteger(x.v) && x.v >= 0 && x.v <= 100, x.period);
});

test("the front page draws that line and says Organisational Health under the headline", () => {
  const app = src("components/MapApp.tsx");
  assert.match(app, /const orgNow = orgMix\(data\.layers, ops\.org, null\);/);
  assert.match(app, /const beats = orgSeries\(data\.layers, ops\.org\)/);
  assert.match(app, /<p className="xa-fc-move">\{moveLine\(beats\)\}<\/p>/);
  assert.match(app, /<Heartbeat points=\{beats\} shade=\{shade\} label="Organisational Health" \/>/);
  assert.doesNotMatch(app, /<em>Financial Health: \{beatSentence/);
});

test("the front card: one score, the line under it from the series, and stages only where organisations have them", () => {
  const app = src("components/MapApp.tsx"), po = src("components/PulseOverview.tsx");
  const st = stageMix(layers, ops.org), now = orgMix(layers, ops.org, null);
  assert.ok(st.n > 0 && st.n < now.n, "only some organisations have a stage, so the bar covers those and says so");
  assert.equal(Object.values(st.counts).reduce((a, b) => a + b, 0), st.n);
  assert.deepEqual(Object.keys(st.counts).filter((k) => !["Growth", "Steady", "Turnaround", "Drift", "Distress"].includes(k)), [], "no invented stage");
  assert.match(app, /<h2 className="xa-fc-name"><button type="button" className="xa-fc-go" onClick=\{\(\) => goLens\("ohi"\)\}>Organisational Health<span/);
  assert.match(app, /Organisations · stages/);
  assert.match(app, /Stages for \{n0\(stages\.n\)\} organisations/);
  assert.doesNotMatch(app, /Pulsus Index|Organisational Health Index/);
  // The line under the score: the change on a year before and the distance from the low, from the same points as the chart.
  assert.match(po, /`Down \$\{-ch\} on \$\{ago\.label\}`/);
  assert.match(po, /above the \$\{low\.label\.slice\(-4\)\} low/);
});
