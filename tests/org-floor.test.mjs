// The stage floor (lib/atlas/orgHealth.ts, ORG_STAGE_FLOOR): the stage shown is the worse of the engine's stage and the
// floor's, read from the organisation's own score for the period (not the rolling average the engine reads). Below 30:
// at least Drift; below 25: Decay (the engine's Distress). The score, the cut points and the inputs are unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const O = await import("../lib/atlas/orgHealth.ts");
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

const STAGES = ["Growth", "Steady", "Turnaround", "Drift", "Distress"];

test("the constants: 30 and 25 for US banks and hospitals (credit unions' own since 12d: tests/org-steadier.test.mjs)", () => {
  assert.deepEqual(O.ORG_STAGE_FLOOR["us-banks"], { drift: 30, decay: 25, exit: 0 });
  assert.deepEqual(O.ORG_STAGE_FLOOR["us-hospitals"], { drift: 30, decay: 25, exit: 0 });
  assert.deepEqual(O.ORG_FLOOR_TEST_LINES, { drift: 30, decay: 25 }, "the lines the floor's back-test read, in every sector");
  assert.equal(O.ORG_METHOD_VERSION, "D2-2026-12d");
  // Unchanged by the floor.
  assert.deepEqual({ ...O.ORG_CUTS }, { weak: 31, healthy: 50 });
  assert.equal(O.ORG_STATES_SHOWN, true);
  assert.equal(O.ORG_STAGES_MIN_KEPT, 0.75);
  assert.equal(O.ORG_SECTORS["us-hospitals"].stagesShown, true, "hospital stages shown (16 Dec 2026)");
  assert.equal(O.ORG_SECTORS["us-credit-unions"].stagesShown, true);
});

test("every stage × a score of 24, 26, 31 and none", () => {
  const want = {
    24: { Growth: "Distress", Steady: "Distress", Turnaround: "Distress", Drift: "Distress", Distress: "Distress" },
    26: { Growth: "Drift", Steady: "Drift", Turnaround: "Drift", Drift: "Drift", Distress: "Distress" },
    31: { Growth: "Growth", Steady: "Steady", Turnaround: "Turnaround", Drift: "Drift", Distress: "Distress" },
    none: { Growth: "Growth", Steady: "Steady", Turnaround: "Turnaround", Drift: "Drift", Distress: "Distress" },
  };
  for (const [k, row] of Object.entries(want)) {
    for (const s of k === "none" ? [undefined, null, NaN] : [Number(k)]) {
      for (const st of STAGES) assert.equal(O.flooredStage(st, s), row[st], `${st} at ${s}`);
    }
  }
});

test("the edges: 30 and 25 are not below; no engine stage stays none", () => {
  assert.equal(O.floorOf(30), null);
  assert.equal(O.floorOf(29), "Drift");
  assert.equal(O.floorOf(29.99), "Drift");
  assert.equal(O.floorOf(25), "Drift");
  assert.equal(O.floorOf(24.99), "Distress");
  assert.equal(O.floorOf(0), "Distress");
  assert.equal(O.floorOf(null), null);
  assert.equal(O.flooredStage("Growth", 30), "Growth");
  assert.equal(O.flooredStage("Growth", 25), "Drift");
  assert.equal(O.flooredStage(null, 10), null, "no history for a stage: the floor adds none");
});

test("a run of stages: each period floored by its own score; the outlook and other fields kept", () => {
  const lives = { "2026-03": { state: "Growth", outlook: { a: 1 } }, "2026-06": { state: "Steady", outlook: { b: 2 } }, "2026-09": { state: "Drift", outlook: { c: 3 } }, "2026-12": { state: "Turnaround" } };
  const scores = { "2026-03": 31, "2026-06": 28, "2026-09": 22 };
  const out = O.flooredRun(lives, scores);
  assert.deepEqual(Object.fromEntries(Object.entries(out).map(([p, l]) => [p, l.state])), { "2026-03": "Growth", "2026-06": "Drift", "2026-09": "Distress", "2026-12": "Turnaround" });
  assert.deepEqual(out["2026-06"].outlook, { b: 2 });
  assert.equal(lives["2026-06"].state, "Steady", "the engine's run is not changed in place");
});

