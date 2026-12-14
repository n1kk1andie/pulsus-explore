// Operational Health: rebuilt from the publishers' raw files, checked against
// the publishers' own published figures, and scored by the published formula.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
const require_fs = { existsSync, statSync };
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const { INDICATORS, OPS_SOURCES, OPS_MIN_GROUP, MIN_COMPLAINTS, scoreOf, opsGroup, subScore, cfpbIndicators, fcaIndicators } = await import("../lib/atlas/operational.ts");
const { readXlsx } = await import("../scripts/operational/xlsx.mjs");
const root = new URL("../", import.meta.url);
const RAW = new URL("data/operational/raw/", root);
// Explore's data: anonymous groups only (no institution is named; the named records are built for Pulsus Platform).
const ops = JSON.parse(readFileSync(new URL("lib/atlas/data/operational.json", root), "utf8"));
// The size measure for US banks' complaint rates: the FDIC's total assets at the end of the complaints year (the raw list).
const fdic10 = JSON.parse(readFileSync(new URL("data/operational/raw/fdic-banks-10bn.json", root), "utf8"));
const assetsOf = (name) => { const r = fdic10.rows.find((x) => x[fdic10.columns.indexOf("NAME")].toUpperCase() === name); return r ? r[fdic10.columns.indexOf("ASSET")] / 1000 : undefined; };

test("the raw files are the ones the data was built from (SHA-256)", () => {
  for (const [f, h] of Object.entries(ops.raw)) assert.equal(createHash("sha256").update(readFileSync(new URL(f, RAW))).digest("hex"), h, f);
});

// ── United States: the CFPB's complaint records, counted again ─────────────────
const csv = (text) => {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; } else f += c; }
  const [h, ...rest] = rows; return rest.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i]])));
};
const aggs = JSON.parse(readFileSync(new URL("cfpb-aggregates.json", RAW), "utf8"));
const fixtures = readdirSync(new URL("cfpb-records/", RAW)).filter((f) => f.endsWith(".csv"));

test("CFPB: complaint records counted from raw match the CFPB's own counts, and the indicators built from them", () => {
  assert.ok(fixtures.length >= 4);
  for (const f of fixtures) {
    const recs = csv(readFileSync(new URL(`cfpb-records/${f}`, RAW), "utf8"));
    const company = recs[0].company;
    const inWindow = recs.filter((r) => r.date_received.slice(0, 10) >= ops.cfpbWindow[0] && r.date_received.slice(0, 10) <= ops.cfpbWindow[1]);
    assert.equal(inWindow.length, recs.length, `${company}: every record is in the period`);
    assert.equal(new Set(recs.map((r) => r.complaint_id)).size, recs.length, `${company}: no record twice`);
    const pub = aggs.companies[company];
    // The publisher's published figures: total, timely Yes/No and each company response.
    assert.equal(recs.length, pub.total, `${company} total`);
    for (const k of ["Yes", "No"]) assert.equal(recs.filter((r) => r.timely === k).length, pub.timely[k] || 0, `${company} timely ${k}`);
    for (const [k, n] of Object.entries(pub.company_response)) assert.equal(recs.filter((r) => r.company_response === k).length, n, `${company} ${k}`);
    // The indicators from the records alone equal those from the publisher's counts.
    const a = assetsOf(company) ?? 10000;
    const fromRecs = cfpbIndicators({ total: recs.length, timelyYes: recs.filter((r) => r.timely === "Yes").length, timelyNo: recs.filter((r) => r.timely === "No").length }, a);
    const fromPub = cfpbIndicators({ total: pub.total, timelyYes: pub.timely.Yes || 0, timelyNo: pub.timely.No || 0 }, a);
    assert.deepEqual(fromRecs, fromPub, company);
  }
});

