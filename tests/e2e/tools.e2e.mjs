// The new tools in a real browser (Chromium), against a running build:
//   npm run build && npx next start -p 3881 &
//   TOOLS_BASE=http://localhost:3881 npm run test:tools        (SHOTS=<dir> also saves phone screenshots)
// On a phone (390px) and a desktop (1280px): no console errors and nothing scrolls sideways on the front page, the score
// tool, a shared card and an embed. The score tool makes no network request with what is typed. Only /embed/* can be
// framed by another site, and embeds are noindex. Third-party hosts (fonts, the visit counter) are answered empty here,
// so a missing network does not show up as an error. Not part of `npm test` (it needs a server).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require(process.env.PLAYWRIGHT_PATH || "/opt/node22/lib/node_modules/playwright"); }
const { chromium } = pw;
const BASE = (process.env.TOOLS_BASE || "http://localhost:3881").replace(/\/$/, "");
const SHOTS = process.env.SHOTS || "";
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1280, height: 900 } };
async function ctxOf(opts, theme = "dark") {
  const ctx = await browser.newContext({ ...opts, colorScheme: theme === "dark" ? "dark" : "light" });
  await ctx.addInitScript((t) => { try { localStorage.setItem("pz-theme", t); } catch {} }, theme);
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (r) => {
    const u = r.request().url();
    return r.fulfill({ status: 200, contentType: /\.js(\?|$)/.test(u) ? "application/javascript" : /fonts\.googleapis/.test(u) ? "text/css" : "text/plain", body: "" });
  });
  return ctx;
}
async function visit(ctx, path) {
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE + path, { waitUntil: "load", timeout: 60000 });
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(700);
  return { page, errors };
}
const sideways = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth <= w + 1) return false;
  return [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > w + 1 && getComputedStyle(e).position !== "fixed").slice(-3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(" ")[0]}`).join(", ") || true;
});

for (const [dev, opts] of [["phone 390", PHONE], ["desktop 1280", DESK]]) {
  for (const path of ["/", "/score", "/p/us-tx-banks", "/embed/us-tx-banks", "/embed/us-tx-banks?theme=dark"]) {
    test(`${path} — ${dev}: no console errors, nothing scrolls sideways`, async () => {
      const ctx = await ctxOf(opts);
      const { page, errors } = await visit(ctx, path);
      if (path.startsWith("/p/")) { await page.waitForURL((u) => !u.pathname.startsWith("/p/"), { timeout: 15000 }); await page.waitForTimeout(900); assert.ok(await page.locator(".xa-card h2", { hasText: "Texas" }).count(), "the shared link opens the app on that card"); }
      const sw = await sideways(page);
      await ctx.close();
      assert.deepEqual(errors, [], "no console errors");
      assert.equal(sw, false, `nothing scrolls sideways (${sw})`);
    });
  }
}

test("the score tool makes no network request with what is typed", async () => {
  const ctx = await ctxOf(PHONE, "light");
  const { page, errors } = await visit(ctx, "/score");
  const after = [];
  page.on("request", (r) => after.push(r.url() + " " + (r.postData() || "")));
  await page.getByRole("button", { name: "Clear all figures" }).click();
  const typed = { "#sc0-assets": "987654", "#sc0-assetsYearAgo": "912345", "#sc0-efficiency": "61.234", "#sc0-nclPct": "0.4321", "#sc0-tier1": "10.987", "#sc0-complaints": "4321" };
  for (const [sel, v] of Object.entries(typed)) await page.fill(sel, v);
  await page.selectOption("#sc-state", "TX");
  await page.locator("details.pzc-more summary").click();
  await page.waitForTimeout(1500);
  const score = await page.locator(".pzc-result .pzc-big b").textContent();
  assert.match(score, /^\d+$/, "a reading is shown");
  assert.ok(await page.getByText("Nothing you enter leaves your device or is saved.").count());
  assert.ok(await page.getByText(/Banks in Texas/).count());
  if (SHOTS) await page.locator("#sc-out-h").scrollIntoViewIfNeeded().then(() => page.screenshot({ path: `${SHOTS}/10x-score.png` }));
  await ctx.close();
  assert.deepEqual(after, [], "no request at all after the page loaded");
  assert.deepEqual(errors, []);
  for (const v of Object.values(typed)) assert.ok(!after.some((u) => u.includes(v)));
});

test("frame-ancestors: /embed/* for any site; the rest of Explore only for itself and Pulsus; embeds noindex", async () => {
  const head = async (p) => { const r = await fetch(BASE + p); return { csp: r.headers.get("content-security-policy") || "", robots: r.headers.get("x-robots-tag") }; };
  const home = await head("/"), share = await head("/p/us-tx-banks"), score = await head("/score"), emb = await head("/embed/us-tx-banks");
  for (const h of [home, share, score]) { assert.match(h.csp, /frame-ancestors 'self' https:\/\/\*\.pulsus\.tech;/); assert.equal(h.robots, null); }
  assert.match(emb.csp, /frame-ancestors \*;/);
  assert.equal((emb.csp.match(/frame-ancestors/g) || []).length, 1, "one policy, not two");
  assert.equal(emb.robots, "noindex");
  // And in a browser: another site's page frames the embed, but not the app.
  // A browser without the local-network check, which would block any page framing a local server, whatever its policy.
  const lb = await chromium.launch({ args: ["--disable-features=LocalNetworkAccessChecks"] });
  const ctx = await lb.newContext();
  // Another origin on the same machine (so the browser's private-network rules don't get in the way): localhost and
  // 127.0.0.1 are different sites to it.
  const other = BASE.includes("localhost") ? BASE.replace("localhost", "127.0.0.1") : BASE.replace("127.0.0.1", "localhost");
  await ctx.route(`${other}/__another-site`, (r) => r.fulfill({ status: 200, contentType: "text/html", body: `<iframe id="a" src="${BASE}/embed/us-tx-banks"></iframe><iframe id="b" src="${BASE}/"></iframe>` }));
  const page = await ctx.newPage();
  await page.goto(`${other}/__another-site`);
  await page.waitForTimeout(2500);
  const embedOk = await page.frameLocator("#a").locator(".em-score").count();
  const appOk = await page.frameLocator("#b").locator(".xa").count().catch(() => 0);
  await ctx.close(); await lb.close();
  assert.equal(embedOk, 1, "the embed shows inside another site");
  assert.equal(appOk, 0, "the app does not");
});

test("screenshots: why it moved, search, share, embed (phone, 2×)", { skip: !SHOTS }, async () => {
  const ctx = await ctxOf(PHONE);
  let { page } = await visit(ctx, "/?card=us-tx-banks");
  await page.waitForTimeout(800);
  await page.locator(".xa-why-moved summary").click();
  await page.locator(".xa-why-moved").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/10x-why.png` });
  await page.locator(".xa-share").getByRole("button", { name: "More ways to share" }).click();
  await page.locator(".xa-share-box").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/10x-share.png` });
  await page.close();
  ({ page } = await visit(ctx, "/"));
  await page.locator(".xa-ov-search input").click();
  await page.keyboard.type("banks in tex");
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/10x-search.png` });
  await page.keyboard.press("Enter");
  await page.waitForTimeout(900);
  assert.ok(await page.locator(".xa-card h2", { hasText: "Texas" }).count(), "Enter opens the card");
  await page.close();
  await ctx.close();
  // The embed as a site shows it: the snippet's iframe (320×220), light and dark, on another origin's page.
  const lb = await chromium.launch({ args: ["--disable-features=LocalNetworkAccessChecks"] });
  const c2 = await lb.newContext(PHONE);
  const other = BASE.includes("localhost") ? BASE.replace("localhost", "127.0.0.1") : BASE.replace("127.0.0.1", "localhost");
  const frame = (t) => `<iframe src="${BASE}/embed/us-tx-banks${t === "dark" ? "?theme=dark" : ""}" title="Texas: banks: Organisational Health, Pulsus Explore" width="320" height="220" style="border:0;max-width:100%" loading="lazy"></iframe>`;
  await c2.route(`${other}/__site`, (r) => r.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><meta name="viewport" content="width=device-width"><body style="font:16px system-ui;margin:16px;background:#f4f4f6"><h1 style="font-size:20px">A site's page</h1><p>Light:</p>${frame("light")}<p>Dark (?theme=dark):</p>${frame("dark")}</body>` }));
  const p2 = await c2.newPage();
  await p2.goto(`${other}/__site`); await p2.waitForTimeout(2000);
  await p2.screenshot({ path: `${SHOTS}/10x-embed.png` });
  await lb.close();
});
