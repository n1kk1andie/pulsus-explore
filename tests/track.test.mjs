// Anonymous usage counts (lib/track.ts): each event at most once per device
// per day, only from the live site, fire-and-forget, never in the way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const T = await import("../lib/track.ts");
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

const store = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const env = (over = {}) => { const sent = []; return { sent, e: { storage: store(), origin: T.TRACK_ORIGIN, today: "2026-12-15", send: (u, b) => sent.push([u, b]), ...over } }; };

test("the list matches Ops's whitelist: no followClicked", () => {
  assert.deepEqual([...T.TRACK_EVENTS], ["visit", "scoreToolUsed", "shareClicked", "embedCopied", "signupClicked", "platformClicked", "searchUsed", "whyOpened"]);
  assert.match(T.COUNT_URL, /\/api\/explore\/count$/);
});

test("once per device per day, per event; again the next day", () => {
  const { sent, e } = env();
  assert.equal(T.trackWith("visit", e), true);
  assert.equal(T.trackWith("visit", e), false);
  assert.equal(T.trackWith("searchUsed", e), true);
  assert.equal(sent.length, 2);
  assert.deepEqual(JSON.parse(sent[0][1]), { event: "visit" }, "the event's name and nothing else");
  assert.equal(T.trackWith("visit", { ...e, today: "2026-12-16" }), true);
  assert.equal(sent.length, 3);
  assert.deepEqual([...e.storage.m.keys()].sort(), ["pz-c:searchUsed", "pz-c:visit"], "only a day per event is kept");
});

test("never from a preview or local build, never without storage, never an unknown event, never throws", () => {
  for (const origin of ["http://localhost:3000", "https://pulsus-explore-git-x.vercel.app", "https://explore.pulsus.tech.evil.com"]) {
    const { sent, e } = env({ origin });
    assert.equal(T.trackWith("visit", e), false, origin);
    assert.equal(sent.length, 0);
  }
  const { sent, e } = env({ storage: null });
  assert.equal(T.trackWith("visit", e), false);
  assert.equal(T.trackWith("followClicked", env().e), false);
  const throwing = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.equal(T.trackWith("visit", { ...env().e, storage: throwing }), false);
  assert.doesNotThrow(() => T.trackWith("visit", { ...env().e, send: () => { throw new Error("offline"); } }));
  assert.equal(sent.length, 0);
});

test("clicks: tagged controls, the trial link and Platform links", () => {
  const el = (attrs) => ({ closest: (sel) => { const name = sel === "[data-count]" ? "data-count" : sel === "a[href]" ? "href" : null; return name && attrs[name] !== undefined ? { getAttribute: (n) => attrs[n] ?? null } : null; } });
  assert.equal(T.eventForClick(el({ "data-count": "scoreToolUsed" })), "scoreToolUsed");
  assert.equal(T.eventForClick(el({ "data-count": "nonsense" })), null);
  assert.equal(T.eventForClick(el({ href: "https://executive.pulsus.tech/signup?product=platform" })), "signupClicked");
  assert.equal(T.eventForClick(el({ href: "https://executive.pulsus.tech/login" })), "platformClicked");
  assert.equal(T.eventForClick(el({ href: "https://about.pulsus.tech/demo/?from=explore" })), "platformClicked");
  assert.equal(T.eventForClick(el({ href: "https://about.pulsus.tech/#about" })), "platformClicked");
  assert.equal(T.eventForClick(el({ href: "/privacy" })), null);
  assert.equal(T.eventForClick(el({ href: "https://executive.pulsus.tech/legal/terms" })), null);
  assert.equal(T.eventForClick(null), null);
});

test("wired in: a visit on every page, the score tool, search; the privacy page says so", () => {
  assert.match(src("app/layout.tsx"), /<CountUsage \/>/);
  const app = src("components/MapApp.tsx");
  // The score tool counts on its first worked-out reading (/score), not on the button that opens the panel.
  assert.doesNotMatch(app, /data-count="scoreToolUsed"/);
  assert.match(src("components/ScoreTool.tsx"), /trackOnce\("scoreToolUsed"\)/);
  assert.match(app, /trackOnce\("searchUsed"\)/);
  assert.match(src("app/privacy/page.tsx"), /Explore counts page visits and button uses as anonymous daily totals; nothing identifies you, and no cookies are used\./);
  assert.match(src("components/CountUsage.tsx"), /trackOnce\("visit"\)/);
});
