// Organisational Health for US credit unions and US hospitals: the same score as US banks' (lib/atlas/orgHealth.ts, orgScore),
// with each sector's input map and fixed reference (ORG_SECTORS), momentum alone (no complaints side for either). Each
// organisation every period, and its stage from the same engine as every other reading (history.mjs, lifeRun). Only anonymous
// group figures leave here: medians, counts, stage counts and outlooks, for the US and each US state, as for US banks.
//
//   Credit unions: NCUA quarterly call reports (5300), every quarter Sep 2020 – Jun 2026 (each read a year back for growth),
//     scored Sep 2021 – Jun 2026, the quarters Explore's credit-union layer covers.
//   Hospitals: CMS Medicare cost reports (HCRIS, Hospital Provider Cost Report), fiscal years 2016–2024, scored 2017–2024.
//   Today's organisations: exactly those Explore's layers read today (the Ops named tables' identifiers and states, nothing
//     else taken from them); any of them without three of the four inputs at the latest period is counted, not scored.
//   History: every organisation that reported in a period, including those that later closed or merged, placed where it was
//     at its last report, as the layers' own lines count them.
//
//   node --experimental-strip-types --no-warnings scripts/operational/org-sectors.mjs <ops checkout> [--fetch]
//
// --fetch builds the two trimmed raw files (data/operational/raw) from the publishers' files, downloaded into a temporary
// cache; without it, only the raw files already there are read, so the same raw files always give the same output. Run on
// its own, it writes the result into lib/atlas/data/operational.json (org.sectors); build.mjs calls buildSectors too.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync, gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const { orgScore, orgParts, stageMap, flooredRun, cuRoa, trailingMean, annualGrowth, ORG_AVERAGE, ORG_SECTORS, ORG_STATES_SHOWN } = await import("../../lib/atlas/orgHealth.ts");
const { SHOW_MIN } = await import("../../lib/atlas/bands.ts");
const { bandCounts } = await import("../../lib/atlas/stageLog.ts");
const H = await import("./history.mjs");
const O = await import("./org.mjs");

export const NCUA_FILE = "ncua-org-inputs-2020-09_2026-06.json.gz";
export const HCRIS_FILE = "cms-hcris-org-inputs-2016_2024.json.gz";
const UA = "Mozilla/5.0 (compatible; research build)";
const med = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const fetchTo = (dir, name, url) => { mkdirSync(dir, { recursive: true }); const f = join(dir, name); if (!existsSync(f)) { let e; for (let i = 0; i < 4; i++) { try { execFileSync("curl", ["-sSfL", "-m", "900", "-A", UA, "-o", f, url]); return f; } catch (x) { e = x; } } throw e; } return f; };
function parseCsv(text) {
  text = text.replace(/^﻿/, "");
  const out = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f.replace(/\r$/, "")); out.push(row); row = []; f = ""; } else f += c; }
  if (f || row.length) { row.push(f.replace(/\r$/, "")); out.push(row); }
  return out;
}

// ── credit unions: the raw file ─────────────────────────────────────────────────────────────────────────────────────
const NCUA_PERIODS = H.quarterEnds("2020-09", "2026-06");
// ACCT_661A (net income, year to date) added for 12d's return on assets; the other columns as before.
const NCUA_ACCTS = ["ACCT_010", "ACCT_025B", "ACCT_041B", "ACCT_997", "ACCT_671", "ACCT_115", "ACCT_117", "ACCT_350", "ACCT_661A"];
const ncuaUrl = (p) => `https://ncua.gov/files/publications/analysis/call-report-data-${p}.zip`;
function fetchNcua(RAW, cache) {
  const rows = [];
  for (const p of NCUA_PERIODS) {
    const zip = fetchTo(cache, `call-report-data-${p}.zip`, ncuaUrl(p));
    const names = execFileSync("unzip", ["-Z1", zip]).toString("utf8").split(/\r?\n/);
    const read = (n) => { const t = parseCsv(execFileSync("unzip", ["-p", zip, n], { maxBuffer: 1 << 29 }).toString("latin1")); return { head: t[0].map((x) => x.trim().toUpperCase()), rows: t.slice(1).filter((r) => r.length > 1) }; };
    const by = new Map();
    for (const n of names.filter((x) => /^fs220[a-z]?\.txt$/i.test(x))) {
      const t = read(n), at = NCUA_ACCTS.map((a) => t.head.indexOf(a)); if (at.every((i) => i < 0)) continue;
      const ci = t.head.indexOf("CU_NUMBER");
      for (const r of t.rows) { const cu = r[ci].trim(); if (!by.has(cu)) by.set(cu, NCUA_ACCTS.map(() => null)); const v = by.get(cu); at.forEach((i, j) => { if (i >= 0 && v[j] === null && r[i] !== "" && Number.isFinite(Number(r[i]))) v[j] = Number(r[i]); }); }
    }
    const f = read(names.find((x) => /^foicu\.txt$/i.test(x)));
    for (const r of f.rows) { const cu = r[f.head.indexOf("CU_NUMBER")].trim(); if (by.has(cu)) rows.push([cu, p, ...by.get(cu), r[f.head.indexOf("STATE")].trim()]); }
  }
  writeFileSync(join(RAW, NCUA_FILE), gzipSync(JSON.stringify({ source: "NCUA quarterly call report data (Form 5300), each quarter Sep 2020 – Jun 2026, trimmed to the accounts Organisational Health reads, with each credit union's state",
    query: ncuaUrl("<quarter>"), licence: "US Government work (17 U.S.C. § 105), public domain", retrieved: new Date().toISOString().slice(0, 10), columns: ["CU_NUMBER", "PERIOD", ...NCUA_ACCTS, "STATE"], rows }), { level: 9 }));
}

