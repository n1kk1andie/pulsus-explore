// Accessibility: axe-core (WCAG 2.0, 2.1 and 2.2, levels A and AA) on the main
// screens, on a desktop and an iPhone 13, by day and by night. A serious or
// critical violation fails the run (moderate and minor ones are reported in
// A11Y_REPORT). Also a keyboard walk: the first Tab reaches a "Skip to
// content" link, every stop shows where the focus is, and focus never sticks.
//
//   npm run build && npx next start -p 3879 &
//   A11Y_BASE=http://localhost:3879 npm run test:a11y
//   A11Y_REPORT=path.json writes every result.
// Needs Playwright's Chromium. Not part of `npm test` (it needs a server).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require(process.env.PLAYWRIGHT_PATH || "/opt/node22/lib/node_modules/playwright"); }
const { chromium, devices } = pw;
let AXE;
try { AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"); } catch { AXE = readFileSync(process.env.AXE_PATH, "utf8"); }
const BASE = (process.env.A11Y_BASE || "http://localhost:3879").replace(/\/$/, "");
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const BLOCKING = ["serious", "critical"];
const results = [];
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => {
  await browser?.close();
  if (process.env.A11Y_REPORT) writeFileSync(process.env.A11Y_REPORT, JSON.stringify(results, null, 1));
});

async function audit(page) {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async (tags) => {
    const out = await window.axe.run(document, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations"] });
    return out.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, count: v.nodes.length, nodes: v.nodes.slice(0, 4).map((n) => n.target.join(" ")), detail: v.nodes.slice(0, 8).map((n) => `${n.target.join(" ")} :: ${n.html.slice(0, 140)} :: ${(n.failureSummary || "").replace(/\\s+/g, " ").slice(0, 160)}`) }));
  }, TAGS);
}

const SCREENS = [
  { name: "Explore", path: "/", keyboard: { tabs: 40 } },
  { name: "Explore: a sector chosen", path: "/", go: async (p) => { const s = p.locator("main select").first(); if (await s.count()) { const v = await s.locator("option").nth(1).getAttribute("value"); if (v) await s.selectOption(v); } } },
  { name: "Methodology", path: "/methodology" },
  { name: "Technology", path: "/technology" },
  { name: "Privacy", path: "/privacy" },
  { name: "Score your organisation", path: "/score" },
  { name: "A card, with why it moved and share open", path: "/?card=us-tx-banks", go: async (p) => { await p.waitForTimeout(700); await p.locator(".xa-why-moved summary").click(); await p.locator(".xa-share").getByRole("button", { name: "More ways to share" }).click(); } },
  { name: "Search with suggestions", path: "/", go: async (p) => { await p.locator(".xa-ov-search input").click(); await p.keyboard.type("banks in tex"); } },
  { name: "Embed", path: "/embed/us-tx-banks" },
  { name: "A shared card", path: "/p/us-tx-banks", go: async (p) => { await p.waitForURL((u) => !u.pathname.startsWith("/p/")); await p.waitForTimeout(700); } },
  { name: "Settings", path: "/#settings" },
];
async function open(ctx, s, theme) {
  await ctx.addInitScript((t) => { try { localStorage.setItem("pz-theme", t); } catch {} }, theme);
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + s.path, { waitUntil: "load", timeout: 60000 });
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800);
  return page;
}

for (const device of ["desktop", "iPhone 13"]) {
  for (const theme of ["light", "dark"]) {
    for (const s of SCREENS) {
      if (s.only && !s.only.includes(device)) continue;
      test(`${s.name} — ${device} — ${theme}: no serious or critical WCAG A/AA violations`, async () => {
        const ctx = await browser.newContext({ ...(device === "desktop" ? { viewport: { width: 1280, height: 900 } } : devices["iPhone 13"]), colorScheme: theme, bypassCSP: true });
        const page = await open(ctx, s, theme);
        if (s.go) { await s.go(page); await page.waitForTimeout(600); }
        await page.waitForTimeout(400);
        const v = await audit(page);
        results.push({ screen: s.name, device, theme, violations: v });
        // What sticks out past the right edge on a phone (names the culprits in the message).
        const hscroll = device !== "desktop" && await page.evaluate(() => {
          const w = document.documentElement.clientWidth;
          if (document.documentElement.scrollWidth <= w + 1) return false;
          return [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > w + 1 && getComputedStyle(e).position !== "fixed").slice(-3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(" ")[0]}`).join(", ") || true;
        });
        await ctx.close();
        const bad = v.filter((x) => BLOCKING.includes(x.impact));
        assert.deepEqual(bad, [], bad.map((x) => `${x.impact} ${x.id} (${x.count}): ${x.nodes.join(" | ")}`).join("\n"));
        assert.equal(hscroll, false, `nothing scrolls sideways on a phone (${hscroll})`);
      });
    }
  }
}

// Keyboard only: the first Tab is the skip link and it moves past the menus;
// every stop on the way shows a focus ring; Tab never sticks on one control.
for (const s of SCREENS.filter((x) => x.keyboard)) {
  test(`${s.name} — keyboard: skip link first, focus always visible, no trap`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await open(ctx, s, "light");
    if (s.go) { await s.go(page); await page.waitForTimeout(600); }
    // Start from the top of the page, as a keyboard user arriving on it does.
    await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); document.body.setAttribute("tabindex", "-1"); document.body.focus(); document.body.removeAttribute("tabindex"); });
    await page.keyboard.press("Tab");
    const first = await page.evaluate(() => ({ text: (document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent || "").trim(), href: document.activeElement?.getAttribute("href") }));
    assert.match(first.text || "", /skip to (main )?content|saltar al contenido/i, `the first Tab reaches the skip link (got "${first.text}")`);
    const stops = [];
    for (let i = 0; i < (s.keyboard.tabs || 40); i++) {
      await page.keyboard.press("Tab");
      stops.push(await page.evaluate(() => {
        const e = document.activeElement;
        if (!e || e === document.body) return { key: "body", visible: true };
        const cs = getComputedStyle(e);
        const ring = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== "none");
        const r = e.getBoundingClientRect();
        return { key: `${e.tagName} ${(e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 40)} @${Math.round(r.left)},${Math.round(r.top + scrollY)}`, visible: ring };
      }));
    }
    await ctx.close();
    const hidden = stops.filter((x) => !x.visible).map((x) => x.key);
    assert.deepEqual(hidden, [], "every focus stop shows a focus ring");
    let run = 0, worst = 0;
    for (let i = 1; i < stops.length; i++) { run = stops[i].key === stops[i - 1].key && stops[i].key !== "body" ? run + 1 : 0; worst = Math.max(worst, run); }
    assert.ok(worst < 2, "Tab moves on from every control (no keyboard trap)");
  });
}
