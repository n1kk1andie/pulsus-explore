// Where a place's organisations stand (shown as Growth, Stability, Drift, Strain (Decay), Renewal; keyed by the engine's names) and the
// outlook for the next reading: counts and averages only, never a name, never for a small group.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const STATES = ["Growth", "Steady", "Turnaround", "Drift", "Distress"];
const dir = new URL("../lib/atlas/data/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const load = (f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"));

test("states add up to the group, outlook adds up to 1, only for full groups", () => {
  let seen = 0;
  for (const f of files) {
    const l = load(f);
    if (!l.national) continue;
    for (const g of [l.national, ...Object.values(l.regions || {}), ...Object.values(l.states || {})]) {
      assert.ok(!g.limited?.states && !g.limited?.outlook, `${f}: no states in a limited sample`);
      if (!g.states) continue;
      seen++;
      assert.ok(!g.hidden && g.n >= l.minGroup, `${f}: states only for a group of ${l.minGroup} or more`);
      assert.deepEqual(Object.keys(g.states).sort(), [...STATES].sort(), `${f}: the five states`);
      assert.equal(STATES.reduce((a, s) => a + g.states[s], 0), g.n, `${f}: counts add up to n`);
      const p = STATES.reduce((a, s) => a + g.outlook[s], 0);
      assert.ok(Math.abs(p - 1) < 0.01, `${f}: outlook adds up to 1`);
    }
  }
  assert.ok(seen > 0, "some layer carries states");
});

test("states only where there are 3 years or more of readings, never on country totals", () => {
  for (const f of files) {
    const l = load(f);
    if (!l.national?.states) continue;
    assert.notEqual(l.kind, "country-totals", f);
    const t = (l.national.trend || []).map((x) => x.period).sort();
    const months = (p) => { const [y, m] = p.split("-").map(Number); return y * 12 + m; };
    assert.ok(months(t[t.length - 1]) - months(t[0]) + 3 >= 36, `${f}: 3 years of readings`);
  }
});

test("the states card names no organisation and makes no patent claim", () => {
  // One States component, shared by Organisational Health's cards and Operational Health's.
  const card = readFileSync(new URL("../components/States.tsx", import.meta.url), "utf8");
  for (const f of ["MapApp.tsx", "Ops.tsx"]) assert.match(readFileSync(new URL(`../components/${f}`, import.meta.url), "utf8"), /import \{ States[ ,}]/, f);
  assert.ok(card.includes("no organisation is named"));
  assert.ok(!/patent|members|\.name\b/i.test(card));
});

test("Explore shows the stages as Growth, Stability, Drift, Strain (Decay) and Renewal, in that cycle order, from ONE label map", async () => {
  const S = await import("../lib/atlas/stages.ts");
  assert.deepEqual([...S.STAGE_KEYS], ["Growth", "Steady", "Drift", "Distress", "Turnaround"]);
  assert.deepEqual(S.STAGE_KEYS.map((k) => [k, S.stageLabel(k)]), [["Growth", "Growth"], ["Steady", "Stability"], ["Drift", "Drift"], ["Distress", "Strain (Decay)"], ["Turnaround", "Renewal"]]);
  assert.equal(S.STAGE_CYCLE, "Growth → Stability → Drift → Strain (Decay) → Renewal ↺");
  const card = readFileSync(new URL("../components/States.tsx", import.meta.url), "utf8");
  assert.match(card, /STAGE_KEYS\.map\(\(id\) => \(\{ id, label: stageLabel\(id\)/);
  assert.match(card, /<span>\{s\.label\}<small>/);
  // No other stage label map: every file that names stages takes them from lib/atlas/stages.ts.
  for (const f of ["components/follow/Follow.tsx", "lib/atlas/cards.ts", "app/history/page.tsx", "components/States.tsx"]) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /Steady: "Stability"/, f);
    assert.match(src, /lib\/atlas\/stages"|\.\/stages"/, f);
  }
  // No old name in user-visible text: the card shows labels; the method page names the new ones.
  const shown = ["components/MapApp.tsx", "components/Ops.tsx", "components/PulseOverview.tsx", "components/readmore/Methodology.tsx", "components/readmore/About.tsx", "app/technology/page.tsx", "components/ScoreTool.tsx", "app/history/page.tsx"].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/stageLabel\("\w+"\)/g, "")).join("\n");
  assert.doesNotMatch(shown, /\b(Steady|Distress|High Performance|Steady State|Dysfunction)\b/);
  assert.doesNotMatch(shown.replaceAll("Strain (Decay)", ""), /\bDecay\b/);
});