// ── hospitals: the raw file ────────────────────────────────────────────────────────────────────────────────────────
const HCRIS_FILES = {
  2016: "2026-09/e35f9c2f-8b57-44d6-9b4d-20dc1ea3d89f/CostReport_2016_Final.csv",
  2017: "2026-09/e708feb7-2645-4e94-8e97-7780f93d41a0/CostReport_2017_Final.csv",
  2018: "2026-09/e26efb20-0229-4b2a-861f-0552d9260bab/CostReport_2018_Final.csv",
  2019: "2026-09/93e2ef4e-7e38-41b8-b858-6434061194fb/CostReport_2019_Final.csv",
  2020: "2026-09/3751e76b-c99e-48d0-b1e5-0706d9eeaf4d/CostReport_2020_Final.csv",
  2021: "2026-10/8b21076c-309e-4eff-a3fe-bd11dff527ca/CostReport_2021_Final.csv",
  2022: "2026-10/1be4ec08-6d9d-4e05-b871-c4d74fe81089/CostReport_2022_Final.csv",
  2023: "2026-10/e48e1326-aeeb-4ad4-acf6-a506871b6d20/CostReport_2023_Final.csv",
  2024: "2026-10/46b1f5a0-a9dd-4431-beee-2ee7194b4135/CostReport_2024_Final.csv",
};
const HCRIS_COLS = ["Net Patient Revenue", "Total Other Income", "Less Total Operating Expense", "Depreciation Cost", "Cash on Hand and in Banks", "Temporary Investments", "Total Assets", "Total Fund Balances"];
const days = (r) => (Date.parse(r["Fiscal Year End Date"]) - Date.parse(r["Fiscal Year Begin Date"])) / 864e5;
function fetchHcris(RAW, cache) {
  const rows = [];
  for (const [y, path] of Object.entries(HCRIS_FILES)) {
    const t = parseCsv(readFileSync(fetchTo(cache, path.split("/").pop(), `https://data.cms.gov/sites/default/files/${path}`), "latin1"));
    const head = t[0].map((x) => x.trim()), I = (k) => head.indexOf(k);
    // As the hospital layer reads them (Ops, scripts/atlas/us-hospitals.mjs): Provider Type 1, a hospital's longest report in a year.
    const best = new Map();
    for (const r0 of t.slice(1)) { if (r0.length < 2 || r0[I("Provider Type")] !== "1") continue; const r = Object.fromEntries(head.map((k, i) => [k, r0[i]])); const b = best.get(r["Provider CCN"]); if (!b || days(r) > days(b)) best.set(r["Provider CCN"], r); }
    for (const [ccn, r] of best) rows.push([ccn, Number(y), Math.round(days(r) + 1), r["State Code"], ...HCRIS_COLS.map((k) => (r[k] === "" || r[k] == null || !Number.isFinite(Number(r[k])) ? null : Number(r[k])))]);
  }
  writeFileSync(join(RAW, HCRIS_FILE), gzipSync(JSON.stringify({ source: "CMS Hospital Provider Cost Report (Medicare cost reports, HCRIS), fiscal years begun 2016–2024: Provider Type 1, each hospital's longest report in a year, trimmed to the fields Organisational Health reads",
    query: "https://data.cms.gov/provider-compliance/cost-report/hospital-provider-cost-report", licence: "US Government work (17 U.S.C. § 105), public domain", retrieved: new Date().toISOString().slice(0, 10), columns: ["CCN", "YEAR", "DAYS", "STATE", ...HCRIS_COLS], rows }), { level: 9 }));
}

