// The Plans & Billing and technology copy: the showcase organisation is named as Ops names it,
// and "peers" never points at nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = new URL("..", import.meta.url).pathname;
function* files(dir) {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(tsx?|mdx?|json)$/.test(n)) yield p;
  }
}

test("no 'Meridian Society' and no 'among these peers' in app, components or lib", () => {
  for (const d of ["app", "components", "lib"]) for (const f of files(path.join(root, d))) {
    const t = readFileSync(f, "utf8");
    assert.ok(!t.includes("Meridian Society"), `${f}: the showcase is Meridian Financial Group`);
    assert.ok(!t.includes("among these peers"), `${f}: "these peers" has nothing to refer to`);
  }
  const map = readFileSync(path.join(root, "components/MapApp.tsx"), "utf8");
  assert.ok(map.includes("with fictional organisations, such as Meridian Financial Group: every screen, before you sign up."));
  assert.ok(readFileSync(path.join(root, "app/technology/page.tsx"), "utf8").includes("where it stands among its peers"));
});

test("Plans & Access: the owner's copy word for word, and each 'Contact us' is a labelled email link", () => {
  const map = readFileSync(path.join(root, "components/MapApp.tsx"), "utf8");
  assert.ok(map.includes("Plans &amp; Access") && !map.includes("Plans &amp; Billing"));
  for (const t of [
    "Explore organisational health ratings, historical trends and peer comparisons using public data. No account required.",
    "Monitor your organisation&apos;s health using its own data, with daily intelligence briefs and alerts.",
    "Everything in Pulse, plus organisational diagnostics, recommended interventions, recovery tracking, peer benchmarking and board reporting.",
    "Monitor organisational health across multiple institutions, subsidiaries or portfolios.",
    "Start a 14-day trial", "talk to us about a plan",
  ]) assert.ok(map.includes(t), t);
  for (const plan of ["Pulse", "Executive Intelligence", "Oversight Intelligence"])
    assert.ok(map.includes(`<a href="mailto:support@pulsus.tech?subject=Pulsus%20${encodeURIComponent(plan)}%20enquiry" aria-label="Contact us about ${plan}">Contact us</a>`), plan);
  assert.ok(map.includes('<p className="xa-note">Or email us at support@pulsus.tech.</p>'), "the address in plain text");
  assert.ok(map.includes('Or <a href={`${ABOUT}/walkthrough/`}>talk to us about a plan</a>.'), "walkthrough link kept");
  assert.ok(!/xa-price">Contact us</.test(map), "no plain-text Contact us left");
  assert.match(map, /const ABOUT = ["'`]https:\/\/about\.pulsus\.tech["'`]/);
});