test("CFPB: worked examples (Hancock Whitney Bank, Bank OZK, Global Credit Union), from the publisher's counts", () => {
  const c = (n) => { const a = aggs.companies[n]; assert.ok(a, n); return a; };
  const hw = c("HANCOCK WHITNEY BANK"); assert.equal(hw.total, 107);
  assert.equal(cfpbIndicators({ total: hw.total, timelyYes: hw.timely.Yes || 0, timelyNo: hw.timely.No || 0 }, 1000).timely, 98.1);
  const ozk = c("BANK OZK"); assert.equal(ozk.total, 68);
  assert.equal(cfpbIndicators({ total: ozk.total, timelyYes: ozk.timely.Yes || 0, timelyNo: ozk.timely.No || 0 }, 1000).timely, 100);
  assert.equal(c("GLOBAL CREDIT UNION").total, 91);
  // Busey Bank: fewer than MIN_COMPLAINTS, so no complaints score, with the reason; a US bank is then
  // scored on its operating signals alone, and says so.
  const b = c("BUSEY BANK");
  const op = { period: "x", band: "m", ind: { staff: 0, ape: 1, offices: 0, core: 0 } };
  const s = scoreOf({ source: "cfpb", complaints: b.total, ind: cfpbIndicators({ total: b.total, timelyYes: b.timely.Yes || 0, timelyNo: b.timely.No || 0 }, 10000), op });
  assert.ok(b.total < MIN_COMPLAINTS); assert.equal(s.complaints.score, null); assert.match(s.complaints.reason, /Fewer than 50 complaints/);
  assert.equal(s.basis, "operating"); assert.equal(s.score, s.operating.score);
});

// ── United Kingdom: the FCA's file, per product, rebuilt to its Grand Totals ────
const X = readXlsx(new URL("fca-firm-level-complaints-data-2026-h1.xlsx", RAW).pathname);
const sheet = (n) => { const [h, ...rows] = X[n]; return { h, by: new Map(rows.filter((r) => r[0]).map((r) => [String(r[0]).trim(), r])) }; };
const PRODUCTS = ["Banking and credit cards", "Decumulation & pensions", "Home finance", "Insurance & pure protection", "Investments"];
const S = { opened: sheet("Opened"), closed: sheet("Closed"), w3: sheet("Percentage within 3 days"), w8: sheet("Percentage after 3 days, within"), up: sheet("Percentage upheld"), prov: sheet("Context - Provision") };
const cell = (s, firm, col) => { const r = s.by.get(firm); const v = r?.[s.h.indexOf(col)]; return typeof v === "number" ? v : null; };
const FIRMS = ["Nationwide Building Society", "MONZO BANK LIMITED", "Aviva Insurance Limited", "Lloyds Bank PLC", "Santander UK Plc"];

test("FCA: each firm's Grand Totals rebuild from its per-product figures (to the FCA's rounding)", () => {
  for (const firm of FIRMS) {
    assert.equal(PRODUCTS.reduce((t, p) => t + (cell(S.opened, firm, p) ?? 0), 0), cell(S.opened, firm, "Grand Total"), `${firm} opened`);
    for (const k of ["w3", "w8", "up"]) {
      let num = 0, den = 0;
      for (const p of PRODUCTS) { const v = cell(S[k], firm, p), c = cell(S.closed, firm, p); if (v !== null && c !== null) { num += v * c; den += c; } }
      assert.ok(Math.abs(num / den - cell(S[k], firm, "Grand Total")) < 0.0015, `${firm} ${k}: ${num / den} vs ${cell(S[k], firm, "Grand Total")}`);
    }
  }
});

test("FCA: the indicators rebuild from the raw file (worked examples)", () => {
  const ind = (firm) => {
    const opened = Object.fromEntries(PRODUCTS.map((p) => [p, cell(S.opened, firm, p) ?? 0]));
    const per1000 = Object.fromEntries(PRODUCTS.map((p) => [p, cell(S.prov, firm, p)]).filter(([, v]) => v !== null && v > 0));
    return fcaIndicators({ totalOpened: cell(S.opened, firm, "Grand Total"), within3: cell(S.w3, firm, "Grand Total"), after3within8: cell(S.w8, firm, "Grand Total"), upheld: cell(S.up, firm, "Grand Total"), per1000, opened });
  };
  for (const firm of FIRMS) { const x = ind(firm); assert.ok(Number.isFinite(x.rate) && Number.isFinite(x.timely), firm); }
  // Worked by hand from the FCA's published Grand Totals: Nationwide closed 52.98% within 3 days and
  // 46.47% after 3 days but within 8 weeks, so 99.45%, shown 99.5%; it upheld 55.20%.
  const n = ind("Nationwide Building Society");
  assert.equal(n.timely, 99.5); assert.equal(n.upheld, 55.2);
  // A single-product firm's rate is the FCA's own context figure: Revolut Bank UK, 0.31 per 1,000.
  assert.equal(ind("Revolut Bank UK Ltd").rate, 0.31);
});

