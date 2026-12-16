// Score your organisation (/score): the reading is orgScore's own (lib/atlas/orgHealth.ts), from figures typed as a call
// report gives them; percentile points place it; and nothing typed can leave the page (no network call in its code; the
// browser check is tests/e2e/tools.e2e.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const H = await import("../lib/atlas/orgHealth.ts");
const S = await import("../lib/atlas/ownScore.ts");
const root = new URL("../", import.meta.url);
const src = (p) => readFileSync(new URL(p, root), "utf8");
const extras = JSON.parse(src("lib/atlas/data/org-extras.json"));

// Fixtures: a call report's figures, and the raw inputs orgScore takes (as scripts/operational/org.mjs reads the FDIC's).
const FIX = [
  { typed: { assets: "1,250", assetsYearAgo: "1,180", efficiency: "62", nclPct: "0.5", tier1: "10.5" }, raw: { growth: (1250 / 1180 - 1) * 100, efficiency: 62, loanQuality: 0.5, capital: 10.5 } },
  { typed: { assets: "640", assetsYearAgo: "700", efficiency: "88", ncl: "12", loans: "400", tier1: "8.1" }, raw: { growth: (640 / 700 - 1) * 100, efficiency: 88, loanQuality: 3, capital: 8.1 } },
  { typed: { assets: "52,000", assetsYearAgo: "50,000", efficiency: "55", nclPct: "0.3", tier1: "9", complaints: "900" }, raw: { growth: 4, efficiency: 55, loanQuality: 0.3, capital: 9, complaints: 900 / 52 } },
  { typed: { assets: "300", assetsYearAgo: "290", efficiency: "70", nclPct: "1.2", tier1: "12", complaints: "20" }, raw: { growth: (300 / 290 - 1) * 100, efficiency: 70, loanQuality: 1.2, capital: 12 } },
];

test("the score tool gives orgScore's own reading, momentum and disorder on every fixture", () => {
  for (const f of FIX) {
    const q = S.readQuarter(f.typed);
    assert.ok(q.ok, JSON.stringify(q.errors));
    for (const k of Object.keys(f.raw)) assert.ok(Math.abs(q.raw[k] - f.raw[k]) < 1e-9, k);
    assert.deepEqual(Object.keys(q.raw).sort(), Object.keys(f.raw).sort());
    const own = S.ownReading(q.raw), ref = H.orgScore(f.raw);
    assert.equal(own.score, ref.score);
    assert.equal(own.momentum, ref.momentum);
    assert.equal(own.disorder, ref.disorder);
  }
});

test("under 50 complaints the reading is momentum alone, as for every bank Explore reads", () => {
  const q = S.readQuarter(FIX[3].typed);
  assert.equal(q.raw.complaints, undefined);
  assert.match(q.complaintsNote, /momentum alone/);
});

test("each input's part adds up to the score (orgParts), for one side and both", () => {
  for (const f of FIX) {
    const p = H.orgParts(f.raw), s = H.orgScore(f.raw).score;
    assert.equal(Math.round(Object.values(p).reduce((a, b) => a + b, 0)), s);
  }
  assert.equal(H.orgParts({ growth: 1, efficiency: 60 }), null);
});

test("the tool repeats none of the maths: it imports orgHealth.ts's functions", () => {
  const own = src("lib/atlas/ownScore.ts"), ui = src("components/ScoreTool.tsx");
  assert.match(own, /from "\.\/orgHealth"/);
  for (const t of [own, ui]) {
    assert.doesNotMatch(t, /\berf\b|Math\.exp|0\.3275911|1\.061405429/);
    for (const v of Object.values(H.ORG_REF)) assert.ok(!t.includes(String(v.median)) && !t.includes(String(v.scale)));
  }
});

