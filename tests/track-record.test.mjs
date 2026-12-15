// The History page (/history) and the method page read the track record from one place (ORG_FLOOR_TEST, through
// lib/atlas/trackRecord.ts), so they always match; the History page's words stay plain; its tabs are proper ARIA tabs
// kept in the hash; and the button and links reach it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const O = await import("../lib/atlas/orgHealth.ts");
const T = await import("../lib/atlas/trackRecord.ts");
const H = await import("../lib/historyTabs.ts");
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const page = src("app/history/page.tsx"), method = src("components/readmore/Methodology.tsx");

test("the figures: one constants object, before → with the floor", () => {
  const t = O.ORG_FLOOR_TEST;
  assert.deepEqual(t["us-banks"].flagged, [0.63, 0.79]);
  assert.deepEqual(t["us-banks"].survivors, [0.062, 0.083]);
  assert.deepEqual(t["us-banks"].warning, [3, 8]);
  assert.equal(O.ORG_TEST.falseAlarm, 0.12);
  assert.deepEqual(t["us-credit-unions"].flagged, [0.65, 0.77]);
  assert.deepEqual(t["us-credit-unions"].survivors, [0.16, 0.191]);
  assert.deepEqual(t["us-credit-unions"].warning, [2, 2]);
  assert.deepEqual(t["us-credit-unions"].warningFlagged, [3, 4]);
  assert.deepEqual(t["us-credit-unions"].yearAhead, [0.275, 0.377]);
  assert.equal(t["us-credit-unions"].noWarning, 16);
  assert.equal(t["us-credit-unions"].failures, 69);
  assert.deepEqual(t["us-credit-unions"].inSample, { failures: 121, from: 2009, to: 2014 });
  assert.deepEqual(t["us-hospitals"].flagged, [0.565, 0.618]);
  assert.deepEqual(t["us-hospitals"].survivors, [0.265, 0.278]);
  assert.equal(t["us-hospitals"].failures, 135);
  assert.deepEqual(t["us-hospitals"].warning, [1, 1]);
  assert.deepEqual(t["us-hospitals"].warningFlagged, [1, 1]);
  assert.deepEqual(t["us-hospitals"].flaggedN, [74, 81]);
  assert.deepEqual(t["us-hospitals"].twoYearsAhead, [0.207, 0.274]);
  // As both pages show them.
  const cell = (id) => T.trackRows(id).map((r) => `${r.before} → ${r.after}`);
  assert.deepEqual(cell("us-banks"), ["63% → 79%", "6.2% → 8.3%", "3 quarters → 8 quarters"]);
  assert.deepEqual(cell("us-credit-unions"), ["65% → 77%", "16% → 19.1%", "2 quarters → 2 quarters", "3 quarters → 4 quarters", "27.5% → 37.7%"]);
  assert.deepEqual(cell("us-hospitals"), ["57% → 62%", "26.5% → 27.8%", "1 year → 1 year", "1 year (74) → 1 year (81)", "20.7% → 27.4%"]);
  // US banks' false alarms on the score's own flag: 12%, shown from ORG_TEST.
  assert.equal(T.pct(O.ORG_TEST.falseAlarm), "12%");
  assert.match(page, /about \{pct\(score\.falseAlarm\)\} of similar surviving/);
  assert.match(T.noWarningOf("us-credit-unions"), /16 of the 69 credit union failures gave no warning/);
  assert.match(T.noWarningOf("us-credit-unions"), /fraud/);
});

test("the method page and the History page use the same constants, never their own copies", () => {
  for (const [name, f] of [["History", page], ["method", method]]) {
    assert.match(f, /from "\.\.\/\.\.\/lib\/atlas\/trackRecord"/, `${name} page reads lib/atlas/trackRecord.ts`);
    assert.doesNotMatch(f.replace(/^\s*\/\/.*$/gm, ""), /ORG_FLOOR_TEST/, `${name} page goes through trackRecord.ts, not the raw constants`);
    // None of the figures written out by hand.
    for (const lit of ["63%", "79%", "6.2%", "8.3%", "65%", "77%", "19.1%", "27.5%", "37.7%", "57%", "62%", "26.5%", "27.8%", "16 of"]) assert.ok(!f.includes(lit), `${name} page hard-codes ${lit}`);
  }
  assert.match(page, /trackRows\(id\)/);
  assert.match(page, /noWarningOf\(id\)/);
  assert.match(method, /ORG_TRACK_SECTORS\.map\(floorSentence\)/);
  assert.match(method, /ORG_TRACK_SECTORS\.map\(noWarningOf\)/);
  // floorSentence is built from trackRows, the History page's table.
  for (const id of O.ORG_TRACK_SECTORS) for (const r of T.trackRows(id).slice(0, 2)) assert.ok(T.floorSentence(id).includes(`${r.before} → ${r.after}`), `${id}: ${r.label}`);
  // The design, in the same words on both.
  assert.match(page, /TRACK_DESIGN/);
  assert.match(method, /TRACK_DESIGN/);
  assert.equal(T.TRACK_DESIGN, "Settings fixed on earlier failures, scored on later ones they hadn't seen.");
});

test("every back-test is described: what, the period and the design", () => {
  assert.equal(T.testOf("us-banks").line, "US banks, FDIC failures: settings fixed on 519 failures 2008–2014, then scored on 45 failures from 2015 to 2026 they hadn't seen.");
  assert.equal(T.testOf("us-credit-unions").line, "US credit unions, NCUA failures: settings fixed on 121 failures 2009–2014, then scored on 69 failures from 2015 to 2026 they hadn't seen.");
  assert.equal(T.testOf("us-hospitals").line, "US hospitals, CMS closures: settings fixed on 197 closures 2014–2019, then scored on 135 closures from 2020 to 2026 they hadn't seen.");
  assert.match(page, /<time dateTime=\{SCORE_TEST_DATE\[id\]\}>/);
  assert.match(page, /<time dateTime=\{FLOOR_TEST_DATE\}>/);
});

