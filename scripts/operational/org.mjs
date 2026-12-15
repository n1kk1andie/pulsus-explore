// Organisational Health for US banks: momentum minus disorder (lib/atlas/orgHealth.ts, the one definition, shared with the
// back-tests), each bank every quarter, and its stage from the same engine as every other reading (history.mjs, lifeRun).
// Only anonymous group figures leave here: medians, stage counts and outlooks, for the US and each US state.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { register } from "node:module";
register("../../tests/helpers/resolve-ts.mjs", import.meta.url);
const { orgScore, ORG_ROLL } = await import("../../lib/atlas/orgHealth.ts");
const H = await import("./history.mjs");

const mIdx = (p) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7)) - 1;
const pOf = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
const repdte = (p) => new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0)).toISOString().slice(0, 10).replace(/-/g, "");
/** The quarters scored: the same run as the operating signals (each read against a year earlier). */
export const ORG_PERIODS = H.OP_PERIODS;
export const EFF_FILE = "fdic-soundness-history-2020-09_2026-09.json.gz";

/** The FDIC's efficiency ratio (EEFFR), noncurrent loans to loans (NCLNLSR) and tier 1 leverage ratio (RBC1AAJ) for every filer, each quarter end. */
export function fetchEfficiency({ RAW, FETCH, getJson, q }) {
  const f = join(RAW, EFF_FILE);
  if (FETCH && !existsSync(f)) {
    const F = ["CERT", "REPDTE", "EEFFR", "NCLNLSR", "RBC1AAJ"], rows = [];
    for (const p of H.quarterEnds("2020-09", "2026-09")) {
      const r = getJson(`https://api.fdic.gov/banks/financials?${q({ filters: `REPDTE:${repdte(p)}`, fields: F.join(","), limit: "10000", format: "json" })}`);
      if (r.data.length !== r.meta.total) throw new Error(`FDIC ${p}: ${r.data.length} of ${r.meta.total}`);
      rows.push(...r.data.map((x) => F.map((k) => x.data[k] ?? null)));
    }
    writeFileSync(f, gzipSync(JSON.stringify({ source: "FDIC BankFind Suite API, /banks/financials: every filer's efficiency ratio, noncurrent loans to loans and tier 1 leverage ratio, each quarter Sep 2020 – Sep 2026", query: `https://api.fdic.gov/banks/financials?filters=REPDTE:<each quarter end>&fields=${F.join(",")}`,
      retrieved: new Date().toISOString().slice(0, 10), columns: F, rows }), { level: 9 }));
  }
  if (!existsSync(f)) return null;
  const d = JSON.parse(gunzipSync(readFileSync(f)).toString("utf8"));
  const at = new Map();
  for (const [cert, rep, eff, ncl, lev] of d.rows) {
    const p = String(rep).replace(/^(\d{4})(\d\d)\d\d$/, "$1-$2").replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$1");
    if (!at.has(p)) at.set(p, new Map());
    at.get(p).set(String(cert), { eff, ncl, lev });
  }
  return at;
}

/** Each bank's raw inputs at each quarter (lib/atlas/orgHealth.ts, ORG_INPUTS): growth (total assets over the year, %),
 *  efficiency ratio, noncurrent loans to loans, tier 1 leverage ratio, and complaints per $1bn over the 12 months to the
 *  quarter's end (named banks with 50 or more complaints only). Map period → cert → inputs. */
export function rawInputs(fdic, sound, cfpb, banks) {
  const byQ = new Map(cfpb.quarters.map((x) => [x.quarter, x.companies]));
  const out = new Map();
  for (const p of ORG_PERIODS) {
    const now = fdic.get(p), then = fdic.get(pOf(mIdx(p) - 12)), m = new Map();
    for (const { cert, listedAs } of banks) {
      const a = now?.get(cert); if (!a) continue;
      const x = {}, a0 = then?.get(cert)?.ASSET, s = sound?.get(p)?.get(cert);
      if (a.ASSET > 0 && a0 > 0) x.growth = (a.ASSET / a0 - 1) * 100;
      if (Number.isFinite(s?.eff) && s.eff > 0 && s.eff < 500) x.efficiency = s.eff;
      if (Number.isFinite(s?.ncl) && s.ncl >= 0) x.loanQuality = s.ncl;
      if (Number.isFinite(s?.lev) && s.lev > 0 && s.lev < 100) x.capital = s.lev;
      if (listedAs?.length) {
        const qs = [0, 3, 6, 9].map((k) => pOf(mIdx(p) - k));
        if (qs.every((q) => byQ.has(q)) && a.ASSET > 0) { let n = 0; for (const q of qs) for (const name of listedAs) n += byQ.get(q)[name]?.[0] ?? 0; if (n >= 50) x.complaints = n / (a.ASSET / 1e6); }
      }
      m.set(cert, x);
    }
    out.set(p, m);
  }
  return out;
}
/** Each bank's reading every quarter (orgScore): cert → { period: score }. */
export function scoreSeries(raw) {
  const series = new Map();
  for (const [p, m] of raw) for (const [cert, x] of m) { const s = orgScore(x).score; if (s === null) continue; if (!series.has(cert)) series.set(cert, {}); series.get(cert)[p] = s; }
  return series;
}
/** The rolling four-quarter average of a reading series (ORG_ROLL), unrounded, for the stages. */
export function rolling(series, periods, k = ORG_ROLL) {
  const out = {};
  periods.forEach((p, i) => { if (i < k - 1) return; const xs = periods.slice(i - k + 1, i + 1).map((q) => series[q]); if (xs.every(Number.isFinite)) out[p] = xs.reduce((a, b) => a + b, 0) / k; });
  return out;
}