// ── inputs ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const within = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
/** Each input averaged over the sector's window (ORG_AVERAGE): `raw` is period → id → inputs, `back(p, k)` the period k
 *  before p. Growth too where the sector averages it (hospitals); credit unions' growth is already a year's change. */
function averaged(sector, raw, periods, back, ids) {
  const A = ORG_AVERAGE[sector], out = new Map();
  for (const p of periods) {
    const now = raw.get(p); if (!now) continue;
    const m = new Map();
    for (const [id, x] of now) {
      const win = Array.from({ length: A.periods }, (_, k) => raw.get(back(p, k))?.get(id));
      const y = {};
      for (const k of ids) {
        const v = k === "growth" && !A.growth ? x.growth : trailingMean(win.map((w) => w?.[k]), A);
        if (v !== undefined) y[k] = v;
      }
      m.set(id, y);
    }
    out.set(p, m);
  }
  return out;
}
const qBack = (p, k) => H.quarterEnds("2000-03", p).at(-1 - k);
/** Credit unions: period → cu → the four inputs (ORG_CU_INPUTS: growth, return on assets, loan quality, capital), each ratio
 *  averaged over the last four quarters (ORG_AVERAGE), and each one's last state. */
export function cuInputs(d) {
  const at = new Map(), state = new Map(), I = Object.fromEntries(d.columns.map((k, i) => [k, i]));
  for (const r of d.rows) { if (!at.has(r[1])) at.set(r[1], new Map()); at.get(r[1]).set(r[0], r); }
  const raw = new Map();
  for (const p of NCUA_PERIODS) {
    const now = at.get(p) ?? new Map(), then = at.get(qBack(p, 4)), month = Number(p.slice(5, 7)), dec = at.get(qBack(p, month / 3)), m = new Map();
    for (const [cu, r] of now) {
      const n = (k) => r[I[k]], assets = n("ACCT_010"), a0 = then?.get(cu)?.[I.ACCT_010], x = {};
      if (r[I.STATE]) state.set(cu, r[I.STATE]);
      if (!(assets > 0)) continue;
      if (a0 > 0) x.growth = (assets / a0 - 1) * 100;
      const roa = cuRoa(n("ACCT_661A"), month, assets, dec?.get(cu)?.[I.ACCT_010]); if (roa !== undefined) x.roa = roa;
      if (n("ACCT_025B") > 0 && n("ACCT_041B") >= 0) x.loanQuality = (100 * n("ACCT_041B")) / n("ACCT_025B");
      if (Number.isFinite(n("ACCT_997"))) { const c = (100 * n("ACCT_997")) / assets; if (c > -50 && c < 100) x.capital = c; }
      m.set(cu, x);
    }
    raw.set(p, m);
  }
  return { byPeriod: averaged("us-credit-unions", raw, NCUA_PERIODS, qBack, ORG_SECTORS["us-credit-unions"].inputs.map((x) => x.id)), state };
}
const US = new Set("AK AL AR AZ CA CO CT DC DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA PR RI SC SD TN TX UT VA VT WA WI WV WY".split(" "));
/** Hospitals: period (YYYY-12) → ccn → the four inputs (ORG_HOSPITAL_INPUTS), each averaged over the fiscal years present
 *  among the last three (ORG_AVERAGE), growth as an annual rate over two years; and each one's last state. Only working
 *  hospitals (at least $1M of net patient revenue), as the layer reads them; cost reports as filed. Scored `from`–`to`
 *  (the reference reads fiscal years 2011–2018 the same way: scripts/operational/hospital-ref.mjs). */
