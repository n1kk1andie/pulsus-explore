// The five public calculators (/calculators): pure functions, every figure from
// the visitor's own inputs, prices as each app's plans page publishes them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { register } from "node:module";
register("./helpers/resolve-ts.mjs", import.meta.url);

const { parseNumber, readField, usd } = await import("../lib/calculators/common.ts");
const { riskPrice, cashPrice, reconPrice, cxPrice, talentPrice, PLANS } = await import("../lib/calculators/prices.ts");
const { calcRecon } = await import("../lib/calculators/recon.ts");
const { calcCash } = await import("../lib/calculators/cash.ts");
const { calcRisk } = await import("../lib/calculators/risk.ts");
const { calcCx } = await import("../lib/calculators/cx.ts");
const { calcTalent } = await import("../lib/calculators/talent.ts");
const root = new URL("../", import.meta.url).pathname;

test("numbers: commas, US$ and % are read; blank is null; words are not numbers", () => {
  assert.equal(parseNumber("1,250.50"), 1250.5);
  assert.equal(parseNumber("US$ 2,000"), 2000);
  assert.equal(parseNumber("4.5%"), 4.5);
  assert.equal(parseNumber(""), null);
  assert.equal(parseNumber("   "), null);
  assert.equal(parseNumber(undefined), null);
  assert.ok(Number.isNaN(parseNumber("ten")));
  assert.ok(Number.isNaN(parseNumber("1.2.3")));
  assert.deepEqual(readField("", { required: true }).value, null);
  assert.match(readField("", { required: true }).error, /Enter a number/);
  assert.match(readField("-1").error, /negative/);
  assert.match(readField("2.5", { integer: true }).error, /whole number/);
  assert.match(readField("101", { max: 100 }).error, /100 or less/);
  assert.deepEqual(readField("0", { required: true }), { value: 0 });
  assert.equal(usd(1234567), "US$1,234,567");
  assert.equal(usd(12.5), "US$12.50");
});

test("prices follow the plans pages' own worked examples", () => {
  // Recon: "8 processes and 7 users ... A month US$3,800"
  assert.equal(reconPrice(8, 7).monthly, 3800);
  assert.equal(reconPrice(5).monthly, 2500);
  assert.equal(reconPrice(20).monthly, 2500 + 15 * 400);
  assert.equal(reconPrice(50).monthly, 2500 + 6000 + 30 * 300);
  assert.equal(reconPrice(0).monthly, 500, "at least one process");
  assert.equal(reconPrice(51).enterprise, true);
  assert.equal(reconPrice(51).monthly, null);
  assert.equal(reconPrice(10, 51).enterprise, true);
  // Cash: "twenty tills, three vaults and twenty ATMs ... US$947 a month"
  assert.equal(cashPrice(20, 3, 20).monthly, 947);
  assert.equal(cashPrice().monthly, 500);
  assert.equal(cashPrice(14, 1, 10).monthly, 500, "a few extra tills still fit within the minimum");
  assert.equal(cashPrice(0, 0, 0).monthly, 500);
  // CX: "21 survey points: US$249 + 20 × US$49 = US$1,229 a month"
  assert.equal(cxPrice(21).monthly, 1229);
  assert.equal(cxPrice(1, 7).monthly, 249 + 30);
  assert.equal(cxPrice(26).enterprise, true);
  // Talent: "100 employees × US$11 = US$1,100 a month", minimum US$1,000
  assert.equal(talentPrice(100).monthly, 1100);
  assert.equal(talentPrice(10).monthly, 1000);
  assert.equal(talentPrice(0).monthly, 1000);
  // Risk: US$1,200 with 5 users, US$75 each extra
  assert.equal(riskPrice().monthly, 1200);
  assert.equal(riskPrice(8).monthly, 1425);
  assert.equal(riskPrice(8).yearly, 1425 * 12);
  for (const [id, p] of Object.entries(PLANS)) {
    assert.equal(p.url, `https://about${id}.pulsus.tech/`);
    assert.equal(p.plans, `https://about${id}.pulsus.tech/plans/`);
    assert.ok(p.quote.some((q) => q.includes("14-day free trial, no card.")), id);
  }
});