// ── the complaints reference (lib/atlas/orgHealth.ts, ORG_REF.complaints) ──────────────────────────────────────────
// The CFPB's database starts in December 2011. The reference is the matched banks' complaints over the 12 months to each
// quarter end from Q4 2012 to Q4 2014 (the first full year, through the end of the 2006–2014 window the other inputs are
// read against), per $1bn of total assets at that quarter end (FDIC), on a log scale, for banks with 50 or more complaints.
export const REF_CFPB_FILE = "cfpb-quarters-by-company-2011-10_2014-12.json";
export const REF_FDIC_FILE = "fdic-assets-2012-03_2014-12.json";
const REF_WINDOWS = H.quarterEnds("2012-12", "2014-12");
export function complaintsReference({ RAW, FETCH, getJson, q, banks }) {
  const API = "https://www.consumerfinance.gov/data-research/consumer-complaints/search/api/v1/";
  const cf = join(RAW, REF_CFPB_FILE), ff = join(RAW, REF_FDIC_FILE);
  const keep = new Set(banks.flatMap((b) => b.listedAs ?? []));
  const lastDay = (p) => new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0)).toISOString().slice(0, 10);
  if (FETCH && !existsSync(cf)) {
    const quarters = []; let meta = null;
    for (const p of H.quarterEnds("2011-12", "2014-12")) {
      const w = { date_received_min: `${pOf(mIdx(p) - 2)}-01`, date_received_max: lastDay(p) };
      const d = getJson(`${API}?${q({ ...w, size: "0" })}`);
      meta = { license: d._meta.license, last_updated: d._meta.last_updated };
      const c = d.aggregations.company.company;
      if (c.sum_other_doc_count) throw new Error(`CFPB ${p}: ${c.sum_other_doc_count} complaints outside the company buckets`);
      quarters.push({ quarter: p, ...w, companies: Object.fromEntries(c.buckets.filter((b) => keep.has(b.key)).map((b) => [b.key, b.doc_count])) });
    }
    writeFileSync(cf, JSON.stringify({ source: "CFPB Consumer Complaint Database API: complaints received in each calendar quarter, Oct 2011 – Dec 2014, counted by the publisher by company, for the matched companies only",
      query: `${API}?date_received_min=<quarter start>&date_received_max=<quarter end>&size=0`, retrieved: new Date().toISOString().slice(0, 10), meta, quarters }));
  }
  if (FETCH && !existsSync(ff)) {
    const F = ["CERT", "REPDTE", "ASSET"], rows = [];
    for (const p of H.quarterEnds("2012-03", "2014-12")) {
      const r = getJson(`https://api.fdic.gov/banks/financials?${q({ filters: `REPDTE:${repdte(p)}`, fields: F.join(","), limit: "10000", format: "json" })}`);
      if (r.data.length !== r.meta.total) throw new Error(`FDIC ${p}: ${r.data.length} of ${r.meta.total}`);
      rows.push(...r.data.map((x) => F.map((k) => x.data[k] ?? null)));
    }
    writeFileSync(ff, JSON.stringify({ source: "FDIC BankFind Suite API, /banks/financials: every filer's total assets, each quarter Mar 2012 – Dec 2014", retrieved: new Date().toISOString().slice(0, 10), columns: F, rows }));
  }
  if (!existsSync(cf) || !existsSync(ff)) return null;
  const c = JSON.parse(readFileSync(cf, "utf8")), byQ = new Map(c.quarters.map((x) => [x.quarter, x.companies]));
  const fd = JSON.parse(readFileSync(ff, "utf8")), asset = new Map();
  for (const [cert, rep, a] of fd.rows) asset.set(`${cert}|${String(rep).replace(/^(\d{4})(\d\d)\d\d$/, "$1-$2").replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$1")}`, a);
  const vals = [], bankSet = new Set();
  for (const p of REF_WINDOWS) {
    const qs = [0, 3, 6, 9].map((k) => pOf(mIdx(p) - k)); if (!qs.every((x) => byQ.has(x))) continue;
    for (const b of banks) {
      if (!b.listedAs?.length) continue;
      let n = 0; for (const x of qs) for (const name of b.listedAs) n += byQ.get(x)[name] ?? 0;
      const a = asset.get(`${b.cert}|${p}`);
      if (n >= 50 && a > 0) { vals.push(Math.log10(n / (a / 1e6))); bankSet.add(b.cert); }
    }
  }
  vals.sort((x, y) => x - y);
  const qq = (pp) => vals[Math.floor((vals.length - 1) * pp)];
  return { median: qq(0.5), scale: (qq(0.75) - qq(0.25)) / 1.349, bankQuarters: vals.length, banks: bankSet.size, files: [REF_CFPB_FILE, REF_FDIC_FILE] };
}