export function hospitalInputs(d, from = 2017, to = 2024) {
  const I = Object.fromEntries(d.columns.map((k, i) => [k, i])), by = new Map(), state = new Map();
  for (const r of d.rows) { const npr = r[I["Net Patient Revenue"]]; if (!(npr >= 1e6)) continue; if (!by.has(r[0])) by.set(r[0], {}); by.get(r[0])[r[1]] = r; if (r[I.STATE]) state.set(r[0], r[I.STATE]); }
  const years = [...new Set(d.rows.map((r) => r[1]))].sort((a, b) => a - b), GY = ORG_SECTORS["us-hospitals"].growthYears;
  const raw = new Map();
  for (const y of years) {
    const m = new Map();
    for (const [ccn, ys] of by) {
      const r = ys[y]; if (!r) continue;
      const g = (k) => r[I[k]], rev = (x) => (x ? x[I["Net Patient Revenue"]] + (x[I["Total Other Income"]] || 0) : NaN);
      const opex = g("Less Total Operating Expense"), dep = g("Depreciation Cost") || 0, ta = g("Total Assets"), cash = (g("Cash on Hand and in Banks") || 0) + (g("Temporary Investments") || 0), now = rev(r);
      const x = {};
      const gr = annualGrowth(now, rev(ys[y - GY]), GY); if (gr !== undefined) x.growth = gr;
      const ef = now > 0 && Number.isFinite(opex) ? within((100 * opex) / now, 1, 500) : undefined; if (ef !== undefined) x.efficiency = ef;
      const ca = ta > 0 && Number.isFinite(g("Total Fund Balances")) ? within((100 * g("Total Fund Balances")) / ta, -300, 100) : undefined; if (ca !== undefined) x.capital = ca;
      const li = opex - dep > 0 && g("DAYS") > 90 ? within(cash / ((opex - dep) / g("DAYS")), 0, 1000) : undefined; if (li !== undefined) x.liquidity = li;
      m.set(ccn, x);
    }
    raw.set(`${y}-12`, m);
  }
  const scored = []; for (let y = from; y <= to; y++) scored.push(`${y}-12`);
  const back = (p, k) => `${Number(p.slice(0, 4)) - k}-12`;
  return { byPeriod: averaged("us-hospitals", raw, scored, back, ORG_SECTORS["us-hospitals"].inputs.map((x) => x.id)), state: new Map([...state].filter(([, s]) => US.has(s))) };
}

// ── why a place's reading moved (Explore's "Why it moved"), as for US banks (org.mjs, whyGroup) ──────────────────────
// Each input's median a year earlier (today's organisations and those that reported then) and now (today's), kept only
// where at least `min` organisations have it at both dates, and what each input's change adds, by the shipped method
// (orgParts) read on those medians with the sector's map and reference. Aggregates only.
function sectorWhy(S, inputs, rows, past, now, then, trend, min) {
  const at = (p, ids) => { const m = inputs.byPeriod.get(p); return ids.map((id) => m?.get(id)).filter(Boolean); };
  const nowX = at(now, rows.map((r) => r.id)), thenX = at(then, [...rows, ...past].map((r) => r.id));
  const ins = {};
  for (const d of S.inputs) {
    const a = thenX.map((x) => x[d.id]).filter(Number.isFinite), b = nowX.map((x) => x[d.id]).filter(Number.isFinite);
    if (a.length >= min && b.length >= min) ins[d.id] = { then: r2(med(a)), now: r2(med(b)), n: Math.min(a.length, b.length) };
  }
  const meds = (k) => Object.fromEntries(Object.entries(ins).map(([id, x]) => [id, x[k]]));
  const p0 = orgParts(meds("then"), S.ref, S.inputs), p1 = orgParts(meds("now"), S.ref, S.inputs), contrib = {};
  if (p0 && p1) for (const id of Object.keys(ins)) if (p0[id] !== undefined && p1[id] !== undefined) contrib[id] = r2(p1[id] - p0[id]);
  const both = rows.filter((r) => Number.isFinite(r.orgSer[then]) && Number.isFinite(r.orgSer[now]));
  const t0 = trend?.find((t) => t.period === then)?.median ?? null, t1 = trend?.find((t) => t.period === now)?.median ?? null;
  return { then, now, score: { then: t0, now: t1 }, n: both.length, inputs: ins, contrib };
}

