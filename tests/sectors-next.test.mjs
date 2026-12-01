// A sector with no readings yet (universities: nothing published here so far)
// shows no empty placeholder: no greyed-out "· next" chip and no "Next" row
// with an empty chart on the Overview. It stays in the catalogue as "next", and
// the About and Technology pages still say it is coming.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const { SECTORS, LAYERS } = await import("../lib/atlas/catalog.ts");
const root = new URL("../", import.meta.url);
const app = readFileSync(new URL("components/MapApp.tsx", root), "utf8");

test("universities are listed as next and have no layer yet", () => {
  assert.equal(SECTORS.find((s) => s.id === "universities").status, "next");
  assert.equal(LAYERS.some((l) => l.sector === "universities"), false);
});

test("the sector chips show live sectors only, with no disabled \"next\" chip", () => {
  assert.match(app, /\.\.\.SECTORS\.filter\(\(s\) => s\.status === "live"\)\]\.map/);
  assert.doesNotMatch(app, /· next<\/small>/);
});

test("the Overview has no empty \"Next\" row for a sector without readings", () => {
  const rows = app.slice(app.indexOf("const shapeRows"), app.indexOf("const beats"));
  assert.ok(rows.length > 0);
  assert.doesNotMatch(rows, /next: true/);
  assert.doesNotMatch(rows, /status !== "live"/);
});