// ── the method ─────────────────────────────────────────────────────────────────
test("the score: weights add to 100, readings follow the fixed ranges, worked examples", () => {
  assert.equal(INDICATORS.reduce((t, d) => t + d.weight, 0), 100);
  assert.equal(subScore("cfpb", "rate", 1), 100); assert.equal(subScore("cfpb", "rate", 10), 50); assert.equal(subScore("cfpb", "rate", 100), 0);
  assert.equal(subScore("fca", "rate", 5), 50); assert.equal(subScore("fca", "timely", 75), 50);
  // US timeliness: 90% reads 0, 95% 50, 100% 100 (US_TIMELY_RANGE, checked against the data).
  assert.equal(subScore("cfpb", "timely", 90), 0); assert.equal(subScore("cfpb", "timely", 95), 50); assert.equal(subScore("cfpb", "timely", 100), 100);
  assert.equal(subScore("cfpb", "timely", 85), 0);
  // US: rate 10 (50) and timely 100% (100), weights 50:37.5 → (50×50 + 100×37.5) / 87.5 = 71.4 → 71.
  assert.equal(scoreOf({ source: "cfpb", complaints: 100, ind: { rate: 10, timely: 100 } }).score, 71);
  // UK: every reading 50 → 50; the same two parts as the US, in the same 57 : 43 balance.
  assert.equal(scoreOf({ source: "fca", complaints: 600, ind: { rate: 5, timely: 75 } }).score, 50);
  assert.deepEqual(scoreOf({ source: "fca", complaints: 600, ind: { rate: 5, timely: 75 } }).parts.map((p) => [p.id, p.weight]), [["rate", 57.1], ["timely", 42.9]]);
  assert.deepEqual(scoreOf({ source: "cfpb", complaints: 600, ind: { rate: 5, timely: 99 } }).parts.map((p) => [p.id, p.weight]), [["rate", 57.1], ["timely", 42.9]]);
  assert.equal(scoreOf({ source: "cfpb", complaints: MIN_COMPLAINTS - 1, ind: { rate: 1, timely: 100 } }).score, null);
});

test("complaints upheld is not scored: its median is shown beside the median, for information only", () => {
  assert.ok(!INDICATORS.some((d) => d.id === "upheld"));
  // A firm that upholds fewer complaints scores no higher than one that upholds more.
  const a = { source: "fca", complaints: 600, ind: { rate: 2, timely: 95 } };
  assert.equal(scoreOf({ ...a, upheld: 5 }).score, scoreOf({ ...a, upheld: 90 }).score);
  for (const g of Object.values(ops.groups["826"])) { assert.equal(g.ind?.upheld, undefined); if (!g.hidden) assert.ok(Number.isFinite(g.upheld)); }
  const app = readFileSync(new URL("components/Ops.tsx", root), "utf8");
  assert.match(app, /Shown for information, not scored/);
});

test("scores compare institutions within the same country only", () => {
  const two = [{ country: "840", sector: "banks", source: "cfpb", complaints: 100, ind: { rate: 1, timely: 100 } }, { country: "826", sector: "banks", source: "fca", complaints: 600, ind: { rate: 1, timely: 100 } }];
  assert.throws(() => opsGroup(two, null, null), /one country only/);
  for (const f of ["components/Ops.tsx", "components/readmore/Methodology.tsx"]) assert.match(readFileSync(new URL(f, root), "utf8"), /Scores compare institutions within the same country only\./, f);
  // The directory's score orderings group by country before sorting by score.
  assert.match(readFileSync(new URL("components/MapApp.tsx", root), "utf8"), /byCountry\(a, b\) \|\| by\(a, b\)/);
});

