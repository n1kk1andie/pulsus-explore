// Operational Health: from complaints data regulators publish by name and license
// for reuse, and, for US banks, operating signals from FDIC call reports
// (lib/atlas/operational.ts has the method and the sources' licences). Built here,
// not in Pulsus Ops: the score is a public, documented formula with no engine in it.
//
// Two outputs. Public Explore gets lib/atlas/data/operational.json: ANONYMOUS groups
// only (country × sector, and US banks by state), naming no institution. The scores
// by name go only to the Ops checkout given (<ops>/atlas-institutions/operational.json.gz),
// beside its other named tables, which Pulsus Platform serves to signed-in, paying
// members (/api/peers?ops=1). Nothing named is written into Explore.
//
//   node --experimental-strip-types scripts/operational/build.mjs ../ops [--fetch]
//
// --fetch downloads what is missing into data/operational/raw (each file kept as
// the publisher serves it, or the publisher's API answer, trimmed to the fields
// used). Without it, the build reads only what is already there, so the same raw
// files always give the same output. ../ops is a Pulsus Ops checkout: its named
// tables (atlas-institutions/*.json.gz) are the banks and credit unions Explore
// reads, with their official identifiers and total assets; only those used as
// the size measure of a matched institution are copied out.
import { register } from "node:module";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { readXlsx } from "./xlsx.mjs";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const { cfpbIndicators, fcaIndicators, scoreOf, opsGroup, opIndicators, MIN_COMPLAINTS, US_TIMELY_RANGE, US_TIMELY_PERCENTILES, OP_INDICATORS, INDICATORS, GROUP_WEIGHTS, MIN_OP_INDICATORS, OP_SOURCE, OPS_SOURCES } = await import("../../lib/atlas/operational.ts");
import { gzipSync } from "node:zlib";
const { SHOW_MIN, RANK_MIN } = await import("../../lib/atlas/bands.ts");
const { ORG_STATES_SHOWN, ORG_ROLL, ORG_REF, stageMap, flooredRun } = await import("../../lib/atlas/orgHealth.ts");
const H = await import("./history.mjs");
const O = await import("./org.mjs");
const OS = await import("./org-sectors.mjs");

const ROOT = new URL("../../", import.meta.url).pathname;
const RAW = join(ROOT, "data/operational/raw");
const ops = process.argv.slice(2).find((a, k, all) => !a.startsWith("--") && all[k - 1] !== "--per-bank") || "../ops";
const FETCH = process.argv.includes("--fetch");
// --per-bank <file.csv>: also write every US bank's operating signals and score, by name, to a
// file OUTSIDE Explore (for the owner's review). Explore itself publishes only place medians.
const PER_BANK = process.argv.includes("--per-bank") ? process.argv[process.argv.indexOf("--per-bank") + 1] : null;
mkdirSync(join(RAW, "cfpb-records"), { recursive: true });

// The periods: CFPB complaints received over the twelve months to the end of
// Explore's latest quarter; the FCA's latest half-year.
export const CFPB_FROM = "2025-10-01", CFPB_TO = "2026-09-30";   // both inclusive in the CFPB API
const FCA_FILE = "fca-firm-level-complaints-data-2026-h1.xlsx";
const FCA_URL = "https://www.fca.org.uk/publication/data/firm-level-complaints-data-2026-h1.xlsx";
const CFPB_API = "https://www.consumerfinance.gov/data-research/consumer-complaints/search/api/v1/";
const FDIC_API = "https://api.fdic.gov/banks/institutions";

const curl = (url, out, args = []) => execFileSync("curl", ["-sSfL", "-m", "300", ...args, "-o", out, url]);
const getJson = (url) => JSON.parse(execFileSync("curl", ["-sSfL", "-m", "300", url], { maxBuffer: 64 << 20 }).toString("utf8"));
const need = (file, what) => { if (!existsSync(file)) { console.error(`missing ${file}: run with --fetch (${what})`); process.exit(1); } };
const sha = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const q = (o) => new URLSearchParams(o).toString();

// ── raw files ──────────────────────────────────────────────────────────────
const fcaPath = join(RAW, FCA_FILE);
if (FETCH && !existsSync(fcaPath)) curl(FCA_URL, fcaPath);
need(fcaPath, "FCA firm-level complaints data");

const fdicPath = join(RAW, "fdic-banks-10bn.json");
if (FETCH && !existsSync(fdicPath)) {
  const fields = "CERT,NAME,NAMEHCR,RSSDHCR,ASSET,STALP,REPDTE";
  const d = getJson(`${FDIC_API}?${q({ filters: "ACTIVE:1 AND ASSET:[10000000 TO *]", fields, limit: "1000", sort_by: "CERT" })}`);
  writeFileSync(fdicPath, JSON.stringify({ source: "FDIC BankFind Suite API, active institutions with total assets of $10bn or more", query: `${FDIC_API}?filters=ACTIVE:1 AND ASSET:[10000000 TO *]&fields=${fields}`,
    retrieved: new Date().toISOString().slice(0, 10), columns: fields.split(","), rows: d.data.map((x) => fields.split(",").map((k) => x.data[k])) }));
}
need(fdicPath, "FDIC list of $10bn+ banks");

const window = { date_received_min: CFPB_FROM, date_received_max: CFPB_TO };
const listPath = join(RAW, "cfpb-companies.json");
if (FETCH && !existsSync(listPath)) {
  const d = getJson(`${CFPB_API}?${q({ ...window, size: "0" })}`);
  writeFileSync(listPath, JSON.stringify({ source: "CFPB Consumer Complaint Database API: complaints received in the period, by company (the publisher's own counts)",
    query: `${CFPB_API}?${q({ ...window, size: "0" })}`, retrieved: new Date().toISOString().slice(0, 10), meta: { license: d._meta.license, last_updated: d._meta.last_updated },
    total: d.hits.total.value, companies: d.aggregations.company.company.buckets.map((b) => [b.key, b.doc_count]) }));
}
need(listPath, "CFPB company list");

// ── matching: CFPB companies to the banks and credit unions Explore reads ──────
const named = (id) => { const f = join(ops, "atlas-institutions", `${id}.json.gz`); need(f, `Pulsus Ops named table ${id}`); return JSON.parse(gunzipSync(readFileSync(f)).toString("utf8")); };
const banks = named("us-banks"), cus = named("us-credit-unions");
const byCert = new Map(banks.rows.map((r) => [String(r[0]), r]));
const fdic = JSON.parse(readFileSync(fdicPath, "utf8"));
const F = (r) => Object.fromEntries(fdic.columns.map((k, i) => [k, r[i]]));
const big = fdic.rows.map(F);

