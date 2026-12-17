// How the outlook is shown (17 December 2026, the owner's decision; lib/atlas/outlook.ts stayRates, OUTLOOK_SHOWN_VERSION):
// for US banks, credit unions and hospitals the stage cards show each stage's stay rate (how many in 100 were still in it at
// the next reading, from the shipped table's observed counts), never a chance for each stage next; other groups unchanged;
// the method page says so, dated, with the display version.
// Run: node --experimental-strip-types --test tests/outlook-shown.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const ROOT = new URL("../", import.meta.url).pathname;
const OL = await import("../lib/atlas/outlook.ts");
const T = JSON.parse(readFileSync(join(ROOT, "lib/atlas/data/outlook-matrices.json"), "utf8"));
const read = (p) => readFileSync(join(ROOT, p), "utf8");

test("stay rates: each sector's own, per stage, from the observed counts", () => {
  for (const k of OL.OUTLOOK_SECTORS) {
    const r = OL.stayRates(T.sectors[k]);
    OL.OUTLOOK_STATES.forEach((s, i) => {
      const row = T.sectors[k].counts[i], n = row.reduce((a, b) => a + b, 0);
      assert.equal(r[s].transitions, n, `${k} ${s}`);
      assert.equal(r[s].per100, Math.round((100 * row[i]) / n), `${k} ${s}`);
      assert.equal(r[s].few, n < OL.STAY_FEW_BELOW);
    });
  }
  // The figures as shipped (a change to the tables shows here).
  const b = OL.stayRates(T.sectors["us-banks"]), c = OL.stayRates(T.sectors["us-credit-unions"]), h = OL.stayRates(T.sectors["us-hospitals"]);
  assert.deepEqual([b.Steady.per100, c.Steady.per100, h.Steady.per100], [97, 98, 84]);
  assert.equal(h.Turnaround.few, true, "hospitals' Renewal: few seen");
  assert.equal(OL.outlookSectorOf("us-banks"), "us-banks");
  assert.equal(OL.outlookSectorOf("eu-banks"), null);
});

test("the cards: stay rates for the three sectors, no chance of each stage next there; others as before", () => {
  const card = read("components/States.tsx"), map = read("components/MapApp.tsx");
  assert.match(map, /<States g=\{g\} many=\{NOUN\[def\.sector\]\} cadence=\{l\.cadence\} stay=\{STAY\[def\.id\]\} \/>/);
  assert.match(map, /OUTLOOK_SECTORS\.map\(\(k\) => \[k, stayRates\(/);
  assert.match(card, /\{stay \? "Stayed" : "Next reading"\}/);
  assert.match(card, /this outlook rarely calls a change in advance, so no next stage is forecast/);
  assert.doesNotMatch(read("components/Ops.tsx"), /stay=/, "Operational Health's cards unchanged");
});

test("the method page: dated, with the display version, and the score's method version unchanged", () => {
  const m = read("components/readmore/Methodology.tsx");
  assert.match(m, /<p id="outlook-shown"><b>How the outlook is shown<\/b> \(17 December 2026; outlook display \{OUTLOOK_SHOWN_VERSION\}\)/);
  assert.equal(OL.OUTLOOK_SHOWN_VERSION, "outlook-2026-12b");
  assert.match(read("lib/atlas/orgHealth.ts"), /export const ORG_METHOD_VERSION = "D2-2026-12d";/);
});