test("Explore's Operational Health data is anonymous groups only: medians and counts, never an institution", () => {
  assert.deepEqual(Object.keys(ops).sort(), ["built", "cfpbLicenceInApi", "cfpbWindow", "groups", "history", "org", "raw", "usBanks"]);
  // The history is only the runs' first and last periods and what they are read from: no series, no institution.
  assert.deepEqual(Object.keys(ops.history).sort(), ["complaints", "engine", "operating", "uk"]);
  for (const k of ["complaints", "uk"]) assert.deepEqual(Object.keys(ops.history[k]).sort(), ["cadence", "from", "to", "what"], k);
  // Operating states: also the rolling average, the buffer, and how many banks kept their state (counts only).
  assert.deepEqual(Object.keys(ops.history.operating).sort(), ["buffer", "cadence", "from", "persistence", "rolling", "to", "what"]);
  for (const x of ops.history.operating.persistence) assert.deepEqual(Object.keys(x).sort(), ["from", "kept", "n", "to"]);
  assert.equal(ops.institutions, undefined);
  for (const [c, gs] of Object.entries(ops.groups)) for (const [s, g] of Object.entries(gs)) {
    assert.ok(["840", "826"].includes(c)); assert.ok(["banks", "credit-unions", "insurance", "all"].includes(s));
    assert.ok(g.n <= g.listed, `${c} ${s}`);
    assert.deepEqual(Object.keys(g).filter((k) => !["n", "listed", "hidden", "median", "ind", "upheld", "source", "both", "operatingOnly", "complaintsBasis"].includes(k)), [], `${c} ${s}: only counts and medians`);
    if (g.complaintsBasis) assert.deepEqual(Object.keys(g.complaintsBasis).filter((k) => !["n", "median", "hidden", "life"].includes(k)), [], `${c} ${s}: complaints basis is a count, a median and the states' counts`);
    if (!g.hidden) assert.ok(g.median >= 0 && g.median <= 100);
  }
  // US banks by place: the same, and each basis (complaints data; operating signals) only a count and a median.
  assert.deepEqual(Object.keys(ops.usBanks).sort(), ["asOf", "national", "period", "regions"]);
  for (const [k, g] of [["national", ops.usBanks.national], ...Object.entries(ops.usBanks.regions)]) {
    assert.deepEqual(Object.keys(g).filter((x) => !["n", "read", "hidden", "median", "withComplaints", "ind", "astempm", "opened", "closed", "complaints", "operating"].includes(x)), [], `${k}: only counts and medians`);
    for (const b of ["complaints", "operating"]) {
      const f = g[b];
      assert.ok(f, `${k} ${b}`);
      assert.deepEqual(Object.keys(f).filter((x) => !["n", "median", "hidden", "life"].includes(x)), [], `${k} ${b}: a count, a median and the states' counts`);
      if (f.life) assert.deepEqual(Object.keys(f.life).sort(), ["n", "outlook", "states"], `${k} ${b}: counts per state and the average outlook only`);
      assert.ok(Number.isInteger(f.n) && f.n >= 0 && f.n <= g.read, `${k} ${b}: a count`);
      if (f.n < 10) { assert.equal(f.hidden, true, `${k} ${b}`); assert.equal(f.median, undefined, `${k} ${b}`); }
      else { assert.equal(f.hidden, undefined); assert.ok(Number.isInteger(f.median) && f.median >= 0 && f.median <= 100, `${k} ${b}: a median`); }
    }
  }
});

