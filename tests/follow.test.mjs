// Follow by email (lib/follow.ts) and "since your last visit" (lib/sinceLastVisit.ts): no accounts, no
// sign-in; the device keeps only what it shows. Fictional figures only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const F = await import("../lib/follow.ts");
const V = await import("../lib/sinceLastVisit.ts");
const { LAYERS } = await import("../lib/atlas/catalog.ts");
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const store = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

test("the card's key: layer and region in lower case, 'all' for the whole layer (the key Pulsus Platform reads)", () => {
  assert.equal(F.targetKey("us-banks", "TX"), "us-banks:tx");
  assert.equal(F.targetKey("eu-banks", "276"), "eu-banks:276");
  assert.equal(F.targetKey("co-banks", null), "co-banks:all");
  assert.equal(F.targetKey("eu-banks", "EU-SO"), "eu-banks:eu-so");
  for (const d of LAYERS) assert.ok(F.isTargetKey(F.targetKey(d.id, null)), d.id);
  assert.equal(F.isTargetKey("us-banks:tx;x"), false);
});

test("asking to follow: the address and key only; marketing only when ticked; plain CORS, no credentials", async () => {
  const calls = [];
  const fake = (status) => async (url, init) => { calls.push({ url, init }); return new Response("{}", { status }); };
  assert.deepEqual(await F.requestFollow("ann@example.com", "us-banks:tx", false, fake(202)), { ok: true });
  assert.equal(calls[0].url, F.FOLLOW_URL);
  assert.match(F.FOLLOW_URL, /\/api\/explore\/follow$/);
  assert.deepEqual(JSON.parse(calls[0].init.body), { email: "ann@example.com", target: "us-banks:tx" }, "no marketing field unless ticked");
  assert.equal(calls[0].init.credentials, "omit");
  await F.requestFollow("ann@example.com", "us-banks:tx", true, fake(202));
  assert.equal(JSON.parse(calls[1].init.body).marketing, true);
  assert.deepEqual(await F.requestFollow("not an email", "us-banks:tx", false, fake(202)), { ok: false, error: "email" });
  assert.equal(calls.length, 2, "a bad address isn't sent");
  assert.deepEqual(await F.requestFollow("a@example.com", "us-banks:tx", false, fake(429)), { ok: false, error: "busy" });
  assert.deepEqual(await F.requestFollow("a@example.com", "us-banks:tx", false, fake(503)), { ok: false, error: "unavailable" });
  assert.deepEqual(await F.requestFollow("a@example.com", "us-banks:tx", false, async () => { throw new Error("offline"); }), { ok: false, error: "network" });
  assert.deepEqual(await F.requestManageLink("a@example.com", fake(202)), { ok: true });
  assert.match(calls.at(-1).url, /\/api\/explore\/follow\/manage-link$/);
});

test("following on this device: newest first, no duplicates, at most 25, forgettable, never throws", () => {
  const s = store();
  F.saveLocalFollow({ target: "us-banks:tx", label: "Texas: banks" }, s);
  F.saveLocalFollow({ target: "co-banks:all", label: "Colombia: banks" }, s);
  F.saveLocalFollow({ target: "us-banks:tx", label: "Texas: banks" }, s);
  assert.deepEqual(F.readLocalFollows(s).map((x) => x.target), ["us-banks:tx", "co-banks:all"]);
  for (let i = 0; i < 40; i++) F.saveLocalFollow({ target: `us-banks:s${i}`, label: `S${i}` }, s);
  assert.equal(F.readLocalFollows(s).length, 25);
  assert.deepEqual(F.removeLocalFollow("us-banks:s39", s).map((x) => x.target).includes("us-banks:s39"), false);
  s.setItem(F.FOLLOWS_KEY, "{not json");
  assert.deepEqual(F.readLocalFollows(s), []);
  assert.deepEqual(F.readLocalFollows(null), []);
  const throwing = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.doesNotThrow(() => F.saveLocalFollow({ target: "us-banks:tx", label: "x" }, throwing));
});

