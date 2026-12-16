// Method D2-2026-12e: the fifth stage's key is "Renewal" (it was "Turnaround"), added without rewriting history. Every
// reader goes through normStage (lib/atlas/stages.ts) and accepts both keys; the build writes the new one; the stage log's
// earlier entries keep the old key and read as Renewal; cards.json keeps the old key (stageId) beside the new (stageKey).
// No score and no stage changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const S = await import("../lib/atlas/stages.ts");
const { ORG_METHOD_VERSION, METHOD_VERSIONS } = await import("../lib/atlas/orgHealth.ts");
const L = await import("../lib/atlas/stageLog.ts");
// As lib/atlas/stageLogData.ts reads it (that module imports the JSON through the Next build): stored, then normalised.
const STAGE_LOG_STORED = JSON.parse(readFileSync(new URL("../lib/atlas/data/stage-log.json", import.meta.url), "utf8"));
const STAGE_LOG = S.normStageData(STAGE_LOG_STORED);
const V = await import("../lib/sinceLastVisit.ts");
const { cardsOf } = await import("../lib/cards.ts");
import { ctx, nameOf, cards, layers, json } from "./helpers/cards.mjs";
const root = new URL("../", import.meta.url).pathname;

test("normStage: the old key reads as the new one; every other key as it was", () => {
  assert.equal(S.normStage("Turnaround"), "Renewal");
  assert.equal(S.normStage("Renewal"), "Renewal");
  for (const k of ["Growth", "Steady", "Drift", "Distress"]) assert.equal(S.normStage(k), k);
  assert.equal(S.normStage(null), null);
  assert.equal(S.stageLabel("Turnaround"), "Renewal");
  assert.equal(S.stageLabel("Renewal"), "Renewal");
  assert.deepEqual(S.normStageCounts({ Growth: 1, Steady: 2, Turnaround: 3, Drift: 4, Distress: 5 }), { Growth: 1, Steady: 2, Renewal: 3, Drift: 4, Distress: 5 });
  assert.deepEqual(S.normStageCounts({ Renewal: 1, Turnaround: 2 }), { Renewal: 3 }, "both keys in one row: summed, never lost");
  assert.equal(S.legacyStage("Renewal"), "Turnaround");
  assert.equal(S.legacyStage("Steady"), "Steady");
  // The tie-break keeps its order (the fifth stage third), so no card's stage moves.
  assert.deepEqual([...S.STAGE_TIE_ORDER], ["Growth", "Steady", "Renewal", "Drift", "Distress"]);
  assert.equal(S.topStage({ Turnaround: 5, Drift: 5 }), "Renewal");
  assert.equal(S.topStage({ Renewal: 5, Drift: 5 }), "Renewal");
  assert.ok(!S.STAGE_KEYS.includes("Turnaround"));
});

test("the method version: D2-2026-12e, newest first", () => {
  assert.equal(ORG_METHOD_VERSION, "D2-2026-12e");
  assert.deepEqual(METHOD_VERSIONS.map((v) => v.version), ["D2-2026-12e", "D2-2026-12d", "D2-2026-12c", "D2-2026-12b"]);
  assert.equal(METHOD_VERSIONS[0].version, ORG_METHOD_VERSION);
  assert.match(readFileSync(join(root, "app/history/page.tsx"), "utf8"), /METHOD_VERSIONS\.map/);
  assert.match(readFileSync(join(root, "lib/atlas/stageLogData.ts"), "utf8"), /export const STAGE_LOG: StageLog = normStageData\(STAGE_LOG_STORED\)/);
  assert.match(readFileSync(join(root, "app/data/stage-log.json/route.ts"), "utf8"), /STAGE_LOG_STORED as STAGE_LOG/, "served as stored");
});