test("recon: normal values, zeros and bad input", () => {
  const r = calcRecon({ processes: "8", hours: "20", rate: "35", writeOff: "1,000", users: "" });
  assert.ok(r.ok);
  assert.equal(r.value.staffYear, 8 * 20 * 35 * 12);
  assert.equal(r.value.writeOffYear, 12000);
  assert.equal(r.value.totalYear, 67200 + 12000);
  assert.equal(r.value.price.yearly, (5 * 500 + 3 * 400) * 12);
  const z = calcRecon({ processes: 0, hours: 0, rate: 0 });
  assert.ok(z.ok);
  assert.equal(z.value.totalYear, 0);
  const bad = calcRecon({ processes: "-2", hours: "", rate: "abc", writeOff: "-5" });
  assert.equal(bad.ok, false);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["hours", "processes", "rate", "writeOff"]);
  assert.equal(calcRecon({ processes: "2.5", hours: 1, rate: 1 }).ok, false);
});

test("cash: normal values, zeros and bad input", () => {
  const r = calcCash({ excess: "2,000,000", yieldPct: "5", cashOuts: "4", cashOutCost: "250", trips: "30", tripCost: "120" });
  assert.ok(r.ok);
  assert.equal(r.value.idleYear, 100000);
  assert.equal(r.value.cashOutYear, 4 * 250 * 12);
  assert.equal(r.value.tripYear, 30 * 120 * 12);
  assert.equal(r.value.totalYear, 100000 + 12000 + 43200);
  assert.equal(r.value.price.monthly, 500);
  const z = calcCash({ excess: 0, yieldPct: 0 });
  assert.ok(z.ok);
  assert.equal(z.value.totalYear, 0);
  const bad = calcCash({ excess: "", yieldPct: "150", trips: "-1", tills: "1.5" });
  assert.equal(bad.ok, false);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["excess", "tills", "trips", "yieldPct"]);
});

test("risk: expected loss, the top risks, empty rows skipped, bad input", () => {
  const r = calcRisk({ risks: [
    { name: "Outage", likelihood: "20", impact: "500,000" },
    { name: "", likelihood: "", impact: "" },
    { name: "Fraud", likelihood: "5", impact: "2,000,000" },
    { name: "Data loss", likelihood: "1", impact: "300000" },
    { name: "Supplier", likelihood: "50", impact: "10000" },
  ] });
  assert.ok(r.ok);
  assert.equal(r.value.rows.length, 4);
  assert.equal(r.value.totalYear, 100000 + 100000 + 3000 + 5000);
  assert.deepEqual(r.value.top.map((x) => x.name), ["Outage", "Fraud", "Supplier"]);
  assert.equal(r.value.price.monthly, 1200);
  const unnamed = calcRisk({ risks: [{ likelihood: 0, impact: 0 }] });
  assert.ok(unnamed.ok);
  assert.equal(unnamed.value.rows[0].name, "Risk 1");
  assert.equal(unnamed.value.totalYear, 0);
  const none = calcRisk({ risks: [{ name: "", likelihood: "", impact: "" }] });
  assert.equal(none.ok, false);
  assert.ok(none.errors.list);
  const bad = calcRisk({ risks: [{ name: "A", likelihood: "120", impact: "-1" }, { name: "B", likelihood: "", impact: "5" }], users: "-3" });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.rows[0].likelihood && bad.errors.rows[0].impact && bad.errors.rows[1].likelihood && bad.errors.users);
});

