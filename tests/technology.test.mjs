// The Technology page ("How Pulsus Explore works"): its opening, how the three measures relate, names, the organisations
// count, history and survivorship, government, and integrity testing kept apart from predictive testing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const { GOV_NOTE } = await import("../lib/atlas/orgHealth.ts");
const root = new URL("../", import.meta.url);
const src = (f) => readFileSync(new URL(f, root), "utf8");
const tech = src("app/technology/page.tsx");

test("the opening paragraph", () => {
  assert.match(tech, /<p className="tk-deck">Pulsus Explore measures organisational health across countries and sectors using publicly available regulatory and government data\. Here we explain the data, the scoring method, how it was tested, and its limits\.<\/p>/);
  assert.match(tech, /<p className="tk-eyebrow">Technology<\/p>/); assert.match(tech, /<h1>How Pulsus Explore works<\/h1>/);
});

test("the three measures, said the same way: each published on its own; equal weight for US banks; operating signals feed Operational Health only", () => {
  assert.doesNotMatch(tech, /kept separate from the financial score/);
  assert.equal((tech.match(/feed Operational Health only/g) || []).length, 2);
  assert.equal((tech.match(/Financial Health and Operational Health are each published on their own/g) || []).length, 2);
  assert.doesNotMatch(tech, /names banks, credit unions and insurers/);
  assert.match(tech, /naming no institution/);
});

test("the organisations count says what it counts; European insurance's undertakings are not in it", () => {
  assert.match(tech, /Organisations read: individual organisations\. European insurance is read from country totals covering \{n0\(totals\.reduce/);
  assert.equal(JSON.parse(src("lib/atlas/data/eu-insurers.json")).national.undertakings, 1790);
});

test("history counts every organisation that reported then, said plainly, with the exceptions named", () => {
  assert.match(tech, /History counts every organisation that reported\./);
  assert.match(tech, /Each past period&apos;s median uses every organisation that reported in that period, including ones that later closed, merged or failed/);
  assert.match(tech, /Two exceptions: Colombia&apos;s and Brazil&apos;s histories still follow today&apos;s organisations/);
  assert.doesNotMatch(tech, /History follows today&apos;s organisations/);
  assert.match(src("components/readmore/Methodology.tsx"), /Each past period&apos;s median uses every institution that reported in that period, including ones that later closed, merged or failed/);
});

test("government: a limited operational measure, said wherever its Organisational Health is shown", () => {
  assert.equal(GOV_NOTE, "For government agencies this is a limited operational measure (for example, how promptly information requests are answered), not a full reading of organisational health.");
  for (const f of ["app/technology/page.tsx", "components/MapApp.tsx", "components/readmore/About.tsx", "components/readmore/Methodology.tsx"]) assert.match(src(f), /\{GOV_NOTE\}/, f);
});

test("integrity testing and predictive testing are separate parts of How it's checked", () => {
  const a = tech.indexOf("<h3>Software and data integrity</h3>"), b = tech.indexOf("<h3>How well it predicts</h3>");
  assert.ok(a > 0 && b > a, "two sub-parts, integrity first");
  assert.match(tech.slice(b), /ORG_TEST\.failures[\s\S]*ORG_TEST\.auc1[\s\S]*ORG_TEST\.warning[\s\S]*ORG_TEST\.falseAlarm[\s\S]*says how the score has behaved, not how it will[\s\S]*href="\/methodology#organisational"/);
});
