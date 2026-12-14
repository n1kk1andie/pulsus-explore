// Operational Health (from regulators' openly licensed complaints data and, for US
// banks, FDIC filings; medians only in Explore) is defined separately, in lib/atlas/operational.ts.
//
// The Atlas: whole sectors read anonymously from public data, through the same
// engine an organisation's own readings go through, with the organisation
// placed among its peers. This file lists what is live and what is next.
//
// Live layers are built offline (scripts/atlas/*.mjs) into anonymous totals:
// by region and by size, never an institution's identity, its own figures, or
// the method's workings. Groups smaller than the layer's minGroup are hidden.

export type LayerStatus = "live" | "next";
export type SectorId = "banks" | "credit-unions" | "insurance" | "government" | "hospitals" | "universities";

export interface SectorDef { id: SectorId; label: string; status: LayerStatus; where: string }
export const SECTORS: SectorDef[] = [
  { id: "banks", label: "Banks", status: "live", where: "US, Europe, Colombia, Brazil" },
  { id: "credit-unions", label: "Credit unions", status: "live", where: "United States, Brazil" },
  { id: "insurance", label: "Insurance", status: "live", where: "Canada, Colombia; Europe as country totals" },
  { id: "government", label: "Government", status: "live", where: "US federal agencies; UK central government (FOI handling only)" },
  { id: "hospitals", label: "Hospitals", status: "live", where: "United States" },
  { id: "universities", label: "Universities", status: "next", where: "US and UK" },
];

/** The live layers, each a file in lib/atlas built by scripts/atlas. */
/** How deep the evidence behind a reading goes. Public data gives financial
 *  ratios or a handful of operational measures; only an organisation's own
 *  systems give a comprehensive operational reading. */
export type Evidence = "financial" | "operational-limited" | "operational-full";
export const EVIDENCE: { id: Evidence; label: string; text: string }[] = [
  { id: "financial", label: "Financial indicators", text: "Public financial ratios only: profitability, capital, loan quality and costs. They show financial condition, not how operations actually run." },
  { id: "operational-limited", label: "Limited operational indicators", text: "A few published operational measures, such as how budgets are committed, reporting accuracy and request backlogs. Part of the operational picture, not all of it." },
  { id: "operational-full", label: "Comprehensive operational reading", text: "An organisation's own systems, read continuously across its operations, with causes, treatments and recovery. Available only from the organisation's own data." },
];
export const evidenceOf = (e: Evidence) => EVIDENCE.find((x) => x.id === e)!;

/** `kind: "country-totals"`: read from each country's published totals, not from
 *  institutions (lib/atlas/layers.ts, LayerKind) — EIOPA's European insurance. */
