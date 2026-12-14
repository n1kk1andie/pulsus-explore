// Fetch helpers for the failed-bank back-test (scripts/operational/backtest-emm.mjs), analysis only. Every file is
// cached as served in the cache folder given; nothing here is written into the app or its data.
//   FDIC institutions (every institution, active or not): CERT, names, city, state, OCC charter, RSSD, holding company.
//   OCC enforcement actions (apps.occ.gov/EASearch): every action, dated by its complete date.
//   Federal Reserve enforcement actions (federalreserve.gov, the CSV behind its Enforcement Actions page).
//   SEC EDGAR: holding companies' 8-K filings and their items (data.sec.gov submissions), Item 5.02 = officer and
//   director departures and appointments. Requests carry a generic User-Agent, no contact details.
// FDIC enforcement decisions (orders.fdic.gov) did not answer from this container, so they are not used.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const UA = "Pulsus research";
const get = (url, ua = false) => execFileSync("curl", ["-sSfL", "-m", "300", ...(ua ? ["-A", UA] : []), url], { maxBuffer: 256 << 20 }).toString("utf8");
const cachedText = (cache, name, url, ua = false) => { mkdirSync(cache, { recursive: true }); const f = join(cache, name); if (!existsSync(f)) writeFileSync(f, get(url, ua)); return readFileSync(f, "utf8"); };
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Every FDIC institution, active or not: Map cert → its record. */
export function fdicInstitutions(cache) {
  const F = "CERT,NAME,CITY,STALP,STNAME,CHARTER,CHRTAGNT,FED_RSSD,RSSDHCR,NAMEHCR,ACTIVE";
  const out = new Map();
  for (let off = 0; off < 40000; off += 10000) {
    const d = JSON.parse(cachedText(cache, `fdic-institutions-${off}.json`, `https://api.fdic.gov/banks/institutions?fields=${F}&limit=10000&offset=${off}&sort_by=CERT&sort_order=ASC&format=json`));
    for (const x of d.data) out.set(x.data.CERT, x.data);
    if (d.data.length < 10000) break;
  }
  return out;
}
export const norm = (s) => String(s || "").toUpperCase().replace(/&/g, " AND ").replace(/[’'`.,()/-]/g, " ").replace(/\bTHE\b/g, " ")
  .replace(/\bNATIONAL ASSOCIATION\b/g, "NA").replace(/\bN A\b/g, "NA").replace(/\bCORPORATION\b/g, "CORP").replace(/\bCOMPANY\b/g, "CO").replace(/\bINCORPORATED\b/g, "INC")
  .replace(/\b(INC|LTD|LLC)\b/g, " ").replace(/\s+/g, " ").trim();
const day = (s) => String(s).slice(0, 10);

/** Enforcement actions against institutions, OCC and Federal Reserve: Map cert → sorted list of action dates (YYYY-MM-DD).
 *  OCC: institution actions, matched by OCC charter number. Fed: actions naming a banking organisation, matched by the
 *  bank's name and state, or by its holding company's name (then counted for each of its banks). */
export function enforcement(cache, inst, withFdic = false) {
  const byCert = new Map(); const add = (cert, d) => { if (!byCert.has(cert)) byCert.set(cert, []); byCert.get(cert).push(d); };
  const stats = { occ: 0, occMatched: 0, fed: 0, fedMatched: 0 };
  const occ = JSON.parse(cachedText(cache, "occ-enforcement.json", "https://apps.occ.gov/EASearch/api/WebSearch/Actions?Search=&StartDateMin=01/01/2014&Skip=0&Take=200"));
  const byCharter = new Map(); for (const r of inst.values()) if (r.CHARTER && r.CHARTER !== "0" && r.CHRTAGNT === "OCC") byCharter.set(String(r.CHARTER), r.CERT);
  for (const a of occ) {
    if (a.EnforcementInstIAPType !== "Institution" || !a.CharterNumber) continue;
    stats.occ++; const cert = byCharter.get(String(a.CharterNumber)); if (cert === undefined) continue;
    stats.occMatched++; add(cert, day(a.CompleteDate));
  }
  const csv = cachedText(cache, "fed-enforcement.csv", "https://www.federalreserve.gov/supervisionreg/files/enforcementactions.csv").replace(/^﻿/, "");
  const rows = parseCsv(csv); const h = rows[0], I = (k) => h.indexOf(k);
  const byNameState = new Map(), byHc = new Map();
  for (const r of inst.values()) {
    byNameState.set(`${norm(r.NAME)}|${norm(r.STNAME)}`, [...(byNameState.get(`${norm(r.NAME)}|${norm(r.STNAME)}`) || []), r.CERT]);
    if (r.NAMEHCR) byHc.set(norm(r.NAMEHCR), [...(byHc.get(norm(r.NAMEHCR)) || []), r.CERT]);
  }
  for (const r of rows.slice(1)) {
    const org = r[I("Banking Organization")], d = r[I("Effective Date")];
    if (!org || !/^\d{4}-\d\d-\d\d$/.test(d) || d < "2005-01-01") continue;
    stats.fed++;
    const parts = org.split(",").map((x) => x.trim());
    const state = parts.at(-1), name = parts.slice(0, Math.max(1, parts.length - 2)).join(" ");
    const hit = byNameState.get(`${norm(name)}|${norm(state)}`) || byHc.get(norm(name)) || null;
    if (!hit) continue;
    stats.fedMatched++; for (const c of hit) add(c, d);
  }
  // FDIC: its enforcement orders (scripts/operational/data/fdic-enforcement-orders.csv, derived by fdic-orders-derive.mjs
  // from an export of orders.fdic.gov): actions taken only, by FDIC certificate and issue date.
  const fdicFile = new URL("./data/fdic-enforcement-orders.csv", import.meta.url);
  if (withFdic && existsSync(fdicFile)) {
    for (const line of readFileSync(fdicFile, "utf8").trim().split("\n").slice(1)) { const [cert, d] = line.split(","); stats.fdic = (stats.fdic || 0) + 1; if (inst.has(Number(cert))) { stats.fdicMatched = (stats.fdicMatched || 0) + 1; add(Number(cert), d); } }
  }
  for (const v of byCert.values()) v.sort();
  return { byCert, stats };
}
function parseCsv(text) {
  const out = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f.replace(/\r$/, "")); out.push(row); row = []; f = ""; } else f += c; }
  if (f || row.length) { row.push(f.replace(/\r$/, "")); out.push(row); }
  return out;
}

