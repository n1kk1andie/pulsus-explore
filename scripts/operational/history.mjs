// Operational Health over time: each scored institution's score rebuilt period by period,
// with the SAME formula and fixed levels as today's (lib/atlas/operational.ts), so the
// engine Organisational Health uses (Pulsus Ops, scripts/atlas/lib.mjs: readInstitution and
// statesOf) can read where each stands (Growth, Steady, Turnaround, Drift, Distress) and its
// outlook for the next reading. Only anonymous counts leave here (build.mjs puts them on the
// groups); the series by institution are never written to Explore.
//
//   US banks, operating signals: every quarter Sep 2021 – Sep 2026, each read year on year
//     from the FDIC's call report data (NUMEMP, ASTEMPM, OFFDOM, COREDEP, ASSET).
//   US banks, complaints: the CFPB complaints received over the 12 months to each quarter's
//     end, Sep 2021 – Sep 2026 (today's complaints figure is the window to Sep 2026), with
//     total assets from the FDIC quarter at the window's end, as today. From the CFPB API's
//     own counts by company, one date-filtered aggregate query per calendar quarter.
//   UK banks and insurers, complaints: each half-year's FCA firm-level file, 2021 H1 – 2026 H1.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { register } from "node:module";
import { readXlsx } from "./xlsx.mjs";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const OL = await import("../../lib/atlas/outlook.ts");
const { cfpbIndicators, fcaIndicators, complaintsScoreOf, operatingScoreOf, opIndicators, OP_ROLL, OP_BUFFER } = await import("../../lib/atlas/operational.ts");

const ym = (y, m) => `${y}-${String(m).padStart(2, "0")}`;
const mIdx = (p) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7)) - 1;
const pOf = (i) => ym(Math.floor(i / 12), (i % 12) + 1);
/** Quarter ends (YYYY-MM) from `from` to `to`, inclusive. */
export const quarterEnds = (from, to) => { const out = []; for (let i = mIdx(from); i <= mIdx(to); i += 3) out.push(pOf(i)); return out; };
const lastDay = (p) => new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0)).toISOString().slice(0, 10);
const firstDay = (p) => `${p}-01`;
const repdte = (p) => lastDay(p).replace(/-/g, "");

export const OP_PERIODS = quarterEnds("2021-09", "2026-09");
export const CFPB_PERIODS = quarterEnds("2021-09", "2026-09");
/** CFPB calendar quarters fetched (each the quarter ending on the given month), enough for every 12-month window. */
const CFPB_QUARTERS = quarterEnds("2020-12", "2026-09");
export const FCA_HALVES = ["2021-h1", "2021-h2", "2022-h1", "2022-h2", "2023-h1", "2023-h2", "2024-h1", "2024-h2", "2025-h1", "2025-h2", "2026-h1"];
export const fcaFile = (h) => (h === "2026-h1" ? "fca-firm-level-complaints-data-2026-h1.xlsx" : `fca-firm-level-complaints-data-${h}.xlsx`);
/** A half-year's file read as a period: H1 → June, H2 → December. */
export const halfPeriod = (h) => `${h.slice(0, 4)}-${h.endsWith("h1") ? "06" : "12"}`;

export const FDIC_HIST_FILE = "fdic-operating-history-2020-09_2026-09.json.gz";
export const CFPB_HIST_FILE = "cfpb-quarters-by-company-2020-10_2026-09.json";

