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
  assert.ok(map.includes("where you stand among your peers"));
  assert.ok(readFileSync(path.join(root, "app/technology/page.tsx"), "utf8").includes("where it stands among its peers"));
});
