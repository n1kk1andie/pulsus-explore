// Method D2-2026-12d, steadier stages, for US credit unions and hospitals (lib/atlas/orgHealth.ts): each change, the
// credit unions' floor with its exit buffer, the hospital stages' switch staying off, US banks unchanged, the shared
// constants against the back-tests' figures (scripts/operational/backtest-steadier.json), and the words used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const O = await import("../lib/atlas/orgHealth.ts");
const T = await import("../lib/atlas/trackRecord.ts");
const OS = await import("../scripts/operational/org-sectors.mjs");
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const BT = JSON.parse(src("scripts/operational/backtest-steadier.json"));
const ops = JSON.parse(src("lib/atlas/data/operational.json"));
const CU = O.ORG_SECTORS["us-credit-unions"], HO = O.ORG_SECTORS["us-hospitals"];

test("the version and the shared constants", () => {
  assert.equal(O.ORG_METHOD_VERSION, "D2-2026-12e");
  assert.deepEqual(O.ORG_STAGE_FLOOR, {
    "us-banks": { drift: 30, decay: 25, exit: 0 }, "us-credit-unions": { drift: 28, decay: 22, exit: 5 }, "us-hospitals": { drift: 30, decay: 25, exit: 0 },
  });
  assert.deepEqual(CU.inputs.map((d) => d.id), ["growth", "roa", "loanQuality", "capital"], "return on assets in place of efficiency");
  assert.deepEqual([CU.roll, CU.cuts.weak, CU.cuts.healthy, CU.buffer, CU.growthYears], [6, 30, 49, 3, 1]);
  assert.deepEqual([HO.roll, HO.cuts.weak, HO.cuts.healthy, HO.buffer, HO.growthYears], [1, 31, 45, 8, 2]);
  assert.deepEqual(O.ORG_AVERAGE, { "us-credit-unions": { periods: 4, needNow: true, min: 2, growth: false }, "us-hospitals": { periods: 3, needNow: false, min: 1, growth: true } });
  // US banks: unchanged.
  assert.deepEqual({ ...O.ORG_CUTS }, { weak: 31, healthy: 50 });
  assert.equal(O.ORG_ROLL, 4);
  assert.deepEqual(O.ORG_INPUTS.map((d) => d.id), ["growth", "efficiency", "loanQuality", "capital", "complaints"]);
  // The build reads the sector's own buffer and floor.
  const b = src("scripts/operational/org-sectors.mjs");
  assert.match(b, /H\.lifeRun\(engine, mapped, periods, periods\[S\.roll - 1\], S\.buffer\), ser, S\.layer, periods\)/);
});

test("the references, cut points and floor are the back-test's in-sample ones", () => {
  const c = BT["us-credit-unions"];
  assert.equal(c.recommended, "combo:smoothAvg4+roll6|floorHyst5|p15/50|roaForEff");
  for (const d of CU.inputs) {
    assert.ok(Math.abs(CU.ref[d.id].median - c.ref[d.id].median) < 5e-6, `${d.id} median`);
    assert.ok(Math.abs(CU.ref[d.id].scale - c.ref[d.id].scale) < 5e-6, `${d.id} spread`);
  }
  assert.equal(c.ref.roa.n, 272531, "every credit-union quarter 2006–2014 with a four-quarter return on assets");
  assert.deepEqual(c.settings.cuts, [CU.cuts.weak, CU.cuts.healthy]);
  assert.equal(c.settings.roll, CU.roll);
  assert.deepEqual(c.settings.floor, { drift: O.ORG_STAGE_FLOOR["us-credit-unions"].drift, decay: O.ORG_STAGE_FLOOR["us-credit-unions"].decay });
  const h = BT["us-hospitals"];
  assert.deepEqual(h.cuts, HO.cuts);
  assert.equal(h.settings.buffer, HO.buffer);
  assert.deepEqual(h.settings.smooth, { k: O.ORG_AVERAGE["us-hospitals"].periods, of: "inputs" });
  assert.deepEqual(h.settings.tf, { growth2: true });
  assert.deepEqual(h.settings.clean, {}, "cost reports as filed");
});