export const norm = (s) => s.toUpperCase().replace(/&/g, " AND ").replace(/[’'`.,()/-]/g, " ").replace(/\bTHE\b/g, " ")
  .replace(/\bNATIONAL ASSOCIATION\b/g, "NA").replace(/\bN A\b/g, "NA").replace(/\s+/g, " ").trim();
const normCu = (s) => norm(s).replace(/\b(FEDERAL CREDIT UNION|CREDIT UNION|FCU|INC)\b/g, " ").replace(/\s+/g, " ").trim();

// Holding companies the CFPB names, each with the FDIC's identifier (RSSD) for that
// holding company. Kept only when the FDIC shows exactly one active bank of $10bn or
// more under it (the CFPB publishes complaints about banks of that size), and its
// name shares the holding company's first word in the FDIC's records.
export const HOLDING = {
  "JPMORGAN CHASE & CO.": "1039502", "WELLS FARGO & COMPANY": "1120754", "CAPITAL ONE FINANCIAL CORPORATION": "2277860",
  "U.S. BANCORP": "1119794", "SYNCHRONY FINANCIAL": "4504654", "ALLY FINANCIAL INC.": "1562859", "TRUIST FINANCIAL CORPORATION": "1074156",
  "CITIZENS FINANCIAL GROUP, INC.": "1132449", "FIFTH THIRD FINANCIAL CORPORATION": "1070345", "M&T BANK CORPORATION": "1037003",
  "REGIONS FINANCIAL CORPORATION": "3242838", "PINNACLE FINANCIAL PARTNERS, INC.": "6073350", "AXOS FINANCIAL, INC.": "3814310",
  "FIRST CITIZENS BANCSHARES, INC.": "1075612", "CULLEN/FROST BANKERS, INC.": "1102367", "ARVEST BANK GROUP, INC.": "1095674",
  "AMERICAN EXPRESS COMPANY": "1275216", "SANTANDER HOLDINGS USA, INC.": "1239254", "SOFI TECHNOLOGIES, INC.": "5586871",
  "UNITED SERVICES AUTOMOBILE ASSOCIATION": "1447376", "KEYCORP": "1068025", "HSBC NORTH AMERICA HOLDINGS INC.": "1857108",
  "ASSOCIATED BANC-CORP": "1199563", "OLD NATIONAL BANCORP": "1098303", "UMB FINANCIAL CORPORATION": "1049828", "AMERIS BANCORP": "1082067",
  "WSFS FINANCIAL CORPORATION": "3844269", "SOUTHSTATE BANK CORPORATION": "1133437", "TRUSTMARK CORPORATION": "1079562",
  "VALLEY NATIONAL BANCORP": "1048773", "FULTON FINANCIAL CORPORATION": "1117129", "COLUMBIA BANKING SYSTEM, INC.": "2078816",
  "OFG BANCORP": "2490575", "SIMMONS FIRST NATIONAL CORPORATION": "1094828", "BOK FINANCIAL CORP": "1883693", "NORTHWEST BANCSHARES INC": "4122722",
  "Atlantic Union Bankshares, Inc.": "1971693", "BANK OF HAWAII CORPORATION": "1025309", "FIRST INTERSTATE BANCSYSTEM, INC.": "1123670",
  "PROSPERITY BANCSHARES, INC.": "1109599", "RENASANT CORPORATION": "1098844", "NBT BANCORP INC.": "1139279", "TEXAS CAPITAL BANCSHARES, INC.": "2706735",
  "CENTRAL BANCOMPANY, INC": "1094314", "FIRST COMMONWEALTH FINANCIAL CORPORATION": "1071306", "FIRST HAWAIIAN, INC.": "1025608",
  "UNITED BANKSHARES, INC.": "1076217", "FIRST MERCHANTS CORPORATION": "1208559", "BEACON FINANCIAL CORPORATION": "2333663",
  "EASTERN BANKSHARES INC": "1427239", "Glacier Bancorp Inc.": "2003975", "BANNER CORPORATION": "2126977", "INDEPENDENT BANK CORP.": "1136803",
  "FIRST FINANCIAL BANCORP": "1071276", "HOPE BANCORP, INC.": "2961879", "SEACOAST BANKING CORPORATION OF FLORIDA": "1085013",
  "HOME BANCSHARES, INC.": "1491409", "WESTERN ALLIANCE BANCORPORATION": "2349815", "CUSTOMERS BANCORP, INC": "4284536",
  // Two or more $10bn banks under one holding company: not matched (the rule below drops them).
  "BANK OF NEW YORK MELLON CORPORATION, THE": "3587146", "TD BANK US HOLDING COMPANY": "1238565", "CHARLES SCHWAB CORPORATION, THE": "1026632",
};
/** Names the CFPB uses for a bank itself, differing from its FDIC legal name by more than punctuation. */
export const SAME_BANK = { "ZIONS BANCORPORATION": { cert: "2270", why: "the bank's legal name, Zions Bancorporation, N.A., without “N.A.”" } };

const cfpbList = JSON.parse(readFileSync(listPath, "utf8"));
const matches = new Map();   // key → { kind, id, listedAs[], match }
const addMatch = (key, m, company) => { const x = matches.get(key); if (x) x.listedAs.push(company); else matches.set(key, { ...m, listedAs: [company] }); };
const rejected = [];
const joinInitials = (s) => s.replace(/\b(\w) (?=\w\b)/g, "$1");   // "U S BCORP" → "US BCORP"
const firstWord = (s) => joinInitials(norm(s)).split(" ").find((w) => w.length > 1) || "";
for (const [company] of cfpbList.companies) {
  const n = norm(company);
  // A bank, by its own legal name: unique among the FDIC's $10bn+ banks, and read by Explore.
  const same = big.filter((b) => norm(b.NAME) === n);
  if (same.length === 1 && byCert.has(String(same[0].CERT))) { addMatch(`us-bank-${same[0].CERT}`, { kind: "bank", id: String(same[0].CERT), match: "Same legal name as the FDIC-insured bank" }, company); continue; }
  if (SAME_BANK[company] && byCert.has(SAME_BANK[company].cert)) { addMatch(`us-bank-${SAME_BANK[company].cert}`, { kind: "bank", id: SAME_BANK[company].cert, match: `Published under ${SAME_BANK[company].why}` }, company); continue; }
  if (HOLDING[company]) {
    const under = big.filter((b) => String(b.RSSDHCR) === HOLDING[company]);
    const word = firstWord(company);
    if (under.length !== 1) { rejected.push([company, `${under.length} banks of $10bn or more under the holding company`]); continue; }
    if (!` ${joinInitials(norm(under[0].NAMEHCR))} `.includes(` ${word} `)) { rejected.push([company, `holding company name does not match the FDIC's (${under[0].NAMEHCR})`]); continue; }
    if (!byCert.has(String(under[0].CERT))) { rejected.push([company, "bank not read by Explore"]); continue; }
    addMatch(`us-bank-${under[0].CERT}`, { kind: "bank", id: String(under[0].CERT), match: `Published under its holding company, ${under[0].NAMEHCR} (FDIC holding company RSSD ${HOLDING[company]}), whose only bank of $10bn or more this is` }, company);
    continue;
  }
  // A credit union, by name: unique among the NCUA's credit unions of $10bn or more that Explore reads.
  if (/CREDIT UNION/i.test(company)) {
    const c = normCu(company);
    const hit = cus.rows.filter((r) => r[5] >= 10000 && normCu(r[1]) === c);
    if (hit.length === 1) addMatch(`us-cu-${hit[0][0]}`, { kind: "cu", id: String(hit[0][0]), match: "Same name as the NCUA-insured credit union" }, company);
  }
}
for (const [company, why] of rejected) console.log(`  not matched: ${company} (${why})`);

// ── each matched company's counts, from the CFPB (cached) ───────────────────────
const aggPath = join(RAW, "cfpb-aggregates.json");
const aggs = existsSync(aggPath) ? JSON.parse(readFileSync(aggPath, "utf8")) : { source: "CFPB Consumer Complaint Database API: each matched company's complaints in the period, counted by the publisher", window, retrieved: null, companies: {} };
const wanted = [...matches.values()].flatMap((m) => m.listedAs);
for (const company of wanted) {
  if (aggs.companies[company]) continue;
  if (!FETCH) { console.error(`missing CFPB counts for ${company}: run with --fetch`); process.exit(1); }
  const d = getJson(`${CFPB_API}?${q({ ...window, company, size: "0" })}`);
  const b = (k) => Object.fromEntries(d.aggregations[k][k].buckets.map((x) => [x.key, x.doc_count]));
  aggs.companies[company] = { total: d.hits.total.value, timely: b("timely"), company_response: b("company_response") };
  aggs.retrieved = new Date().toISOString().slice(0, 10);
}
writeFileSync(aggPath, JSON.stringify(aggs, null, 0));

// A few companies' complaint records themselves, so the tests can count them again
// from the records and check the publisher's totals (tests/operational.test.mjs).
export const RECORD_FIXTURES = ["HANCOCK WHITNEY BANK", "BANK OZK", "GLOBAL CREDIT UNION", "BUSEY BANK"];
const FIELDS = ["complaint_id", "date_received", "company", "product", "timely", "company_response", "submitted_via"];
for (const company of RECORD_FIXTURES) {
  const f = join(RAW, "cfpb-records", `${company.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`);
  if (existsSync(f) || !FETCH) continue;
  const d = getJson(`${CFPB_API}?${q({ ...window, company, size: "1000", sort: "created_date_desc", no_aggs: "true" })}`);
  if (d.hits.hits.length !== d.hits.total.value) throw new Error(`${company}: ${d.hits.hits.length} of ${d.hits.total.value} records`);
  const esc = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  writeFileSync(f, [FIELDS.join(","), ...d.hits.hits.map((h) => FIELDS.map((k) => esc(h._source[k])).join(","))].join("\n") + "\n");
}

// ── US institutions ────────────────────────────────────────────────────────────
const period = "Complaints received 1 October 2025 to 30 September 2026";
const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");
const institutions = [];
for (const [key, m] of matches) {
  const row = m.kind === "bank" ? byCert.get(m.id) : cus.rows.find((r) => String(r[0]) === m.id);
  const c = { total: 0, timelyYes: 0, timelyNo: 0, relief: 0, inProgress: 0 };
  for (const name of m.listedAs) {
    const a = aggs.companies[name];
    c.total += a.total; c.timelyYes += a.timely.Yes || 0; c.timelyNo += a.timely.No || 0;
    c.relief += (a.company_response["Closed with monetary relief"] || 0) + (a.company_response["Closed with non-monetary relief"] || 0);
    c.inProgress += a.company_response["In progress"] || 0;
  }
  // The size measure at the end of the complaints period: for banks, the FDIC's total assets at
  // 30 September 2026 (the raw FDIC list, as retrieved; the named table moves on each quarter); for
  // credit unions, the NCUA's, from the named table (its latest quarter, June 2026).
  const fdicRow = m.kind === "bank" ? big.find((b) => String(b.CERT) === m.id) : null;
  const assets = fdicRow ? fdicRow.ASSET / 1000 : row[5];
  const sizeAt = fdicRow ? `FDIC, ${fdicRow.REPDTE.slice(6)}-${fdicRow.REPDTE.slice(0, 2)}` : `NCUA, ${cus.asOf}`;
  const ind = cfpbIndicators(c, assets);
  institutions.push({
    // A credit union by the full name the CFPB publishes (the NCUA tables shorten it: "PENTAGON").
    key, name: (m.kind === "cu" ? m.listedAs[0] : String(row[1])).replace(/\s+/g, " ").trim(), listedAs: m.listedAs, match: m.match, country: "840",
    sector: m.kind === "bank" ? "banks" : "credit-unions", idKind: m.kind === "bank" ? "FDIC certificate" : "NCUA charter", id: m.id,
    source: "cfpb", period, complaints: c.total,
    size: { label: "Total assets", value: Math.round(assets), unit: "USD millions", source: sizeAt },
    ind: Object.fromEntries(Object.entries(ind).filter(([, v]) => v !== undefined)),
    context: [
      { label: "Complaints received", value: c.total.toLocaleString("en-US") },
      { label: "Closed with relief (monetary or other)", value: pct(c.relief, c.total) },
      ...(c.inProgress ? [{ label: "Still in progress", value: c.inProgress.toLocaleString("en-US") }] : []),
    ],
  });
}

// ── US banks: operating signals, from the FDIC's call report data ──────────────
// Every bank Explore reads (the Ops named table: FDIC-insured, a full five-year record), at
// the table's latest quarter and the same quarter a year earlier. The figures are public by
// name, but Explore publishes only place medians here: no bank outside the named list above
// is named (a decision for the owner; see /methodology).
const OP_NOW = `${banks.asOf.replace("-", "")}30`, OP_THEN = `${Number(OP_NOW.slice(0, 4)) - 1}${OP_NOW.slice(4)}`;
const OP_FIELDS = ["CERT", "REPDTE", "NUMEMP", "ASTEMPM", "OFFDOM", "COREDEP", "ASSET"];
const opFile = `fdic-operating-${banks.asOf}.json`, opPath = join(RAW, opFile);
if (FETCH && !existsSync(opPath)) {
  const rows = [];
  for (const d of [OP_THEN, OP_NOW]) {
    const r = getJson(`https://api.fdic.gov/banks/financials?${q({ filters: `REPDTE:${d}`, fields: OP_FIELDS.join(","), limit: "10000", format: "json" })}`);
    if (r.data.length !== r.meta.total) throw new Error(`FDIC ${d}: ${r.data.length} of ${r.meta.total}`);
    rows.push(...r.data.map((x) => OP_FIELDS.map((k) => x.data[k] ?? null)));
  }
  writeFileSync(opPath, JSON.stringify({ source: "FDIC BankFind Suite API, /banks/financials: every filer, two quarters", query: `https://api.fdic.gov/banks/financials?filters=REPDTE:${OP_THEN} | REPDTE:${OP_NOW}&fields=${OP_FIELDS.join(",")}`,
    retrieved: new Date().toISOString().slice(0, 10), columns: OP_FIELDS, rows }));
}
need(opPath, "FDIC operating fields");
const OP_FROM = `${OP_THEN.slice(0, 4)}-${String(Number(OP_THEN.slice(4, 6)) + 1).padStart(2, "0")}-01`, OP_TO = `${OP_NOW.slice(0, 4)}-${OP_NOW.slice(4, 6)}-${OP_NOW.slice(6)}`;
const brFile = `fdic-branch-changes-${banks.asOf}.json`, brPath = join(RAW, brFile);
if (FETCH && !existsSync(brPath)) {
  const F2 = ["CERT", "CHANGECODE", "EFFDATE"];
  const r = getJson(`https://api.fdic.gov/banks/history?${q({ filters: `CHANGECODE:(711 OR 721) AND EFFDATE:[${OP_FROM} TO ${OP_TO}]`, fields: F2.join(","), limit: "10000", sort_by: "EFFDATE", format: "json" })}`);
  if (r.data.length !== r.meta.total) throw new Error(`FDIC history: ${r.data.length} of ${r.meta.total}`);
  writeFileSync(brPath, JSON.stringify({ source: "FDIC BankFind Suite API, /banks/history: branch openings (711) and closings (721) in the year", query: `https://api.fdic.gov/banks/history?filters=CHANGECODE:(711 OR 721) AND EFFDATE:[${OP_FROM} TO ${OP_TO}]&fields=${F2.join(",")}`,
    retrieved: new Date().toISOString().slice(0, 10), columns: F2, rows: r.data.map((x) => [x.data.CERT, x.data.CHANGECODE, String(x.data.EFFDATE).slice(0, 10)]) }));
}
need(brPath, "FDIC branch openings and closings");
const opRaw = JSON.parse(readFileSync(opPath, "utf8"));
const fdicAt = { [OP_NOW]: new Map(), [OP_THEN]: new Map() };
for (const r of opRaw.rows) { const o = Object.fromEntries(opRaw.columns.map((k, i) => [k, r[i]])); const d = String(o.REPDTE).replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3$1$2"); fdicAt[d]?.set(String(o.CERT), o); }
const brRaw = JSON.parse(readFileSync(brPath, "utf8"));
const moves = new Map();   // cert → { opened, closed }
for (const [cert, code] of brRaw.rows) { const m = moves.get(String(cert)) || { opened: 0, closed: 0 }; if (code === 711) m.opened++; else if (code === 721) m.closed++; moves.set(String(cert), m); }
const longDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const opPeriod = `Year to ${longDay(OP_TO)}`;
const opOf = (cert) => {
  const now = fdicAt[OP_NOW].get(cert); if (!now) return undefined;
  const x = opIndicators(now, fdicAt[OP_THEN].get(cert));
  if (!x.band) return undefined;
  const mv = moves.get(cert) || { opened: 0, closed: 0 };
  return { period: opPeriod, band: x.band, ind: x.ind, ...(x.astempm !== undefined ? { astempm: x.astempm } : {}), opened: mv.opened, closed: mv.closed };
};
for (const i of institutions) if (i.sector === "banks" && i.country === "840") { const op = opOf(i.id); if (op) i.op = op; }
// Every bank Explore reads: its Operational Health (with complaints, for the named banks that have them).
const namedByCert = new Map(institutions.filter((i) => i.sector === "banks" && i.country === "840").map((i) => [i.id, i]));
const usBankRows = banks.rows.map((r) => {
  const cert = String(r[0]), named = namedByCert.get(cert);
  const op = named ? named.op : opOf(cert);
  const s = named ? scoreOf(named) : scoreOf({ source: "cfpb", complaints: 0, ind: {}, op });
  return { cert, name: r[1], region: r[2], op, s };
});
const med = (xs) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b), n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
// Each basis on its own, never blended into one headline (QA, 14 Dec 2026, for the owner): the
// complaints group's scores (the banks with complaints data) and the operating group's (every bank
// with enough FDIC signals). A count and a median each; under SHOW_MIN, the count alone.
const basisOf = (xs) => { const v = xs.filter(Number.isFinite); return v.length < SHOW_MIN ? { n: v.length, hidden: true } : { n: v.length, median: Math.round(med(v)) }; };
const usGroup = (rows) => {
  const scored = rows.filter((r) => r.s.score !== null);
  const opened = rows.reduce((t, r) => t + (r.op?.opened || 0), 0), closed = rows.reduce((t, r) => t + (r.op?.closed || 0), 0);
  const bases = { complaints: basisOf(rows.map((r) => r.s.complaints.score)), operating: basisOf(rows.map((r) => r.s.operating.score)) };
  if (scored.length < SHOW_MIN) return { n: scored.length, read: rows.length, hidden: true, ...bases };
  const ind = {};
  for (const d of OP_INDICATORS) { const m = med(scored.map((r) => r.op?.ind[d.id])); if (m !== null) ind[d.id] = d.id === "ape" ? Math.round(m * 1000) / 1000 : Math.round(m * 10) / 10; }
  const a = med(scored.map((r) => r.op?.astempm));
  return { n: scored.length, read: rows.length, hidden: false, median: Math.round(med(scored.map((r) => r.s.score))), withComplaints: scored.filter((r) => r.s.basis === "both").length,
    ...bases, ind, ...(a !== null ? { astempm: Math.round(a * 100) / 100 } : {}), opened, closed };
};
const usBanks = { period: opPeriod, asOf: banks.asOf, national: usGroup(usBankRows), regions: {} };
for (const k of [...new Set(usBankRows.map((r) => r.region))].sort()) usBanks.regions[k] = usGroup(usBankRows.filter((r) => r.region === k));
if (PER_BANK) {
  const esc = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const head = ["cert", "name", "state", "basis", "score", "operating", "complaints", ...OP_INDICATORS.map((d) => d.id), "astempm", "band", "opened", "closed"];
  writeFileSync(PER_BANK, [head.join(","), ...usBankRows.map((r) => [r.cert, r.name, r.region, r.s.basis ?? "", r.s.score ?? "", r.s.operating.score ?? "", r.s.complaints.score ?? "",
    ...OP_INDICATORS.map((d) => r.op?.ind[d.id] ?? ""), r.op?.astempm ?? "", r.op?.band ?? "", r.op?.opened ?? "", r.op?.closed ?? ""].map(esc).join(","))].join("\n") + "\n");
}

// ── UK institutions: the FCA's firm-level file ─────────────────────────────────
const X = readXlsx(fcaPath);
const sheet = (name) => { const [h, ...rows] = X[name]; return { h, by: new Map(rows.filter((r) => r[0]).map((r) => [String(r[0]).trim(), r])) }; };
const opened = sheet("Opened"), closed = sheet("Closed"), w3 = sheet("Percentage within 3 days"), w8 = sheet("Percentage after 3 days, within"), up = sheet("Percentage upheld"), prov = sheet("Context - Provision");
const PRODUCTS = ["Banking and credit cards", "Decumulation & pensions", "Home finance", "Insurance & pure protection", "Investments"];
const at = (s, firm, colName) => { const r = s.by.get(firm); if (!r) return null; const i = s.h.indexOf(colName); const v = r[i]; return typeof v === "number" ? v : null; };
const frn = new Map(X["Trading Names"].slice(1).filter((r) => r[0]).map((r) => [String(r[0]).trim().toUpperCase(), r[1]]));
// Which firms are banks and which insurers: by name, and for insurers by where their complaints are.
const BANK = /\bbank\b|building society|\bbanking\b/i;
const BANK_ALSO = ["Santander UK Plc", "Coutts & Company"];   // banks whose names do not say so
const INSURER = /insurance|assurance|underwriting|\blife\b|friendly society/i;
for (const [firm, r] of opened.by) {
  const o = Object.fromEntries(PRODUCTS.map((p) => [p, at(opened, firm, p) ?? 0]));
  const total = at(opened, firm, "Grand Total") ?? 0;
  const insShare = total ? ((o["Insurance & pure protection"] || 0) + (o["Decumulation & pensions"] || 0)) / total : 0;
  const sector = INSURER.test(firm) && insShare >= 0.5 ? "insurance" : (BANK.test(firm) || BANK_ALSO.includes(firm)) && !INSURER.test(firm) ? "banks" : null;
  if (!sector) continue;
  const per1000 = Object.fromEntries(PRODUCTS.map((p) => [p, at(prov, firm, p)]).filter(([, v]) => v !== null && v > 0));
  // The upheld rate is kept beside the score, for information only: not one of its indicators.
  const { upheld, ...ind } = fcaIndicators({ totalOpened: total, within3: at(w3, firm, "Grand Total"), after3within8: at(w8, firm, "Grand Total"), upheld: at(up, firm, "Grand Total"), per1000, opened: o });
  const id = frn.get(firm.toUpperCase());
  const closedN = at(closed, firm, "Grand Total");
  const w3v = at(w3, firm, "Grand Total");
  institutions.push({
    key: `uk-fca-${id ?? firm.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name: firm, listedAs: [firm], match: "Named by the FCA (its firm-level data)", country: "826", sector,
    idKind: id ? "FCA firm reference number" : "FCA firm-level data", id: id ? String(id) : "", group: r[1] && r[1] !== "NO GROUP" ? String(r[1]) : undefined,
    source: "fca", period: `Reporting period ${String(r[3]).replace(" to ", " to ")}`, complaints: total,
    ...(Object.keys(per1000).length ? { size: { label: "accounts or policies, as implied by the FCA’s context data", value: Math.round((Object.entries(per1000).reduce((t, [p, v]) => t + (o[p] / v) * 1000, 0))), unit: "accounts", source: "FCA, 2026 H1" } } : {}),
    ind: Object.fromEntries(Object.entries(ind).filter(([, v]) => v !== undefined)),
    ...(upheld !== undefined ? { upheld } : {}),
    context: [
      { label: "Complaints opened", value: total.toLocaleString("en-US") },
      ...(closedN !== null ? [{ label: "Complaints closed", value: closedN.toLocaleString("en-US") }] : []),
      ...(w3v !== null ? [{ label: "Closed within 3 days", value: `${(w3v * 100).toFixed(1)}%` }] : []),
    ],
  });
}
institutions.sort((a, b) => a.country.localeCompare(b.country) || a.name.localeCompare(b.name));

// ── where they stand: each institution's own run of readings, through the engine ──────
// Each scored institution's Operational Health rebuilt period by period with today's formula
// (history.mjs), then read by the SAME engine Organisational Health uses, from the Ops checkout
// given (scripts/atlas/lib.mjs: readInstitution, statesOf, statesOk, MIN_GROUP): its life state now
// and its outlook for the next reading. Only counts per state and the average outlook are kept, for
// groups of MIN_GROUP (20) or more, each basis on its own (complaints data; operating signals).
const engine = await import(pathToFileURL(join(resolve(ops), "scripts/atlas/lib.mjs")).href);
const histFiles = H.fetchHistory({ RAW, FETCH, getJson, curl, q, wanted });
for (const f of [H.FDIC_HIST_FILE, H.CFPB_HIST_FILE, ...H.FCA_HALVES.map(H.fcaFile)]) need(join(RAW, f), "Operational Health history");
const fdicHist = H.fdicHistory(RAW);
const cfpbHist = JSON.parse(readFileSync(join(RAW, H.CFPB_HIST_FILE), "utf8"));
const check = { op: [0, 0], c: [0, 0], uk: [0, 0] };   // [same as today's score at the latest period, different]
for (const r of usBankRows) {
  if (r.s.operating.score !== null) {
    const ser = H.operatingSeries(fdicHist, r.cert);
    check.op[ser[H.OP_PERIODS.at(-1)] === r.s.operating.score ? 0 : 1]++;
    // The states: from the rolling four-quarter average of each signal, with a buffer (history.mjs, OP_ROLL and OP_BUFFER).
    const smooth = H.operatingSeriesRolling(fdicHist, r.cert);
    r.opSer = smooth; r.opRun = Object.keys(smooth).length;
    r.opLives = H.lifeRun(engine, smooth, H.OP_PERIODS, H.OP_PERIODS[H.OP_ROLL - 1], H.OP_BUFFER);
    r.opLife = r.opLives[H.OP_PERIODS.at(-1)] ?? null;
  }
  const nb = namedByCert.get(r.cert);
  if (nb && r.s.complaints.score !== null) {
    const { series: ser } = H.complaintsSeries(cfpbHist, fdicHist, r.cert, nb.listedAs);
    const same = ser[H.CFPB_PERIODS.at(-1)] === r.s.complaints.score;
    check.c[same ? 0 : 1]++;
    if (!same) console.log(`  complaints history: latest window re-read ${ser[H.CFPB_PERIODS.at(-1)] ?? "—"} against today's ${r.s.complaints.score} for one bank (the CFPB's counts move a little as complaints are added or removed); today's reading is used`);
    // The latest period is today's published reading (from the counts the live figure was built from).
    ser[H.CFPB_PERIODS.at(-1)] = r.s.complaints.score;
    r.cSer = ser; r.cRun = Object.keys(ser).length; r.cLife = H.lifeOf(engine, ser, H.CFPB_PERIODS);
  }
}
const ukHist = H.ukHistory(RAW);
const UK_PERIODS = H.FCA_HALVES.map(H.halfPeriod);
for (const i of institutions.filter((x) => x.country === "826")) {
  const s = scoreOf(i).complaints.score; if (s === null) continue;
  const h = ukHist.get(H.firmKey(i.name)); const ser = h ? { ...h.series } : {};
  check.uk[ser[UK_PERIODS.at(-1)] === s ? 0 : 1]++;
  ser[UK_PERIODS.at(-1)] = s;
  i.ser = ser; i.run = Object.keys(ser).length; i.life = H.lifeOf(engine, ser, UK_PERIODS);
}
const lifeOn = (basis, rows) => { if (!basis || basis.hidden) return; const l = H.lifeGroup(engine, rows); if (l) basis.life = l; };
lifeOn(usBanks.national.complaints, usBankRows.map((r) => r.cLife));
lifeOn(usBanks.national.operating, usBankRows.map((r) => r.opLife));
for (const [k, g] of Object.entries(usBanks.regions)) { const rs = usBankRows.filter((r) => r.region === k); lifeOn(g.complaints, rs.map((r) => r.cLife)); lifeOn(g.operating, rs.map((r) => r.opLife)); }
// ── Organisational Health (US banks): momentum minus disorder, each bank every quarter, and its stage ──────────
// lib/atlas/orgHealth.ts has the method (the one definition, shared with scripts/operational/backtest-oos.mjs): inputs
// read against a fixed reference, stages from the rolling four-quarter average of each bank's readings mapped onto the
// engine's levels (stageMap), with the same buffer as the operating states (history.mjs).
const effHist = O.fetchEfficiency({ RAW, FETCH, getJson, q });
need(join(RAW, O.EFF_FILE), "FDIC efficiency, loan quality and capital history");
const orgRaw = O.rawInputs(fdicHist, effHist, cfpbHist, usBankRows.map((r) => ({ cert: r.cert, listedAs: namedByCert.get(r.cert)?.listedAs })));
const orgSeries = O.scoreSeries(orgRaw);
const ORG_NOW = O.ORG_PERIODS.at(-1);
for (const r of usBankRows) {
  const ser = orgSeries.get(r.cert); if (!ser || !Number.isFinite(ser[ORG_NOW])) continue;
  r.org = ser[ORG_NOW]; r.orgSer = ser;
  const sm = O.rolling(ser, O.ORG_PERIODS);
  const mapped = Object.fromEntries(Object.entries(sm).map(([p, v]) => [p, Math.round(stageMap(v))]));
  // The stage shown: the engine's, with the floor from each quarter's own reading (orgHealth.ts, ORG_STAGE_FLOOR).
  // The outlook: learned from US banks' own stage history (lib/atlas/outlook.ts), read from the stage shown.
  const engineLives = H.lifeRun(engine, mapped, O.ORG_PERIODS, O.ORG_PERIODS[ORG_ROLL - 1], H.OP_BUFFER);
  r.orgLives = H.trainedLives(engine, flooredRun(engineLives, ser), engineLives, mapped, O.ORG_PERIODS, "us-banks");
  r.orgLife = r.orgLives[ORG_NOW] ?? null;
}
console.log(`outlook: the engine's own outlook given back by the Δ read here at ${H.outlookCheck.same} of ${H.outlookCheck.same + H.outlookCheck.different} US banks (the others: a stage held by the buffer)`);
const orgPersist = H.persistence(usBankRows.map((r) => r.orgLives), O.ORG_PERIODS).slice(-4);
// History: every FDIC-insured bank that reported, including ones that later closed, merged or failed, each read the same way
// (momentum alone: complaints are matched for today's banks only), and placed where it was at its last insured report.
const places = O.fetchPlaces({ RAW, FETCH, getJson, q });
need(join(RAW, O.PLACES_FILE), "FDIC filers' states and insurance, by quarter");
const todayCerts = new Set(usBankRows.map((r) => r.cert));
const pastBanks = [...places].filter(([cert]) => !todayCerts.has(cert)).map(([cert, x]) => ({ cert, region: x.state }));
const pastSeries = O.scoreSeries(O.rawInputs(fdicHist, effHist, cfpbHist, pastBanks.map((b) => ({ cert: b.cert }))));
const pastRows = pastBanks.map((b) => ({ ...b, orgSer: pastSeries.get(b.cert) })).filter((b) => b.orgSer);
console.log(`  history: ${pastRows.length} more FDIC-insured banks that reported in the window but are not read today (closed, merged, failed or newly chartered)`);
const orgGroup = (rows, past = []) => {
  const v = rows.map((r) => r.org).filter(Number.isFinite);
  const g = v.length < SHOW_MIN ? { n: v.length, hidden: true } : { n: v.length, median: Math.round(med(v)) };
  if (!g.hidden) {
    // Each quarter's median reading, for the map's timeline and the cards' line: every bank that reported that quarter
    // (today's and those that later closed, merged or failed), with their count; the latest quarter is today's figure.
    g.trend = O.historyTrend(rows, past, O.ORG_PERIODS, ORG_NOW, SHOW_MIN, med);
    // The stages are measured always (the console shows them), published when ORG_STATES_SHOWN.
    const l = H.lifeGroup(engine, rows.map((r) => r.orgLife)); if (l) Object.defineProperty(g, "life", { value: l, enumerable: ORG_STATES_SHOWN });
  }
  return g;
};
const orgUs = { asOf: ORG_NOW, national: orgGroup(usBankRows, pastRows), regions: {} };
for (const k of Object.keys(usBanks.regions)) orgUs.regions[k] = orgGroup(usBankRows.filter((r) => r.region === k), pastRows.filter((r) => r.region === k));
// Each input's national median today, and how many banks have it (for the methodology).
{
  const m = [...orgRaw.get(ORG_NOW).values()];
  orgUs.inputs = Object.fromEntries(["growth", "efficiency", "loanQuality", "capital", "complaints"].map((id) => { const xs = m.map((x) => x[id]).filter(Number.isFinite); const x = med(xs); return [id, { n: xs.length, median: x === null ? null : Math.round(x * 100) / 100 }]; }));
  // The complaints reference (lib/atlas/orgHealth.ts, ORG_REF.complaints): the matched banks' complaints, Q4 2012 – Q4 2014, log scale.
  const ref = O.complaintsReference({ RAW, FETCH, getJson, q, banks: usBankRows.map((r) => ({ cert: r.cert, listedAs: namedByCert.get(r.cert)?.listedAs })) });
  for (const f of [O.REF_CFPB_FILE, O.REF_FDIC_FILE]) need(join(RAW, f), "the complaints reference, 2012–2014");
  console.log(`  complaints reference (log10 per $1bn, Q4 2012 – Q4 2014): ${ref.bankQuarters} bank-quarters, ${ref.banks} banks · median ${ref.median.toFixed(5)}, spread ${ref.scale.toFixed(5)} (in use: ${JSON.stringify(ORG_REF.complaints)})`);
}
orgUs.persistence = orgPersist;
orgUs.history = { from: O.ORG_PERIODS[ORG_ROLL - 1], to: ORG_NOW, rolling: ORG_ROLL, buffer: H.OP_BUFFER };
// US credit unions and hospitals: the same score, momentum alone, each with its own inputs and reference (org-sectors.mjs).
orgUs.sectors = OS.buildSectors({ RAW, FETCH, ops: resolve(ops), engine, layers: Object.fromEntries(["us-credit-unions", "us-hospitals"].map((id) => [id, JSON.parse(readFileSync(join(ROOT, "lib/atlas/data", `${id}.json`), "utf8"))])) });
console.log(`outlook check, every sector: ${JSON.stringify(H.outlookCheck)}`);
// Explore's extras (scripts/operational/org.mjs, orgExtras): why each place's reading moved, and the spread of today's
// readings as percentile points for the score tool. Aggregates only; written beside operational.json.
const orgExtras = O.orgExtras({ orgRaw, rows: usBankRows, pastRows, now: ORG_NOW, fdic: fdicHist, groups: orgUs, min: SHOW_MIN, rank: RANK_MIN, med });
orgExtras.sectors = OS.sectorsWhy(orgUs.sectors);
writeFileSync(join(ROOT, "lib/atlas/data/org-extras.json"), JSON.stringify(orgExtras));
console.log(`  extras: why it moved for ${1 + Object.keys(orgExtras.why.regions).length} places · spread for the US, ${Object.keys(orgExtras.dist.states).length} states, ${Object.keys(orgExtras.dist.sizes).length} size bands`);

// How steady the operating states are: of the banks with a state at both of two consecutive quarter ends, how many kept it
// (the last four quarters). Published as counts, beside the method.
const opPersist = H.persistence(usBankRows.map((r) => r.opLives), H.OP_PERIODS).slice(-4);
const history = {
  engine: "The same engine and states as Organisational Health (Pulsus Ops), reading each institution's own run of scores",
  complaints: { from: H.CFPB_PERIODS[0], to: H.CFPB_PERIODS.at(-1), cadence: "quarterly", what: "CFPB complaints received over the 12 months to each quarter's end" },
  operating: { from: H.OP_PERIODS[H.OP_ROLL - 1], to: H.OP_PERIODS.at(-1), cadence: "quarterly", what: "FDIC call report data, each quarter against the same quarter a year earlier, each signal averaged over four quarters (rolling each quarter)",
    rolling: H.OP_ROLL, buffer: H.OP_BUFFER, persistence: opPersist },
  uk: { from: UK_PERIODS[0], to: UK_PERIODS.at(-1), cadence: "half-yearly", what: "FCA firm-level complaints data, each half-year's file" },
};

// ── write ──────────────────────────────────────────────────────────────────────
const raw = {};
for (const f of [FCA_FILE, "fdic-banks-10bn.json", "cfpb-companies.json", "cfpb-aggregates.json", opFile, brFile, ...histFiles.filter((f) => f !== FCA_FILE), O.EFF_FILE, O.REF_CFPB_FILE, O.REF_FDIC_FILE, O.PLACES_FILE, OS.NCUA_FILE, OS.HCRIS_FILE]) raw[f] = sha(join(RAW, f));
const built = new Date().toISOString().slice(0, 10);
// Public: anonymous groups only. Each country's sectors, and "all", where complaints data covers some institutions.
const groups = {};
for (const c of ["840", "826"]) {
  const here = institutions.filter((i) => i.country === c);
  if (!here.length) continue;
  groups[c] = {};
  for (const s of [...new Set(here.map((i) => i.sector)), "all"]) {
    const g = opsGroup(institutions, c, s);
    const rows = here.filter((i) => s === "all" || i.sector === s).map((i) => scoreOf(i)).filter((x) => x.score !== null);
    groups[c][s] = { ...g, source: here[0].source, ...(g.hidden ? {} : { both: rows.filter((x) => x.basis === "both").length, operatingOnly: rows.filter((x) => x.basis === "operating").length }) };
  }
}
// US banks: every bank Explore reads, not only those with complaints data (most are scored on
// operating signals alone); "all" adds the US credit unions with complaints data. The complaints
// indicators' medians stay those of the banks scored on complaints.
if (groups["840"]) {
  const cuRows = institutions.filter((i) => i.country === "840" && i.sector === "credit-unions").map((i) => scoreOf(i));
  const groupOf = (ss, read, base) => {
    const sc = ss.filter((x) => x.score !== null);
    if (sc.length < SHOW_MIN) return { n: sc.length, listed: read, hidden: true, source: "cfpb" };
    return { ...base, n: sc.length, listed: read, hidden: false, median: Math.round(med(sc.map((x) => x.score))), source: "cfpb",
      both: sc.filter((x) => x.basis === "both").length, operatingOnly: sc.filter((x) => x.basis === "operating").length };
  };
  const bankS = usBankRows.map((r) => r.s);
  groups["840"].banks = groupOf(bankS, usBankRows.length, { ind: groups["840"].banks?.ind });
  groups["840"].all = groupOf([...bankS, ...cuRows], usBankRows.length + cuRows.length, { ind: groups["840"].all?.ind });}
// The headline figure each country shows on the front page: complaints data only, so the US
// reads on the same basis as the UK (the operating signals sit on the US state cards instead).
// QA, 14 Dec 2026, for the owner: banks scored on operating signals alone read far higher, and
// would otherwise move the US headline from the mid-70s to the mid-90s.
for (const c of Object.keys(groups)) {
  for (const s of Object.keys(groups[c])) {
    const cs = institutions.filter((i) => i.country === c && (s === "all" || i.sector === s)).map((i) => scoreOf(i).complaints.score).filter((x) => x !== null);
    groups[c][s].complaintsBasis = cs.length < SHOW_MIN ? { n: cs.length, hidden: true } : { n: cs.length, median: Math.round(med(cs)) };
  }
}

// Where they stand, on the country groups' complaints basis: US banks (the national block above) and the UK's groups.
if (groups["840"]?.banks?.complaintsBasis && usBanks.national.complaints.life) groups["840"].banks.complaintsBasis.life = usBanks.national.complaints.life;
for (const s of Object.keys(groups["826"] || {})) lifeOn(groups["826"][s].complaintsBasis, institutions.filter((i) => i.country === "826" && (s === "all" || i.sector === s)).map((i) => i.life));
const out = { built, cfpbWindow: [CFPB_FROM, CFPB_TO], cfpbLicenceInApi: cfpbList.meta.license, raw, groups, usBanks, history, org: orgUs };
writeFileSync(join(ROOT, "lib/atlas/data/operational.json"), JSON.stringify(out));
// The stage log: today's group stage counts (hospitals: score bands), appended; past entries are never rewritten.
const SL = await import("./stage-log.mjs");
const slog = SL.appendStageLog(built, orgUs);
console.log(`  stage log: ${slog.added ? `added ${built}` : `${built} already there, kept`} · ${slog.log.entries.length} entries`);
// Named: for Pulsus Platform members only, written into the Ops checkout (never into Explore).
// Every institution with its published figures and its score; every other US bank Explore
// reads with its operating signals and score ("operating data only").
const r1n = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);
const scoredRow = (s) => ({ score: s.score, basis: s.basis, complaintsScore: s.complaints.score, operatingScore: s.operating.score, reason: s.score === null ? (s.complaints.reason || s.operating.reason || null) : null,
  parts: [...s.complaints.parts.map((p) => ({ group: "complaints", id: p.id, value: p.value, reads: r1n(p.sub), weight: p.weight })), ...s.operating.parts.map((p) => ({ group: "operating", id: p.id, value: p.value, reads: r1n(p.sub), weight: p.weight }))] });
const placeOf = new Map(banks.rows.map((r) => [String(r[0]), r[3]]));
const namedOut = {
  kind: "operational-health", built, asOf: { complaints: [CFPB_FROM, CFPB_TO], fca: "2026 H1", operating: usBanks.asOf }, operatingPeriod: opPeriod,
  method: {
    groupWeights: GROUP_WEIGHTS, minComplaints: MIN_COMPLAINTS, minOperating: MIN_OP_INDICATORS,
    complaints: INDICATORS.map((d) => ({ id: d.id, label: d.label, weight: d.weight, better: d.better })),
    operating: OP_INDICATORS.map((d) => ({ id: d.id, label: d.label, short: d.short, weight: d.weight, better: d.better, good: d.good, bad: d.bad, unit: d.unit })),
    url: "https://explore.pulsus.tech/methodology",
  },
  sources: [...OPS_SOURCES.filter((s) => s.used).map((s) => ({ id: s.id, publisher: s.publisher, dataset: s.dataset, licence: s.licence, attribution: s.attribution, caveat: s.caveat, period: s.period })),
    { id: "fdic", publisher: OP_SOURCE.publisher, dataset: OP_SOURCE.dataset, licence: OP_SOURCE.licence, attribution: OP_SOURCE.attribution, caveat: "", period: opPeriod }],
  institutions: institutions.map((i) => ({ key: i.key, name: i.name, country: i.country, sector: i.sector, idKind: i.idKind, id: i.id, group: i.group, place: i.country === "840" && i.sector === "banks" ? placeOf.get(i.id) ?? null : null,
    region: i.country === "840" && i.sector === "banks" ? banks.rows.find((r) => String(r[0]) === i.id)?.[2] ?? null : null,
    source: i.source, period: i.period, complaints: i.complaints, ind: i.ind, ...(i.upheld !== undefined ? { upheld: i.upheld } : {}), size: i.size, context: i.context, op: i.op, ...scoredRow(scoreOf(i)) })),
  // Every other US bank Explore reads: operating data only (no complaints data matched to it).
  usBanks: usBankRows.filter((r) => !namedByCert.has(r.cert)).map((r) => ({ key: `us-bank-${r.cert}`, name: String(r.name).replace(/\s+/g, " ").trim(), country: "840", sector: "banks", idKind: "FDIC certificate", id: r.cert,
    region: r.region, place: placeOf.get(r.cert) ?? null, op: r.op, ...scoredRow(r.s) })),
};
mkdirSync(join(ops, "atlas-institutions"), { recursive: true });
const namedGz = gzipSync(JSON.stringify(namedOut), { level: 9 });
writeFileSync(join(ops, "atlas-institutions", "operational.json.gz"), namedGz);
console.log(`  named, for Pulsus Platform members only: ${join(ops, "atlas-institutions", "operational.json.gz")} · ${namedOut.institutions.length} with complaints data + ${namedOut.usBanks.length} US banks, operating data only · ${(namedGz.length / 1024).toFixed(0)} KB gzipped`);
const scored = institutions.filter((i) => scoreOf(i).score !== null);
console.log(`operational (public, anonymous): ${institutions.length} institutions with complaints data (${scored.length} scored) · ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
// The yearly review of the US timeliness range (lib/atlas/operational.ts, US_TIMELY_RANGE):
// the percentiles it is derived from, in this build's data, beside the fixed range in use.
const pctile = (xs, p) => { const v = [...xs].sort((a, b) => a - b), h = (v.length - 1) * p, lo = Math.floor(h); return v[lo] + (v[Math.min(lo + 1, v.length - 1)] - v[lo]) * (h - lo); };
const usTimely = institutions.filter((i) => i.source === "cfpb" && i.complaints >= MIN_COMPLAINTS && Number.isFinite(i.ind.timely)).map((i) => i.ind.timely);
console.log(`  US timeliness range in use ${US_TIMELY_RANGE.zero}%–${US_TIMELY_RANGE.full}%; this data: ${US_TIMELY_PERCENTILES.map((p) => `${p}th percentile ${pctile(usTimely, p / 100).toFixed(1)}%`).join(", ")} (${usTimely.length} institutions)`);
{
  const n = usBanks.national, by = (b) => usBankRows.filter((r) => r.s.basis === b).length;
  console.log(`  US banks, operating signals (${opPeriod}): ${n.n} of ${n.read} read have a score · median ${n.median} · both groups ${by("both")}, complaints only ${by("complaints")}, operating signals only ${by("operating")}, none ${usBankRows.filter((r) => r.s.score === null).length}`);
  console.log(`    indicator medians ${JSON.stringify(n.ind)} · assets per employee $${n.astempm}m · branches opened ${n.opened}, closed ${n.closed}`);
  const st = Object.entries(usBanks.regions); console.log(`    states with a median: ${st.filter(([, g]) => !g.hidden).length} of ${st.length} · ${["TX", "CA", "NY", "IL", "FL", "IA"].map((k) => `${k} ${usBanks.regions[k]?.median ?? "—"} (${usBanks.regions[k]?.n})`).join(", ")}`);
  const bs = (b) => (b.hidden ? `— (${b.n})` : `${b.median} (${b.n})`);
  console.log(`    by basis, nationally: complaints ${bs(n.complaints)}, operating signals ${bs(n.operating)} · states with a complaints median: ${st.filter(([, g]) => !g.complaints.hidden).map(([k]) => k).join(", ") || "none"} · ${["TX", "CA", "NY", "IL", "FL", "IA", "WY"].map((k) => usBanks.regions[k] ? `${k} complaints ${bs(usBanks.regions[k].complaints)}, operating ${bs(usBanks.regions[k].operating)}` : "").filter(Boolean).join("; ")}`);
}
for (const [c, s] of [["840", "banks"], ["840", "credit-unions"], ["826", "banks"], ["826", "insurance"], ["840", "all"], ["826", "all"]]) {
  const g = groups[c][s]; console.log(`  public ${c} ${s}: ${g.n} scored of ${g.listed}${g.hidden ? " (fewer than 10: no median)" : ` · median ${g.median}`}`);
  if (c === "840" && s !== "credit-unions") { const h = opsGroup(institutions, c, s); console.log(`    (of them, with complaints data: ${h.n} scored of ${h.listed} · median ${h.median})`); }
}
// Where they stand, on each basis: how the states fall, for the owner's honesty check.
{
  const dist = (l) => (l ? `${l.n} with states · ${engine.LIFE_STATES.map((k) => `${k} ${l.states[k]} (${Math.round((100 * l.states[k]) / l.n)}%)`).join(", ")} · outlook ${engine.LIFE_STATES.map((k) => `${k} ${Math.round(100 * l.outlook[k])}%`).join(", ")}` : "no states");
  const runs = (xs, min) => xs.filter((x) => x >= min).length;
  console.log(`  history checks (latest period re-read the same as today's score / differently): operating ${check.op.join("/")}, complaints ${check.c.join("/")}, UK ${check.uk.join("/")}`);
  console.log(`  where they stand, US banks from complaints data (${history.complaints.from} – ${history.complaints.to}): ${usBankRows.filter((r) => r.cRun !== undefined).length} scored, ${runs(usBankRows.map((r) => r.cRun ?? 0), 13)} with 13+ quarterly readings · ${dist(usBanks.national.complaints.life)}`);
  console.log(`  where they stand, US banks from operating signals, rolling four-quarter average, buffer ${H.OP_BUFFER} points (${history.operating.from} – ${history.operating.to}): ${usBankRows.filter((r) => r.opRun !== undefined).length} scored, ${runs(usBankRows.map((r) => r.opRun ?? 0), 13)} with 13+ quarterly readings · ${dist(usBanks.national.operating.life)}`);
  console.log(`    kept their state quarter to quarter: ${opPersist.map((x) => `${x.from}→${x.to} ${x.kept}/${x.n} (${((100 * x.kept) / x.n).toFixed(1)}%)`).join(" · ")}`);
  console.log(`    states with operating states: ${Object.values(usBanks.regions).filter((g) => g.operating?.life).length} of ${Object.keys(usBanks.regions).length} · ${["TX", "CA", "NY", "IA", "WY"].map((k) => `${k}: ${dist(usBanks.regions[k]?.operating?.life)}`).join(" | ")}`);
  for (const s of ["banks", "insurance", "all"]) console.log(`  where they stand, UK ${s} (${history.uk.from} – ${history.uk.to}): ${dist(groups["826"]?.[s]?.complaintsBasis?.life)}`);
}
// OH_STATES_CHECK=1: how the states move, for the owner's honesty check (slow: the engine runs once per period).
// For each basis, the national counts at each of the last five period ends, and, of the institutions in a
// state one period ago, where they stand now.
if (process.env.OH_STATES_CHECK) {
  const L = engine.LIFE_STATES;
  for (const [name, sers, periods] of [["US complaints", usBankRows.filter((r) => r.cSer).map((r) => r.cSer), H.CFPB_PERIODS], ["US operating", usBankRows.filter((r) => r.opSer).map((r) => r.opSer), H.OP_PERIODS],
    ["UK all", institutions.filter((i) => i.ser).map((i) => i.ser), UK_PERIODS]]) {
    const at = [];
    for (let k = 4; k >= 0; k--) { const ps = periods.slice(0, periods.length - k); at.push({ p: ps.at(-1), rows: sers.map((x) => H.lifeOf(engine, x, ps)) }); }
    for (const a of at) { const g = engine.statesOf(a.rows.filter(Boolean)); console.log(`  check ${name} ${a.p}: ${a.rows.filter(Boolean).length} · ${L.map((k) => `${k} ${g.states?.[k] ?? 0}`).join(", ")} · outlook ${L.map((k) => `${k} ${Math.round(100 * (g.outlook?.[k] ?? 0))}%`).join(", ")}`); }
    const [prev, now] = at.slice(-2);
    for (const from of L) { const idx = prev.rows.map((r, i) => (r?.state === from ? i : -1)).filter((i) => i >= 0); if (!idx.length) continue; console.log(`    ${from} at ${prev.p} (${idx.length}) → ${now.p}: ${L.map((k) => `${k} ${idx.filter((i) => now.rows[i]?.state === k).length}`).join(", ")}`); }
  }
}
// Organisational Health (US banks): the figures and how steady the states are.
{
  const pr = (xs) => xs.map((x) => `${x.from}→${x.to} ${x.kept}/${x.n} (${((100 * x.kept) / x.n).toFixed(1)}%)`).join(" · ");
  const dist = (l) => (l ? `${l.n} with states · ${engine.LIFE_STATES.map((k) => `${k} ${l.states[k]} (${Math.round((100 * l.states[k]) / l.n)}%)`).join(", ")} · outlook ${engine.LIFE_STATES.map((k) => `${k} ${Math.round(100 * l.outlook[k])}%`).join(", ")}` : "no states");
  console.log(`  Organisational Health, US banks (${ORG_NOW}): median ${orgUs.national.median} of ${orgUs.national.n} · inputs ${JSON.stringify(orgUs.inputs)} · ${dist(orgUs.national.life)}`);
  console.log(`    states with a median: ${Object.values(orgUs.regions).filter((g) => !g.hidden).length} of ${Object.keys(orgUs.regions).length}, with states: ${Object.values(orgUs.regions).filter((g) => g.life).length} · ${["TX", "CA", "NY", "IL", "FL", "IA"].map((k) => `${k} ${orgUs.regions[k]?.median ?? "—"} (${orgUs.regions[k]?.n})`).join(", ")}`);
  console.log(`    kept their state quarter to quarter (rolling, buffer ${H.OP_BUFFER}): ${pr(orgPersist)}`);
}
