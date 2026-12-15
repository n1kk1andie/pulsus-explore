// The cards' context as the app and the share pages build it (lib/atlas/serve.ts → lib/atlas/cards.ts), from the data
// files, for tests that run outside the Next build.
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./resolve-ts.mjs", import.meta.url);
const { LAYERS } = await import("../../lib/atlas/catalog.ts");
const { withLimited } = await import("../../lib/atlas/layers.ts");
const cards = await import("../../lib/atlas/cards.ts");
export const root = new URL("../../", import.meta.url);
export const json = (p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
export const layers = LAYERS.map((d) => withLimited(json(`lib/atlas/data/${d.id}.json`)));
export const ops = json("lib/atlas/data/operational.json");
const names = new Map(json("lib/atlas/world.json").countries.map((c) => [c.id, c.name]));
export const nameOf = (iso) => (iso === "840" ? "United States" : names.get(iso) || iso);
export const ctx = cards.cardCtx(layers, ops.org);
export { cards };