test("the published figures are the back-tests': credit unions and hospitals, steadier stages; hospitals' warning", () => {
  const S = O.ORG_STEADY_TEST, c = BT["us-credit-unions"].out, h = BT["us-hospitals"];
  assert.deepEqual([S["us-credit-unions"].flagged, S["us-credit-unions"].auc1, S["us-credit-unions"].aucLate, S["us-credit-unions"].survivors, S["us-credit-unions"].kept, S["us-credit-unions"].bigSwings],
    [c.catch1, c.auc1, c.auc4, c.survivorsFlagged, c.persistence, c.bigSwings]);
  assert.equal(c.failures, O.ORG_FLOOR_TEST["us-credit-unions"].failures);
  const H = S["us-hospitals"];
  assert.deepEqual([H.flagged, H.auc1, H.aucLate, H.survivors, H.kept, H.keptLive], [h.out.catch, h.out.auc1, h.out.auc3, h.out.survivors, h.out.kept, h.keptLive]);
  assert.equal(h.warning.recommended.out.closures, O.ORG_FLOOR_TEST["us-hospitals"].failures, "closures with a score in the years before");
  const w = h.warning, F = O.ORG_FLOOR_TEST["us-hospitals"];
  assert.deepEqual(F.warning, [w["shipped, no floor"].out.median, w["shipped, floor 30/25"].out.median]);
  assert.deepEqual(F.warningFlagged, [w["shipped, no floor"].out.medianFlagged, w["shipped, floor 30/25"].out.medianFlagged]);
  assert.deepEqual(F.flaggedN, [w["shipped, no floor"].out.flaggedAt1, w["shipped, floor 30/25"].out.flaggedAt1]);
  assert.deepEqual(F.twoYearsAhead, [w["shipped, no floor"].out.atLeast2, w["shipped, floor 30/25"].out.atLeast2]);
  assert.deepEqual([H.warning, H.warningFlagged, H.flaggedN, H.twoYearsAhead], [w.recommended.out.median, w.recommended.out.medianFlagged, w.recommended.out.flaggedAt1, w.recommended.out.atLeast2]);
});

test("return on assets, the averages and growth over two years", () => {
  // Year-to-date net income annualised, over the average of this quarter's and the prior December's assets.
  assert.equal(O.cuRoa(1000, 6, 1e5, 9e4), (100 * 2000) / 95000);
  assert.equal(O.cuRoa(1000, 6, 1e5, null), 2, "no prior December: this quarter's assets alone");
  assert.equal(O.cuRoa(1e6, 3, 1e5, 1e5), undefined, "outside −50% to 50%");
  assert.equal(O.cuRoa(100, 3, 0, 1e5), undefined);
  // Credit unions: this quarter's value and at least two of the four; hospitals: the years present among the last three.
  const cuA = O.ORG_AVERAGE["us-credit-unions"], hA = O.ORG_AVERAGE["us-hospitals"];
  assert.equal(O.trailingMean([1, 2, 3, 6], cuA), 3);
  assert.equal(O.trailingMean([1, null, 3, undefined], cuA), 2);
  assert.equal(O.trailingMean([1, null, null, null], cuA), undefined);
  assert.equal(O.trailingMean([null, 2, 3, 4], cuA), undefined);
  assert.equal(O.trailingMean([null, 2, 4], hA), 3);
  assert.equal(O.trailingMean([5, undefined, undefined], hA), 5);
  assert.equal(O.annualGrowth(121, 100, 2), 10.000000000000009);
  assert.equal(O.annualGrowth(110, 100, 1), 10.000000000000009);
  assert.equal(O.annualGrowth(9, 100, 1), undefined, "below −90%");
});

