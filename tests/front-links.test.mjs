// The front card's figures open their part of the app; the line reads each quarter, by pointer or keyboard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const { beatKey, beatReading } = await import("../lib/atlas/beat.ts");
const { LENSES, lensFromSearch } = await import("../lib/atlas/orgLayer.ts");
const { LAYERS } = await import("../lib/atlas/catalog.ts");
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const app = src("components/MapApp.tsx");

test("score, title and the two cards open the map in their own view, kept in the address", () => {
  assert.match(app, /const goLens = \(k: Lens\) => \{ setLens\(k\); setSector\("all"\); setStates\(null\); setSheet\(""\); setView\("map"\); flyTo\(home\); \};/);
  assert.match(app, /className="xa-fc-big" onClick=\{\(\) => goLens\("ohi"\)\}/);
  assert.match(app, /<h2 className="xa-fc-name"><button type="button" className="xa-fc-go" onClick=\{\(\) => goLens\("ohi"\)\}>Organisational Health/);
  assert.match(app, /onClick=\{\(\) => goLens\("fin"\)\}>Financial Health/);
  assert.match(app, /onClick=\{\(\) => goLens\("ops"\)\}>Operational Health/);
  // Each of those lenses exists, and the address carries it (?lens=…) and reads it back.
  for (const id of ["ohi", "fin", "ops"]) assert.ok(LENSES.some((l) => l.id === id), id);
  for (const l of LENSES) if (l.param) assert.equal(lensFromSearch(`?lens=${l.param}`), l.id, l.id);
  assert.match(app, /u\.searchParams\.set\("lens", p\)/);
});

test("US and UK open the Operational view with that country's card", () => {
  assert.match(app, /className="xa-fc-cty" onClick=\{\(\) => openOps\(c\)\}/);
  assert.match(app, /const openOps = \(iso: string\) => \{\s*setLensRaw\("ops"\);[^\n]*setView\("map"\);[\s\S]{0,80}setSel\(\{ layerId: "ops", region: iso \}\);/);
});

test("the counts open the directory, the map and the map's sector choice; the insurance note links to its source", () => {
  assert.match(app, /onClick=\{\(\) => setView\("directory"\)\} aria-label=\{`\$\{n0\(allL\.national\.n\)\} organisations: open the directory`\}/);
  assert.match(app, /onClick=\{\(\) => openSector\("all"\)\} aria-label=\{`\$\{countriesN\} countries: open the map`\}/);
  assert.match(app, /onClick=\{openSectorChips\}/);
  assert.match(app, /const openSectorChips = \(\) => \{ openSector\(sector\); setTimeout\(\(\) => \(document\.querySelector\("\.xa-chips \.xa-chip"\)/);
  assert.match(app, /<div className="xa-chips" role="group" aria-label="Sector">/, "the chips it focuses exist");
  assert.match(app, /<a href="\/sources#eu-insurers">country totals<\/a>/);
  assert.match(src("components/readmore/Sources.tsx"), /<div key=\{d\.id\} id=\{d\.id\} style=\{item\}>/);
  assert.ok(LAYERS.some((d) => d.id === "eu-insurers"), "the anchor's layer is listed on /sources");
});

test("each stage, in the bar or the legend, opens one line saying what it means; no directory filter is invented", () => {
  assert.match(app, /<button type="button" aria-pressed=\{stageOn === s\.id\} aria-controls="xa-fc-say" onClick=\{\(\) => setStageOn\(stageOn === s\.id \? null : s\.id\)\}>/);
  assert.match(app, /onClick=\{\(\) => setStageOn\(stageOn === s\.id \? null : s\.id\)\} \/> : null\)\)\}<\/div>/, "bar segments too");
  assert.match(app, /<p className="xa-fc-say" id="xa-fc-say" aria-live="polite">/);
  assert.match(app, /<b>\{st\.label\}<\/b>: \{st\.say\}\./);
  assert.doesNotMatch(app, /See organisations by stage/);
});

test("the line: keyboard moves between quarters, and each reads its value and count", () => {
  const pts = [{ label: "Q3 2023", v: 58, n: 12871 }, { label: "Q4 2023", v: 60, n: 12900 }, { label: "Q3 2026", v: 65, n: 13523 }];
  assert.equal(beatKey("ArrowLeft", 2, 2), 1);
  assert.equal(beatKey("ArrowLeft", 0, 2), 0, "stops at the first");
  assert.equal(beatKey("ArrowRight", 1, 2), 2);
  assert.equal(beatKey("ArrowRight", 2, 2), 2, "stops at the latest");
  assert.equal(beatKey("ArrowUp", 0, 2), 1);
  assert.equal(beatKey("ArrowDown", 1, 2), 0);
  assert.equal(beatKey("Home", 2, 2), 0);
  assert.equal(beatKey("End", 0, 2), 2);
  assert.equal(beatKey("Escape", 1, 2), null);
  assert.equal(beatKey("a", 1, 2), undefined);
  assert.equal(beatReading(pts, 0), "Q3 2023 · 58 · 12,871 organisations · the low");
  assert.equal(beatReading(pts, 1), "Q4 2023 · 60 · 12,900 organisations");
  assert.equal(beatReading(pts, 2), "Q3 2026 · 65 · 13,523 organisations · latest");
  const po = src("components/PulseOverview.tsx");
  assert.match(po, /role="slider" tabIndex=\{0\}/);
  assert.match(po, /aria-valuetext=\{beatReading\(points, cur\)\} onKeyDown=\{key\}/);
  assert.match(po, /const key = \(e: React\.KeyboardEvent\) => \{ const to = beatKey\(e\.key, cur, last\);/);
  assert.match(po, /onPointerDown=\{pick\}/);
  assert.match(po, /<p className="xa-beat-read" aria-hidden="true">\{beatReading\(points, cur\)\}<\/p>/);
  assert.match(app, /const beats = orgSeries\(data\.layers, ops\.org\)\.map\(\(x\) => \(\{ label: quarter\(x\.period\), v: x\.v, n: x\.n \}\)\);/);
});