// ── raw files ──────────────────────────────────────────────────────────────────
export function fetchHistory({ RAW, FETCH, getJson, curl, q, wanted }) {
  const fdicPath = join(RAW, FDIC_HIST_FILE);
  if (FETCH && !existsSync(fdicPath)) {
    const F = ["CERT", "REPDTE", "NUMEMP", "ASTEMPM", "OFFDOM", "COREDEP", "ASSET"], rows = [];
    for (const p of quarterEnds("2020-09", "2026-09")) {
      const r = getJson(`https://api.fdic.gov/banks/financials?${q({ filters: `REPDTE:${repdte(p)}`, fields: F.join(","), limit: "10000", format: "json" })}`);
      if (r.data.length !== r.meta.total) throw new Error(`FDIC ${p}: ${r.data.length} of ${r.meta.total}`);
      rows.push(...r.data.map((x) => F.map((k) => x.data[k] ?? null)));
    }
    writeFileSync(fdicPath, gzipSync(JSON.stringify({ source: "FDIC BankFind Suite API, /banks/financials: every filer, each quarter Sep 2020 – Sep 2026", query: `https://api.fdic.gov/banks/financials?filters=REPDTE:<each quarter end>&fields=${F.join(",")}`,
      retrieved: new Date().toISOString().slice(0, 10), columns: F, rows }), { level: 9 }));
  }
  const cfpbPath = join(RAW, CFPB_HIST_FILE);
  const API = "https://www.consumerfinance.gov/data-research/consumer-complaints/search/api/v1/";
  if (FETCH && !existsSync(cfpbPath)) {
    // One date-filtered aggregate per calendar quarter (and per timely answer): the CFPB's own counts by company. Kept for the matched names only.
    const keep = new Set(wanted), quarters = [];
    let meta = null;
    for (const p of CFPB_QUARTERS) {
      const w = { date_received_min: firstDay(pOf(mIdx(p) - 2)), date_received_max: lastDay(p) };
      const counts = {};
      for (const t of ["all", "Yes", "No"]) {
        const d = getJson(`${API}?${q({ ...w, ...(t === "all" ? {} : { timely: t }), size: "0" })}`);
        meta = { license: d._meta.license, last_updated: d._meta.last_updated };
        const c = d.aggregations.company.company;
        if (c.sum_other_doc_count) throw new Error(`CFPB ${p} ${t}: ${c.sum_other_doc_count} complaints outside the company buckets`);
        for (const b of c.buckets) if (keep.has(b.key)) (counts[b.key] ||= [0, 0, 0])[t === "all" ? 0 : t === "Yes" ? 1 : 2] = b.doc_count;
      }
      quarters.push({ quarter: p, ...w, companies: counts });
    }
    writeFileSync(cfpbPath, JSON.stringify({ source: "CFPB Consumer Complaint Database API: complaints received in each calendar quarter, counted by the publisher by company ([all, timely Yes, timely No]), for the matched companies only",
      query: `${API}?date_received_min=<quarter start>&date_received_max=<quarter end>[&timely=Yes|No]&size=0`, retrieved: new Date().toISOString().slice(0, 10), meta, quarters }));
  }
  for (const h of FCA_HALVES) {
    const f = join(RAW, fcaFile(h));
    if (FETCH && !existsSync(f)) curl(`https://www.fca.org.uk/publication/data/firm-level-complaints-data-${h}.xlsx`, f);
  }
  return [FDIC_HIST_FILE, CFPB_HIST_FILE, ...FCA_HALVES.map(fcaFile)].filter((f) => existsSync(join(RAW, f)));
}

// ── US banks ───────────────────────────────────────────────────────────────────
/** Every bank's FDIC figures by quarter: Map period → Map cert → row. */
export function fdicHistory(RAW) {
  const d = JSON.parse(gunzipSync(readFileSync(join(RAW, FDIC_HIST_FILE))).toString("utf8"));
  const at = new Map();
  for (const r of d.rows) {
    const o = Object.fromEntries(d.columns.map((k, i) => [k, r[i]]));
    const p = String(o.REPDTE).replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$1").replace(/^(\d{4})(\d\d)\d\d$/, "$1-$2");
    if (!at.has(p)) at.set(p, new Map());
    at.get(p).set(String(o.CERT), o);
  }
  return at;
}
const yearBefore = (p) => pOf(mIdx(p) - 12);

/** A bank's operating score each quarter, read year on year, by today's formula. */
export function operatingSeries(fdic, cert) {
  const out = {};
  for (const p of OP_PERIODS) {
    const now = fdic.get(p)?.get(cert); if (!now) continue;
    const x = opIndicators(now, fdic.get(yearBefore(p))?.get(cert));
    if (!x.band) continue;
    const s = operatingScoreOf({ ind: x.ind }).score;
    if (s !== null) out[p] = s;
  }
  return out;
}