test("US Operational Health is never blended into one headline: complaints data and operating signals side by side", () => {
  const u = ops.usBanks, us = ops.groups["840"];
  // The national US banks headline is the complaints basis, the same banks as the front page's.
  assert.deepEqual(u.national.complaints, us.banks.complaintsBasis);
  assert.ok(us.all.complaintsBasis.n > us.banks.complaintsBasis.n, "all: banks and credit unions with complaints data");
  assert.equal(u.national.operating.n, us.banks.operatingOnly + us.banks.both, "every bank with operating signals");
  assert.equal(Object.values(u.regions).reduce((t, g) => t + g.complaints.n, 0), u.national.complaints.n);
  assert.equal(Object.values(u.regions).reduce((t, g) => t + g.operating.n, 0), u.national.operating.n);
  const ops_ = readFileSync(new URL("components/Ops.tsx", root), "utf8"), map = readFileSync(new URL("components/MapApp.tsx", root), "utf8");
  for (const t of ["From complaints data", "From operating signals (FDIC filings)", "Too few banks with complaints data here to give a median.", "These flag a bank that is shrinking or stretched, not service quality, and most banks read high."]) assert.ok(ops_.includes(t), t);
  assert.match(map, /US states: Operating signals \(FDIC filings\)/);
  // The US cards read their headline from the complaints basis, never the blended group median.
  assert.match(ops_, /<TwoBases complaints=\{g\.complaintsBasis\} operating=\{usBanks\.g\.operating\}/);
});

test("group medians need at least 10 scored institutions, peer comparisons at least 20 (lib/atlas/bands.ts)", () => {
  assert.equal(OPS_MIN_GROUP, 20);
  const all = [...Object.values(ops.groups).flatMap((gs) => Object.values(gs)), ops.usBanks.national, ...Object.values(ops.usBanks.regions)];
  for (const g of all) {
    if (g.n < 10) { assert.equal(g.hidden, true); assert.equal(g.median, undefined); assert.equal(g.ind, undefined); } else assert.ok(Number.isFinite(g.median));
  }
  // US credit unions: 19 scored, so a limited sample, with its median.
  const cu = ops.groups["840"]["credit-unions"];
  if (cu.n >= 10 && cu.n < 20) assert.equal(cu.hidden, false);
});

test("sources: each used one is free to reuse, with its licence and attribution; the others say why not", () => {
  for (const s of OPS_SOURCES) {
    assert.ok(s.licence && s.licenceUrl && s.url && s.checked, s.id);
    if (s.used) { assert.ok(s.attribution.length > 20 && s.caveat.length > 20, s.id); } else assert.ok(s.why && s.why.length > 20, s.id);
  }
  assert.match(OPS_SOURCES.find((s) => s.id === "fca").attribution, /Open Government Licence v3\.0/);
  assert.equal(ops.cfpbLicenceInApi, "CC0");
  assert.deepEqual(OPS_SOURCES.filter((s) => s.used).map((s) => s.id).sort(), ["cfpb", "fca"]);
});

test("neutral wording: complaints received, never accusations", () => {
  const files = ["lib/atlas/operational.ts", "components/Ops.tsx", "components/readmore/Methodology.tsx"];
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(f, root), "utf8"), /\b(worst|bad actor|failing|fraudulent|misconduct|guilty|offender)\b/i, f);
});

// ── US banks: operating signals, from regulatory filings (FDIC call reports) ─────
const OP = await import("../lib/atlas/operational.ts");

test("operating signals: fixed levels read in a straight line, assets per employee either way on a log scale", () => {
  const { opSubScore } = OP;
  assert.equal(opSubScore("staff", 0), 100); assert.equal(opSubScore("staff", 5), 100); assert.equal(opSubScore("staff", -5), 50); assert.equal(opSubScore("staff", -10), 0); assert.equal(opSubScore("staff", -30), 0);
  assert.equal(opSubScore("core", -10), 0); assert.equal(opSubScore("core", 12), 100);
  assert.equal(opSubScore("offices", -10), 50); assert.equal(opSubScore("offices", -20), 0);
  assert.equal(opSubScore("ape", 1), 100); assert.equal(opSubScore("ape", 1.5), 100); assert.equal(opSubScore("ape", 1 / 1.5), 100);
  assert.equal(opSubScore("ape", 3), 0); assert.equal(opSubScore("ape", 1 / 3), 0);
  assert.ok(Math.abs(opSubScore("ape", Math.sqrt(4.5)) - 50) < 1e-9); assert.ok(Math.abs(opSubScore("ape", 1 / Math.sqrt(4.5)) - 50) < 1e-9);
  assert.equal(OP.OP_INDICATORS.reduce((t, d) => t + d.weight, 0), 100);
});

