// What a person can see never names a stage by an engine key or an old name. The engine's keys (Steady, Distress,
// Turnaround …) stay in the data and the APIs; the names come from ONE label map (lib/atlas/stages.ts). This scans the
// built output (`npm run build`): every prerendered page's HTML and RSC payload, and every generated file Explore serves
// (/data/cards.json, /data/stage-log.json, the manifest …). The only allowed "Decay" is inside "Strain (Decay)".
// "Organisational Health" is the 0–100 score's name and stays; it is never a name for the stages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../", import.meta.url).pathname;
const out = join(root, ".next/server/app");
const S = await import("../lib/atlas/stages.ts");

/** Words no person may see (case-insensitive, whole words), and the one allowed phrase. */
const FORBIDDEN = /\b(steady|distress|decay|turnaround|stable|fragile)\b|renewal \(turnaround\)/i;
const ALLOWED = "Strain (Decay)";
/** Engine keys as data, never shown as text: an object key ("Steady": 12), the raw `stageId` of cards.json, and the floor's
 *  `decay` line. Stripped before scanning, so the keys may stay where renaming would break stored rows or an API. */
const KEYS = /\\?"(Growth|Steady|Drift|Distress|Turnaround|Renewal|decay|steady)\\?":|\\?"stage(Id|Key)\\?":\\?"(Growth|Steady|Drift|Distress|Turnaround|Renewal)\\?"/g;

const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(html|rsc|body|json)$/.test(f)) files.push(p); } };

test("the label map: five stages in cycle order, one name each, none of them forbidden", () => {
  assert.equal(S.STAGE_CYCLE, "Growth → Stability → Drift → Strain (Decay) → Renewal ↺");
  assert.equal(S.STAGE_LIST, "Growth, Stability, Drift, Strain (Decay) and Renewal");
  for (const name of S.STAGE_NAMES) { assert.doesNotMatch(name.replace(ALLOWED, ""), FORBIDDEN, name); assert.doesNotMatch(name, /health/i, "a stage is never called Health"); }
  assert.deepEqual(Object.values(S.HEALTH_BAND), ["Healthy", "Watch", "Critical"]);
});

test("no page or served file shows a forbidden word (built output)", (t) => {
  if (!existsSync(out)) { t.skip("run `npm run build` first"); return; }
  walk(out);
  assert.ok(files.some((f) => f.endsWith("index.html")) && files.some((f) => f.includes("history")), "the pages are built");
  const hits = [];
  for (const f of files) {
    const text = readFileSync(f, "utf8").replace(KEYS, "").replaceAll(ALLOWED, "");
    const m = text.match(new RegExp(`.{0,60}(${FORBIDDEN.source}).{0,30}`, "i"));
    if (m) hits.push(`${f.slice(out.length + 1)}: …${m[0]}…`);
  }
  assert.deepEqual(hits, []);
});

test("the stages are listed in cycle order on the method page and /history (built output)", (t) => {
  const m = join(out, "methodology.html"), h = join(out, "history.html");
  if (!existsSync(m) || !existsSync(h)) { t.skip("run `npm run build` first"); return; }
  assert.ok(readFileSync(m, "utf8").includes(S.STAGE_CYCLE));
  const hist = readFileSync(h, "utf8");
  const at = S.STAGE_NAMES.map((n) => hist.indexOf(`<th scope="row">${n}</th>`));
  assert.ok(at.every((i) => i > 0), "each stage is a row of the log");
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in cycle order");
});
