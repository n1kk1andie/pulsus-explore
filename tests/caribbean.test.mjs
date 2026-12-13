// The Caribbean, checked regulator by regulator (December 2026): no source yet
// both gives figures for each institution and allows reuse in Explore. Each
// checked place says why on its card, and is not coloured as "coming next".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const { CHECKED, NEXT, LAYERS, ELSEWHERE } = await import("../lib/atlas/catalog.ts");

const CARIBBEAN = ["388", "328", "084", "214", "780", "052", "136", "332"];

test("every checked Caribbean place says what was checked, and when", () => {
  for (const iso of CARIBBEAN) {
    assert.ok(CHECKED[iso], iso);
    assert.match(CHECKED[iso], /^Checked December 2026: /, iso);
    assert.match(CHECKED[iso], /read from their own data/, iso);
    assert.notEqual(CHECKED[iso], ELSEWHERE);
  }
});

test("a checked place is never shown as coming next", () => {
  for (const iso of Object.keys(CHECKED)) assert.equal(NEXT[iso], undefined, iso);
});

test("no layer reads a Caribbean regulator whose terms don't allow reuse", () => {
  const caribbean = new Set(CARIBBEAN);
  for (const l of LAYERS) assert.doesNotMatch(l.publisher, /Bank of Jamaica|Financial Services Commission|Bank of Guyana|Central Bank of Belize|Superintendencia de Bancos|Trinidad|Barbados|Cayman|Haiti/, l.id);
  const data = ["us-banks", "eu-banks", "co-banks", "br-banks"].map((id) => JSON.parse(readFileSync(new URL(`../lib/atlas/data/${id}.json`, import.meta.url), "utf8")));
  for (const d of data) for (const c of d.countries) assert.ok(!caribbean.has(c), `${d.layer} ${c}`);
});

test("the place card and the grid say what was found", () => {
  const app = readFileSync(new URL("../components/MapApp.tsx", import.meta.url), "utf8");
  assert.match(app, /NEXT\[iso\] \|\| CHECKED\[iso\] \|\| ELSEWHERE/);
  assert.match(app, /<b>The Caribbean<\/b>/);
  assert.doesNotMatch(app, /No source checked yet/);
});