// ── history: every bank that reported, not only today's ─────────────────────────────────────────────────────────────
// Where each FDIC filer was (state) and whether it was FDIC-insured, each quarter: so a bank that closed, merged or failed
// counts in the history of the quarters it reported, placed where it was at its last insured report.
export const PLACES_FILE = "fdic-places-2020-09_2026-09.json.gz";
export function fetchPlaces({ RAW, FETCH, getJson, q }) {
  const f = join(RAW, PLACES_FILE);
  if (FETCH && !existsSync(f)) {
    const F = ["CERT", "REPDTE", "STALP", "INSAGNT1", "BKCLASS"], rows = [];
    for (const p of H.quarterEnds("2020-09", "2026-09")) {
      const r = getJson(`https://api.fdic.gov/banks/financials?${q({ filters: `REPDTE:${repdte(p)}`, fields: F.join(","), limit: "10000", format: "json" })}`);
      if (r.data.length !== r.meta.total) throw new Error(`FDIC ${p}: ${r.data.length} of ${r.meta.total}`);
      rows.push(...r.data.map((x) => F.map((k) => x.data[k] ?? null)));
    }
    writeFileSync(f, gzipSync(JSON.stringify({ source: "FDIC BankFind Suite API, /banks/financials: every filer's state and deposit insurance, each quarter Sep 2020 – Sep 2026", retrieved: new Date().toISOString().slice(0, 10), columns: F, rows }), { level: 9 }));
  }
  if (!existsSync(f)) return null;
  const d = JSON.parse(gunzipSync(readFileSync(f)).toString("utf8"));
  const last = new Map();   // cert → { period, state } at its last insured report
  for (const [cert, rep, st, ins, cls] of d.rows) {
    if (ins !== "DIF" || cls === "OI" || !st) continue;
    const p = String(rep).replace(/^(\d{4})(\d\d)\d\d$/, "$1-$2").replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$1");
    const x = last.get(String(cert)); if (!x || p > x.period) last.set(String(cert), { period: p, state: st });
  }
  return last;
}

/** A group's line: each past quarter's median over every bank that reported then (today's `rows` and `past` ones that later
 *  closed, merged or failed), with its count; the latest quarter (`now`) is today's banks only, so the line ends on today's
 *  figure. Under `min` banks in a quarter, no median. `orgSer`: each bank's readings by quarter. */
export function historyTrend(rows, past, periods, now, min, med) {
  const all = [...rows, ...past];
  return periods.map((p) => { const xs = (p === now ? rows : all).map((r) => r.orgSer?.[p]).filter(Number.isFinite); return { period: p, n: xs.length, median: xs.length >= min ? Math.round(med(xs)) : null }; });
}