test("cx: NPS from counts, revenue at risk only with every figure, bad input", () => {
  const r = calcCx({ promoters: "60", passives: "25", detractors: "15", customers: "10,000", revenue: "1,200", leavePct: "20" });
  assert.ok(r.ok);
  assert.equal(r.value.nps, 45);
  assert.equal(r.value.responses, 100);
  assert.equal(r.value.atRiskCustomers, 300);
  assert.equal(r.value.revenueAtRisk, 360000);
  assert.equal(r.value.price.monthly, 249);
  const partial = calcCx({ promoters: 1, passives: 1, detractors: 1, customers: 100 });
  assert.ok(partial.ok);
  assert.equal(partial.value.nps, 0);
  assert.equal(partial.value.revenueAtRisk, null);
  assert.equal(calcCx({ promoters: 0, passives: 0, detractors: 7 }).value.nps, -100);
  assert.equal(calcCx({ promoters: 7, passives: 0, detractors: 0 }).value.nps, 100);
  assert.equal(calcCx({ promoters: 2, passives: 1, detractors: 0 }).value.nps, 66.7);
  const zero = calcCx({ promoters: 0, passives: 0, detractors: 0 });
  assert.equal(zero.ok, false);
  assert.ok(zero.errors.promoters);
  const bad = calcCx({ promoters: "-1", passives: "", detractors: "1.5", leavePct: "101" });
  assert.equal(bad.ok, false);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["detractors", "leavePct", "passives", "promoters"]);
});

test("talent: turnover rate and yearly cost, zeros and bad input", () => {
  const r = calcTalent({ employees: "200", leavers: "30", salary: "40,000", replacePct: "20" });
  assert.ok(r.ok);
  assert.equal(r.value.turnoverPct, 15);
  assert.equal(r.value.costPerLeaver, 8000);
  assert.equal(r.value.totalYear, 240000);
  assert.equal(r.value.price.monthly, 2200);
  const z = calcTalent({ employees: 0, leavers: 0, salary: 0, replacePct: 0 });
  assert.ok(z.ok);
  assert.equal(z.value.turnoverPct, null);
  assert.equal(z.value.totalYear, 0);
  assert.equal(z.value.price.monthly, 1000);
  const bad = calcTalent({ employees: "", leavers: "-4", salary: "x", replacePct: "" });
  assert.equal(bad.ok, false);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["employees", "leavers", "replacePct", "salary"]);
});

// What the pages may and may not do: no network, no storage, no forms that send.
const pages = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(tsx?|css)$/.test(f)) pages.push(p); } };
walk(join(root, "app/calculators"));
walk(join(root, "components/calculators"));
walk(join(root, "lib/calculators"));

test("every calculator page exists, and the sitemap lists them", () => {
  const sitemap = readFileSync(join(root, "app/sitemap.xml"), "utf8");
  for (const p of ["", "/risk", "/cash", "/recon", "/cx", "/talent"]) {
    assert.ok(existsSync(join(root, `app/calculators${p}/page.tsx`)), p || "index");
    assert.ok(sitemap.includes(`<loc>https://explore.pulsus.tech/calculators${p}</loc>`), p || "index");
  }
});

test("the calculators run in the browser alone: no fetch, no storage, no cookies, no form, no outside script", () => {
  assert.ok(pages.length >= 10);
  for (const f of pages) {
    const src = readFileSync(f, "utf8");
    const rel = f.slice(root.length);
    assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/, rel);
    assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB|document\.cookie/, rel);
    assert.doesNotMatch(src, /<form\b|<script\b[^>]*\bsrc=/, rel);
    assert.doesNotMatch(src, /Credit Insight/i, rel);
  }
});

test("every calculator page shows its formula, links its product and plans page, and offers a print", () => {
  const ids = ["risk", "cash", "recon", "cx", "talent"];
  for (const id of ids) {
    const page = readFileSync(join(root, `app/calculators/${id}/page.tsx`), "utf8");
    assert.match(page, /<Calc[A-Z]\w*\s*\/>/, id);
  }
  const shell = readFileSync(join(root, "components/calculators/CalcParts.tsx"), "utf8");
  assert.match(shell, /window\.print\(\)/);
  assert.match(shell, /plan\.plans/);
  assert.match(shell, /plan\.url/);
  assert.match(shell, /not a promise of savings|never a promise of savings/i);
});