test("the inputs as the build reads them: credit unions' four-quarter averages, hospitals' three-year averages", () => {
  const cols = ["CU_NUMBER", "PERIOD", "ACCT_010", "ACCT_025B", "ACCT_041B", "ACCT_997", "ACCT_671", "ACCT_115", "ACCT_117", "ACCT_350", "ACCT_661A", "STATE"];
  const row = (p, a, ni, dq, nw) => ["1", p, a, 1000, dq, nw, null, null, null, null, ni, "TX"];
  const d = { columns: cols, rows: [row("2020-09", 1e4, 30, 10, 1000), row("2020-12", 1e4, 40, 20, 1100), row("2021-03", 1e4, 10, 30, 1200), row("2021-09", 1.1e4, 30, 40, 1300)] };
  const x = OS.cuInputs(d).byPeriod;
  // 2020-12: return on assets 0.4 (no prior December in the file) averaged with 2020-09's 0.4 (30 × 12/9 over 1e4).
  assert.ok(Math.abs(x.get("2020-12").get("1").roa - 0.4) < 1e-12);
  // 2021-09: 30 × 12/9 over (1.1e4 + 1e4)/2, with 2021-03's 0.4 (10 × 4 over 1e4) and 2020-12's 0.4; 2021-06 not filed.
  const r3 = (100 * 40) / 10500;
  assert.ok(Math.abs(x.get("2021-09").get("1").roa - (r3 + 0.4 + 0.4) / 3) < 1e-12);
  assert.ok(Math.abs(x.get("2021-09").get("1").loanQuality - (4 + 3 + 2) / 3) < 1e-12);
  assert.ok(Math.abs(x.get("2021-09").get("1").growth - 10) < 1e-9, "growth over the year, not averaged");
  assert.equal(x.get("2021-06")?.get("1"), undefined, "no filing, no reading");
  assert.equal(x.get("2020-09").get("1").roa, undefined, "one quarter is not enough for an average");

  const hc = ["CCN", "YEAR", "DAYS", "STATE", "Net Patient Revenue", "Total Other Income", "Less Total Operating Expense", "Depreciation Cost", "Cash on Hand and in Banks", "Temporary Investments", "Total Assets", "Total Fund Balances"];
  const hr = (y, rev, opex) => ["H1", y, 365, "TX", rev, 0, opex, 0, 0, 0, 100, 50];
  const h = OS.hospitalInputs({ columns: hc, rows: [hr(2015, 1e8, 9e7), hr(2016, 1.1e8, 1.1e8), hr(2017, 1.21e8, 1.21e8 * 0.95), hr(2018, 0.5e6, 1e6), hr(2019, 1.21e8, 1.21e8)] }, 2016, 2019).byPeriod;
  // 2017: growth over two years 10% a year (only 2017 has a year two back), efficiency the mean of 90, 100 and 95.
  assert.ok(Math.abs(h.get("2017-12").get("H1").growth - 10) < 1e-9);
  assert.ok(Math.abs(h.get("2017-12").get("H1").efficiency - 95) < 1e-9);
  assert.equal(h.get("2018-12").get("H1"), undefined, "under $1M of net patient revenue: not a working hospital's year");
  // 2019: 2018 is not a year filed; 2017 and 2019 are, growth from 2017 (two years back) is 0.
  assert.ok(Math.abs(h.get("2019-12").get("H1").efficiency - 97.5) < 1e-9);
  assert.ok(Math.abs(h.get("2019-12").get("H1").growth - 5) < 1e-9, "the mean of 10 (2017) and 0 (2019)");
});

test("the credit unions' floor: 28/22, and once floored it stays until the score is 5 points clear", () => {
  const P = ["2025-03", "2025-06", "2025-09", "2025-12", "2026-03", "2026-06", "2026-09"];
  const lives = Object.fromEntries(P.map((p) => [p, { state: "Steady" }]));
  const run = (scores, l = lives, sector = "us-credit-unions") => Object.values(O.flooredRun(l, scores, sector, P)).map((x) => x.state);
  // 27 floors at Drift; 31 and 32 stay floored; 33 is clear.
  assert.deepEqual(run({ "2025-03": 40, "2025-06": 27, "2025-09": 31, "2025-12": 32, "2026-03": 33, "2026-06": 31, "2026-09": 29 }),
    ["Steady", "Drift", "Drift", "Drift", "Steady", "Steady", "Steady"]);
  // Decay below 22, kept up to 27; then Drift until 33.
  assert.deepEqual(run({ "2025-03": 21, "2025-06": 26, "2025-09": 27, "2025-12": 30, "2026-03": 33, "2026-06": 30, "2026-09": 27 }),
    ["Distress", "Distress", "Drift", "Drift", "Steady", "Steady", "Drift"]);
  // A quarter with no score (or no stage) clears it.
  assert.deepEqual(run({ "2025-03": 27, "2025-06": 30, "2025-12": 30, "2026-03": 30 }), ["Drift", "Drift", "Steady", "Steady", "Steady", "Steady", "Steady"]);
  const gap = { ...lives }; delete gap["2025-09"];
  assert.deepEqual(Object.values(O.flooredRun(gap, { "2025-03": 27, "2025-06": 30, "2025-12": 30 }, "us-credit-unions", P)).map((x) => x.state), ["Drift", "Drift", "Steady", "Steady", "Steady", "Steady"]);
  // Banks: the same scores read with no exit buffer.
  assert.deepEqual(run({ "2025-03": 40, "2025-06": 27, "2025-09": 31, "2025-12": 32, "2026-03": 33, "2026-06": 31, "2026-09": 29 }, lives, "us-banks"),
    ["Steady", "Drift", "Steady", "Steady", "Steady", "Steady", "Drift"]);
  assert.throws(() => O.flooredRun(lives, {}, "us-credit-unions"), /needs every period/);
  // Banks' calls without a sector are unchanged.
  assert.equal(O.flooredStage("Steady", 29), "Drift");
  assert.equal(O.floorOf(29, "us-banks", "Drift"), O.floorOf(29));
  assert.equal(O.floorOf(31, "us-banks", "Drift"), null);
});