test("old rows read as Renewal: the stage log, the synced layers, a visitor's saved data", () => {
  // The stage log as stored keeps the old key (append-only, never rewritten) …
  const first = STAGE_LOG_STORED.entries[0];
  assert.equal(first.method, "D2-2026-12c");
  assert.ok("Turnaround" in first.sectors["us-banks"].national.states, "the stored entry is untouched");
  // … and reads as Renewal, the counts unchanged.
  const read = STAGE_LOG.entries[0].sectors["us-banks"].national.states;
  assert.equal(read.Renewal, first.sectors["us-banks"].national.states.Turnaround);
  assert.ok(!("Turnaround" in read));
  assert.ok(!JSON.stringify(STAGE_LOG).includes("Turnaround"));
  // A new entry writes the new key, whichever key the build's counts carry.
  const g = { n: 30, life: { n: 30, states: { Growth: 1, Steady: 20, Turnaround: 4, Drift: 3, Distress: 2 } } };
  const sec = (x) => ({ asOf: "2026-09", cadence: "quarterly", national: x, regions: {} });
  const e = L.entryFrom("2027-01-01", ORG_METHOD_VERSION, { ...sec(g), sectors: { "us-credit-unions": sec(g), "us-hospitals": { ...sec({ n: 3, bands: { "0-19": 0, "20-39": 1, "40-59": 1, "60-79": 1, "80-100": 0 } }), cadence: "yearly" } } });
  assert.deepEqual(e.sectors["us-banks"].national.states, { Growth: 1, Steady: 20, Renewal: 4, Drift: 3, Distress: 2 });
  // The layers synced from Pulsus Ops may still carry the old key: the cards read them as Renewal.
  const old = layers.find((l) => l.layer === "co-banks");
  assert.ok("Turnaround" in old.national.states, "a synced layer still has the old key (Ops writes it until its own rename)");
  const l = ctx.realOrg[old.layer];
  assert.ok(!JSON.stringify(ctx.realOrg).includes("Turnaround"));
  assert.equal(l.national.states.Renewal, old.national.states.Turnaround);
  // A visitor's saved figures from before keep working: the old key reads as the new, and is no change of stage.
  const store = new Map([[V.SEEN_KEY, JSON.stringify({ period: "2026-06", cards: { "us-banks:tx": { score: 60, stage: "Turnaround", period: "2026-06" } } })]]);
  const seen = V.readSeen({ getItem: (k) => store.get(k) ?? null, setItem() {} });
  assert.equal(seen.cards["us-banks:tx"].stage, "Renewal");
  assert.equal(V.changeOf({ score: 60, stage: "Turnaround", period: "2026-06" }, { score: 60, stage: "Renewal", period: "2026-09" }), null);
  assert.equal(V.stageOf({ Turnaround: 9, Steady: 2 }), "Renewal");
});

test("operational.json, which the build writes, carries the new key only", () => {
  const raw = readFileSync(join(root, "lib/atlas/data/operational.json"), "utf8");
  assert.ok(!raw.includes("Turnaround"));
  assert.ok(raw.includes('"Renewal"'));
});

test("no card's stage changes against main (8f1eae6), keys compared after normStage", () => {
  const main = json("tests/fixtures/card-stages-main.json").cards;
  const refs = cards.allCards(ctx, nameOf);
  assert.equal(refs.length, Object.keys(main).length);
  let withStage = 0;
  for (const r of refs) {
    const s = cards.cardSummary(ctx, r, nameOf);
    assert.equal(S.normStage(s?.stageId ?? null), S.normStage(main[r.slug]), r.slug);
    if (s?.stageId) withStage++;
  }
  assert.ok(withStage > 50);
});

test("cards.json: stageId keeps the old key for a transition period, stageKey holds the new", () => {
  const ops = json("lib/atlas/data/operational.json");
  const file = cardsOf(layers, ops.org, nameOf, "x");
  const all = Object.values(file.cards);
  assert.ok(all.length > 50);
  for (const c of all) {
    assert.ok("stageId" in c && "stageKey" in c);
    assert.equal(c.stageId, S.legacyStage(c.stageKey));
    assert.equal(c.stage, c.stageKey ? S.stageLabel(c.stageKey) : null);
    assert.ok(c.stageKey === null || S.STAGE_KEYS.includes(c.stageKey));
  }
  // A card whose stage is Renewal: stageId "Turnaround", stageKey "Renewal", stage "Renewal".
  const one = { ...layers.find((l) => l.layer === "us-banks") };
  one.national = { ...one.national, states: { Growth: 1, Steady: 2, Turnaround: 90, Drift: 3, Distress: 4 } };
  const f2 = cardsOf(layers.map((l) => (l.layer === "us-banks" ? one : l)), undefined, nameOf, "x");
  const c = Object.entries(f2.cards).find(([k]) => k === "us-banks")?.[1] ?? Object.values(f2.cards).find((x) => x.stageKey === "Renewal");
  assert.ok(c, "a Renewal card");
  assert.deepEqual([c.stageId, c.stageKey, c.stage], ["Turnaround", "Renewal", "Renewal"]);
  // The route documents the fields.
  const route = readFileSync(join(root, "app/data/cards.json/route.ts"), "utf8");
  assert.match(route, /stageKey/); assert.match(route, /stageId/);
});

test("the built cards.json has both fields (built output)", (t) => {
  const f = join(root, ".next/server/app/data/cards.json.body");
  if (!existsSync(f)) { t.skip("run `npm run build` first"); return; }
  const body = JSON.parse(readFileSync(f, "utf8"));
  for (const c of Object.values(body.cards)) { assert.ok("stageId" in c && "stageKey" in c); assert.equal(c.stageId, S.legacyStage(c.stageKey)); }
});