// ── Explore's extras: why a place's reading moved, and where a reading sits (aggregates only) ───────────────────────
// For each place (the US and each state) with a median: each input's median a year earlier and now, and what each input's
// change added, by the shipped method (lib/atlas/orgHealth.ts, orgParts, read on those medians and weighted by the share
// of banks with complaints data). An input is kept only where at least `min`
// banks have it at both dates, so no single bank's figure is ever shown. And the national, state and size-band spread of
// today's readings as percentile points (5th to 95th; never the lowest or highest reading), for groups of `rank` or more,
// so the score tool can place a reading in the browser. No bank is named or listed.
const { orgParts } = await import("../../lib/atlas/orgHealth.ts");
const { sizeBandOf, SIZE_BANDS } = await import("../../lib/atlas/operational.ts");
export const EXTRA_INPUTS = ["growth", "efficiency", "loanQuality", "capital", "complaints"];
export const PCT_POINTS = Array.from({ length: 19 }, (_, k) => 5 * (k + 1));
/** The value at percentile p (0–100) of sorted values, by linear interpolation. */
export const quantile = (s, p) => { const i = ((s.length - 1) * p) / 100, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const r2 = (x) => Math.round(x * 100) / 100;
export function whyGroup(orgRaw, rows, past, now, then, trend, min, med) {
  const at = (p, certs) => { const m = orgRaw.get(p); return certs.map((c) => m?.get(c)).filter(Boolean); };
  const nowX = at(now, rows.map((r) => r.cert)), thenX = at(then, [...rows, ...past].map((r) => r.cert));
  const inputs = {};
  for (const id of EXTRA_INPUTS) {
    const a = thenX.map((x) => x[id]).filter(Number.isFinite), b = nowX.map((x) => x[id]).filter(Number.isFinite);
    if (a.length >= min && b.length >= min) inputs[id] = { then: r2(med(a)), now: r2(med(b)), n: Math.min(a.length, b.length) };
  }
  // What each input's change adds, by the shipped method (orgParts) read on the group's medians, so each part moves the
  // same way as the medians shown: a bank with complaints data has half its weight on them, one without has none, so the
  // parts are weighted by the share of the banks here with complaints data (the momentum-only and both-sides readings).
  const share = inputs.complaints ? nowX.filter((x) => Number.isFinite(x.complaints)).length / Math.max(1, nowX.length) : 0;
  const fin = (k) => Object.fromEntries(["growth", "efficiency", "loanQuality", "capital"].filter((id) => inputs[id]).map((id) => [id, inputs[id][k]]));
  const mixed = (k) => {
    const a = orgParts(fin(k)), b = inputs.complaints ? orgParts({ ...fin(k), complaints: inputs.complaints[k] }) : null;
    if (!a) return null;
    return Object.fromEntries(EXTRA_INPUTS.filter((id) => a[id] !== undefined || b?.[id] !== undefined).map((id) => [id, (1 - share) * (a[id] ?? 0) + share * (b?.[id] ?? 0)]));
  };
  const m0 = mixed("then"), m1 = mixed("now"), contrib = {};
  if (m0 && m1) for (const id of EXTRA_INPUTS) if (m1[id] !== undefined && m0[id] !== undefined) contrib[id] = r2(m1[id] - m0[id]);
  const both = rows.filter((r) => orgParts(orgRaw.get(then)?.get(r.cert) ?? {}) && orgParts(orgRaw.get(now)?.get(r.cert) ?? {}));
  const t0 = trend?.find((t) => t.period === then)?.median ?? null, t1 = trend?.find((t) => t.period === now)?.median ?? null;
  return { then, now, score: { then: t0, now: t1 }, n: both.length, inputs, contrib };
}
export function distOf(values, rank) {
  const s = values.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length < rank ? null : { n: s.length, q: PCT_POINTS.map((p) => Math.round(quantile(s, p) * 10) / 10) };
}
export function orgExtras({ orgRaw, rows, pastRows, now, fdic, groups, min, rank, med }) {
  const then = pOf(mIdx(now) - 12);
  const why = { national: whyGroup(orgRaw, rows, pastRows, now, then, groups.national.trend, min, med), regions: {} };
  for (const [k, g] of Object.entries(groups.regions)) {
    if (g.hidden) continue;
    why.regions[k] = whyGroup(orgRaw, rows.filter((r) => r.region === k), pastRows.filter((r) => r.region === k), now, then, g.trend, min, med);
  }
  const scored = rows.filter((r) => Number.isFinite(r.org));
  const states = {}, sizes = {};
  for (const k of [...new Set(scored.map((r) => r.region))].sort()) { const d = distOf(scored.filter((r) => r.region === k).map((r) => r.org), rank); if (d) states[k] = d; }
  for (const b of SIZE_BANDS) {
    const d = distOf(scored.filter((r) => { const a = fdic.get(now)?.get(r.cert)?.ASSET; return a > 0 && sizeBandOf(a) === b.id; }).map((r) => r.org), rank);
    if (d) sizes[b.id] = d;
  }
  return { asOf: now, then, points: PCT_POINTS, dist: { national: distOf(scored.map((r) => r.org), rank), states, sizes }, why };
}