// ── one sector's figures ─────────────────────────────────────────────────────────────────────────────────────────
function sectorFigures(engine, S, inputs, periods, today, regionKeys) {
  const now = periods.at(-1);
  const series = new Map();
  for (const p of periods) for (const [id, x] of inputs.byPeriod.get(p) ?? []) { const s = orgScore(x, S.ref, S.inputs).score; if (s === null) continue; if (!series.has(id)) series.set(id, {}); series.get(id)[p] = s; }
  // Today's organisations, as the layer reads them; those without a reading today are counted, not scored.
  const rows = [], unscored = [];
  for (const { id, region } of today) {
    const ser = series.get(id);
    if (!ser || !Number.isFinite(ser[now])) { unscored.push(id); continue; }
    const sm = S.roll > 1 ? O.rolling(ser, periods, S.roll) : ser;
    const mapped = Object.fromEntries(Object.entries(sm).map(([p, v]) => [p, Math.round(stageMap(v, S.cuts))]));
    // The stage: the engine's, with the sector's buffer, then the sector's floor from each period's own reading (orgHealth.ts,
    // ORG_STAGE_FLOOR, with its exit buffer for credit unions); hospitals' stages stay unpublished (stagesShown) all the same.
    // The outlook: learned from the sector's own stage history (lib/atlas/outlook.ts), read from the stage shown.
    const engineLives = H.lifeRun(engine, mapped, periods, periods[S.roll - 1], S.buffer);
    const lives = H.trainedLives(engine, flooredRun(engineLives, ser, S.layer, periods), engineLives, mapped, periods, S.layer, S.cadence === "yearly");
    rows.push({ id, region, org: ser[now], orgSer: ser, orgLives: lives, orgLife: lives[now] ?? null });
  }
  const todayIds = new Set(today.map((t) => t.id));
  const past = [...series].filter(([id]) => !todayIds.has(id) && inputs.state.has(id)).map(([id, orgSer]) => ({ id, region: inputs.state.get(id), orgSer }));
  const group = (rs, ps) => {
    const v = rs.map((r) => r.org).filter(Number.isFinite);
    const g = v.length < SHOW_MIN ? { n: v.length, hidden: true } : { n: v.length, median: Math.round(med(v)) };
    if (!g.hidden) {
      g.trend = O.historyTrend(rs, ps, periods, now, SHOW_MIN, med);
      const l = H.lifeGroup(engine, rs.map((r) => r.orgLife)); if (l) Object.defineProperty(g, "life", { value: l, enumerable: ORG_STATES_SHOWN && S.stagesShown });
      // Today's readings in score bands, for the stage log (stage-log.mjs) only: kept off operational.json, so it is unchanged.
      Object.defineProperty(g, "bands", { value: bandCounts(v), enumerable: false });
    }
    return g;
  };
  const out = { asOf: now, cadence: S.cadence, organisations: today.length, unscored: unscored.length, national: group(rows, past), regions: {} };
  for (const k of regionKeys) out.regions[k] = group(rows.filter((r) => r.region === k), past.filter((r) => r.region === k));
  const m = [...(inputs.byPeriod.get(now) ?? [])].filter(([id]) => todayIds.has(id)).map(([, x]) => x);
  out.inputs = Object.fromEntries(S.inputs.map((d) => { const xs = m.map((x) => x[d.id]).filter(Number.isFinite); return [d.id, { n: xs.length, median: r2(med(xs)) }]; }));
  out.persistence = H.persistence(rows.map((r) => r.orgLives), periods).slice(-4);
  out.history = { from: periods[S.roll - 1], to: now, rolling: S.roll, buffer: S.buffer, past: past.length };
  // "Why it moved" (for org-extras.json, beside US banks'): kept off the figures themselves, so operational.json is unchanged.
  const then = periods[periods.length - 1 - (S.cadence === "yearly" ? 1 : 4)];
  const why = { national: sectorWhy(S, inputs, rows, past, now, then, out.national.trend, SHOW_MIN), regions: {} };
  for (const [k, g] of Object.entries(out.regions)) if (!g.hidden) why.regions[k] = sectorWhy(S, inputs, rows.filter((r) => r.region === k), past.filter((r) => r.region === k), now, then, g.trend, SHOW_MIN);
  Object.defineProperty(out, "why", { value: why, enumerable: false });
  return out;
}