// Operating-signal states: OP_ROLL and OP_BUFFER (lib/atlas/operational.ts, where the cards read them too).
export { OP_ROLL, OP_BUFFER };
/** A bank's operating score each quarter, from the rolling four-quarter average of each signal (OP_ROLL). */
export function operatingSeriesRolling(fdic, cert) {
  const indAt = (p) => { const now = fdic.get(p)?.get(cert); if (!now) return null; const x = opIndicators(now, fdic.get(yearBefore(p))?.get(cert)); return x.band ? x.ind : null; };
  const out = {};
  for (const p of OP_PERIODS) {
    const inds = Array.from({ length: OP_ROLL }, (_, k) => indAt(pOf(mIdx(p) - 3 * k)));
    if (inds.some((x) => !x)) continue;
    const ind = {};
    for (const id of Object.keys(inds[0])) { const v = inds.map((x) => x[id]); if (v.every(Number.isFinite)) ind[id] = v.reduce((a, b) => a + b, 0) / OP_ROLL; }
    const sc = operatingScoreOf({ ind }).score;
    if (sc !== null) out[p] = sc;
  }
  return out;
}

/** A bank's complaints score each quarter: the 12 months of CFPB complaints to the quarter's end, under every name it is matched by. */
export function complaintsSeries(cfpb, fdic, cert, listedAs) {
  const byQ = new Map(cfpb.quarters.map((x) => [x.quarter, x.companies]));
  const out = {}, detail = {};
  for (const p of CFPB_PERIODS) {
    const qs = [0, 3, 6, 9].map((k) => pOf(mIdx(p) - k));
    if (!qs.every((x) => byQ.has(x))) continue;
    const c = { total: 0, timelyYes: 0, timelyNo: 0 };
    for (const x of qs) for (const n of listedAs) { const v = byQ.get(x)[n]; if (v) { c.total += v[0]; c.timelyYes += v[1]; c.timelyNo += v[2]; } }
    const a = fdic.get(p)?.get(cert)?.ASSET;
    const ind = cfpbIndicators(c, Number.isFinite(a) ? a / 1000 : undefined);
    const s = complaintsScoreOf({ source: "cfpb", complaints: c.total, ind: Object.fromEntries(Object.entries(ind).filter(([, v]) => v !== undefined)) }).score;
    detail[p] = c.total;
    if (s !== null) out[p] = s;
  }
  return { series: out, complaints: detail };
}