/** Senior leadership changes from SEC 8-K Item 5.02, for banks whose holding company (or the bank itself) files with the
 *  SEC: Map cert → sorted filing dates. A name is matched only when EDGAR's entity name equals the FDIC's, normalised. */
export function departures(cache, inst, certs) {
  const byCert = new Map(); const stats = { names: 0, matched: 0, banks: 0 };
  const nameOf = new Map();   // normalised name → certs
  for (const c of certs) { const r = inst.get(c); if (!r) continue; for (const n of [r.NAMEHCR, r.NAME]) if (n) { const k = norm(n); nameOf.set(k, [...new Set([...(nameOf.get(k) || []), c])]); } }
  mkdirSync(join(cache, "edgar"), { recursive: true });
  const cikOf = new Map();
  for (const [k] of nameOf) {
    stats.names++;
    const f = join(cache, "edgar", `entity-${k.replace(/[^A-Z0-9]+/g, "_").slice(0, 80)}.json`);
    if (!existsSync(f)) { try { writeFileSync(f, get(`https://efts.sec.gov/LATEST/search-index?keysTyped=${encodeURIComponent(k)}`, true)); } catch { writeFileSync(f, "{}"); } sleep(120); }
    let hits = []; try { hits = JSON.parse(readFileSync(f, "utf8")).hits?.hits || []; } catch { /* none */ }
    const m = hits.find((x) => norm(x._source?.entity) === k);
    if (m) cikOf.set(k, m._id);
  }
  for (const [k, cik] of cikOf) {
    stats.matched++;
    const f = join(cache, "edgar", `CIK${String(cik).padStart(10, "0")}.json`);
    if (!existsSync(f)) { try { writeFileSync(f, get(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, "0")}.json`, true)); } catch { writeFileSync(f, "{}"); } sleep(120); }
    let d = {}; try { d = JSON.parse(readFileSync(f, "utf8")); } catch { /* none */ }
    const r = d.filings?.recent; if (!r) continue;
    const dates = []; for (let i = 0; i < r.form.length; i++) if (/^8-K/.test(r.form[i]) && String(r.items[i] || "").split(",").includes("5.02")) dates.push(r.filingDate[i]);
    for (const c of nameOf.get(k)) byCert.set(c, [...new Set([...(byCert.get(c) || []), ...dates])].sort());
  }
  stats.banks = byCert.size;
  return { byCert, stats };
}
/** How many dates fall in the `months` before a quarter end (inclusive of it, none after: no look-ahead). */
export function countBefore(dates, qEnd, months) {
  if (!dates?.length) return 0;
  const end = `${qEnd.slice(0, 4)}-${qEnd.slice(4, 6)}-${qEnd.slice(6, 8)}`;
  const y = Number(qEnd.slice(0, 4)), m = Number(qEnd.slice(4, 6)) - months; const sy = y + Math.floor((m - 1) / 12), sm = ((m - 1) % 12 + 12) % 12 + 1;
  const start = `${sy}-${String(sm).padStart(2, "0")}-${qEnd.slice(6, 8)}`;
  return dates.filter((d) => d > start && d <= end).length;
}
