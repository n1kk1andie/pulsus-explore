// The map's lens switch: Organisational (the default), Financial and Operational, in that order, kept in the address.
// Financial reads each place's published financial score; places with none (government agencies) are greyed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const { LENSES, lensFromSearch, financialView, withOrgHealth, NO_FINANCIAL } = await import("../lib/atlas/orgLayer.ts");
const { LAYERS } = await import("../lib/atlas/catalog.ts");
const { allSectors } = await import("../lib/atlas/allSectors.ts");
const root = new URL("../", import.meta.url);
const src = (f) => readFileSync(new URL(f, root), "utf8");
const data = (id) => JSON.parse(src(`lib/atlas/data/${id}.json`));

test("three options, in order, labelled plainly; Organisational is the default; a link keeps the lens", () => {
  assert.deepEqual(LENSES.map((x) => x.label), ["Organisational", "Financial", "Operational"]);
  assert.equal(LENSES[0].id, "ohi");
  assert.equal(lensFromSearch(""), "ohi");
  assert.equal(lensFromSearch("?lens=financial"), "fin");
  assert.equal(lensFromSearch("?lens=operational"), "ops");
  assert.equal(lensFromSearch("?lens=other"), "ohi");
  const app = src("components/MapApp.tsx");
  assert.match(app, /const \[lens, setLensRaw\] = useState<Lens>\("ohi"\);/);
  assert.match(app, /\{LENSES\.map\(\(\{ id: k, label: w \}\) => \(/);
  assert.match(app, /u\.searchParams\.set\("lens", p\)/);
});

test("Financial colours each US state by its published financial score (what sits beside Organisational Health on the cards)", () => {
  const raw = data("us-banks");
  const fin = financialView(raw, "financial"), org = withOrgHealth(raw, JSON.parse(src("lib/atlas/data/operational.json")).org);
  for (const [k, g] of Object.entries(raw.regions)) {
    assert.equal(fin.regions[k].ohi, g.ohi, k);
    if (org.regions[k] && !org.regions[k].hidden && !g.hidden) assert.equal(org.regions[k].fin, fin.regions[k].ohi, `${k}: the card's Financial Health`);
  }
  assert.match(src("components/MapApp.tsx"), /const real = lens === "fin" \? realFinView : realOrg;/);
});

test("government agencies are greyed in Financial, with the note; never given a financial figure", () => {
  for (const d of LAYERS.filter((x) => x.evidence !== "financial")) {
    const v = financialView(data(d.id), d.evidence);
    for (const g of [v.national, ...Object.values(v.regions)]) { assert.equal(g.hidden, true, d.id); assert.equal(g.nofin, true, d.id); assert.equal(g.ohi, undefined, d.id); }
  }
  assert.equal(NO_FINANCIAL, "Financial measures aren't used for government agencies yet.");
  // In All sectors, a place with government only is greyed as "no financial data", not "too few".
  const uk = financialView(data("uk-government"), "operational-limited");
  assert.equal(allSectors([uk]).regions["826"].nofin, true);
  assert.match(src("components/MapApp.tsx"), /g\.nofin \? <><p className="xa-muted">\{NO_FINANCIAL\}<\/p>/);
});