test("nothing typed can leave the page: no network, storage or counter call in the tool", () => {
  for (const p of ["components/ScoreTool.tsx", "lib/atlas/ownScore.ts", "app/score/page.tsx"]) {
    const t = src(p);
    assert.doesNotMatch(t, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|document\.cookie|pzt|new Image\(/, p);
  }
  assert.ok(src("components/ScoreTool.tsx").includes("Nothing you enter leaves your device or is saved."));
});

test("the page says what the score is for, and ends on Pulsus Platform", () => {
  const ui = src("components/ScoreTool.tsx");
  assert.match(ui, /full Organisational Health score is for US banks today/);
  assert.match(ui, /Financial Health reading for other sectors is coming/);
  assert.ok(ui.includes("See your organisation in full on Pulsus Platform"));
  assert.ok(ui.includes("https://executive.pulsus.tech/signup?product=platform"));
  assert.match(ui, /A stage needs four quarters/);
});

test("percentile points only: no bank's row, groups of 20 or more, 5th to 95th", () => {
  const d = extras.dist;
  assert.deepEqual(extras.points, Array.from({ length: 19 }, (_, k) => 5 * (k + 1)));
  for (const g of [d.national, ...Object.values(d.states), ...Object.values(d.sizes)]) {
    assert.ok(g.n >= 20); assert.equal(g.q.length, 19);
    for (let i = 1; i < g.q.length; i++) assert.ok(g.q[i] >= g.q[i - 1]);
  }
  assert.equal(d.national.n, JSON.parse(src("lib/atlas/data/operational.json")).org.national.n);
  assert.equal(d.national.q[9], JSON.parse(src("lib/atlas/data/operational.json")).org.national.median, "the 50th point is the published median");
});

test("placing a reading: by straight lines between points; the ends said, not guessed", () => {
  const d = { n: 100, q: Array.from({ length: 19 }, (_, k) => 10 + 4 * k) }, P = extras.points;
  assert.deepEqual(S.placeIn(5, d, P), { pct: 5, side: "below" });
  assert.deepEqual(S.placeIn(99, d, P), { pct: 95, side: "above" });
  assert.deepEqual(S.placeIn(10, d, P), { pct: 5, side: "within" });
  assert.deepEqual(S.placeIn(12, d, P), { pct: 8, side: "within" });
  assert.equal(S.placedWords(S.placeIn(50, d, P)), "higher than about 55% of them");
});

test("four quarters: the rolling average and its level against the cut points; fewer, none", () => {
  assert.equal(S.fourQuarter([60, 62, null, 64]), null);
  assert.equal(S.fourQuarter([60, 62, 64]), null);
  assert.deepEqual(S.fourQuarter([60, 62, 58, 64]), { avg: 61, zone: "healthy" });
  assert.equal(S.fourQuarter([40, 41, 45, 30]).zone, "middle");
  assert.equal(S.fourQuarter([20, 25, 30, 35]).zone, "weak");
});

test("size bands from total assets in $ millions, as the FDIC's", () => {
  assert.equal(S.bandOfMillions(50), "xs"); assert.equal(S.bandOfMillions(1250), "m"); assert.equal(S.bandOfMillions(250000), "xl");
});

test("the one count the tool makes is the event's name, nothing typed (lib/track.ts)", async () => {
  const { trackWith } = await import("../lib/track.ts");
  const sent = [];
  const mem = new Map();
  const env = { storage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }, origin: "https://explore.pulsus.tech", today: "2026-12-15", send: (u, b) => sent.push(b) };
  assert.equal(trackWith("scoreToolUsed", env), true);
  assert.equal(trackWith("scoreToolUsed", env), false, "once a day");
  assert.deepEqual(sent, ['{"event":"scoreToolUsed"}']);
  assert.equal(trackWith("scoreToolUsed", { ...env, origin: "http://localhost:3881", storage: { getItem: () => null, setItem() {} } }), false, "previews and local builds count nothing");
  assert.match(src("components/ScoreTool.tsx"), /if \(own && !counted\.current\) \{ counted\.current = true; trackOnce\("scoreToolUsed"\); \}/);
});

test("the counts are wired where the tools are used", () => {
  const tools = src("components/CardTools.tsx"), box = src("components/SearchBox.tsx");
  assert.match(tools, /trackOnce\("shareClicked"\)/);
  assert.match(tools, /if \(ok\) trackOnce\("embedCopied"\)/);
  assert.match(tools, /\.open\) trackOnce\("whyOpened"\)/);
  assert.match(box, /trackOnce\("searchUsed"\)/);
});
