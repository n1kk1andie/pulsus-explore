// The stage log (lib/atlas/data/stage-log.json, lib/atlas/stageLog.ts): group counts only, append-only, hospitals as score
// bands until their stages were shown (then as stage counts, like the other sectors), starting on its first date.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join, resolve } from "node:path";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const L = await import("../lib/atlas/stageLog.ts");
const { ORG_METHOD_VERSION } = await import("../lib/atlas/orgHealth.ts");
const { SHOW_MIN } = await import("../lib/atlas/bands.ts");
const root = new URL("../", import.meta.url).pathname;
const FILE = "lib/atlas/data/stage-log.json";
const log = JSON.parse(readFileSync(join(root, FILE), "utf8"));
const ops = JSON.parse(readFileSync(join(root, "lib/atlas/data/operational.json"), "utf8"));

test("seeded with the current build's entry, nothing invented before it", () => {
  assert.ok(log.entries.length >= 1);
  const first = log.entries[0];
  assert.equal(first.date, "2026-12-15", "the first entry is the build the log started from");
  assert.equal(first.method, "D2-2026-12c");
  assert.ok(log.entries.every((e, i) => i === 0 || e.date > log.entries[i - 1].date), "one entry per date, in order");
  assert.match(log.about, /starts on its first date/);
  // The seed is exactly the build's own group stage counts.
  const b = first.sectors["us-banks"];
  assert.equal(b.asOf, ops.org.asOf);
  assert.deepEqual(b.national, { n: ops.org.national.life.n, states: ops.org.national.life.states });
  for (const [k, g] of Object.entries(ops.org.regions)) assert.deepEqual(b.regions[k], g.hidden ? { n: g.n, hidden: true } : g.life ? { n: g.life.n, states: g.life.states } : { n: g.n }, k);
  // Credit unions and hospitals: the seed was read with 12c. Their scores changed with 12d (US banks' did not), and the
  // seed is never rewritten, so it is checked against the build only while the build's method is the seed's.
  const cu = first.sectors["us-credit-unions"], cuO = ops.org.sectors["us-credit-unions"];
  const h = first.sectors["us-hospitals"], hO = ops.org.sectors["us-hospitals"];
  if (first.method === ORG_METHOD_VERSION) {
    assert.deepEqual(cu.national.states, cuO.national.life.states);
    for (const [k, g] of Object.entries(cuO.regions)) assert.deepEqual(cu.regions[k], g.hidden ? { n: g.n, hidden: true } : g.life ? { n: g.life.n, states: g.life.states } : { n: g.n }, k);
    // Hospitals: one band count per scored hospital in each shown group.
    assert.equal(h.national.n, hO.national.n);
    for (const [k, g] of Object.entries(hO.regions)) assert.equal(h.regions[k].n, g.n, k);
  } else {
    assert.equal(first.method, "D2-2026-12c");
    assert.deepEqual(cu.national.states, { Growth: 260, Steady: 3561, Turnaround: 35, Drift: 158, Distress: 204 }, "the 12c seed, kept as it was");
  }
});

test("the hospital log: score bands until hospital stages were shown, stage counts from then on; never both", () => {
  let seenStages = false;
  for (const e of log.entries) {
    const h = e.sectors["us-hospitals"], kind = L.kindOf(h);
    if (kind === "bands") assert.ok(!seenStages, `${e.date}: no score-band entry after stage counts began`);
    if (kind === "stages") seenStages = true;
    for (const g of [h.national, ...Object.values(h.regions)]) {
      assert.ok(!(g.states && g.bands), `${e.date}: one kind of count`);
      if (g.hidden) continue;
      if (kind === "bands") {
        assert.deepEqual(Object.keys(g.bands), L.LOG_SCORE_BANDS.map(([k]) => k));
        assert.equal(Object.values(g.bands).reduce((a, x) => a + x, 0), g.n);
      } else if (g.states) {
        assert.deepEqual(Object.keys(g.states), [...L.LOG_STAGES]);
        assert.equal(Object.values(g.states).reduce((a, x) => a + x, 0), g.n);
        assert.ok(g.n >= 20, "stage counts only for 20 or more with a stage");
      }
    }
    assert.doesNotMatch(JSON.stringify(h), /life|outlook/);
  }
  assert.equal(L.kindOf(log.entries[0].sectors["us-hospitals"]), "bands", "the seed, kept as it was");
  // A new entry: hospitals' stage counts (the switch is on), no score bands.
  const g = { n: 30, life: { n: 30, states: { Growth: 1, Steady: 21, Turnaround: 0, Drift: 4, Distress: 4 } }, bands: { "0-19": 0, "20-39": 1, "40-59": 15, "60-79": 14, "80-100": 0 } };
  const e = L.entryFrom("2027-01-01", "v", { asOf: "2026-09", national: g, regions: {}, sectors: { "us-credit-unions": { asOf: "2026-06", cadence: "quarterly", national: g, regions: {} }, "us-hospitals": { asOf: "2024-12", cadence: "yearly", national: g, regions: {} } } });
  assert.deepEqual(e.sectors["us-hospitals"].national, { n: 30, states: g.life.states });
});