test("hospital stages stay hidden: the switch is off, and no hospital stage is in operational.json, cards.json, the History page or the stage log", async () => {
  assert.equal(O.ORG_HOSPITAL_STAGES_SHOWN, false);
  assert.equal(HO.stagesShown, false);
  assert.match(src("lib/atlas/orgHealth.ts"), /stagesShown: ORG_HOSPITAL_STAGES_SHOWN,/);
  const h = ops.org.sectors["us-hospitals"];
  assert.equal(h.national.life, undefined);
  for (const g of Object.values(h.regions)) assert.equal(g.life, undefined);
  // The stages would pass the "kept" bar now: the switch, not the bar, keeps them hidden.
  assert.ok(O.ORG_STEADY_TEST["us-hospitals"].kept >= O.ORG_STAGES_MIN_KEPT);
  // cards.json
  register("data:text/javascript," + encodeURIComponent('export async function load(u, c, n) { return u.endsWith(".json") ? n(u, { ...c, importAttributes: { ...(c.importAttributes || {}), type: "json" } }) : n(u, c); }'));
  const { cardsOf } = await import("../lib/cards.ts");
  const { exploreData, opsData } = await import("../lib/atlas/serve.ts");
  const file = cardsOf(exploreData().layers, opsData().org, (iso) => iso, "2026-12-15T00:00:00Z");
  const hosp = Object.entries(file.cards).filter(([k]) => k.startsWith("us-hospitals"));
  assert.ok(hosp.length > 10);
  for (const [k, c] of hosp) { assert.equal(c.stage ?? null, null, k); assert.equal(c.stageId ?? null, null, k); }
  // The stage log: hospitals by score band only, never a stage.
  const log = JSON.parse(src("lib/atlas/data/stage-log.json"));
  for (const e of log.entries) { const s = e.sectors["us-hospitals"]; assert.equal(s.national.states, undefined); for (const g of Object.values(s.regions)) assert.equal(g.states, undefined); }
  // The History page: hospitals' tests are "scores only", and the page reads no hospital stage counts.
  const page = src("app/history/page.tsx");
  assert.match(page, /\["us-hospitals", "bands"\]/);
  assert.match(page, /hosp \? " \(scores only\)" : ""/);
});

test("US banks are unchanged: their readings, stages and figures are byte-identical to 12c's", () => {
  const { sectors, ...bank } = ops.org;
  // Method D2-2026-12e renamed only the fifth stage's key (Turnaround → Renewal; lib/atlas/stages.ts): hashed with the
  // old key back in its old place, the figures are still byte-identical.
  const OLD = ["Growth", "Steady", "Turnaround", "Drift", "Distress"];
  const legacy = (x) => Array.isArray(x) ? x.map(legacy) : x && typeof x === "object"
    ? ("Renewal" in x && Object.keys(x).every((k) => k === "Renewal" || OLD.includes(k)) ? Object.fromEntries(OLD.filter((k) => (k === "Turnaround" ? "Renewal" : k) in x).map((k) => [k, x[k === "Turnaround" ? "Renewal" : k]]))
      : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, legacy(v)])))
    : x;
  const h = (x) => createHash("sha256").update(JSON.stringify(legacy(x))).digest("hex");
  assert.equal(h(bank), "a5f99f0dad6f3340e6c444574eb0086781d957d9f96ffcc75df653b0fe7dcc6a", "operational.json org (US banks)");
  assert.equal(h(ops.usBanks), "35aad4871f2bfa37012d8d6c4bf027efebf2c5a87bcf311127fe942adfc76306", "operational.json usBanks");
  assert.equal(h(ops.groups), "b51aa92f8b64ec1604a6d9a24b13701dba45255352714fb3e801b89b2121ec27", "operational.json groups");
  assert.match(src("scripts/operational/build.mjs"), /r\.orgLives = flooredRun\(H\.lifeRun\(engine, mapped, O\.ORG_PERIODS, O\.ORG_PERIODS\[ORG_ROLL - 1\], H\.OP_BUFFER\), ser\)/, "banks: the default floor (us-banks), no exit buffer");
});

