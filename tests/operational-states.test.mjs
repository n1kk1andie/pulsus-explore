// Operational Health's life states (shown as Growth, Stability, Renewal (Turnaround), Drift, Decay; keyed by the engine's names) and outlook: read by the
// same engine as Organisational Health from each institution's own run of Operational Health scores, kept
// per basis (complaints data; operating signals), never blended, counts only, never for a group under 20.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);
const { readXlsx } = await import("../scripts/operational/xlsx.mjs");

const STATES = ["Growth", "Steady", "Turnaround", "Drift", "Distress"];
const MIN = 20;
const root = new URL("../", import.meta.url);
const ops = JSON.parse(readFileSync(new URL("lib/atlas/data/operational.json", root), "utf8"));
const u = ops.usBanks;
/** Every basis figure in the file, with where it is. */
const bases = [];
for (const k of ["complaints", "operating"]) {
  bases.push([`US national ${k}`, u.national[k], k]);
  for (const [r, g] of Object.entries(u.regions)) bases.push([`US ${r} ${k}`, g[k], k]);
}
for (const [c, gs] of Object.entries(ops.groups)) for (const [s, g] of Object.entries(gs)) bases.push([`${c} ${s} complaints`, g.complaintsBasis, c === "826" ? "uk" : "complaints"]);

test("state counts add up to n, the outlook adds up to 1, only for groups of 20 or more", () => {
  let seen = 0;
  for (const [where, b] of bases) {
    if (!b?.life) continue;
    seen++;
    const l = b.life;
    assert.deepEqual(Object.keys(l.states).sort(), [...STATES].sort(), `${where}: the five states`);
    assert.deepEqual(Object.keys(l.outlook).sort(), [...STATES].sort(), `${where}: the five outlooks`);
    assert.equal(STATES.reduce((a, s) => a + l.states[s], 0), l.n, `${where}: counts add up to n`);
    assert.ok(Math.abs(STATES.reduce((a, s) => a + l.outlook[s], 0) - 1) < 0.01, `${where}: outlook adds up to 1`);
    for (const s of STATES) { assert.ok(Number.isInteger(l.states[s]) && l.states[s] >= 0, where); assert.ok(l.outlook[s] >= 0 && l.outlook[s] <= 1, where); }
    assert.ok(l.n >= MIN, `${where}: states only for ${MIN} or more (${l.n})`);
    assert.ok(!b.hidden && b.n >= MIN && l.n <= b.n, `${where}: states only on a shown group of ${MIN} or more, never more than it scores`);
  }
  assert.ok(seen >= 3, "national complaints, national operating and some US states carry states");
  assert.ok(u.national.complaints.life && u.national.operating.life, "both US bases nationally");
});

test("no states for groups under 20 or limited samples (10–19), on either basis", () => {
  for (const [where, b] of bases) if (b && b.n < MIN) assert.equal(b.life, undefined, `${where}: ${b.n} is under ${MIN}`);
  // Complaints data covers only the larger banks: no US state has 20 banks with it, so states for complaints are national only.
  for (const [r, g] of Object.entries(u.regions)) if (g.complaints.n < MIN) assert.equal(g.complaints.life, undefined, r);
});

test("the two bases are never blended into one states block", () => {
  for (const g of [u.national, ...Object.values(u.regions), ...Object.values(ops.groups).flatMap((x) => Object.values(x))]) {
    for (const k of ["states", "outlook", "life"]) assert.equal(g[k], undefined, `no ${k} on a group itself, only under a basis`);
  }
  // The national US complaints states and the US banks group's complaints states are the same block.
  assert.deepEqual(ops.groups["840"].banks.complaintsBasis.life, u.national.complaints.life);
  // Credit unions have no history built: the banks-and-credit-unions group carries no complaints states.
  assert.equal(ops.groups["840"].all.complaintsBasis.life, undefined);
});

