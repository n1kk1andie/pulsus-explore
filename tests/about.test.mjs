// The About pages: four parts, each saying its part once; plain, accurate wording across Explore.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
const root = new URL("../", import.meta.url).pathname;
const src = (f) => readFileSync(join(root, f), "utf8");

test("four parts, linked from each: About Explore, Understanding the scores, Methodology, Data sources & licences", () => {
  const nav = src("components/AboutNav.tsx");
  for (const [href, label] of [["/about", "About Explore"], ["/about#scores", "Understanding the scores"], ["/methodology", "Methodology"], ["/sources", "Data sources & licences"]]) assert.ok(nav.includes(`{ href: "${href}", label: "${label}" }`), label);
  for (const f of ["app/about/page.tsx", "app/methodology/page.tsx", "app/sources/page.tsx"]) assert.match(src(f), /<AboutNav here="/, f);
  const about = src("components/readmore/About.tsx");
  assert.match(about, /Explore is the free, public intelligence layer of Pulsus <span style=\{RED\}>Platform<\/span>\. It shows the health of organisations and sectors across countries and regions, using published financial and operational data\./);
  assert.match(about, /Platform goes deeper: it reads your organisation through its own systems to show how it performs, operates and evolves\./);
  assert.match(about, /Explore looks across organisations\. Platform looks within yours\./);
  assert.match(src("app/about/page.tsx"), /id="scores"/);
  assert.match(src("components/MapApp.tsx"), /Explore looks across organisations\. Platform looks within yours\./);
});

test("the momentum inputs are listed once, on Understanding the scores; elsewhere they are referred to", () => {
  const list = /growth, efficiency, loan quality and capital/;
  for (const f of ["components/MapApp.tsx", "components/readmore/Methodology.tsx", "app/technology/page.tsx", "lib/atlas/orgHealth.ts"]) assert.doesNotMatch(src(f), list, f);
  assert.match(src("components/readmore/About.tsx"), /momentum\.map\(\(d\) => d\.label/);
});

test("licences and caveats live on the sources page, not in the app's About view", () => {
  const app = src("components/MapApp.tsx"), sources = src("components/readmore/Sources.tsx");
  assert.doesNotMatch(app, /Data streams \(sources\)/);
  for (const k of ["OPS_SOURCES.map", "OP_SOURCE.attribution", "s.caveat", "tm.acknowledgement", "tm.disclaimer"]) assert.ok(sources.includes(k), k);
  assert.doesNotMatch(src("components/readmore/Methodology.tsx"), /The publishers&apos; caveats<\/h2>/);
});

test("accurate wording: government, comparability, medians, fixed rules", () => {
  const files = [];
  const walk = (d) => { for (const f of readdirSync(join(root, d))) { const p = join(d, f); if (statSync(join(root, p)).isDirectory()) { if (f !== "data") walk(p); } else if (/\.(tsx?|mjs)$/.test(f)) files.push(p); } };
  for (const d of ["app", "components", "lib"]) walk(d);
  for (const f of files) {
    const t = src(f);
    assert.doesNotMatch(t, /[Nn]o published financial data/, f);
    assert.doesNotMatch(t, /too few for an average/, f);
    assert.doesNotMatch(t, /The same rules for every institution and every place/, f);
    assert.doesNotMatch(t.replace(/does not guarantee anonymity/g, ""), /\b(certified|compliant|proven|guarantee[sd]?)\b/i, f);   // a limit said plainly is not a claim
    assert.doesNotMatch(t, /McKinsey/i, f);
  }
  assert.match(src("lib/atlas/orgHealth.ts"), /not directly comparable with scores that combine both sides/);
});