test("the words: \"based on\"; never proven, guarantee or certified; no response times; no patent claims", () => {
  const words = [page, src("lib/atlas/trackRecord.ts"), src("lib/atlas/stageLog.ts"), src("components/history/HistoryTabs.tsx")].join("\n");
  assert.doesNotMatch(words, /\b(proven|prove[sd]?|guarantee[sd]?|guaranteeing|certif(y|ied|ication))\b/i);
  assert.doesNotMatch(words, /patent/i);
  assert.doesNotMatch(words, /response time|within \d+ (hours?|minutes?|days?)|\b\d+\s?(ms|seconds?)\b/i);
  assert.match(page, /based on past failures/i);
  // The method page's floor paragraph keeps "Based on" and "analysis only".
  assert.match(method, /Based on that analysis/);
  assert.match(method, /\(analysis only, 15 Dec 2026\)/);
});

test("tabs: proper ARIA tabs, arrow keys, the open tab kept in the hash", () => {
  assert.deepEqual(H.HISTORY_TABS.map((t) => t.label), ["Banks", "Credit unions", "Hospitals", "Log", "How we test"]);
  const ids = H.HISTORY_TABS.map((t) => t.id);
  assert.equal(H.tabFromHash("#log", ids), "log");
  assert.equal(H.tabFromHash("#credit-unions", ids), "credit-unions");
  assert.equal(H.tabFromHash("", ids), "banks");
  assert.equal(H.tabFromHash("#nonsense", ids), "banks");
  assert.equal(H.tabFromHash("#%E0%A4%A", ids), "banks", "a malformed hash opens the first tab");
  assert.equal(H.tabAfterKey("ArrowRight", "banks", ids), "credit-unions");
  assert.equal(H.tabAfterKey("ArrowRight", "how", ids), "banks", "wraps round");
  assert.equal(H.tabAfterKey("ArrowLeft", "banks", ids), "how");
  assert.equal(H.tabAfterKey("Home", "log", ids), "banks");
  assert.equal(H.tabAfterKey("End", "banks", ids), "how");
  assert.equal(H.tabAfterKey("a", "banks", ids), null);
  const c = src("components/history/HistoryTabs.tsx");
  assert.match(c, /^"use client";/);
  assert.match(c, /role="tablist"/);
  assert.match(c, /role="tab" id=\{`tab-\$\{t\.id\}`\} aria-controls=\{`panel-\$\{t\.id\}`\}/);
  assert.match(c, /aria-selected=\{open === t\.id\} tabIndex=\{open === t\.id \? 0 : -1\}/);
  assert.match(c, /role="tabpanel" id=\{`panel-\$\{t\.id\}`\} aria-labelledby=\{`tab-\$\{t\.id\}`\}/);
  assert.match(c, /onKeyDown=\{onKey\}/);
  assert.match(c, /addEventListener\("hashchange"/);
  assert.match(c, /history\.pushState\(null, "", `#\$\{id\}`\)/);
  assert.match(page, /HISTORY_TABS\.map/);
  // Tap targets of 44px or more; no sideways page scroll (the tabs wrap; tables scroll in their own box).
  const css = src("app/explore.css");
  assert.match(css, /\.pz-hist-tabs \{[^}]*flex-wrap: wrap/);
  assert.match(css, /\.pz-hist-tabs button \{[^}]*min-height: 44px/);
  assert.match(css, /\.pz \.pz-history-btn \{[^}]*min-height: 44px/);
  assert.match(css, /\.pz-hist-states summary \{[^}]*min-height: 44px/);
});

test("the History button and links: front page, Settings, the About menu and the method page", () => {
  assert.match(src("components/AboutNav.tsx"), /HISTORY_PAGE = \{ href: "\/history", label: "History" \}/);
  assert.match(src("components/AboutNav.tsx"), /\[\.\.\.ABOUT_PAGES, HISTORY_PAGE\]\.map/);
  const app = src("components/MapApp.tsx");
  assert.match(app, /<a href="\/methodology">Methodology<\/a> · <a href="\/sources">Data sources<\/a> · <a href="\/history">History<\/a>/);
  assert.match(app, /<a className="xa-btn ghost" href="\/history">History: the track record ›<\/a>/);
  assert.match(method, /<a className="pz-btn pz-btn-sm pz-history-btn" href="\/history">/);
  assert.match(page, /<AboutNav here="\/history" \/>/);
  assert.match(page, /export const dynamic = "force-static"/);
});

test("no AI author is named; earlier sets are counted; the count note is shown", async () => {
  const { readFileSync } = await import("node:fs");
  for (const f of ["app/history/page.tsx", "lib/atlas/orgHealth.ts", "lib/atlas/trackRecord.ts", "components/readmore/Methodology.tsx"])
    assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), /Pulsus QA|by QA\b/, f);
  const O = await import("../lib/atlas/orgHealth.ts");
  assert.equal(O.ORG_FLOOR_TEST["us-banks"].inSample.failures, 519);
  assert.equal(O.ORG_FLOOR_TEST["us-credit-unions"].inSample.failures, 121);
  assert.equal(O.ORG_FLOOR_TEST["us-hospitals"].inSample.failures, 197);
  assert.match(readFileSync(new URL("../app/history/page.tsx", import.meta.url), "utf8"), /TRACK_COUNT_NOTE/);
});