const named = (ops, id) => JSON.parse(gunzipSync(readFileSync(join(ops, "atlas-institutions", `${id}.json.gz`))).toString("utf8"));
/** Both sectors' public figures. `layers`: the Explore layers (their periods and regions are kept). */
export function buildSectors({ RAW, FETCH, ops, engine, layers }) {
  const cache = join(tmpdir(), "pulsus-explore", "org-sectors");
  if (FETCH && !existsSync(join(RAW, NCUA_FILE))) fetchNcua(RAW, cache);
  if (FETCH && !existsSync(join(RAW, HCRIS_FILE))) fetchHcris(RAW, cache);
  for (const f of [NCUA_FILE, HCRIS_FILE]) if (!existsSync(join(RAW, f))) throw new Error(`missing ${f}: run with --fetch`);
  const raw = (f) => JSON.parse(gunzipSync(readFileSync(join(RAW, f))).toString("utf8"));
  const out = {};
  for (const [id, file, inputsOf] of [["us-credit-unions", NCUA_FILE, cuInputs], ["us-hospitals", HCRIS_FILE, hospitalInputs]]) {
    const S = ORG_SECTORS[id], layer = layers[id], t = named(ops, id);
    if (t.rows.length !== layer.national.n) throw new Error(`${id}: the Ops named table has ${t.rows.length} organisations, Explore's layer ${layer.national.n}`);
    const today = t.rows.map((r) => ({ id: String(r[0]), region: r[2] }));
    const periods = layer.national.trend.map((x) => x.period);
    out[id] = sectorFigures(engine, S, inputsOf(raw(file)), periods, today, Object.keys(layer.regions));
  }
  return out;
}
/** The sectors' "Why it moved", for org-extras.json (beside US banks' `why`). */
export const sectorsWhy = (sectors) => Object.fromEntries(Object.entries(sectors).map(([id, s]) => [id, { why: s.why }]));
export const rawHashes = (RAW) => Object.fromEntries([NCUA_FILE, HCRIS_FILE].map((f) => [f, createHash("sha256").update(readFileSync(join(RAW, f))).digest("hex")]));

// ── on its own: write org.sectors into operational.json ─────────────────────────────────────────────────────────────
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ROOT = new URL("../../", import.meta.url).pathname, RAW = join(ROOT, "data/operational/raw");
  const ops = resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) || "../ops");
  const engine = await import(pathToFileURL(join(ops, "scripts/atlas/lib.mjs")).href);
  const layers = Object.fromEntries(["us-credit-unions", "us-hospitals"].map((id) => [id, JSON.parse(readFileSync(join(ROOT, "lib/atlas/data", `${id}.json`), "utf8"))]));
  const sectors = buildSectors({ RAW, FETCH: process.argv.includes("--fetch"), ops, engine, layers });
  const f = join(ROOT, "lib/atlas/data/operational.json"), d = JSON.parse(readFileSync(f, "utf8"));
  d.org.sectors = sectors; d.raw = { ...d.raw, ...rawHashes(RAW) };
  writeFileSync(f, JSON.stringify(d));
  const fx = join(ROOT, "lib/atlas/data/org-extras.json");
  if (existsSync(fx)) { const x = JSON.parse(readFileSync(fx, "utf8")); x.sectors = sectorsWhy(sectors); writeFileSync(fx, JSON.stringify(x)); }
  for (const [id, s] of Object.entries(sectors)) {
    const l = s.national.life ?? null;
    console.log(`${id} (${s.asOf}): median ${s.national.median} of ${s.national.n} (${s.organisations} organisations, ${s.unscored} without a reading) · was ${layers[id].national.ohi} (Financial Health)`);
    console.log(`  stages: ${l ? Object.entries(l.states).map(([k, v]) => `${k} ${Math.round((100 * v) / l.n)}%`).join(", ") : "—"} · inputs ${JSON.stringify(s.inputs)} · history ${s.history.past} more that reported in the window`);
    console.log(`  states: ${["TX", "CA", "NY", "PA", "FL", "OH"].map((k) => `${k} ${s.regions[k]?.median ?? "—"} (was ${layers[id].regions[k]?.ohi ?? "—"})`).join(", ")}`);
    console.log(`  line: ${s.national.trend.map((x) => `${x.period} ${x.median}`).join(", ")}`);
    console.log(`  was:  ${layers[id].national.trend.map((x) => `${x.period} ${x.ohi}`).join(", ")}`);
    console.log(`  kept their stage: ${s.persistence.map((x) => `${Math.round((100 * x.kept) / x.n)}%`).join(", ")}`);
    console.log(`  why it moved (${s.why.national.then} → ${s.why.national.now}): ${s.why.national.score.then} → ${s.why.national.score.now} · ${JSON.stringify(s.why.national.contrib)} · ${Object.keys(s.why.regions).length} states`);
  }
}