test("group level only: counts by sector and state, nothing per organisation", () => {
  const OK_GROUP = new Set(["n", "hidden", "states", "bands"]);
  for (const e of log.entries) {
    assert.deepEqual(Object.keys(e).sort(), ["date", "method", "sectors"]);
    assert.deepEqual(Object.keys(e.sectors).sort(), ["us-banks", "us-credit-unions", "us-hospitals"]);
    for (const s of Object.values(e.sectors)) {
      assert.deepEqual(Object.keys(s).sort(), ["asOf", "cadence", "national", "regions"]);
      for (const [k, g] of [["US", s.national], ...Object.entries(s.regions)]) {
        assert.match(k, /^[A-Z]{2}$/, "regions are state codes");
        for (const f of Object.keys(g)) assert.ok(OK_GROUP.has(f), `${k}: ${f}`);
        assert.ok(Number.isInteger(g.n));
        if (g.n < SHOW_MIN) assert.equal(g.hidden, true, `${k}: fewer than ${SHOW_MIN} are not shown`);
        if (g.hidden) assert.deepEqual(Object.keys(g).sort(), ["hidden", "n"]);
        for (const c of Object.values(g.states ?? g.bands ?? {})) assert.ok(Number.isInteger(c) && c >= 0);
      }
    }
  }
});

// The Ops named tables (atlas-institutions/<layer>.json.gz in the Ops checkout: OPS_DIR, else ../ops): every name in them.
const OPS = [process.env.OPS_DIR, resolve(root, "../ops"), "/home/user/ops"].find((d) => d && existsSync(join(d, "atlas-institutions", "us-banks.json.gz")));
test("the log names no institution: a scan against the named tables", (t) => {
  if (!OPS) { t.skip("no Ops checkout with the named tables (set OPS_DIR)"); return; }
  const text = readFileSync(join(root, FILE), "utf8").toLowerCase();
  let names = 0;
  for (const layer of ["us-banks", "us-credit-unions", "us-hospitals"]) {
    const tb = JSON.parse(gunzipSync(readFileSync(join(OPS, "atlas-institutions", `${layer}.json.gz`))).toString("utf8"));
    const i = tb.columns.indexOf("name");
    assert.ok(i >= 0, `${layer}: a name column`);
    for (const r of tb.rows) {
      const n = String(r[i] ?? "").trim().toLowerCase();
      if (n.length < 4) continue;
      names++;
      assert.ok(!text.includes(`"${n}"`) && !(n.length >= 8 && text.includes(n)), `${layer}: the log names ${r[i]}`);
    }
  }
  assert.ok(names > 10000, "the named tables were read");
});

test("append-only: appendEntry adds at the end and never rewrites", () => {
  const e = (date, n) => ({ date, method: ORG_METHOD_VERSION, sectors: { x: n } });
  const a = { about: "x", entries: [e("2026-12-15", 1)] };
  const r1 = L.appendEntry(a, e("2026-12-16", 2));
  assert.equal(r1.added, true);
  assert.deepEqual(r1.log.entries.map((x) => x.date), ["2026-12-15", "2026-12-16"]);
  assert.equal(a.entries.length, 1, "the log passed in is not changed");
  const r2 = L.appendEntry(r1.log, e("2026-12-16", 99));
  assert.equal(r2.added, false, "the same date again: kept as it was");
  assert.equal(r2.log.entries[1].sectors.x, 2);
  assert.throws(() => L.appendEntry(r1.log, e("2026-12-01", 3)), /append-only/);
  assert.equal(L.isAppendOnly(a, r1.log), true);
  assert.equal(L.isAppendOnly(r1.log, a), false, "an entry removed");
  assert.equal(L.isAppendOnly(r1.log, { ...r1.log, entries: [r1.log.entries[0], e("2026-12-16", 5)] }), false, "an entry changed");
});

test("append-only: the committed log keeps every earlier version's entries", (t) => {
  let revs;
  try { revs = execFileSync("git", ["log", "--format=%H", "--", FILE], { cwd: root, encoding: "utf8" }).trim().split("\n").filter(Boolean); }
  catch { t.skip("no git history"); return; }
  const versions = revs.reverse().map((h) => JSON.parse(execFileSync("git", ["show", `${h}:${FILE}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 })));
  versions.push(log);   // and the working copy
  for (let i = 1; i < versions.length; i++) assert.ok(L.isAppendOnly(versions[i - 1], versions[i]), `version ${i} rewrote or removed an earlier entry`);
});

test("the build appends; it never writes the log any other way", () => {
  const b = readFileSync(join(root, "scripts/operational/build.mjs"), "utf8");
  assert.match(b, /SL\.appendStageLog\(built, orgUs\)/);
  const s = readFileSync(join(root, "scripts/operational/stage-log.mjs"), "utf8");
  assert.equal((s.match(/writeFileSync\(/g) || []).length, 1);
  assert.match(s, /if \(r\.added\) writeFileSync\(file, JSON\.stringify\(r\.log/);
  // Hospitals' bands stay off operational.json (non-enumerable), so the public file is unchanged.
  assert.match(readFileSync(join(root, "scripts/operational/org-sectors.mjs"), "utf8"), /Object\.defineProperty\(g, "bands", \{ value: bandCounts\(v\), enumerable: false \}\)/);
  assert.equal(JSON.stringify(ops).includes('"bands"'), false);
});

test("score bands: every whole score 0–100 in exactly one band", () => {
  const all = Array.from({ length: 101 }, (_, i) => i);
  assert.deepEqual(L.bandCounts(all), { "0-19": 20, "20-39": 20, "40-59": 20, "60-79": 20, "80-100": 21 });
  assert.deepEqual(L.bandCounts([NaN, 55]), { "0-19": 0, "20-39": 0, "40-59": 1, "60-79": 0, "80-100": 0 });
});
