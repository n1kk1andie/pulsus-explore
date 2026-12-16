// Shareable cards and embeds: every card has one address; what a shared card says is what the map's card says; the
// sitemap lists the built-ahead cards; share pages carry Open Graph and X tags with the card's picture; embeds are the only
// pages any site may frame, and are never indexed. (The built pages are checked after `npm run build`.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ctx, nameOf, cards, root, json, layers } from "./helpers/cards.mjs";
const layersRaw = new Map(layers.map((l) => [l.layer, l]));
const { sitemapXml } = await import("../scripts/sitemap.mjs");
const refs = cards.allCards(ctx, nameOf);
const bySlug = new Map(refs.map((r) => [r.slug, r]));
const built = (p) => new URL(`.next/server/app/${p}`, root);

test("every card has one address, and the address finds it again", () => {
  assert.equal(bySlug.size, refs.length);
  for (const r of refs) { assert.match(r.slug, /^[a-z0-9-]+$/, r.slug); const l = ctx.layersOrg[r.layerId]; assert.equal(cards.slugOf(l, r.region, nameOf), r.slug); }
  assert.deepEqual(bySlug.get("us-tx-banks"), { slug: "us-tx-banks", layerId: "us-banks", region: "TX" });
  assert.deepEqual(bySlug.get("us-tx-all-sectors"), { slug: "us-tx-all-sectors", layerId: "all-sectors", region: "US-TX" });
  assert.deepEqual(bySlug.get("us-banks"), { slug: "us-banks", layerId: "us-banks", region: null });
  assert.ok(bySlug.get("germany-eu-banks"));
});

test("a shared card says what the map's card says: Organisational Health, its stage and quarter, medians only", () => {
  const tx = cards.cardSummary(ctx, bySlug.get("us-tx-banks"), nameOf);
  assert.equal(tx.score, json("lib/atlas/data/operational.json").org.regions.TX.median);
  assert.equal(tx.score, cards.orgAtOf(ctx, "us-banks", "TX", null).score);
  assert.equal(tx.place, "Texas"); assert.equal(tx.sector, "banks"); assert.equal(tx.when, "Q3 2026");
  assert.equal(tx.stage.label, "Stability");
  assert.match(cards.cardLine(tx), /^Texas · banks · Organisational Health \d+ · Most in Stability · Q3 2026$/);
  for (const r of refs) { const s = cards.cardSummary(ctx, r, nameOf); assert.equal(s.score, cards.orgAtOf(ctx, r.layerId, r.region, null).score, r.slug); }
});

test("the sitemap lists the score tool and the built-ahead cards (national and each US state, each sector), and is up to date", () => {
  const xml = readFileSync(new URL("app/sitemap.xml", root), "utf8");
  assert.equal(xml, sitemapXml(), "run node --experimental-strip-types scripts/sitemap.mjs");
  for (const p of ["/score", "/p/us-banks", "/p/us-tx-banks", "/p/us-fl-credit-unions", "/p/us-ny-hospitals", "/p/uk-government", "/p/all-sectors", "/p/us-tx-all-sectors"]) assert.ok(xml.includes(`<loc>https://explore.pulsus.tech${p}</loc>`), p);
  assert.ok(!xml.includes("/embed/"), "embeds are not listed");
});

