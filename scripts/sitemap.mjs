// Writes app/sitemap.xml: Explore's pages, the score tool, and the shareable cards built ahead (each sector's national
// card and each US state's, lib/atlas/cards.ts isCoreCard), from the layers as served. Run after the data changes:
//   node --experimental-strip-types scripts/sitemap.mjs
// tests/share.test.mjs checks the file matches, so a stale sitemap fails the tests.
import { readFileSync, writeFileSync } from "node:fs";
import { register } from "node:module";
register("../tests/helpers/resolve-ts.mjs", import.meta.url);
const { LAYERS } = await import("../lib/atlas/catalog.ts");
const { withLimited } = await import("../lib/atlas/layers.ts");
const { coreCards, cardCtx, SITE } = await import("../lib/atlas/cards.ts");
const root = new URL("../", import.meta.url);
const json = (p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));

export const PAGES = ["/", "/about", "/technology", "/methodology", "/history", "/sources", "/privacy", "/calculators", "/calculators/risk", "/calculators/cash", "/calculators/recon", "/calculators/cx", "/calculators/talent", "/score"];
export function coreCardPaths() {
  const layers = LAYERS.map((d) => withLimited(json(`lib/atlas/data/${d.id}.json`)));
  const names = new Map(json("lib/atlas/world.json").countries.map((c) => [c.id, c.name]));
  const nameOf = (iso) => (iso === "840" ? "United States" : names.get(iso) || iso);
  return coreCards(cardCtx(layers, json("lib/atlas/data/operational.json").org), nameOf).map((r) => `/p/${r.slug}`);
}
export function sitemapXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...PAGES, ...coreCardPaths()].map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join("\n")}\n</urlset>\n`;
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  writeFileSync(new URL("app/sitemap.xml", root), sitemapXml());
  console.log(`app/sitemap.xml: ${PAGES.length} pages and ${coreCardPaths().length} cards`);
}