test("states only from three years or more of readings, on each basis's own run", () => {
  const months = (p) => { const [y, m] = p.split("-").map(Number); return y * 12 + m; };
  for (const [k, h] of Object.entries({ complaints: ops.history.complaints, operating: ops.history.operating, uk: ops.history.uk })) {
    assert.ok(h, k);
    assert.ok(months(h.to) - months(h.from) >= 36, `${k}: ${h.from} – ${h.to}`);
  }
  // Each basis's run ends where today's figure does: complaints at the CFPB window's end, operating signals at the FDIC quarter.
  assert.equal(ops.history.complaints.to, ops.cfpbWindow[1].slice(0, 7));
  assert.equal(ops.history.operating.to, u.asOf);
});

test("operating states: a rolling four-quarter average with a buffer, and three in four banks keep their state quarter to quarter", () => {
  const h = ops.history.operating;
  assert.equal(h.rolling, 4);
  assert.ok(Number.isInteger(h.buffer) && h.buffer > 0);
  assert.equal(h.persistence.length, 4, "the last four quarters");
  for (const x of h.persistence) assert.ok(x.n >= 1000 && x.kept / x.n >= 0.75, `${x.from} → ${x.to}: ${x.kept} of ${x.n}`);
  assert.equal(h.persistence.at(-1).to, u.asOf);
});

test("the cards label each states block with its basis and say what it is read from", () => {
  const src = readFileSync(new URL("components/Ops.tsx", root), "utf8");
  assert.match(src, /FROM_C = "each bank's own run of complaints data", FROM_O = "each bank's own run of FDIC operating filings"/);
  assert.match(src, /<BasisStates basis=\{g\.complaints\} shown=\{BASIS_C\}/);
  // Operating-signal states are shown again, from a rolling four-quarter average with a buffer (they were held back while
  // read quarter by quarter: only about half of banks kept their state).
  assert.match(src, /<BasisStates basis=\{g\.operating\} shown=\{BASIS_O\} many="banks" from=\{FROM_O\} caveat=\{OP_STATES_CAVEAT\} \/>/);
  assert.match(src, /<BasisStates basis=\{usBanks\.g\.operating\} shown=\{BASIS_O\}/);
  assert.match(src, /OP_STATES_CAVEAT = `Operating states use a rolling four-quarter average of each signal/);
  assert.match(readFileSync(new URL("components/readmore/Methodology.tsx", root), "utf8"), /Operating states use a rolling four-quarter average\./);
  const card = readFileSync(new URL("components/States.tsx", root), "utf8");
  assert.match(card, /Read from \{from \?\? "each organisation's own run of published figures"\} over at least three years\. Counts only: no organisation is named\./);
  for (const f of ["components/Ops.tsx", "components/States.tsx", "components/readmore/Methodology.tsx"]) {
    const t = readFileSync(new URL(f, root), "utf8");
    assert.doesNotMatch(t, /certified|compliant|patent|Astrum|\bGeo\b/i, f);
  }
});

test("no institution is named: every bank in the FDIC's list and every firm in each FCA half-year file", () => {
  const fdic10 = JSON.parse(readFileSync(new URL("data/operational/raw/fdic-banks-10bn.json", root), "utf8"));
  const names = new Set(fdic10.rows.map((r) => String(r[fdic10.columns.indexOf("NAME")])));
  const RAW = new URL("data/operational/raw/", root);
  for (const f of readdirSync(RAW).filter((x) => /^fca-.*\.xlsx$/.test(x))) {
    const X = readXlsx(new URL(f, RAW).pathname);
    const opened = Object.keys(X).find((k) => /^opened$/i.test(k.trim()));
    for (const r of X[opened].slice(1)) if (r[0]) names.add(String(r[0]).trim());
  }
  const NAMES = [...names].filter((n) => n.length >= 6);
  assert.ok(NAMES.length > 300);
  const shipped = [readFileSync(new URL("lib/atlas/data/operational.json", root), "utf8"), readFileSync(new URL("components/Ops.tsx", root), "utf8"), readFileSync(new URL("components/States.tsx", root), "utf8"), readFileSync(new URL("components/readmore/Methodology.tsx", root), "utf8")].join("\n").toLowerCase();
  for (const n of NAMES) assert.ok(!shipped.includes(n.toLowerCase()), `names ${n}`);
});
