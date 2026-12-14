// Settings → Read more opens each part in place, from the same content as its page; the reading pages carry the app's
// logo and bottom menu, with Settings lit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("each Read more part is a disclosure: a button with aria-expanded and aria-controls, opening a labelled region in place", () => {
  const rm = src("components/ReadMore.tsx");
  assert.match(rm, /^"use client";/);
  assert.match(rm, /<button type="button" className="xa-rm-btn" id=\{`\$\{id\}-b`\} aria-expanded=\{open\} aria-controls=\{`\$\{id\}-r`\} onClick=\{\(\) => setOpen\(\(o\) => !o\)\}>/);
  assert.match(rm, /<div className="xa-rm-region" id=\{`\$\{id\}-r`\} role="region" aria-labelledby=\{`\$\{id\}-b`\} hidden=\{!open\}>\{open \? children\(\) : null\}<\/div>/, "closed: hidden, and its body not rendered until opened");
  assert.match(rm, /useState\(false\)/, "every part starts closed");
  assert.match(rm, /<a href=\{it\.href\}>Open as a page →<\/a>/);
  // Long parts open to their own headings, each a closed disclosure of its own.
  assert.match(rm, /it\.content\.sections\.map\(\(s\) => \(\s*<Fold key=\{s\.id\} title=\{s\.title\} level=\{5\}/);
  // The app uses it, and no longer sends the reader away from the Settings view.
  const app = src("components/MapApp.tsx");
  assert.match(app, /<ReadMore items=\{readMore\} \/>/);
  assert.doesNotMatch(app, /<li><a href="\/methodology">Methodology<\/a>/);
  assert.match(src("app/page.tsx"), /readMore=\{readMoreItems\(\)\}/);
});

test("one source of truth: the pages and the app's Read more render the same content modules", () => {
  const items = src("components/readmore/items.tsx");
  for (const [mod, fn] of [["About", "AboutBody"], ["About", "ScoresBody"], ["Methodology", "methodologyContent"], ["Sources", "sourcesContent"]]) {
    assert.match(items, new RegExp(`\\b${fn}\\b`), fn);
  }
  assert.match(src("app/about/page.tsx"), /<AboutBody \/>[\s\S]*<ScoresBody \/>/);
  assert.match(src("app/methodology/page.tsx"), /const c = methodologyContent\(\);/);
  assert.match(src("app/sources/page.tsx"), /const c = sourcesContent\(\);/);
  // Links inside the content work from both places: no bare in-page anchors.
  for (const f of ["components/readmore/About.tsx", "components/readmore/Methodology.tsx", "components/readmore/Sources.tsx"]) assert.doesNotMatch(src(f), /href="#/, f);
  // The four parts are the four About pages, in their order.
  assert.match(items, /ABOUT_PAGES\.map/);
});

test("the reading pages sit inside the app: its logo, the theme switch and the bottom menu with Settings lit", () => {
  const frame = src("components/AppPage.tsx"), nav = src("components/calculators/AppNav.tsx");
  assert.match(frame, /<AppBrand \/>/);
  assert.match(frame, /<ThemeSwitch /);
  assert.match(frame, /<AppTabs here="gear" \/>/);
  assert.match(frame, /className="pz pz-xp-page pz-app"/);
  for (const f of ["app/about/page.tsx", "app/methodology/page.tsx", "app/sources/page.tsx", "app/privacy/page.tsx"]) {
    assert.match(src(f), /<AppPage path="\/\w+"/, f);
    assert.doesNotMatch(src(f), /← Explore/, f);
  }
  assert.match(src("app/technology/page.tsx"), /<AppTabs here="gear" \/>/);
  // Every item goes to its part of the app; the lit one is marked as current.
  for (const [href, label] of [["/", "Pulse"], ["/#directory", "Directory"], ["/#map", "Map"], ["/calculators", "Calculators"], ["/#settings", "Settings"]]) assert.ok(nav.includes(`["${href}", "${label}"`), label);
  assert.match(nav, /aria-current=\{icon === here \? "page" : undefined\}/);
  assert.match(src("components/calculators/CalcPage.tsx"), /<AppTabs \/>/, "calculator pages keep Calculators lit");
  // The menu never covers the page: room left at the bottom, the menu fixed there.
  const css = src("app/explore.css");
  assert.match(css, /\.pz-app \{ padding-bottom: calc\(76px \+ env\(safe-area-inset-bottom\)\); \}/);
  assert.match(css, /\.pz-app \.pzc-tabs \{ position: fixed;/);
  assert.match(src("app/technology/technology.css"), /\.tk \{ padding-bottom: calc\(64px \+ env\(safe-area-inset-bottom\)\); \}/);
});
