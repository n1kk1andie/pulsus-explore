// The front page's line follows Organisational Health, mixed as the headline is, and ends on the headline itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const { orgMix, orgSeries } = await import("../lib/atlas/orgLayer.ts");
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
  assert.match(app, /<em>Organisational Health: \{beatSentence\(beats\)\}<\/em>/);
  assert.match(app, /<Heartbeat points=\{beats\} shade=\{shade\} label="Organisational Health" \/>/);
  assert.doesNotMatch(app, /<em>Financial Health: \{beatSentence/);
});
