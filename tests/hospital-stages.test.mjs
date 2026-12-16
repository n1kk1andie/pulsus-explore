// Hospital stages switched on (ORG_HOSPITAL_STAGES_SHOWN, 16 Dec 2026): read and tested as before (method D2-2026-12d,
// the hospital floor 30/25, an 8-point buffer, yearly readings), now shown on the map, the cards, /data/cards.json, the
// History page and the stage log's new entries. Showing them changes no reading and no stage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const O = await import("../lib/atlas/orgHealth.ts");
const L = await import("../lib/atlas/stageLog.ts");
const T = await import("../lib/atlas/trackRecord.ts");
const { cardsOf } = await import("../lib/cards.ts");
import { ctx, nameOf, cards, layers, ops } from "./helpers/cards.mjs";
const root = new URL("../", import.meta.url).pathname;
const src = (p) => readFileSync(join(root, p), "utf8");
const H = ops.org.sectors["us-hospitals"];
const MIN_GROUP = 20;   // the engine's (Pulsus Ops scripts/atlas/lib.mjs, MIN_GROUP): no stage counts for a smaller group

test("the switch is on; the method is unchanged", () => {
  assert.equal(O.ORG_HOSPITAL_STAGES_SHOWN, true);
  assert.equal(O.ORG_SECTORS["us-hospitals"].stagesShown, true);
  assert.equal(O.ORG_METHOD_VERSION, "D2-2026-12d");
  assert.deepEqual(O.ORG_SECTORS["us-hospitals"].cuts, { weak: 31, healthy: 45 });
  assert.equal(O.ORG_SECTORS["us-hospitals"].buffer, 8);
});

test("the hospital floor (30/25) applies: below 30 at least Drift, below 25 Strain (Decay)", () => {
  assert.deepEqual(O.ORG_STAGE_FLOOR["us-hospitals"], { drift: 30, decay: 25, exit: 0 });
  for (const [score, stage, want] of [[24, "Growth", "Distress"], [24, "Steady", "Distress"], [29, "Growth", "Drift"], [29, "Turnaround", "Drift"], [29, "Distress", "Distress"], [30, "Growth", "Growth"], [44, "Steady", "Steady"]])
    assert.equal(O.flooredStage(stage, score, "us-hospitals"), want, `${score} ${stage}`);
  // The published figures carry floored stages: every hospital group's Strain (Decay) and Drift counts are there to read.
  assert.ok(H.national.life.states.Distress > 0 && H.national.life.states.Drift > 0);
});

test("operational.json: hospital groups carry their stage counts, only where 20 or more have a stage", () => {
  const l = H.national.life;
  assert.ok(l && l.n >= MIN_GROUP);
  assert.deepEqual(Object.keys(l.states).sort(), ["Distress", "Drift", "Growth", "Steady", "Turnaround"]);
  assert.equal(Object.values(l.states).reduce((a, b) => a + b, 0), l.n);
  assert.ok(l.n <= H.national.n);
  let withLife = 0;
  for (const [k, g] of Object.entries(H.regions)) {
    if (g.hidden) { assert.equal(g.life, undefined, `${k}: hidden, no stage`); continue; }
    if (g.life) { withLife++; assert.ok(g.life.n >= MIN_GROUP, `${k}: ${g.life.n}`); assert.ok(g.life.n <= g.n, k); }
  }
  assert.ok(withLife > 30, `${withLife} states with hospital stages`);
  // Most hospitals keep their stage from one year to the next (ORG_STAGES_MIN_KEPT), as the switch requires.
  for (const x of H.persistence) assert.ok(x.kept / x.n >= O.ORG_STAGES_MIN_KEPT, `${x.from}→${x.to}`);
});

test("hospital cards carry a stage; a group with too few has none", () => {
  const refs = cards.allCards(ctx, nameOf).filter((r) => r.layerId === "us-hospitals");
  let staged = 0;
  for (const r of refs) {
    const s = cards.cardSummary(ctx, r, nameOf);
    const g = r.region === null ? H.national : H.regions[r.region];
    if (g?.life) { staged++; assert.ok(s.stageId, r.slug); assert.equal(s.stage.n, g.life.n, r.slug); }
    else assert.equal(s?.stageId ?? null, null, `${r.slug}: no stage without 20 or more with one`);
  }
  assert.ok(staged > 30);
  const file = cardsOf(layers, ops.org, nameOf, "x");
  const hosp = Object.entries(file.cards).filter(([k]) => k.startsWith("us-hospitals:"));
  assert.ok(hosp.filter(([, c]) => c.stageId).length > 30);
  assert.ok(file.cards["us-hospitals:all"].stageId);
  assert.ok(["Growth", "Stability", "Drift", "Strain (Decay)", "Renewal"].includes(file.cards["us-hospitals:all"].stage));
});

test("the stage log: earlier entries untouched (hospitals as score bands); a new entry keeps hospitals' stage counts", () => {
  const log = JSON.parse(src("lib/atlas/data/stage-log.json"));
  const first = log.entries[0];
  assert.equal(first.date, "2026-12-15");
  assert.equal(L.kindOf(first.sectors["us-hospitals"]), "bands");
  const last = log.entries.at(-1);
  assert.ok(log.entries.length >= 2, "a new entry was appended");
  assert.equal(last.method, O.ORG_METHOD_VERSION);
  assert.equal(L.kindOf(last.sectors["us-hospitals"]), "stages");
  assert.deepEqual(last.sectors["us-hospitals"].national, { n: H.national.life.n, states: H.national.life.states });
  assert.equal(L.LOG_SECTORS["us-hospitals"], "stages");
  for (const [k, g] of Object.entries(last.sectors["us-hospitals"].regions)) if (g.states) assert.ok(g.n >= MIN_GROUP, k);
});

test("no wording says hospital stages aren't shown", () => {
  for (const f of ["lib/atlas/orgHealth.ts", "lib/atlas/trackRecord.ts", "components/readmore/Methodology.tsx", "app/history/page.tsx", "lib/atlas/stageLog.ts"])
    assert.doesNotMatch(src(f), /stages? (are|is) not shown|aren['’]t shown|n['’]t show for hospitals|scores only|were they shown/i, f);
  for (const id of T.ORG_TRACK_SECTORS) assert.doesNotMatch(T.floorSentence(id), /not shown/);
});