test("since your last visit: nothing on a first visit; a banner after a new quarter; a badge for a stage change or 3 points; mark as seen", () => {
  const s = store();
  // First visit, Q3: the period is recorded, no banner.
  let r = V.startVisit(V.readSeen(s), "2026-09");
  assert.equal(r.newPeriod, null);
  let seen = r.seen;
  const tx = { score: 65, stage: "Steady", period: "2026-09" }, oh = { score: 60, stage: "Steady", period: "2026-09" }, ny = { score: 70, stage: "Growth", period: "2026-09" };
  seen = V.noteCard(seen, "us-banks:tx", tx);
  seen = V.noteCard(seen, "us-banks:oh", oh);
  seen = V.noteCard(seen, "us-banks:ny", ny);
  V.writeSeen(s, seen);
  // Same quarter again: no banner, no badges.
  r = V.startVisit(V.readSeen(s), "2026-09");
  assert.equal(r.newPeriod, null);
  assert.equal(V.changeOf(r.seen.cards["us-banks:tx"], tx), null);
  // Back after Q4 appears.
  r = V.startVisit(V.readSeen(s), "2026-12");
  assert.equal(r.newPeriod, "2026-12");
  assert.equal(V.periodWords(r.newPeriod), "Q4 2026", "Updated with Q4 2026 since your last visit");
  const tx2 = { score: 58, stage: "Drift", period: "2026-12" }, oh2 = { score: 62, stage: "Steady", period: "2026-12" }, ny2 = { score: 67, stage: "Growth", period: "2026-12" };
  assert.deepEqual(V.changeOf(r.seen.cards["us-banks:tx"], tx2), { from: tx, to: tx2, stageChanged: true, scoreMoved: true });
  assert.equal(V.changeOf(r.seen.cards["us-banks:oh"], oh2), null, "2 points, same stage: no badge");
  assert.deepEqual(V.changeOf(r.seen.cards["us-banks:ny"], ny2), { from: ny, to: ny2, stageChanged: false, scoreMoved: true }, "exactly 3 points: a badge");
  // Viewing the card again keeps the old figures until "mark as seen", so the badge stays.
  assert.equal(V.noteCard(r.seen, "us-banks:tx", tx2), r.seen);
  // Mark as seen: today's period and figures; no banner, no badge.
  const now = { "us-banks:tx": tx2, "us-banks:oh": oh2, "us-banks:ny": ny2 };
  const marked = V.markSeen(r.seen, "2026-12", (k) => now[k] ?? null);
  V.writeSeen(s, marked);
  const again = V.startVisit(V.readSeen(s), "2026-12");
  assert.equal(again.newPeriod, null);
  assert.equal(V.changeOf(again.seen.cards["us-banks:tx"], tx2), null);
  // A card seen for the first time after the new quarter has nothing to compare.
  assert.equal(V.changeOf(undefined, tx2), null);
  // Stages from the counts a card shows.
  assert.equal(V.stageOf({ Steady: 30, Drift: 10 }), "Steady");
  assert.equal(V.stageOf(undefined), null);
  // Bad storage reads as nothing.
  s.setItem(V.SEEN_KEY, "[1,2");
  assert.deepEqual(V.readSeen(s), { period: null, cards: {} });
});

test("wired in: Follow on place and sector cards, the banner, Settings, the privacy page", () => {
  const app = src("components/MapApp.tsx");
  assert.match(app, /<CardFollow target=\{tk\}/);
  assert.match(app, /<SinceProvider latest=\{latestPeriod\} current=\{figOf\}>/);
  assert.match(app, /<SinceBanner \/>/);
  assert.match(app, /<FollowingSettings \/>/);
  const ui = src("components/follow/Follow.tsx");
  assert.match(ui, /Also send me occasional news about Pulsus Platform/);
  assert.match(ui, /useState\(false\);\s*\n\s*const \[state/, "the news box starts unticked");
  assert.doesNotMatch(ui, /defaultChecked|checked=\{true\}/);
  assert.match(ui, /Check your inbox to confirm\./);
  assert.match(ui, /Mark as seen/);
  assert.match(ui, /href="\/privacy"/);
  assert.doesNotMatch(ui, /sms|push notification|Notification\.requestPermission/i, "no SMS and no push");
  const privacy = src("app/privacy/page.tsx");
  assert.match(privacy, /There are still no accounts or sign-in\./);
  assert.match(privacy, /stores your email address and what you follow/);
  assert.match(privacy, /only if you tick that box/);
  assert.match(privacy, /one-click unsubscribe/);
  assert.match(privacy, /since your last visit/);
  assert.match(privacy, /Explore counts page visits and button uses as anonymous daily totals/);
});