test("operating signals: not service quality, and nothing from the financial score or past-due loans", () => {
  assert.deepEqual(OP.OP_INDICATORS.map((d) => d.id), ["staff", "ape", "offices", "core"]);
  const fields = OP.OP_SOURCE.fields;
  for (const f of ["P3LNLS", "ROA", "ROE", "EEFFR", "NCLNLSR", "NTLNLSR", "RBC1AAJ", "NONIXQ", "P9LNLS", "NALNLS", "DEPUNINS"]) assert.doesNotMatch(fields, new RegExp(`\\b${f}\\b`), f);
  const m = readFileSync(new URL("components/readmore/Methodology.tsx", root), "utf8");
  assert.match(m, /not<\/b> a measure of service quality/);
  assert.match(m, /Pulsus&apos;s own calculation from the FDIC&apos;s public data/);
  assert.match(m, /the FDIC does not endorse them/);
  assert.match(m, /The levels are Pulsus&apos;s own/);
  assert.match(readFileSync(new URL("components/Ops.tsx", root), "utf8"), /not the quality of its service/);
  for (const f of ["lib/atlas/operational.ts", "components/Ops.tsx", "components/readmore/Methodology.tsx"]) assert.doesNotMatch(readFileSync(new URL(f, root), "utf8"), /\b(certified|compliant)\b/i, f);
});

test("operating signals: combined with complaints 75 : 25; alone when there are too few complaints", () => {
  assert.deepEqual(OP.GROUP_WEIGHTS, { complaints: 75, operating: 25 });
  const op = { period: "x", band: "m", ind: { staff: -5, ape: 1, offices: 0, core: 0 } };   // 50, 100, 100, 100 → 87.5 → 88
  assert.equal(OP.operatingScoreOf(op).score, 88);
  const both = scoreOf({ source: "cfpb", complaints: 100, ind: { rate: 10, timely: 100 }, op });   // complaints 71
  assert.equal(both.basis, "both"); assert.equal(both.score, Math.round((71 * 75 + 88 * 25) / 100));
  const alone = scoreOf({ source: "cfpb", complaints: 10, ind: { rate: 10, timely: 100 }, op });
  assert.equal(alone.basis, "operating"); assert.equal(alone.score, 88); assert.equal(alone.complaints.score, null);
  assert.equal(scoreOf({ source: "cfpb", complaints: 0, ind: {}, op: { ...op, ind: { staff: 0, core: 0 } } }).score, null, "two of four signals are too few");
});

test("operating signals: the FDIC's raw file holds two quarters a year apart, and the indicators rebuild from it", () => {
  const raw = JSON.parse(readFileSync(new URL(Object.keys(ops.raw).find((f) => f.startsWith("fdic-operating-")), RAW), "utf8"));
  const rows = raw.rows.map((r) => Object.fromEntries(raw.columns.map((k, i) => [k, r[i]])));
  const day = (d) => String(d).replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3$1$2");
  const dates = [...new Set(rows.map((r) => day(r.REPDTE)))].sort();
  assert.equal(dates.length, 2); assert.equal(Number(dates[1].slice(0, 4)) - Number(dates[0].slice(0, 4)), 1);
  assert.ok(rows.length > 8000);
  // One bank, worked: its four signals from its own two rows.
  const now = rows.find((r) => day(r.REPDTE) === dates[1] && r.NUMEMP > 50 && r.OFFDOM > 2), then = rows.find((r) => r.CERT === now.CERT && day(r.REPDTE) === dates[0]);
  const x = OP.opIndicators(now, then);
  assert.equal(x.ind.staff, Math.round((now.NUMEMP / then.NUMEMP - 1) * 1000) / 10);
  assert.equal(x.ind.core, Math.round((now.COREDEP / then.COREDEP - 1) * 1000) / 10);
  assert.equal(x.band, OP.sizeBandOf(now.ASSET));
});

test("US banks by place: medians of every bank Explore reads, naming none; small groups show only the count", () => {
  const u = ops.usBanks;
  assert.ok(u && u.national.n > 4000 && u.national.n <= u.national.read);
  for (const g of [u.national, ...Object.values(u.regions)]) {
    if (g.n < 10) { assert.equal(g.hidden, true); assert.equal(g.median, undefined); assert.equal(g.ind, undefined); }
    else { assert.ok(Number.isFinite(g.median) && g.median >= 0 && g.median <= 100); assert.ok(g.withComplaints <= g.n); }
  }
  assert.equal(Object.values(u.regions).reduce((t, g) => t + g.read, 0), u.national.read);
  assert.equal(ops.groups["840"].banks.n, u.national.n, "the US banks group is every bank Explore reads");
});