export interface LayerDef { id: string; sector: SectorId; title: string; publisher: string; asOf: string; evidence: Evidence; kind?: "medians" | "country-totals" }
export const LAYERS: LayerDef[] = [
  { id: "us-banks", sector: "banks", title: "US banks", publisher: "FDIC (US bank regulator)", asOf: "2026-09", evidence: "financial" },
  { id: "eu-banks", sector: "banks", title: "Europe's largest banks", publisher: "European Banking Authority", asOf: "2025-06", evidence: "financial" },
  { id: "co-banks", sector: "banks", title: "Colombian banks", publisher: "Superintendencia Financiera de Colombia", asOf: "2026-06", evidence: "financial" },
  { id: "br-banks", sector: "banks", title: "Brazilian banks", publisher: "Banco Central do Brasil (IF.data, ODbL)", asOf: "2026-06", evidence: "financial" },
  { id: "us-credit-unions", sector: "credit-unions", title: "US credit unions", publisher: "NCUA (US credit union regulator)", asOf: "2026-06", evidence: "financial" },
  { id: "br-credit-coops", sector: "credit-unions", title: "Brazilian credit cooperatives", publisher: "Banco Central do Brasil (IF.data, ODbL)", asOf: "2026-06", evidence: "financial" },
  { id: "co-insurers", sector: "insurance", title: "Colombian insurers", publisher: "Superintendencia Financiera de Colombia", asOf: "2026-06", evidence: "financial" },
  { id: "eu-insurers", sector: "insurance", title: "European insurance (country totals)", publisher: "EIOPA insurance statistics (country totals)", asOf: "2026-06", evidence: "financial", kind: "country-totals" },
  { id: "us-hospitals", sector: "hospitals", title: "US hospitals", publisher: "CMS (Medicare cost reports)", asOf: "2024-12", evidence: "financial" },
  { id: "us-government", sector: "government", title: "US federal agencies", publisher: "USAspending.gov (US Treasury) and FOIA.gov (US Justice Department)", asOf: "2025-09", evidence: "operational-limited" },
  // OSFI's insurer returns as published on open.canada.ca (Open Government Licence – Canada): Canadian-incorporated insurers, from 2023.
  { id: "ca-insurers", sector: "insurance", title: "Canadian insurers", publisher: "OSFI insurer returns, via open.canada.ca", asOf: "2026-09", evidence: "financial" },
  // The Cabinet Office's FOI statistics (Open Government Licence v3.0): how each body handles FOI requests, and nothing else.
  { id: "uk-government", sector: "government", title: "UK central government (FOI handling)", publisher: "Cabinet Office, Freedom of Information statistics (gov.uk)", asOf: "2025-12", evidence: "operational-limited" },
];

/** Where public institution-level data has been identified as the next to add
 *  (ISO 3166 numeric). Live countries come from the layers themselves. */
export const NEXT: Record<string, string> = {
  "036": "Next: banks and credit unions, from the prudential regulator's institution-level statistics.",
  "356": "Next: banks, from the central bank's bank-wise statistics.",
  "826": "Operational Health is live for UK banks, building societies and insurers, as medians, from the FCA's firm-level complaints data, and central government is read on how it handles FOI requests. Next: the financial condition of banks and insurers, from published regulatory disclosures; universities.",
  "484": "Next: banks, from the banking supervisor's published institution data.",
  "152": "Next: banks, from the financial market commission's institution data.",
  "604": "Next: banks, from the banking supervisor's institution data.",
};
/** Places whose regulators' data was checked (December 2026) and cannot be used yet:
 *  no figures for each institution, or terms that do not allow reuse in Explore.
 *  Shown on the place's card in place of the general note; not coloured as "next",
 *  because nothing is planned until a source allows it. Each line names what was checked. */
const READ_OWN = " Organisations here are read from their own data, and placed among the nearest peers.";
export const CHECKED: Record<string, string> = {
  "388": "Checked December 2026: the central bank and the financial services regulator publish sector totals, not figures for each bank, building society, credit union or insurer, so Explore can't calculate scores here yet." + READ_OWN,
  "328": "Checked December 2026: the Bank of Guyana publishes each bank's ratios, but its terms reserve all rights, so Explore doesn't use them without its permission." + READ_OWN,
  "084": "Checked December 2026: the Central Bank of Belize publishes each bank's and credit union's figures, but states no terms that allow reuse, so Explore doesn't use them without its permission." + READ_OWN,
  "214": "Checked December 2026: the Superintendencia de Bancos publishes figures for each institution, but its terms reserve all rights, so Explore doesn't use them without its permission." + READ_OWN,
  "780": "Checked December 2026: the Central Bank of Trinidad and Tobago publishes sector totals, not figures for each institution, and its terms allow only non-commercial reuse." + READ_OWN,
  "052": "Checked December 2026: the Central Bank of Barbados publishes sector totals, not figures for each bank." + READ_OWN,
  "136": "Checked December 2026: the Cayman Islands Monetary Authority publishes sector totals, not figures for each bank." + READ_OWN,
  "332": "Checked December 2026: the Bank of the Republic of Haiti's terms allow personal use only, not reuse on another site." + READ_OWN,
};
export const ELSEWHERE = "No public institution-level data is available here yet. Organisations here are read from their own data, and placed among the nearest peers.";