// ── UK: the FCA's half-yearly firm-level files, whose sheet and column names vary a little ──
const PRODUCTS = ["Banking and credit cards", "Decumulation & pensions", "Home finance", "Insurance & pure protection", "Investments"];
const SHEETS = { opened: /^opened$/i, closed: /^closed$/i, w3: /(within 3 days|closed in 3 days)/i, w8: /(after 3 days|>3 days)/i, up: /upheld/i, prov: /provision/i };
/** A firm's name as a key across half-years: case, punctuation and "Limited"/"Ltd" differ between files. */
export const firmKey = (s) => String(s).toUpperCase().replace(/&/g, " AND ").replace(/[’'`.,()/-]/g, " ").replace(/\bLIMITED\b/g, "LTD").replace(/\bPUBLIC LTD COMPANY\b/g, "PLC").replace(/\s+/g, " ").trim();

/** One half-year's file as each firm's figures, in the shape fcaIndicators reads. Where a file has
 *  no Grand Total column, the totals are rebuilt from the products as the FCA's own are: opened
 *  summed, the percentages weighted by complaints closed (checked against the files that have both). */
export function readFcaHalf(path) {
  const X = readXlsx(path);
  const S = {};
  for (const [k, re] of Object.entries(SHEETS)) {
    const name = Object.keys(X).find((n) => re.test(n.trim()) && !(k === "w3" && SHEETS.w8.test(n)));
    if (!name) throw new Error(`${path}: no ${k} sheet`);
    const [h, ...rows] = X[name];
    const col = (p) => h.findIndex((c) => String(c ?? "").trim().toLowerCase().startsWith(p.toLowerCase()));
    S[k] = { cols: Object.fromEntries([...PRODUCTS, "Grand Total"].map((p) => [p, col(p)])), by: new Map(rows.filter((r) => r[0]).map((r) => [String(r[0]).trim(), r])) };
  }
  const num = (s, firm, p) => { const i = s.cols[p]; if (i < 0) return null; const v = s.by.get(firm)?.[i]; return typeof v === "number" ? v : null; };
  const pctTotal = (s, firm) => {
    const gt = num(s, firm, "Grand Total"); if (gt !== null) return gt;
    let n = 0, d = 0, any = false;
    for (const p of PRODUCTS) { const v = num(s, firm, p), c = num(S.closed, firm, p); if (v !== null) any = true; if (v !== null && c !== null && c > 0) { n += v * c; d += c; } }
    return d ? n / d : any ? null : null;
  };
  const out = new Map();
  for (const [firm, r] of S.opened.by) {
    const opened = Object.fromEntries(PRODUCTS.map((p) => [p, num(S.opened, firm, p) ?? 0]));
    const total = num(S.opened, firm, "Grand Total") ?? PRODUCTS.reduce((t, p) => t + opened[p], 0);
    const per1000 = Object.fromEntries(PRODUCTS.map((p) => [p, num(S.prov, firm, p)]).filter(([, v]) => v !== null && v > 0));
    out.set(firm, { firm, group: r[1], opened, total, per1000, within3: pctTotal(S.w3, firm), after3within8: pctTotal(S.w8, firm), upheld: pctTotal(S.up, firm) });
  }
  return out;
}
// The live build's rule for which firms are banks and which insurers (scripts/operational/build.mjs).
const BANK = /\bbank\b|building society|\bbanking\b/i;
const BANK_ALSO = ["Santander UK Plc", "Coutts & Company"].map(firmKey);
const INSURER = /insurance|assurance|underwriting|\blife\b|friendly society/i;
export function fcaSectorOf(f) {
  const insShare = f.total ? ((f.opened["Insurance & pure protection"] || 0) + (f.opened["Decumulation & pensions"] || 0)) / f.total : 0;
  return INSURER.test(f.firm) && insShare >= 0.5 ? "insurance" : (BANK.test(f.firm) || BANK_ALSO.includes(firmKey(f.firm))) && !INSURER.test(f.firm) ? "banks" : null;
}
/** Each UK bank's and insurer's complaints score every half-year, by firm key: { sector (latest), series }. */
export function ukHistory(RAW) {
  const firms = new Map();
  for (const h of FCA_HALVES) {
    const p = halfPeriod(h);
    for (const f of readFcaHalf(join(RAW, fcaFile(h))).values()) {
      const sector = fcaSectorOf(f); if (!sector) continue;
      const { upheld: _u, ...ind } = fcaIndicators({ totalOpened: f.total, within3: f.within3, after3within8: f.after3within8, upheld: f.upheld, per1000: f.per1000, opened: f.opened });
      const s = complaintsScoreOf({ source: "fca", complaints: f.total, ind: Object.fromEntries(Object.entries(ind).filter(([, v]) => v !== undefined)) }).score;
      const k = firmKey(f.firm);
      const x = firms.get(k) || { sector, series: {} };
      x.sector = sector;   // the latest half-year's
      if (s !== null) x.series[p] = s;
      firms.set(k, x);
    }
  }
  return firms;
}

// ── through the engine ─────────────────────────────────────────────────────────
/** The engine reads one measure here: the Operational Health score itself, 100 at its good level and 0 at
 *  its bad one, so the engine's reading of it is the score unchanged and only its direction of travel is new. */
export const OH_METRIC = [{ id: "oh", name: "Operational Health", driver: "operations", good: 100, bad: 0 }];
/** An institution's life state and outlook, or null when it has no score at the latest period or under
 *  three years of readings (the engine's own rule for a layer, statesOk, applied to each one's run). */
export function lifeOf(engine, series, periods) {
  const now = periods[periods.length - 1];
  const have = periods.filter((p) => Number.isFinite(series[p]));
  if (!Number.isFinite(series[now]) || !engine.statesOk(have)) return null;
  const r = engine.readInstitution({ oh: series }, OH_METRIC, periods);
  if (!r.state) return null;
  // The engine's reading of the score at the latest period is the score itself (a check, not a correction).
  if (r.oh[now] !== Math.round(series[now])) throw new Error(`engine read ${r.oh[now]} for a score of ${series[now]}`);
  return { state: r.state, outlook: r.outlook };
}
/** An institution's life state at each period from `from` on, each read with a buffer of `margin` points: where the state
 *  read differs from the one before, it is kept only if moving the latest score by up to `margin` points either way does
 *  not give back the earlier state; otherwise the earlier state stands (with that reading's outlook). */
export function lifeRun(engine, series, periods, from, margin) {
  const out = {}; let prev = null;
  for (const now of periods.slice(periods.indexOf(from))) {
    const ps = periods.slice(0, periods.indexOf(now) + 1);
    let r = Number.isFinite(series[now]) ? lifeOf(engine, series, ps) : null;
    if (r && prev && r.state !== prev.state && margin) {
      for (const d of [-margin, margin]) { const x = lifeOf(engine, { ...series, [now]: Math.max(0, Math.min(100, series[now] + d)) }, ps); if (x && x.state === prev.state) { r = x; break; } }
    }
    if (r) out[now] = r;
    prev = r;
  }
  return out;
}
/** Of the institutions with a state at both of two consecutive periods, how many kept it. */
export function persistence(runs, periods) {
  const out = [];
  for (let k = 1; k < periods.length; k++) {
    let n = 0, kept = 0;
    for (const r of runs) { const a = r?.[periods[k - 1]], b = r?.[periods[k]]; if (a && b) { n++; if (a.state === b.state) kept++; } }
    if (n) out.push({ from: periods[k - 1], to: periods[k], n, kept });
  }
  return out;
}
/** The outlook learned from each sector's own history (lib/atlas/outlook.ts, the tables in
 *  lib/atlas/data/outlook-matrices.json): each period's outlook read from the stage shown there (after the floor) with the
 *  sector's table, in place of the engine's hand-set one. The stage and everything else on each period are unchanged.
 *  `check` counts, at the latest period, how often the engine's own outlook is given back by the same reading with the
 *  engine's hand-set table (the Δ read here is the engine's), where the engine's stage stands unmoved by the floor. */
let OUTLOOK = null;
export const outlookTables = () => (OUTLOOK ||= JSON.parse(readFileSync(new URL("../../lib/atlas/data/outlook-matrices.json", import.meta.url), "utf8")));
export const outlookCheck = { same: 0, different: 0 };
export function trainedLives(engine, lives, engineLives, mapped, periods, sector, yearly = false) {
  if (typeof engine.emmDelta !== "function") throw new Error("the Pulsus Ops checkout given has no emmDelta (scripts/atlas/lib.mjs): use one with the trained outlook");
  const T = outlookTables(), now = periods.at(-1), e = engineLives?.[now];
  if (e && lives[now] && lives[now].state === e.state && e.outlook) {
    const h = OL.withTrainedOutlook({ [now]: { state: e.state } }, mapped, periods, { P: T.handSet.P, gamma: T.handSet.gamma }, engine.emmDelta, yearly)[now].outlook;
    const same = Object.keys({ ...h, ...e.outlook }).every((k) => Math.abs((h[k] ?? 0) - (e.outlook[k] ?? 0)) < 0.0015);
    outlookCheck[same ? "same" : "different"]++;
  }
  return OL.withTrainedOutlook(lives, mapped, periods, T.sectors[sector], engine.emmDelta, yearly);
}
/** A group's states and outlook, only for a full group (the engine's MIN_GROUP, 20): counts and an average, never a name. */
export function lifeGroup(engine, rows) {
  const withState = rows.filter((r) => r && r.state);
  if (withState.length < engine.MIN_GROUP) return null;
  const s = engine.statesOf(withState);
  return s.states ? { n: withState.length, ...s } : null;
}
