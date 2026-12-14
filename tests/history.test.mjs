// History counts every organisation that reported in a period, including ones that later closed, merged or failed;
// today's figures are today's organisations only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const root = new URL("../", import.meta.url);
const src = (f) => readFileSync(new URL(f, root), "utf8");
const med = (xs) => { const v = [...xs].sort((a, b) => a - b), n = v.length; return n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2; };

test("a bank that stopped reporting mid-window still counts in the quarters it reported, not after, and not today", async () => {
  const { historyTrend } = await import("../scripts/operational/org.mjs");
  const P = ["2024-03", "2024-06", "2024-09", "2024-12"];
  const today = Array.from({ length: 10 }, (_, i) => ({ orgSer: Object.fromEntries(P.map((p) => [p, 60 + i])) }));
  const gone = { orgSer: { "2024-03": 10, "2024-06": 10 } };   // failed after June 2024
  const t = historyTrend(today, [gone], P, "2024-12", 10, med);
  assert.deepEqual(t.map((x) => x.n), [11, 11, 10, 10]);
  assert.ok(t[0].median < t[2].median, "the failed bank pulls the earlier medians down");
  assert.equal(t[3].median, Math.round(med(today.map((r) => r.orgSer["2024-12"]))), "today's point is today's banks only");
});

test("the shipped lines carry each period's count; past periods count more banks than today, today's figures are unchanged", () => {
  const ops = JSON.parse(src("lib/atlas/data/operational.json"));
  const t = ops.org.national.trend;
  assert.equal(t.at(-1).n, ops.org.national.n); assert.equal(t.at(-1).median, ops.org.national.median);
  assert.ok(t[0].n > ops.org.national.n, "banks that later closed, merged or failed are in the earliest quarter");
  for (const id of ["us-banks", "us-credit-unions", "us-hospitals"]) {
    const l = JSON.parse(src(`lib/atlas/data/${id}.json`)), tr = l.national.trend;
    assert.equal(tr.at(-1).n, l.national.n, id); assert.equal(tr.at(-1).ohi, l.national.ohi, id);
    assert.ok(tr[0].n > l.national.n, `${id}: more organisations reported in the first period than today`);
  }
  assert.match(src("lib/atlas/orgLayer.ts"), /if \(pt\?\.n\) w = pt\.n;/, "the front-page line weights each past quarter by who reported then");
});
