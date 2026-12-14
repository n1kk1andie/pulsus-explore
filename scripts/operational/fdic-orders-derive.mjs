// Back-test input, analysis only: the FDIC's enforcement orders (an export of orders.fdic.gov, saved by hand, kept out of
// the repo) reduced to the three fields the back-test needs: FDIC certificate, issue date and category. Actions taken
// only (stipulated orders and written agreements, adjudicated decisions, temporary or emergency orders, notices of charges
// and of hearing); terminations and modifications, and rows that are partly one, are left out. The export is read as
// data: its fields are parsed as text, nothing in it is run.
//   node scripts/operational/fdic-orders-derive.mjs <EDOOrders.csv>   → scripts/operational/data/fdic-enforcement-orders.csv
import { readFileSync, writeFileSync } from "node:fs";
const ACTION = ["Stipulated Orders and Written Agreements", "Adjudicated Decisions including Interlocutory or Summary Decisions", "Temporary or Emergency Order", "Notice of Charges & of Hearing"];
const SKIP = ["Termination of Action", "Modification of Action"];
const short = { "Stipulated Orders and Written Agreements": "stipulated", "Adjudicated Decisions including Interlocutory or Summary Decisions": "adjudicated", "Temporary or Emergency Order": "temporary", "Notice of Charges & of Hearing": "notice" };
const text = readFileSync(process.argv[2], "utf8").replace(/^﻿/, "");
const rows = []; let row = [], f = "", q = false;
for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f.replace(/\r$/, "")); rows.push(row); row = []; f = ""; } else f += c; }
if (f || row.length) { row.push(f); rows.push(row); }
const h = rows[0].map((x) => x.trim()), I = (k) => h.indexOf(k);
const out = new Set(), stats = { rows: rows.length - 1, kept: 0, noDate: 0, noCert: 0, notAction: 0 };
for (const r of rows.slice(1)) {
  if (r.length < h.length - 2) continue;
  const cats = String(r[I("Category")] ?? "").split(";").map((x) => x.trim()).filter(Boolean);
  if (!cats.some((c) => ACTION.includes(c)) || cats.some((c) => SKIP.includes(c))) { stats.notAction++; continue; }
  const d = String(r[I("Issued Date")] ?? "").trim(); if (!/^\d{4}-\d\d-\d\d$/.test(d)) { stats.noDate++; continue; }
  const certs = String(r[I("Cert Number")] ?? "").split(";").map((x) => x.trim()).filter((x) => /^[1-9]\d*$/.test(x));
  if (!certs.length) { stats.noCert++; continue; }
  const cat = short[cats.find((c) => ACTION.includes(c))];
  for (const c of certs) out.add(`${c},${d},${cat}`);
  stats.kept++;
}
writeFileSync(new URL("./data/fdic-enforcement-orders.csv", import.meta.url), ["cert,date,category", ...[...out].sort()].join("\n") + "\n");
console.log(JSON.stringify({ ...stats, lines: out.size }));