test("the build applies the floor where each organisation's stage is read, from the period's own score", () => {
  // The engine's run, then the floor; the outlook is then read from the stage shown (16 Dec 2026, tests/outlook.test.mjs).
  assert.match(src("scripts/operational/build.mjs"), /const engineLives = H\.lifeRun\(engine, mapped, [^)]*\);\n\s*r\.orgLives = H\.trainedLives\(engine, flooredRun\(engineLives, ser\),/);
  assert.match(src("scripts/operational/org-sectors.mjs"), /const engineLives = H\.lifeRun\(engine, mapped, [^)]*\);\n\s*const lives = H\.trainedLives\(engine, flooredRun\(engineLives, ser, S\.layer, periods\),/);
});

test("the method page says it plainly, with the back-test as analysis only", () => {
  const m = src("components/readmore/Methodology.tsx");
  assert.match(m, /A score below \{ORG_STAGE_FLOOR\["us-banks"\]\.drift\} always shows at least Drift, and below \{ORG_STAGE_FLOOR\["us-banks"\]\.decay\} shows \{stageLabel\("Distress"\)\}, whatever the recent trend\./);
  assert.match(m, /analysis only/);
  assert.doesNotMatch(m.replace(/does not guarantee anonymity/g, ""), /\b(proven|guarantee[sd]?)\b/i, "a limit said plainly is not a claim");
  const t = O.ORG_FLOOR_TEST;
  assert.deepEqual(t["us-banks"].flagged, [0.63, 0.79]);
  assert.deepEqual(t["us-credit-unions"].flagged, [0.65, 0.77]);
  assert.deepEqual(t["us-hospitals"].flagged, [0.565, 0.618]);
  assert.deepEqual(t["us-hospitals"].survivors, [0.265, 0.278]);
});

// A card where the floor changes what the card says, read from the published files (/data/cards.json and the card's own
// stage counts). The rebuild with the floor (scripts/operational/build.mjs, offline from data/operational/raw) moved
// Georgia's credit unions from 56 in Stability, 3 Drift, 2 Decay, 3 Renewal to 53, 7, 3 and 1: its largest stage is
// still Stability, now 75% of them rather than 79%. No card's largest stage changed in the rebuild (Stability holds
// most of every group), so /data/cards.json's `stage` for this card is the same; its share and counts are not.
// 12d (steadier stages, 15 Dec 2026) reads credit unions' stages anew (four-quarter inputs, return on assets, a
// six-quarter roll, their own floor): Georgia's are now 0 Growth, 65 Stability, 1 Drift, 5 Decay, 0 Renewal, still
// Stability first, 92% of them.
test("a card the floor changes: us-credit-unions:ga (Georgia, US: credit unions)", async () => {
  register("data:text/javascript," + encodeURIComponent('export async function load(u, c, n) { return u.endsWith(".json") ? n(u, { ...c, importAttributes: { ...(c.importAttributes || {}), type: "json" } }) : n(u, c); }'));
  const { cardsOf } = await import("../lib/cards.ts");
  const C = await import("../lib/atlas/cards.ts");
  const { exploreData, opsData } = await import("../lib/atlas/serve.ts");
  const world = JSON.parse(src("lib/atlas/world.json"));
  const name = (iso) => world.countries.find((c) => c.id === iso)?.name || iso;
  const file = cardsOf(exploreData().layers, opsData().org, name, "2026-12-15T00:00:00Z");
  const card = file.cards["us-credit-unions:ga"];
  assert.equal(card.label, "Georgia, US: credit unions");
  assert.equal(card.stageId, "Steady");
  assert.equal(card.stage, "Stability");
  const ctx = C.cardCtx(exploreData().layers, opsData().org);
  const ref = C.allCards(ctx, name).find((r) => C.cardKey(r.layerId, r.region) === "us-credit-unions:ga");
  const s = C.cardSummary(ctx, ref, name);
  assert.equal(s.slug, "us-ga-credit-unions");
  assert.deepEqual(s.stage, { label: "Stability", share: 92, n: 71 }, "79% in Stability before the floor, 75% with it (12c)");
  assert.deepEqual(ctx.layersOrg["us-credit-unions"].regions[ref.region].states, { Growth: 0, Steady: 65, Turnaround: 0, Drift: 1, Distress: 5 });
  // Hospitals: the floor is applied, and their stages are still published nowhere.
  const ops = JSON.parse(src("lib/atlas/data/operational.json"));
  assert.ok(ops.org.sectors["us-hospitals"].national.life);
  assert.ok(Object.values(ops.org.sectors["us-hospitals"].regions).every((g) => !g.life || g.life.n >= 20));
});
