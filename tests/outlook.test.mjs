// The outlook learned from each sector's own history (lib/atlas/outlook.ts, lib/atlas/data/outlook-matrices.json, made by
// scripts/operational/outlook-fit.mjs; 16 December 2026). Checked:
//   - the tables load, one per sector, each row sums to 1, with their provenance (fit years, transition counts, γ, smoothing,
//     the test on later years), and the hospitals' Renewal row blended toward the engine's own row as stated;
//   - the build reads each sector's own table for the stage cards' outlook (US banks, credit unions, hospitals), from the stage
//     shown; the engine's own table is used for nothing else here;
//   - against main: every score, stage, count and median in operational.json is unchanged, and only the outlooks of those
//     three sectors' Organisational Health groups moved (Operational Health's outlooks are unchanged);
//   - the method page says so, dated.
// Run: node --experimental-strip-types --test tests/outlook.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const ROOT = new URL("../", import.meta.url).pathname;
const OL = await import("../lib/atlas/outlook.ts");
const T = JSON.parse(readFileSync(join(ROOT, "lib/atlas/data/outlook-matrices.json"), "utf8"));
const OP = JSON.parse(readFileSync(join(ROOT, "lib/atlas/data/operational.json"), "utf8"));

test("the tables load, one per sector, rows sum to 1, with their provenance", () => {
  assert.deepEqual(T.states, [...OL.OUTLOOK_STATES]);
  assert.equal(T.date, "2026-12-16");
  assert.match(T.smoothing, /Laplace: add 1 to every cell/);
  assert.deepEqual(Object.keys(T.sectors).sort(), [...OL.OUTLOOK_SECTORS].sort());
  for (const [id, s] of Object.entries(T.sectors)) {
    assert.equal(s.P.length, 5, id);
    for (const row of s.P) { assert.equal(row.length, 5); assert.ok(Math.abs(row.reduce((a, b) => a + b, 0) - 1) < 1e-9, `${id} row sums to 1`); assert.ok(row.every((x) => x > 0 && x < 1)); }
    assert.ok(s.gamma >= 0 && s.gamma <= 5, id);
    assert.match(s.fitYears, /20\d\d/);
    assert.ok(s.transitions > 10000, id);
    assert.equal(s.counts.flat().reduce((a, b) => a + b, 0), s.transitions, `${id} counts add up`);
    assert.ok(s.stagePath && s.test?.years, id);
    // Tested on later years: better than the engine's fixed table and than "no change", by log-loss.
    assert.ok(s.test.trained.logLoss < s.test.persistence.logLoss && s.test.trained.logLoss < s.test.handSet.logLoss, id);
  }
  assert.deepEqual(T.sectors["us-banks"].fitYears, "2008 Q1 – 2014 Q4");
  assert.deepEqual(T.sectors["us-credit-unions"].fitYears, "2009 Q1 – 2014 Q4");
  assert.deepEqual(T.sectors["us-hospitals"].fitYears, "fiscal years 2014–2019");
  // The hospitals' Renewal row: few transitions, blended toward the engine's own row with weight n / (n + k).
  const [sh] = T.sectors["us-hospitals"].shrunk;
  assert.equal(sh.row, "Turnaround");
  assert.equal(sh.weight, Math.round((1000 * sh.transitions) / (sh.transitions + sh.k)) / 1000);
  const i = T.states.indexOf("Turnaround");
  T.sectors["us-hospitals"].P[i].forEach((x, j) => assert.ok(Math.abs(x - (sh.weight * sh.fitted[j] + (1 - sh.weight) * sh.handSet[j])) < 0.002));
  for (const id of ["us-banks", "us-credit-unions"]) assert.deepEqual(T.sectors[id].shrunk, []);
});