test("only /embed/* may be framed by any site; everything else as before; embeds are noindex", async () => {
  const conf = (await import("../next.config.mjs")).default;
  const hs = await conf.headers();
  const csp = (src) => hs.find((h) => h.source === src)?.headers.find((x) => x.key === "Content-Security-Policy")?.value;
  assert.match(csp("/:path*"), /frame-ancestors 'self' https:\/\/\*\.pulsus\.tech;/);
  assert.match(csp("/embed/:path*"), /frame-ancestors \*;/);
  assert.ok(hs.findIndex((h) => h.source === "/embed/:path*") > hs.findIndex((h) => h.source === "/:path*"), "the embed policy comes after, so it replaces the site's");
  assert.equal(hs.filter((h) => h.headers.some((x) => /frame-ancestors \*/.test(x.value))).map((h) => h.source).join(), "/embed/:path*");
  assert.equal(hs.find((h) => h.source === "/embed/:path*").headers.find((x) => x.key === "X-Robots-Tag").value, "noindex");
  const page = readFileSync(new URL("app/embed/[slug]/page.tsx", root), "utf8");
  assert.match(page, /robots: \{ index: false/); assert.match(page, /canonical: `\/p\/\$\{slug\}`/);
  assert.doesNotMatch(readFileSync(new URL("app/robots.txt", root), "utf8"), /embed/, "robots.txt lets crawlers see the noindex");
});

test("share pages: Open Graph and X tags with the card's picture (built output)", (t) => {
  const f = built("p/us-tx-banks.html");
  if (!existsSync(f)) { t.skip("run `npm run build` first"); return; }
  const html = readFileSync(f, "utf8");
  const meta = (attr, k) => html.match(new RegExp(`<meta ${attr}="${k.replace(/[:]/g, "\\:")}" content="([^"]*)"`))?.[1];
  assert.equal(meta("property", "og:url"), "https://explore.pulsus.tech/p/us-tx-banks");
  assert.match(meta("property", "og:title"), /^Texas · banks · Organisational Health \d+ · Pulsus Explore$/);
  assert.match(meta("property", "og:description"), /Texas · banks · Organisational Health \d+ · Most in Stability · Q3 2026/);
  assert.equal(meta("property", "og:image"), "https://explore.pulsus.tech/p/us-tx-banks/image/wide");
  assert.equal(meta("property", "og:image:width"), "1200"); assert.equal(meta("property", "og:image:height"), "630");
  assert.ok(html.includes('content="https://explore.pulsus.tech/p/us-tx-banks/image/square"'));
  assert.equal(meta("name", "twitter:card"), "summary_large_image");
  assert.equal(meta("name", "twitter:image"), "https://explore.pulsus.tech/p/us-tx-banks/image/wide");
  assert.ok(html.includes('<link rel="canonical" href="https://explore.pulsus.tech/p/us-tx-banks"/>'));
  assert.ok(html.includes('location.replace(\\"/?card=us-tx-banks\\")') || html.includes('location.replace("/?card=us-tx-banks")'), "then into the app on that card");
  // The pictures are built: PNGs of the right size.
  for (const [fmt, w, h] of [["wide", 1200, 630], ["square", 1080, 1080]]) {
    const body = built(`p/us-tx-banks/image/${fmt}.body`); assert.ok(existsSync(body), fmt);
    const b = readFileSync(body); assert.equal(b.subarray(1, 4).toString(), "PNG"); assert.equal(b.readUInt32BE(16), w); assert.equal(b.readUInt32BE(20), h);
  }
});

test("embed pages: noindex, canonical to the card (built output)", (t) => {
  const f = built("embed/us-tx-banks.html");
  if (!existsSync(f)) { t.skip("run `npm run build` first"); return; }
  const html = readFileSync(f, "utf8");
  assert.match(html, /<meta name="robots" content="noindex, follow"\/>/);
  assert.ok(html.includes('<link rel="canonical" href="https://explore.pulsus.tech/p/us-tx-banks"/>'));
  assert.ok(html.includes("Source: ") && html.includes('href="https://explore.pulsus.tech/p/us-tx-banks"'));
});

test("medians only: no share, embed or search wording names an institution", () => {
  const ops = json("lib/atlas/data/operational.json");
  const text = ["lib/atlas/cards.ts", "lib/og/cardImage.tsx", "app/p/[slug]/page.tsx", "app/embed/[slug]/page.tsx", "components/CardTools.tsx"].map((p) => readFileSync(new URL(p, root), "utf8")).join("\n");
  for (const n of ["Wells Fargo", "JPMorgan", "Barclays", "Chase"]) assert.ok(!text.includes(n));
  assert.ok(!JSON.stringify(ops).includes("listedAs"));
});

test("one card source: every /data/cards.json key has exactly one slug, and back; the file's values are the cards'", async () => {
  const { cardsOf } = await import("../lib/cards.ts");
  const names = new Map(json("lib/atlas/world.json").countries.map((c) => [c.id, c.name]));
  const world = (iso) => names.get(iso) || iso;
  const file = cardsOf(ctx.realDefs.map((d) => ctx.realOrg[d.id]).map((l) => layersRaw.get(l.layer)), json("lib/atlas/data/operational.json").org, world, "x");
  const all = cards.allCards(ctx, world);
  const byKey = new Map(all.map((r) => [cards.cardKey(r.layerId, r.region), r]));
  assert.equal(byKey.size, all.length, "keys are unique across every card");
  const slugs = new Set();
  for (const [k, c] of Object.entries(file.cards)) {
    const r = byKey.get(k); assert.ok(r, k);
    assert.ok(!slugs.has(r.slug), `${k}: one slug per key`); slugs.add(r.slug);
    assert.equal(cards.cardKey(bySlugAll(all).get(r.slug).layerId, bySlugAll(all).get(r.slug).region), k, `${r.slug} → ${k}`);
    const s = cards.cardSummary(ctx, r, world);
    // stageKey: the card's key (D2-2026-12e); stageId: the same key as before, "Turnaround" for "Renewal" (transition).
    assert.deepEqual(c, { label: s.label, period: s.period, periodLabel: s.when, score: s.score, stageId: s.stageId === "Renewal" ? "Turnaround" : s.stageId, stageKey: s.stageId, stage: s.stageId ? cards.STAGE_LABEL[s.stageId] : null, n: s.n }, k);
  }
  assert.deepEqual(file.cards["us-banks:tx"].label, "Texas, US: banks");
  assert.equal(byKey.get("us-banks:tx").slug, "us-tx-banks");
  assert.equal(byKey.get("co-banks:all").slug, "co-banks");
  assert.equal(byKey.get("co-banks:170").slug, "colombia-co-banks");
  // The follow key is the card's key: one definition.
  const { targetKey } = await import("../lib/follow.ts");
  assert.equal(targetKey("us-banks", "TX"), "us-banks:tx");
  assert.equal(targetKey, cards.cardKey);
});
const bySlugAll = (all) => new Map(all.map((r) => [r.slug, r]));
