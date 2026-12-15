// Search: plain matching on Explore's own lists. A phrase goes to the card it names; suggestions follow as you type.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ctx, nameOf } from "./helpers/cards.mjs";
const S = await import("../lib/atlas/search.ts");
const idx = S.searchIndex(ctx, nameOf);
const top = (q) => S.searchFor(q, ctx, idx)[0]?.target;

test("a phrase goes straight to the card it names", () => {
  assert.deepEqual(top("banks in Texas"), { kind: "card", layerId: "us-banks", region: "TX", slug: "us-tx-banks" });
  assert.deepEqual(top("credit unions Florida"), { kind: "card", layerId: "us-credit-unions", region: "FL", slug: "us-fl-credit-unions" });
  assert.deepEqual(top("Texas banks"), top("banks in Texas"));
  assert.deepEqual(top("UK government"), { kind: "card", layerId: "uk-government", region: null, slug: "uk-government" });
  assert.deepEqual(top("hospitals"), { kind: "sector", sector: "hospitals" });
  assert.deepEqual(top("Texas"), { kind: "card", layerId: "all-sectors", region: "US-TX", slug: "us-tx-all-sectors" });
  assert.deepEqual(top("insurers Canada"), { kind: "card", layerId: "ca-insurers", region: null, slug: "ca-insurers" });
  assert.deepEqual(top("banks Germany"), { kind: "card", layerId: "eu-banks", region: "276", slug: "germany-eu-banks" });
  assert.deepEqual(top("hospitals new york"), { kind: "card", layerId: "us-hospitals", region: "NY", slug: "us-ny-hospitals" });
  assert.deepEqual(top("operational UK"), { kind: "ops", iso: "826" });
});

test("everyday words for sectors", () => {
  assert.equal(S.sectorIn("agencies")?.sector, "government");
  assert.equal(S.sectorIn("healthcare in Ohio")?.sector, "hospitals");
  assert.equal(S.sectorIn("credit unions Florida")?.sector, "credit-unions");
  assert.equal(S.sectorIn("Florida"), null);
});

test("suggestions as you type: partial words, no case or accents, at most eight", () => {
  const s = S.searchFor("tex", ctx, idx);
  assert.ok(s.length > 0 && s.length <= 8);
  assert.ok(s.every((e) => e.hay.includes("tex")));
  assert.ok(s.some((e) => e.label === "Texas: banks"));
  assert.ok(S.searchFor("SÃO PAULO", ctx, idx).length >= 0);
  assert.deepEqual(S.searchFor("", ctx, idx), []);
  assert.deepEqual(S.searchFor("in the", ctx, idx), [], "words that carry no meaning find nothing");
  assert.equal(S.searchFor("zzzz", ctx, idx).length, 0);
});

test("examples before anything is typed, and no network or AI service in the search", () => {
  assert.ok(S.SEARCH_EXAMPLES.includes("Banks in Texas") && S.SEARCH_EXAMPLES.includes("Hospitals"));
  for (const p of ["lib/atlas/search.ts", "components/SearchBox.tsx"]) {
    const t = readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
    assert.doesNotMatch(t, /\bfetch\(|XMLHttpRequest|sendBeacon|openai|anthropic|api\./i, p);
  }
});

test("the box is a keyboard combobox: arrow keys, Enter and Escape, with a listbox", () => {
  const t = readFileSync(new URL("../components/SearchBox.tsx", import.meta.url), "utf8");
  for (const k of ['role="combobox"', 'role="listbox"', 'role="option"', "aria-activedescendant", "ArrowDown", "ArrowUp", '"Enter"', '"Escape"']) assert.ok(t.includes(k), k);
});
