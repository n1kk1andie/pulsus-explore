// Two boxes of the Sector by region grid, filled from openly licensed sources:
// North America · Insurance (Canada's insurers: OSFI's returns on open.canada.ca)
// and Europe · Government (UK central government: the Cabinet Office's FOI
// statistics). Europe · Hospitals stays empty, with an accurate reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const root = new URL("../", import.meta.url);
const src = (f) => readFileSync(new URL(f, root), "utf8");
const { LAYERS, SECTORS, NEXT } = await import("../lib/atlas/catalog.ts");
const { factsOf } = await import("../lib/atlas/facts.ts");
const { withLimited, licenceTitle, isOdbl } = await import("../lib/atlas/layers.ts");
const layer = (id) => JSON.parse(src(`lib/atlas/data/${id}.json`));
const ca = layer("ca-insurers"), uk = layer("uk-government");
const app = src("components/MapApp.tsx");

test("both layers are listed, synced and served, dated as their data", () => {
  for (const [l, sector, iso] of [[ca, "insurance", "124"], [uk, "government", "826"]]) {
    const d = LAYERS.find((x) => x.id === l.layer);
    assert.ok(d, l.layer); assert.equal(d.sector, sector); assert.equal(d.asOf, l.asOf); assert.equal(l.sector, sector);
    assert.deepEqual(l.countries, [iso]);
    assert.ok(l.national.n >= 20 && Number.isFinite(l.national.ohi), `${l.layer}: a median of 20 or more`);
    assert.match(src("scripts/sync-data.mjs"), new RegExp(`"${l.layer}"`));
    assert.match(src("lib/atlas/serve.ts"), new RegExp(`"${l.layer}":`));
  }
  assert.equal(LAYERS.find((d) => d.id === "uk-government").evidence, "operational-limited", "FOI handling: a few operational measures, not all of them");
  assert.equal(LAYERS.find((d) => d.id === "ca-insurers").evidence, "financial");
  // The grid places each by its country's continent.
  assert.match(app, /"124": "na"/); assert.match(app, /"826": "eu"/);
  assert.equal(NEXT["124"], undefined, "Canada is live, no longer next");
});

test("each carries its licence, the attribution it asks for, and the date its terms were read", () => {
  assert.equal(ca.licence.title, "Open Government Licence – Canada");
  assert.equal(ca.licence.url, "https://open.canada.ca/en/open-government-licence-canada");
  assert.equal(ca.licence.attribution, "Contains information licensed under the Open Government Licence – Canada.");
  assert.match(ca.licence.database, /^https:\/\/open\.canada\.ca\/data\/dataset\/4c6c515f/);
  assert.equal(uk.licence.title, "Open Government Licence v3.0");
  assert.equal(uk.licence.url, "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/");
  assert.equal(uk.licence.attribution, "Contains public sector information licensed under the Open Government Licence v3.0.");
  for (const l of [ca, uk]) { assert.match(l.licence.checked, /^\d{4}-\d{2}-\d{2}$/); assert.ok(!isOdbl(l.licence)); assert.equal(licenceTitle(l.licence), l.licence.title); }
  // Shown wherever the layer's source is: the card's indicators, the sources list and the Technology page.
  assert.match(app, /Licence: <a href=\{l\.url\}>\{licenceTitle\(l\)\}<\/a>/);
  assert.match(src("components/readmore/Sources.tsx"), /licenceTitle\(lc\)/);
  assert.match(src("app/technology/page.tsx"), /licenceTitle\(s\.licence\)/);
  const f = factsOf(LAYERS.map((d) => withLimited(layer(d.id))), LAYERS, SECTORS);
  for (const id of ["ca-insurers", "uk-government"]) assert.equal(f.sources.find((s) => s.id === id).licence.attribution, layer(id).licence.attribution);
  // Brazil's ODbL notice and download link are unchanged.
  assert.ok(isOdbl(layer("br-banks").licence)); assert.match(app, /<a href="\/data\/brazil">download them<\/a>/);
});

test("each says its limits in its own words, wherever it is shown", () => {
  assert.match(ca.note, /incorporated in Canada/); assert.match(ca.note, /Branches of foreign insurers, mortgage insurers and provincially regulated insurers are not included/);
  assert.match(ca.note, /From 2023 only/);
  assert.match(uk.note, /UK central government only/); assert.match(uk.note, /Not the devolved governments, local government or the NHS/);
  assert.match(uk.note, /That is one process, not a body's finances, its services or how it runs otherwise/);
  assert.match(app, /!isCountryTotals\(l\) && l\.note && <p className="xa-note">\{l\.note\}<\/p>/);
  const f = factsOf(LAYERS.map((d) => withLimited(layer(d.id))), LAYERS, SECTORS);
  assert.equal(f.sources.find((s) => s.id === "uk-government").note, uk.note);
  assert.match(src("app/technology/page.tsx"), /\{s\.note && <p className="tk-src-raw">\{s\.note\}<\/p>\}/);
});

test("the grid's empty boxes: the two filled lose their reason; Europe's hospitals say why, accurately", () => {
  const why = app.slice(app.indexOf("const EMPTY_WHY"), app.indexOf("const NOT_COVERED"));
  assert.doesNotMatch(why, /na: \{ insurance/, "North America · Insurance has its reading");
  assert.doesNotMatch(why, /government: "No EU-wide source"/, "Europe · Government has its reading");
  assert.match(why, /hospitals: "No EU-wide source; NHS England's terms not yet confirmed"/);
});

test("plain wording: based on, never certified or compliant; nothing Jamaican, no other product named", () => {
  const text = [ca.note, uk.note, ca.source, uk.source, ...[ca, uk].flatMap((l) => l.indicators.map((i) => i.label)),
    ...LAYERS.filter((d) => ["ca-insurers", "uk-government"].includes(d.id)).flatMap((d) => [d.title, d.publisher])].join(" ");
  assert.doesNotMatch(text, /certif|complian|Astrum|\bGeo\b|Jamaica/i);
  // Anonymous: no institution or body is named in the data Explore holds.
  for (const n of ["\"name\"", "Department for", "Home Office", "Ministry of", "Assurance Company", "Insurance Company"]) assert.ok(!JSON.stringify([ca, uk]).includes(n), n);
});

test("a one-country layer answers to its country's name in search ('Canada' finds Canadian insurers)", () => {
  assert.match(app, /hay: fold\(`\$\{def\.title\} \$\{def\.sector\}\$\{l\.countries\.length === 1 \? ` \$\{cname\(l\.countries\[0\]\)\}` : ""\}`\)/);
});
