// /data/cards.json (lib/cards.ts): what each place and sector card shows, by its follow key, built at build time
// and read by Pulsus Platform for follow keys and alert emails. The app's cards use the same function, so the
// email and the card can't differ. Medians and counts only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
register("data:text/javascript," + encodeURIComponent('export async function load(u, c, n) { return u.endsWith(".json") ? n(u, { ...c, importAttributes: { ...(c.importAttributes || {}), type: "json" } }) : n(u, c); }'));

const { cardsOf } = await import("../lib/cards.ts");
const { exploreData, opsData } = await import("../lib/atlas/serve.ts");
const { withOrgHealth } = await import("../lib/atlas/orgLayer.ts");
const { valueAt } = await import("../lib/atlas/allSectors.ts");
const world = JSON.parse(readFileSync(new URL("../lib/atlas/world.json", import.meta.url), "utf8"));
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const name = (iso) => world.countries.find((c) => c.id === iso)?.name || iso;
const file = cardsOf(exploreData().layers, opsData().org, name, "2026-12-15T00:00:00Z");

test("every card: a key Pulsus Platform accepts, its period, the Organisational Health median the map shows, the stage, the count", () => {
  const keys = Object.keys(file.cards);
  assert.ok(keys.length > 100, String(keys.length));
  for (const [k, c] of Object.entries(file.cards)) {
    assert.match(k, /^[a-z0-9-]{1,40}:[a-z0-9-]{1,20}$/, k);
    assert.equal(c.period, file.periods[k.split(":")[0]], k);
    assert.ok(typeof c.score === "number" && c.score >= 0 && c.score <= 100, k);
    assert.ok(Number.isInteger(c.n) && c.n >= 10, `${k}: never a group too small to show`);
    assert.equal(c.stageId === null, c.stage === null, k);
    assert.doesNotMatch(c.label, /[<>]/, k);
  }
  assert.ok(!keys.some((k) => k.startsWith("eu-insurers:")), "country totals are never a median card");
  // The US banks map figure is Organisational Health (momentum minus disorder), not the financial score.
  const us = withOrgHealth(exploreData().layers.find((l) => l.layer === "us-banks"), opsData().org);
  assert.equal(file.cards["us-banks:tx"].score, valueAt(us.regions.TX, "ohi", null));
  assert.equal(file.cards["us-banks:tx"].label, "Texas, US: banks");
  assert.equal(file.cards["us-banks:tx"].periodLabel, `Q${Math.ceil(Number(us.asOf.slice(5, 7)) / 3)} ${us.asOf.slice(0, 4)}`);
});

test("the app's cards and the published file are one source; the file is static and readable from anywhere", () => {
  const app = src("components/MapApp.tsx");
  assert.match(app, /cardsOf\(data\.layers, ops\.org, cname\)/);
  assert.match(app, /<CardFollow target=\{tk\} label=\{c\.label\}/);
  const route = src("app/data/cards.json/route.ts");
  assert.match(route, /export const dynamic = "force-static"/);
  assert.match(route, /cardsOf\(exploreData\(\)\.layers, opsData\(\)\.org/);
});

test("credit union and hospital cards carry their Organisational Health (momentum alone), the file's shape unchanged", () => {
  const org = opsData().org, keysOf = (c) => Object.keys(c).sort().join(",");
  const shape = keysOf(file.cards["us-banks:tx"]);
  for (const id of ["us-credit-unions", "us-hospitals"]) {
    const s = org.sectors[id], l = withOrgHealth(exploreData().layers.find((x) => x.layer === id), org);
    let checked = 0;
    for (const [k, g] of Object.entries(s.regions)) {
      const c = file.cards[`${id}:${k.toLowerCase()}`];
      if (g.hidden || !c) continue;
      assert.equal(keysOf(c), shape, `${id} ${k}: same fields`);
      assert.equal(c.score, g.median, `${id} ${k}: the Organisational Health median`);
      assert.equal(c.score, valueAt(l.regions[k], "ohi", null), `${id} ${k}: what the map shows`);
      assert.equal(c.n, g.n, `${id} ${k}`);
      if (id === "us-hospitals" && k === "us-hospitals:all") assert.ok(c.stageId, `${k}: hospital stages are shown`);
      checked++;
    }
    assert.ok(checked >= 30, `${id}: ${checked} states checked`);
    const us = Object.entries(file.cards).find(([k]) => k.startsWith(`${id}:`) && !/:[a-z]{2}$/.test(k));
    if (us) assert.equal(us[1].score, s.national.median, `${id}: the US as a whole`);
  }
});