// ── no institution is named anywhere public Explore ships ────────────────────────
// Names to look for: every $10bn+ bank in the FDIC's raw list, every FCA firm, and a few well-known ones.
// Every firm in each FCA half-year file the history reads (2021 H1 – 2026 H1), not only the latest.
const FCA_PAST = readdirSync(RAW).filter((f) => /^fca-.*\.xlsx$/.test(f) && !f.endsWith("2026-h1.xlsx")).flatMap((f) => {
  const Y = readXlsx(new URL(f, RAW).pathname); const k = Object.keys(Y).find((x) => /^opened$/i.test(x.trim()));
  return Y[k].slice(1).filter((r) => r[0]).map((r) => String(r[0]));
});
const NAMES = [...new Set([...fdic10.rows.map((r) => String(r[fdic10.columns.indexOf("NAME")])), ...[...S.opened.by.keys()], ...FCA_PAST, "Wells Fargo", "JPMorgan", "Barclays", "HSBC UK", "Hancock Whitney", "Nationwide Building Society", "Monzo"])]
  .map((n) => n.trim()).filter((n) => n.length >= 6);

test("the data files Explore ships name no institution", () => {
  const dir = new URL("lib/atlas/data/", root);
  for (const f of readdirSync(dir)) {
    const src = readFileSync(new URL(f, dir), "utf8").toLowerCase();
    for (const n of NAMES) assert.ok(!src.includes(n.toLowerCase()), `lib/atlas/data/${f} names ${n}`);
  }
  // The named records are written for Pulsus Platform only, never into Explore.
  const build = readFileSync(new URL("scripts/operational/build.mjs", root), "utf8");
  assert.match(build, /atlas-institutions", "operational\.json\.gz"/);
  assert.doesNotMatch(build, /lib\/atlas\/data\/operational\.json"\), JSON\.stringify\(\{[^)]*institutions/);
});

test("the built output names no institution (run `npm run build` first)", (t) => {
  const out = new URL(".next/", root).pathname;
  const { existsSync, statSync } = require_fs;
  if (!existsSync(out + "static")) { t.skip("no build output"); return; }
  const walk = (d, acc = []) => { for (const f of readdirSync(d)) { const p = d + "/" + f; if (statSync(p).isDirectory()) walk(p, acc); else acc.push(p); } return acc; };
  const files = [...walk(out + "static"), ...(existsSync(out + "server/app") ? walk(out + "server/app") : []), ...(existsSync(out + "server/chunks") ? walk(out + "server/chunks") : [])]
    .filter((f) => /\.(js|json|html|rsc|txt|body|meta)$/.test(f));
  assert.ok(files.length > 10, "a build to check");
  const text = files.map((f) => readFileSync(f, "utf8")).join("\n").toLowerCase();
  assert.ok(text.length > 100_000);
  for (const n of ["Wells Fargo", "JPMorgan", "Barclays", ...NAMES]) assert.ok(!text.includes(n.toLowerCase()), `the build output names ${n}`);
});

test("where names used to be: one quiet line, with Sign in and See the Platform", () => {
  const ops_ = readFileSync(new URL("components/Ops.tsx", root), "utf8");
  assert.match(ops_, /NAMED_ON_PLATFORM\} <a href=\{`\$\{PLATFORM\}\/login`\}>Sign in<\/a> · <a href=\{`\$\{ABOUT\}\/demo\/\?from=explore`\}>See the Platform<\/a>/);
  assert.equal(OP.NAMED_ON_PLATFORM, "Named banks, credit unions and insurers are available to Pulsus Platform members.");
  for (const f of ["components/MapApp.tsx", "components/Ops.tsx"]) assert.doesNotMatch(readFileSync(new URL(f, root), "utf8"), /InstitutionCard|ops\.institutions|listedAs/, f);
});