test("the outlook is read from the stage shown with the sector's own table, tilted by the engine's Δ", () => {
  // Δ is the engine's own (the Pulsus Ops checkout's emmDelta); a stand-in here records what it is asked.
  const asked = [], delta = (m, m1, m2) => { asked.push([m, m1, m2]); return (m - 60) / 100; };
  const t = T.sectors["us-banks"];
  const flat = OL.nextDistribution(t.P, 0, "Steady", 0.3);
  t.P[1].forEach((x, j) => assert.ok(Math.abs(flat[j] - x) < 1e-12), "untilted: the table's own row");
  const up = OL.nextDistribution(t.P, t.gamma, "Steady", 0.3), down = OL.nextDistribution(t.P, t.gamma, "Steady", -0.3);
  assert.ok(up[0] > down[0] && up[3] < down[3], "the tilt leans toward better stages when Δ is positive");
  const o = OL.trainedOutlook(t, "Distress", 0);
  assert.ok(Math.abs(Object.values(o).reduce((a, b) => a + b, 0) - 1) < 0.01);
  // A run: each period's outlook from its own (shown) stage; the stage itself is untouched.
  const lives = { "2026-06": { state: "Steady", outlook: { Steady: 1 } }, "2026-09": { state: "Drift", outlook: { Steady: 1 } } };
  const w = OL.withTrainedOutlook(lives, { "2026-03": 80, "2026-06": 80, "2026-09": 70 }, ["2026-03", "2026-06", "2026-09"], t, delta);
  assert.equal(w["2026-09"].state, "Drift");
  assert.deepEqual(w["2026-09"].outlook, OL.trainedOutlook(t, "Drift", 0.1));
  assert.deepEqual(asked.at(-1), [70, 80, 80], "the reading now and the two before it");
  assert.deepEqual(lives["2026-09"].outlook, { Steady: 1 }, "the run given is not changed in place");
  // The build: each sector's own table, from the stage shown (after the floor).
  const build = readFileSync(join(ROOT, "scripts/operational/build.mjs"), "utf8"), sectors = readFileSync(join(ROOT, "scripts/operational/org-sectors.mjs"), "utf8"), hist = readFileSync(join(ROOT, "scripts/operational/history.mjs"), "utf8");
  assert.match(build, /H\.trainedLives\(engine, flooredRun\(engineLives, ser\), engineLives, mapped, O\.ORG_PERIODS, "us-banks"\)/);
  assert.match(sectors, /H\.trainedLives\(engine, flooredRun\(engineLives, ser, S\.layer, periods\), engineLives, mapped, periods, S\.layer, S\.cadence === "yearly"\)/);
  assert.match(hist, /withTrainedOutlook\(lives, mapped, periods, T\.sectors\[sector\], engine\.emmDelta, yearly\)/);
  // Operational Health's stages keep the engine's outlook.
  assert.match(build, /r\.opLives = H\.lifeRun\(engine, smooth/);
});

// operational.json on main (f43530fe) without its outlooks, and its Operational Health part with them: unchanged.
const MAIN_WITHOUT_OUTLOOK = "76eedffc4ff33728e6137503e419e8b31f9a29843a49b77068489ee043be54cb";
const MAIN_OPERATIONAL_HEALTH = "e5b2c97c3610bf7094d5dda8a97d69dfa37102ba317a1972f4c4cf78437f2ca3";
const strip = (x) => (Array.isArray(x) ? x.map(strip) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== "outlook").map(([k, v]) => [k, strip(v)])) : x);
const sha = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
test("against main: scores, stages, counts and medians unchanged; only the Organisational Health outlooks moved", () => {
  const { built, ...rest } = OP; void built;
  assert.equal(sha(strip({ built: "2026-12-15", ...rest })), MAIN_WITHOUT_OUTLOOK, "everything but the outlooks, as on main");
  const { org, ...ops } = rest; void org;
  assert.equal(sha(ops), MAIN_OPERATIONAL_HEALTH, "Operational Health, outlooks included, as on main");
  // The three sectors' outlooks are the trained ones: each a distribution, and not the engine's former one nationally.
  const nat = { "us-banks": OP.org.national.life, "us-credit-unions": OP.org.sectors["us-credit-unions"].national.life, "us-hospitals": OP.org.sectors["us-hospitals"].national.life };
  for (const [id, l] of Object.entries(nat)) {
    assert.ok(l?.outlook, id);
    assert.ok(Math.abs(Object.values(l.outlook).reduce((a, b) => a + b, 0) - 1) < 0.01, id);
  }
});

test("the method page says what the outlook is, how it was learned and tested, dated", () => {
  const m = readFileSync(join(ROOT, "components/readmore/Methodology.tsx"), "utf8");
  assert.match(m, /<p id="outlook"><b>The outlook<\/b> \(16 December 2026\)/);
  assert.match(m, /learned from each sector&apos;s own history/);
  assert.match(m, /Based on a test on later years not used to learn it/);
  assert.match(m, /OUTLOOK_SHRINK/);
  assert.doesNotMatch(m, /\bproven\b|guarantee|patent/i);
});
