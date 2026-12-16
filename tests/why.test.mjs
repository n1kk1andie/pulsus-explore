// "Why it moved": the inputs ranked by what their change adds, in plain words; aggregates only, never a group's input
// from fewer than SHOW_MIN banks; and the cards with no inputs say so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const W = await import("../lib/atlas/why.ts");
const { orgParts } = await import("../lib/atlas/orgHealth.ts");
const { SHOW_MIN } = await import("../lib/atlas/bands.ts");
const x = JSON.parse(readFileSync(new URL("../lib/atlas/data/org-extras.json", import.meta.url), "utf8"));

const group = (contrib, score = { then: 64, now: 61 }) => ({ then: "2025-09", now: "2026-09", score, n: 100,
  inputs: { growth: { then: 4.1, now: 3.5, n: 100 }, efficiency: { then: 62, now: 61.5, n: 100 }, loanQuality: { then: 0.47, now: 0.61, n: 100 }, capital: { then: 10.9, now: 11, n: 100 } }, contrib });

test("ranked by contribution: the inputs that moved the score its way first, largest first, in plain words", () => {
  const lines = W.whyLines(group({ growth: -0.4, efficiency: 0.2, loanQuality: -1.3, capital: 0.01 }));
  assert.deepEqual(lines.map((l) => l.id), ["loanQuality", "growth", "efficiency", "capital"]);
  assert.equal(lines[0].text, "Loan quality weakened most (noncurrent loans 0.47% → 0.61%)");
  assert.equal(lines[1].text, "Growth weakened (asset growth over the year 4.1% → 3.5%)");
  assert.equal(lines[2].text, "Efficiency improved (efficiency ratio 62.0% → 61.5%)");
  assert.equal(lines[3].text, "Capital held its level (tier 1 leverage 10.9% → 11.0%)");
});

test("a rise is led by what improved", () => {
  const lines = W.whyLines(group({ growth: 0.9, efficiency: -0.2, loanQuality: 0.3, capital: 0.1 }, { then: 58, now: 63 }));
  assert.deepEqual(lines.map((l) => l.id), ["growth", "loanQuality", "capital", "efficiency"]);
  assert.match(lines[0].text, /^Growth improved most/);
});

test("the shipped parts: each part's change moves the way its median moved (higher is stronger, or lower)", () => {
  for (const [k, g] of [["national", x.why.national], ...Object.entries(x.why.regions)]) {
    for (const [id, c] of Object.entries(g.contrib)) {
      const i = g.inputs[id]; assert.ok(i, `${k} ${id}`);
      if (i.now === i.then) continue;
      const stronger = id === "growth" || id === "capital" ? i.now > i.then : i.now < i.then;
      assert.ok(Math.abs(c) < 0.005 || (c > 0) === stronger, `${k} ${id}: ${i.then} → ${i.now}, ${c}`);
    }
  }
  // And the parts themselves are orgParts': a momentum-only reading's parts are a quarter of 100 × each input's reading.
  const p = orgParts({ growth: 4, efficiency: 60, loanQuality: 0.5, capital: 10 });
  assert.equal(Object.keys(p).length, 4);
});

test("aggregates only: every input median rests on at least SHOW_MIN banks at both dates; never a bank's row", () => {
  for (const g of [x.why.national, ...Object.values(x.why.regions)]) {
    for (const i of Object.values(g.inputs)) assert.ok(i.n >= SHOW_MIN);
    assert.deepEqual(Object.keys(g).sort(), ["contrib", "inputs", "n", "now", "score", "then"]);
  }
  assert.ok(!JSON.stringify(x).match(/cert|name|"id"/));
});

test("a card with inputs: the change and the ranked lines; without: the change and why there is no breakdown", () => {
  const us = W.whyFor(x, "us-banks", null, undefined);
  assert.ok(us.change && us.lines.length >= 4);
  assert.equal(us.change.to, JSON.parse(readFileSync(new URL("../lib/atlas/data/operational.json", import.meta.url), "utf8")).org.national.median);
  const g = { n: 50, ohi: 60, trend: [{ period: "2025-06", ohi: 57, oh: null }, { period: "2025-09", ohi: 58, oh: null }, { period: "2026-06", ohi: 60, oh: null }] };
  const other = W.whyFor(x, "eu-banks", null, g);
  assert.deepEqual(other.change, { from: 57, to: 60, since: "2025-06", until: "2026-06" });
  assert.equal(other.lines.length, 0);
  assert.match(other.note, /No breakdown by input is published/);
  assert.match(W.whyFor(x, "co-banks", null, { n: 5 }).note, /No reading a year earlier/);
  // US credit unions and hospitals have their inputs (momentum alone): the change is their Organisational Health's.
  const ops = JSON.parse(readFileSync(new URL("../lib/atlas/data/operational.json", import.meta.url), "utf8"));
  const cu = W.whyFor(x, "us-credit-unions", null, undefined), h = W.whyFor(x, "us-hospitals", null, undefined);
  assert.equal(cu.change.to, ops.org.sectors["us-credit-unions"].national.median);
  assert.equal(h.change.to, ops.org.sectors["us-hospitals"].national.median);
  assert.deepEqual(cu.lines.map((l) => l.id).sort(), ["capital", "growth", "loanQuality", "roa"]);
  assert.deepEqual(h.lines.map((l) => l.id).sort(), ["capital", "efficiency", "growth", "liquidity"]);
  assert.ok(cu.lines.some((l) => /net worth ratio/.test(l.text)) && cu.lines.some((l) => /delinquent loans/.test(l.text)) && cu.lines.some((l) => /return on assets, four-quarter average/.test(l.text)));
  assert.ok(h.lines.some((l) => /days cash on hand \d+ days → \d+ days/.test(l.text)));
  assert.match(cu.note, /across the credit unions here, Q2 2025 and Q2 2026[\s\S]*no complaints side/);
  assert.match(h.note, /across the hospitals here, FY2023 and FY2024/);
  for (const id of ["us-credit-unions", "us-hospitals"]) for (const [k, g2] of Object.entries(ops.org.sectors[id].regions)) {
    if (g2.hidden) continue;
    const w = W.whyFor(x, id, k, undefined);
    assert.equal(w.change?.to ?? g2.median, g2.median, `${id} ${k}`);
  }
  assert.equal(W.changeWords({ from: 64, to: 61, since: "2025-09", until: "2026-09" }), "Down 3 points, 64 → 61 (Q3 2025 to Q3 2026)");
});