test("the History page and the method page read the same constants; the new test is an extra dated entry", () => {
  const page = src("app/history/page.tsx"), m = src("components/readmore/Methodology.tsx");
  assert.match(page, /\{steady && <SteadyItem id=\{steady\} \/>\}/);
  assert.match(page, /<time dateTime=\{STEADY_DATE\}>/);
  assert.match(page, /steadyRows\(id\)/);
  assert.match(m, /STEADY_SECTORS\.map\(steadySentence\)/);
  assert.match(m, /steadyChanges\(id\)/);
  assert.equal(O.ORG_STEADY_TEST.date, "2026-12-15");
  assert.equal(T.STEADY_TITLE, "steadier stages");
  assert.deepEqual([...T.STEADY_SECTORS], ["us-credit-unions", "us-hospitals"]);
  // The earlier dated entries stay.
  assert.match(page, /· the score<\/p>/);
  assert.match(page, /· the stage floor/);
  // Hospitals' floor-test warning, before → with the floor.
  const rows = T.trackRows("us-hospitals");
  assert.deepEqual(rows.find((r) => r.label === "Median warning from the stage alone"), { label: "Median warning from the stage alone", before: "1 year", after: "1 year" });
  assert.deepEqual(rows.find((r) => r.label === "Median warning, counting only those flagged"), { label: "Median warning, counting only those flagged", before: "1 year (74)", after: "1 year (81)" });
  assert.deepEqual(rows.find((r) => r.label === "Flagged at least two years ahead"), { label: "Flagged at least two years ahead", before: "20.7%", after: "27.4%" });
  // The steadier test's figures, formatted once.
  const cu = Object.fromEntries(T.steadyRows("us-credit-unions").map((r) => [r.label, r.after]));
  assert.equal(cu["Failures caught: shown as Drift or worse one quarter before"], "73.3%");
  assert.equal(cu["Stage AUC one and four quarters before"], "0.860 / 0.750");
  assert.equal(cu["Healthy credit unions flagged the same way"], "15.1%");
  assert.equal(cu["Moves of two or more stages at once"], "0.3%");
  const ho = Object.fromEntries(T.steadyRows("us-hospitals").map((r) => [r.label, r.after]));
  assert.equal(ho["Closures flagged one year before"], "59.5%");
  assert.equal(ho["Stage AUC one and three years before"], "0.803 / 0.744");
  assert.equal(ho["Healthy hospitals flagged the same way"], "18.6%");
  assert.equal(ho["Hospitals keeping their stage from one year to the next, 2020–2024"], "83.7%");
  assert.equal(ho["Today's hospitals keeping their stage, 2021–2024"], "83.6%");
  assert.equal(ho["Median warning, counting only those flagged"], "3 years (78)");
  assert.equal(ho["Flagged at least two years ahead"], "34.1%");
});

test("the words: based on, never proven, guaranteed or certified; no response times; no author named", () => {
  const texts = [...T.STEADY_SECTORS.flatMap((id) => [...T.steadyChanges(id), T.steadySentence(id)]), src("app/history/page.tsx"), src("lib/atlas/trackRecord.ts")];
  const m = src("components/readmore/Methodology.tsx"), para = m.slice(m.indexOf('<p id="steadier">'), m.indexOf("</p>", m.indexOf('<p id="steadier">')));
  assert.match(para, /Based on an analysis of earlier failures only/);
  for (const t of [...texts, para]) {
    assert.doesNotMatch(t, /\b(proven|prove[sd]?|guarantee[sd]?|certified|certify)\b/i);
    assert.doesNotMatch(t, /response time|respond(s|ed)? within|within \d+ (hours|days)/i);
    assert.doesNotMatch(t, /\bby QA\b|\bQA\b/);
  }
  assert.match(src("app/history/page.tsx"), /With the steadier stages \(analysis, 15 December 2026\)/);
});
