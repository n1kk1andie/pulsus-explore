"use client";

// Explore, the free view of Pulsus Platform, as an app: the world map fills the screen and everything
// floats over it. Tap a country to fly there and open its card; drill into
// states; play the years; see the movers; pin up to four groups to compare;
// search; filter. No sign-in. The figures are the finished, anonymous
// aggregates in lib/atlas/data (no institution is named, none of the method).

import { useTheme as useSharedTheme } from "./useTheme";
import { trackOnce } from "../lib/track";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExploreData, Mover, Hotspot } from "../lib/atlas/explore";
import type { AtlasGroup, AtlasLayer } from "../lib/atlas/layers";
import { countryGroup, isCountryTotals, isOdbl, licenceTitle, medianLayers, regionKeyOf } from "../lib/atlas/layers";
import { INSIGHT_MIN, insightsOf } from "../lib/atlas/explore";
import { CALCULATORS } from "../lib/calculators/list";
import { Heartbeat, Matrix, Shapes, TOTALS_TIP, beatSentence, moveLine, type Cell, type MatrixData, type ShapeRow } from "./PulseOverview";
import { ALL, ALL_DEF, allSectors, inView, valueAt, type Measure } from "../lib/atlas/allSectors";
import { BAND_LABEL, RANK_MIN, SHOW_MIN, bandClass, bandOf, canRank, canShow, rankCount, rankedFirst, sampleText } from "../lib/atlas/bands";
import { CHECKED, ELSEWHERE, LAYERS, NEXT, SECTORS, type LayerDef, type SectorId } from "../lib/atlas/catalog";
import { OPS_SOURCES, OP_SOURCE, type OpsGroup, type OpsPublicGroup, type OpsSectorKey } from "../lib/atlas/operational";
import { BASIS_O, COUNTRY, NamedOnPlatform, OP_PLAIN, PlaceOpsCard, SAME_COUNTRY, TwoBases, UsBanksSignals, UsStateOpsCard, medianLabel, shadeText, type OpsData } from "./Ops";
import type { BasisFigure, UsBanksGroup } from "../lib/atlas/operational";
import { STATE_NAME } from "../lib/atlas/place-names";
import { GOV_NOTE, ORG_ENGAGEMENT_NOTE } from "../lib/atlas/orgHealth";
import { LENSES, NO_FINANCIAL, financialView, lensFromSearch, orgMix, orgSeries, stageMix, withOrgHealth, type LensId } from "../lib/atlas/orgLayer";
import { OUTLOOK_SECTORS, stayRates, type OutlookMatrices } from "../lib/atlas/outlook";
import outlookTables from "../lib/atlas/data/outlook-matrices.json";
import { States, LIFE } from "./States";
import ReadMore, { type ReadMoreItem } from "./ReadMore";
import { ABOUT_PAGES } from "./AboutNav";
// The front card's stages bar: the same order and colours as the stage cards.
const FC_STAGES = LIFE;
import { allCards, cardLabel, cardLine, cardSummary, orgAtOf, slugOf, type CardCtx, type OrgView } from "../lib/atlas/cards";
import { searchIndex, wordsOf, type SearchEntry } from "../lib/atlas/search";
import { whyFor, type WhyExtras } from "../lib/atlas/why";
import orgExtras from "../lib/atlas/data/org-extras.json";
import { ShareEmbed, WhyMoved } from "./CardTools";
import SearchBox from "./SearchBox";
import { CardFollow, FollowingSettings, SinceBanner, SinceProvider } from "./follow/Follow";
import { targetKey } from "../lib/follow";
import { cardsOf } from "../lib/cards";
import { ASK_URL, MEASURE_NAME, coversText, explainEmpty, findPlaceIn, findSector, fold, institutionCoverage, isosOf, layerCoverage, sayEmpty } from "../lib/atlas/places";

export interface World { w: number; h: number; countries: { id: string; name: string; d: string }[] }
type Sel = { layerId: string; region: string | null } | null;   // region null: the layer as a whole; layerId "ops": a country in the Operational Health view; "ops-us": a US state there
/** Which measure the map shows: Organisational Health (each place's own score; for US banks, momentum minus disorder on the cards) or Operational Health; both as medians, naming no institution. */
type Lens = LensId;
const OPS_SECTORS = ["banks", "credit-unions", "insurance"];

const ABOUT = "https://about.pulsus.tech";
const PLATFORM = (process.env.NEXT_PUBLIC_PLATFORM_URL || "https://executive.pulsus.tech").replace(/\/+$/, "");
const WORD: Record<Measure, string> = { ohi: "Organisational Health", oh: "Operational Health" };
/** The three lenses, in one plain sentence (the Directory; the method page says the same). */
const LENS_PLAIN = "Three views: Organisational, the headline score; Financial, each place's published financial score; Operational, from complaints data and, for US banks, operating signals.";
const SHORT: Record<Measure, string> = { ohi: "Org. Health", oh: "Op. Health" };
type Sector = SectorId | "all";
/** Each stage's stay rate, for the sectors with a fitted table (lib/atlas/outlook.ts stayRates; shown since 17 Dec 2026
 *  instead of the chance of each stage next). */
const STAY: Record<string, ReturnType<typeof stayRates> | undefined> = Object.fromEntries(OUTLOOK_SECTORS.map((k) => [k, stayRates((outlookTables as unknown as OutlookMatrices).sectors[k])]));
const NOUN: Record<Sector, string> = { all: "organisations", banks: "banks", "credit-unions": "credit unions", insurance: "insurers", government: "agencies", hospitals: "hospitals", universities: "universities" };
// The colours follow day or night through CSS variables (app/map.css).
const COLOR = { good: "var(--good)", watch: "var(--watch)", bad: "var(--bad)", few: "var(--few)", next: "var(--next)", none: "var(--none)" } as const;
/** A score's colour: a smooth gradient along 0–100, red through amber to green.
 *  Continuous, with no cut-off: Explore applies no bands or classifications. */
const shade = (v: number) => {
  const x = Math.max(0, Math.min(100, v));
  return x <= 50 ? `color-mix(in oklab, var(--watch) ${x * 2}%, var(--bad))` : `color-mix(in oklab, var(--good) ${(x - 50) * 2}%, var(--watch))`;
};
/** A history line's colour: the shade of its latest reading. */
const lineShade = (vs: (number | null)[]) => { const v = vs.filter((x): x is number => x !== null); return v.length ? shade(v[v.length - 1]) : "var(--mute)"; };

const TILES: [string, number, number][] = [
  ["AK", 0, 0], ["ME", 11, 0], ["VT", 10, 1], ["NH", 11, 1],
  ["WA", 1, 2], ["ID", 2, 2], ["MT", 3, 2], ["ND", 4, 2], ["MN", 5, 2], ["IL", 6, 2], ["WI", 7, 2], ["MI", 8, 2], ["NY", 9, 2], ["RI", 10, 2], ["MA", 11, 2],
  ["OR", 1, 3], ["NV", 2, 3], ["WY", 3, 3], ["SD", 4, 3], ["IA", 5, 3], ["IN", 6, 3], ["OH", 7, 3], ["PA", 8, 3], ["NJ", 9, 3], ["CT", 10, 3],
  ["CA", 1, 4], ["UT", 2, 4], ["CO", 3, 4], ["NE", 4, 4], ["MO", 5, 4], ["KY", 6, 4], ["WV", 7, 4], ["VA", 8, 4], ["MD", 9, 4], ["DE", 10, 4],
  ["AZ", 2, 5], ["NM", 3, 5], ["KS", 4, 5], ["AR", 5, 5], ["TN", 6, 5], ["NC", 7, 5], ["SC", 8, 5], ["DC", 9, 5],
  ["OK", 4, 6], ["LA", 5, 6], ["MS", 6, 6], ["AL", 7, 6], ["GA", 8, 6],
  ["HI", 0, 7], ["TX", 4, 7], ["FL", 9, 7], ["PR", 11, 7],
];
const quarter = (p: string) => `Q${Math.ceil(Number(p.slice(5, 7)) / 3)} ${p.slice(0, 4)}`;
const when = (l: { cadence?: string }, p: string) => (l.cadence === "yearly" ? `FY${p.slice(0, 4)}` : quarter(p));
const n0 = (x: number) => x.toLocaleString("en-US");
/** The most places the comparison holds at once. */
const MAX_PINS = 4;


/** The regulator's own figures beside the Pulsus score: each indicator's median
 *  across the place's organisations, with its source and date, and how the
 *  score is formed (without the proprietary weighting). Medians only: no
 *  institution's figures are ever shown. */
/** The sample band beside a median, with its count: "Limited sample · 14 banks";
 *  below 10, the count alone. Small, and the same everywhere (lib/atlas/bands.ts). */
function Sample({ n, many, one }: { n: number; many: string; one?: string }) {
  return <p className={`xa-sample is-${bandOf(n)}`}>{!canShow(n) && <b>{BAND_LABEL.insufficient} · </b>}{sampleText(n, many, one ?? many.replace(/ies$/, "y").replace(/s$/, ""))}</p>;
}
/** A group's band, as a short word for a list row. */
const band = (n: number) => BAND_LABEL[bandOf(n)];
/** A group on the map: a limited sample is drawn lighter and hatched. */
const limCls = (g: { n: number; hidden?: boolean } | null | undefined) => (g && !g.hidden && canShow(g.n) && bandClass(g.n) ? ` ${bandClass(g.n)}` : "");

/** Both Pulsus measures, side by side: Organisational Health from the regulatory
 *  indicators, and Operational Health, which public data cannot supply. */
/** A place's Operational Health, as the card shows it: a group's median (OpsGroup), or, for US banks,
 *  the median of every bank there (us: operating signals, plus complaints for the banks that have them). No institution is named. */
type PlaceOps = { g: Pick<OpsGroup, "n" | "listed" | "hidden" | "median">; word: string; us?: UsBanksGroup; period?: string; named?: boolean;
  /** US banks: the two bases, each on its own, never blended into one headline. */
  bases?: { complaints?: BasisFigure; operating?: BasisFigure; cWord?: string; where: string } };
/** A place's Organisational Health as a card shows it (lib/atlas/orgHealth.ts): "emm" (momentum minus disorder, US banks),
 *  one side only, or "mixed" across sectors. `financial`: the Financial Health shown beside it. */
/** What the momentum-minus-disorder reading is, in plain words. */
const EMM_PLAIN = "Momentum (the financial side, from FDIC filings) minus disorder (complaints, where the CFPB publishes them for the bank), each read against one fixed reference, the two sides with equal weight.";
/** Organisational Health first, then, published separately, the Financial Health score (and Operational Health, below). */
function OrgRows({ v, org, fin, finFirst }: { v: number | undefined; org: OrgView; fin: boolean; finFirst?: boolean }) {
  const f = org.single ? (fin ? v : undefined) : org.financial ?? undefined;
  const fRow = f !== undefined && <div><dt>Financial Health</dt><dd><b>{f}</b><span>/100</span></dd><dd className="xa-mnote"><p>Published separately: each institution scored out of 100 from the financial figures its regulator publishes, against fixed levels. A place&apos;s score is the median of its institutions{org.single ? "" : "; across sectors, each sector's median weighted by its number of organisations"}.</p></dd></div>;
  return (
    <>
      {finFirst && fRow}
      <div><dt>Organisational Health</dt><dd><b>{org.score ?? "—"}</b>{org.score !== null && <span>/100</span>}</dd>
        <dd className="xa-mnote"><p>{org.basis === "emm" ? <>{org.single ? "The median bank here: " : ""}{EMM_PLAIN} {ORG_ENGAGEMENT_NOTE}</>
          : org.single && !fin ? <>Each organisation scored out of 100 from the operational measures its government publishes; a place&apos;s score is the median of its organisations. {GOV_NOTE}</>
          : null} {org.note}</p></dd></div>
      {!finFirst && fRow}
    </>
  );
}
function Measures({ v, org, fin, finFirst, ops, onOps }: { v: number | undefined; org: OrgView; fin: boolean; finFirst?: boolean; ops?: PlaceOps | null; onOps?: () => void }) {
  const og = ops?.g;
  if (ops?.bases) return (
    <>
      <dl className="xa-measures">
        <OrgRows v={v} org={org} fin={fin} finFirst={finFirst} />
      </dl>
      <p className="xa-label">Operational Health · two separate bases, never blended with each other</p>
      <TwoBases complaints={ops.bases.complaints} operating={ops.bases.operating} cWord={ops.bases.cWord} where={ops.bases.where} />
      {ops.named !== false && onOps && <p className="xa-muted small"><button className="xa-linkbtn" onClick={onOps}>Operational Health by country and state</button></p>}
    </>
  );
  return (
    <>
    <dl className="xa-measures">
      <OrgRows v={v} org={org} fin={fin} finFirst={finFirst} />
      <div><dt>Operational Health</dt>
        <dd>{og && !og.hidden ? <><b>{og.median}</b><span>/100</span></> : <b className="xa-dash">—</b>}</dd>
        <dd className="xa-mnote">{og && og.listed > 0 && <Sample n={og.n} many={`scored ${ops!.word}`} />}
        <p>{og && !og.hidden && ops!.us ? <>The median of the {og.n.toLocaleString("en-US")} {ops!.word} with a score, from operating signals in FDIC call reports ({(ops!.period || "").replace(/^Y/, "y")}){ops!.us.withComplaints ? <>, with complaints data as well for {ops!.us.withComplaints} of them</> : null}. {OP_PLAIN} No bank is named here.</>
          : og && !og.hidden ? <>{ops!.word}, {medianLabel(og.n)} from published complaints data. {SAME_COUNTRY}</>
          : og && og.listed ? <>Too few of the {ops!.word} have a score for a median.</>
          : <>No Operational Health score from complaints data covers these organisations yet.</>}
          {og && og.listed > 0 && onOps && ops!.named !== false && <> <button className="xa-linkbtn" onClick={onOps}>Operational Health by country</button></>}</p></dd>
      </div>
    </dl>
    </>
  );
}

/** Brazil's states and the Federal District, by the code IF.data gives each head office. */
const BR_STATE: Record<string, string> = { AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Federal District", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins" };

/** A source's licence notice: the attribution it asks for and a link to the licence. The ODbL
 *  (ODbL 4.3) also asks that the figures Explore publishes from it can be downloaded. */
function Licence({ l }: { l: NonNullable<AtlasLayer["licence"]> }) {
  if (isOdbl(l)) return <p className="xa-src-line">{l.attribution} The figures Explore publishes from it are made available under the <a href={l.url}>Open Database License (ODbL) 1.0</a>; <a href="/data/brazil">download them</a>.</p>;
  return <p className="xa-src-line">{l.attribution} Licence: <a href={l.url}>{licenceTitle(l)}</a>. Scores calculated by Pulsus; the publisher does not endorse them.</p>;
}

function Indicators({ l, g, publisher }: { l: AtlasLayer; g: AtlasGroup; publisher: string }) {
  const all = l.indicators || [];
  const ind = all.filter((i) => !i.context), ctx = all.filter((i) => i.context);
  const fmt = (v: number | null | undefined, unit: string) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : `${v.toFixed(Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2)}${unit}`);
  const higher = ind.filter((i) => i.better === "higher").map((i) => i.label.toLowerCase());
  const lower = ind.filter((i) => i.better === "lower").map((i) => i.label.toLowerCase());
  const list = (xs: typeof all) => <dl>{xs.map((i) => <div key={i.id}><dt>{i.label}</dt><dd>{fmt(g.ind?.[i.id], i.unit)}</dd></div>)}</dl>;
  return (
    <div className="xa-ind">
      <p className="xa-label">Regulatory indicators · median of {g.n.toLocaleString("en-US")} · {band(g.n)}</p>
      {list(ind)}
      {ctx.length > 0 && (
        <>
          <p className="xa-label xa-ctx-h">Funding, rate and liquidity risk · shown for context, not part of the score</p>
          {list(ctx)}
        </>
      )}
      <p className="xa-src-line">Source: {publisher}, {when(l, l.asOf)}{ctx.length ? " · risk measures calculated by Pulsus from the same filings" : ""} · Pulsus independent analysis</p>
      {l.licence && <Licence l={l.licence} />}
      {!isCountryTotals(l) && l.note && <p className="xa-note">{l.note}</p>}
      <details className="xa-how">
        <summary>How this score was calculated</summary>
        <p>Each institution is scored out of 100 from the figures its regulator or government publishes, the indicators above, each measured against its own fixed levels over up to three years. A place&apos;s score is the median of its institutions.</p>
        <p>{higher.length ? `Higher is stronger for ${higher.join(", ")}` : ""}{lower.length ? `${higher.length ? "; lower" : "Lower"} is stronger for ${lower.join(", ")}` : ""}. The Pulsus engine combines the indicators into one score out of 100, calculated the same way for every place. The score is not placed into bands or categories.</p>
        {ctx.length > 0 && <p>{ctx.map((i) => i.label).join(", ")} are shown beside the score because they describe funding, interest-rate and liquidity risk, which the score itself does not measure. They do not change the score.</p>}
        <p>The same inputs always give the same score. The weighting is proprietary (patent pending).</p>
        <p><a href="/technology#score">Learn more about the method →</a></p>
      </details>
    </div>
  );
}

/** A country-level reading, as its card shows it: what it is, and what it is not. */
const TOTALS_LABEL = "Country-level reading (EIOPA totals)";
const TOTALS_WHY = "Read from the totals EIOPA publishes for all of a country's reporting insurance and reinsurance undertakings, through the same engine and fixed levels as every other score, shown as the average of the last four quarters. It is not a median of insurers: there is no spread of institutions behind it, so it is never ranked, compared, counted in a sector's or region's median, or listed among the movers.";
/** EIOPA's reuse terms, as its legal notice asks: the acknowledgement, the twofold disclaimer, and where the original is free. */
function Terms({ t }: { t: NonNullable<AtlasLayer["terms"]> }) {
  return (
    <div className="xa-terms">
      <p>{t.acknowledgement}</p>
      <p>{t.disclaimer}</p>
      <p>{t.free} <a href={t.data}>EIOPA insurance statistics</a> · <a href={t.url}>EIOPA legal notice</a></p>
    </div>
  );
}
/** The regulatory indicators behind a country-level reading: the country's own totals, not medians. */
function TotalsIndicators({ l, g }: { l: AtlasLayer; g: AtlasGroup }) {
  const ind = l.indicators || [];
  const fmt = (v: number | null | undefined, unit: string) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : `${v.toFixed(Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2)}${unit}`);
  const higher = ind.filter((i) => i.better === "higher").map((i) => i.label.toLowerCase());
  const lower = ind.filter((i) => i.better === "lower").map((i) => i.label.toLowerCase());
  return (
    <div className="xa-ind">
      <p className="xa-label">Regulatory indicators · from country totals, not medians</p>
      <dl>{ind.map((i) => { const out = g.excluded?.find((x) => x.id === i.id); return <div key={i.id}><dt>{i.label}</dt><dd title={out?.why}>{out ? "left out" : fmt(g.ind?.[i.id], i.unit)}</dd></div>; })}</dl>
      {g.excluded?.map((x) => <p key={x.id} className="xa-note">{x.why} The reading is calculated from the other indicators; no value is put in its place.</p>)}
      <p className="xa-src-line">Source: EIOPA insurance statistics, Solvency II, solo undertakings, {when(l, l.asOf)} · Pulsus independent analysis</p>
      <details className="xa-how">
        <summary>How this reading was calculated</summary>
        <p>EIOPA publishes, for each country, the totals of every insurance and reinsurance undertaking that reports to its supervisor, and its own ratios of them. The SCR and MCR coverage ratios are EIOPA&apos;s; the excess of assets over liabilities to total assets is calculated from its balance sheet totals; the non-life combined and expense ratios are calculated as EIOPA defines them (claims and expenses incurred over premiums earned, net of reinsurance), over the trailing four quarters, from its year-to-date figures, so they do not swing with the season.</p>
        <p>{higher.length ? `Higher is stronger for ${higher.join(", ")}` : ""}{lower.length ? `${higher.length ? "; lower" : "Lower"} is stronger for ${lower.join(", ")}` : ""}. Each is measured against its own fixed levels over up to three years, and the Pulsus engine combines them into one score out of 100, as for every other place. As one country&apos;s totals are a single reading, not a median of many, each figure shown (the latest, the trend line and the map&apos;s colour) is the average of the last four quarters (of fewer for the first three quarters of the series).</p>
        <p>Its limits: a country&apos;s totals are dominated by its largest undertakings, and a country with a few very strong and many weak insurers can read well. It says nothing about how the insurers in between are doing. Undertakings exempted from quarterly reporting are not in the quarterly totals.</p>
        <p><a href="/technology#totals">Country-level readings, and their limits →</a></p>
      </details>
    </div>
  );
}

const I_CU = "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8";
const I_SHIELD = "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z";
const I_GOV = "M5 22V3M5 4h12l-2.5 4L17 12H5";
const I_HOSP = "M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M3 21h18M12 7v6M9 10h6";
const I_UNI = "M22 10 12 5 2 10l10 5 10-5zM6 12v5c3 2 9 2 12 0v-5";
const SECTOR_ICON: Record<string, string> = { banks: "M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M12 3l9 5H3z", "credit-unions": I_CU, insurance: I_SHIELD, government: I_GOV, hospitals: I_HOSP, universities: I_UNI };
/** Why a region has no figures in Explore yet: shown under the grid instead of empty rows. */
/** Why a box in the Sector by region grid is empty, in a few words. Only what has been checked. */
const EMPTY_WHY: Record<string, Record<string, string>> = {
  lac: { government: "No openly licensed source found yet", hospitals: "No figures for each hospital found" },
  eu: { "credit-unions": "Published as totals only", hospitals: "No EU-wide source; NHS England's terms not yet confirmed" },
};
const NOT_COVERED: Record<string, string> = {
  af: "South Africa's central bank requires written consent to reuse its data and publishes no profit or capital figures for each bank; other countries not yet checked",
  me: "no source checked yet",
  as: "India's central bank reserves all rights to its data; other countries not yet checked",
  oc: "Australia's open data has no profit or loan-quality figures for each institution, so the score can't be calculated; New Zealand not yet checked",
};
/** Checked December 2026, regulator by regulator (lib/atlas/catalog.ts, CHECKED). */
const CARIBBEAN = "not in Explore yet. The central banks and regulators checked so far publish sector totals rather than figures for each institution, or publish figures for each institution on terms that don't allow reuse without permission";
const CONTINENTS = [
  { id: "na", label: "North America", globe: "🌎" },
  { id: "lac", label: "Latin America & Caribbean", globe: "🌎" },
  { id: "eu", label: "Europe", globe: "🌍" },
  { id: "af", label: "Africa", globe: "🌍" },
  { id: "me", label: "Middle East", globe: "🌍" },
  { id: "as", label: "Asia", globe: "🌏" },
  { id: "oc", label: "Oceania", globe: "🌏" },
];
const CONTINENT_OF: Record<string, string> = { "840": "na", "124": "na", "484": "lac", "170": "lac", "076": "lac", "388": "lac", "826": "eu", "036": "oc", "554": "oc", "356": "as", "392": "as", "156": "as", "710": "af", "566": "af", "404": "af", "784": "me", "682": "me" };
const FLAG: Record<string, string> = { "840": "🇺🇸", "826": "🇬🇧", "170": "🇨🇴", "076": "🇧🇷", Europe: "🇪🇺" };

function Spark({ values, color, h = 56 }: { values: (number | null)[]; color: string; h?: number }) {
  const v = values.filter((x): x is number => x !== null);
  if (v.length < 2) return null;
  const w = 300, lo = Math.min(...v) - 3, hi = Math.max(...v) + 3;
  const pts = v.map((x, i) => [(i * w) / (v.length - 1), h - ((x - lo) / (hi - lo)) * h]);
  const d = "M" + pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" L");
  return (
    <svg className="xa-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={`${d} L${w},${h} L0,${h} Z`} style={{ fill: color }} opacity="0.15" /><path d={d} fill="none" style={{ stroke: color }} strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}



const Ico = ({ d, size = 20 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const I_MOVERS = "M7 20V5M3 9l4-4 4 4M17 4v15M13 15l4 4 4-4";
const I_GEAR = "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z";
const I_CALC = "M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM8 6h8v4H8zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01";
const I_INFO = "M12 11v6M12 7.5v.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z";
const I_SEARCH = "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4";

/** Day or night: one choice for all of Explore (components/useTheme.ts). The app paints night until it reads the device. */
function useTheme(): ["light" | "dark", () => void] {
  const [t, toggle] = useSharedTheme();
  return [t ?? "dark", toggle];
}
const I_SUN = "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4";
const I_MOON = "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z";
const I_MAIL = "M3 5h18v14H3zM3 7l9 6 9-6";
const I_ORGS = "M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6M9 11h.01M15 11h.01";
const I_GLOBE = "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20";
const I_SECTORS = "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z";
const I_NAMED = "M9 12l2 2 4-4M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z";
const I_PULSE = "M2.5 12h4l2.2-5.5 4.4 11 2.4-5.5h6";
const I_LIST = "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01";
const I_MAP = "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14";
type View = "overview" | "directory" | "map" | "settings";
const VIEWS: View[] = ["overview", "directory", "map", "settings"];

/** A reading's change over the last year (or the last step, for yearly sources). */
function yearChange(g: AtlasGroup, k: Measure): number | null {
  const t = (g.trend || []).filter((p) => p[k] !== null);
  if (t.length < 2) return null;
  const last = t[t.length - 1];
  const y = Number(last.period.slice(0, 4)) - 1;
  const target = `${y}${last.period.slice(4)}`;
  const prev = [...t].reverse().find((p) => p.period <= target) || t[0];
  return prev === last ? null : (last[k] as number) - (prev[k] as number);
}

/** The middle and width of a country's largest piece of land (so France's
 *  number sits on France, not between it and French Guiana). */
/** The US outline's Alaska and Hawaii, apart from the lower 48 (by where each
 *  piece sits on the map), so the state view can colour them as their states. */
function usOuterStates(d: string): { AK: string; HI: string } {
  const out = { AK: "", HI: "" };
  for (const part of d.split(/(?=M)/)) {
    const ys: number[] = [];
    for (const m of part.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)) ys.push(+m[2]);
    if (!ys.length) continue;
    if (Math.max(...ys) < 110) out.AK += part;        // north-west of the lower 48
    else if (Math.min(...ys) > 195) out.HI += part;   // the Pacific, south-west
  }
  return out;
}

function mainland(d: string): [number, number, number] {
  let best: [number, number, number] = [0, 0, 0]; let area = -1;
  for (const part of d.split(/(?=M)/)) {
    const xs: number[] = [], ys: number[] = [];
    for (const m of part.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)) { xs.push(+m[1]); ys.push(+m[2]); }
    if (!xs.length) continue;
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const a = (x1 - x0) * (y1 - y0);
    if (a > area) { area = a; best = [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0]; }
  }
  return best;
}


/** A change, with a drawn arrow (text arrows become emoji on iPhones). */
function Delta({ n, bare = false }: { n: number; bare?: boolean }) {
  const up = n > 0;
  return (
    <span className="xa-delta">
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d={up ? "M2.5 9.5 9.5 2.5M4 2.5h5.5V8" : "M2.5 2.5 9.5 9.5M9.5 4v5.5H4"} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {!bare && <>{up ? "+" : "−"}{Math.abs(n)}</>}
    </span>
  );
}

// ── the camera: what part of the map is in view ─────────────────────────────
interface Cam { cx: number; cy: number; zoom: number }

export default function MapApp({ data, world, ops, readMore }: { data: ExploreData; world: World; ops: OpsData; readMore?: ReadMoreItem[] }) {
  // US banks follow Organisational Health everywhere (map, directory, cards), the financial score kept beside it (lib/atlas/orgLayer.ts).
  const realFin = useMemo(() => Object.fromEntries(data.layers.map((l) => [l.layer, l])) as Record<string, AtlasLayer>, [data]);
  const realOrg = useMemo(() => Object.fromEntries(data.layers.map((l) => [l.layer, withOrgHealth(l, ops.org)])) as Record<string, AtlasLayer>, [data, ops]);
  // The map's lens: Organisational (the default), Financial or Operational, kept in the address (?lens=) so a link keeps it.
  const [lens, setLensRaw] = useState<Lens>("ohi");
  useEffect(() => { try { setLensRaw(lensFromSearch(window.location.search)); } catch { /* default */ } }, []);
  useEffect(() => { try { const u = new URL(window.location.href); const p = LENSES.find((x) => x.id === lens)?.param; if (p) u.searchParams.set("lens", p); else u.searchParams.delete("lens"); window.history.replaceState(null, "", u.pathname + u.search + u.hash); } catch { /* ignore */ } }, [lens]);
  // The Financial lens reads each place's published financial score (government agencies, with none, greyed); the others,
  // Organisational Health. The front page always reads Organisational Health (layersOrg).
  const realFinView = useMemo(() => Object.fromEntries(data.layers.map((l) => [l.layer, financialView(l, LAYERS.find((d) => d.id === l.layer)?.evidence ?? "financial")])) as Record<string, AtlasLayer>, [data]);
  const real = lens === "fin" ? realFinView : realOrg;
  /** The measure the map shows, in words. */
  const lensWord = lens === "fin" ? "Financial Health" : WORD.ohi;
  const realDefs = useMemo(() => LAYERS.filter((d) => real[d.id]), [real]);
  // "All sectors": every country's sectors read together (lib below), as one more layer.
  // A sector read from several sources (banks: US, Europe, Colombia) also has a
  // combined reading, so tapping the sector opens one card for all of it.
  const sectorDefs = useMemo(() => SECTORS.flatMap((x) => {
    // A sector's combined reading is a median across its sources: country-totals layers stay out of it.
    const own = realDefs.filter((d) => d.sector === x.id && !isCountryTotals(real[d.id]));
    return own.length > 1 ? [{ id: `sector-${x.id}`, sector: x.id, title: x.label, publisher: own.map((d) => d.publisher).join("; "), asOf: "", evidence: "financial" } as LayerDef] : [];
  }), [realDefs]);
  const layersOf = (rr: Record<string, AtlasLayer>): Record<string, AtlasLayer> => ({
    ...rr, [ALL]: allSectors(realDefs.map((d) => rr[d.id])),
    ...Object.fromEntries(sectorDefs.map((sd) => [sd.id, allSectors(medianLayers(realDefs.filter((d) => d.sector === sd.sector).map((d) => rr[d.id])), sd.id, sd.sector)])),
  });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layersOrg = useMemo(() => layersOf(realOrg), [realOrg, realDefs, sectorDefs]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layers = useMemo(() => (lens === "fin" ? layersOf(realFinView) : layersOrg), [lens, realFinView, layersOrg, realDefs, sectorDefs]);
  const defs = useMemo(() => [...realDefs, ...sectorDefs, ALL_DEF], [realDefs, sectorDefs]);
  const [theme, toggleTheme] = useTheme();
  // The tab: Overview, Directory, Map or About, kept in the address (#map) so a refresh or a shared link opens it.
  const [view, setView] = useState<View>("overview");
  useEffect(() => { const raw = window.location.hash.slice(1); const h = (raw === "about" ? "settings" : raw) as View; if (VIEWS.includes(h)) setView(h); }, []);
  useEffect(() => { try { window.history.replaceState(null, "", view === "overview" ? window.location.pathname + window.location.search : `#${view}`); } catch { /* ignore */ } }, [view]);
  const [dirQ, setDirQ] = useState("");
  const [dirSort, setDirSort] = useState<"high" | "low" | "change" | "az">("high");
  const [dirKind, setDirKind] = useState<"" | "country" | "state">("");
  const [sector, setSector] = useState<Sector>("all");
  const [ovSector, setOvSector] = useState<Sector>("all");   // the Overview's lists: which sector they're for
  // The map's colours: each place's own score (Financial Health; government agencies, operational measures), which is its
  // Organisational Health wherever a place has one side only (orgAt reads US banks' momentum minus disorder on the cards).
  const measure: Measure = "ohi";
  const [sel, setSel] = useState<Sel>(null);
  /** The front card's stage explanation: which stage is open, if any. */
  const [stageOn, setStageOn] = useState<string | null>(null);
  // Operational Health: medians by country, sector and US state, from published complaints data and FDIC filings (components/Ops.tsx).
  // Explore names no institution: Operational Health is read from anonymous groups (country × sector; US banks by state).
  const opsCountries = Object.keys(ops.groups);
  const opsGroupAt = (iso: string, sec: string | null): OpsPublicGroup | null => ops.groups[iso]?.[(sec || "all") as OpsSectorKey] ?? null;
  const opsCovered = opsCountries.flatMap((iso) => Object.keys(ops.groups[iso] || {}).filter((s) => s !== "all").map((sector) => ({ country: iso, sector })));
  const opsSector = (s: Sector) => (s === "all" ? null : OPS_SECTORS.includes(s) ? s : "none");
  const opsAt = (iso: string, s: Sector) => { const sec = opsSector(s); if (sec === "none") return null; return opsGroupAt(iso, sec); };
  /** A layer's Operational Health, where the data covers it (US banks nationally and by state; US credit unions as a whole). */
  const opsForLayer = (l: AtlasLayer, region: string | null): PlaceOps | null => {
    // US banks: every bank Explore reads, nationally and by state, from operating signals (and complaints, where a bank has them).
    if (l.layer === "us-banks" && ops.usBanks) {
      const ub = region === null ? ops.usBanks.national : ops.usBanks.regions[region];
      if (!ub) return null;
      return { g: { n: ub.n, listed: ub.read, hidden: ub.hidden, median: ub.median }, word: region === null ? "US banks" : "banks here", us: ub, period: ops.usBanks.period, named: region === null,
        bases: { complaints: ub.complaints, operating: ub.operating, where: region === null ? "in the US" : "here" } };
    }
    const cu = opsGroupAt("840", "credit-unions"), us = opsGroupAt("840", "all");
    if (l.layer === "us-credit-unions" && region === null && cu) return { g: cu, word: "US credit unions" };
    if (l.layer === ALL && region === "840" && us) return { g: us, word: "US banks and credit unions", ...(ops.usBanks ? { bases: { complaints: us.complaintsBasis, operating: ops.usBanks.national.operating, cWord: "banks and credit unions", where: "in the US" } } : {}) };
    // A US state in All sectors: its banks, on the two bases.
    if (l.layer === ALL && region?.startsWith("US-") && ops.usBanks?.regions[region.slice(3)]) {
      const ub = ops.usBanks.regions[region.slice(3)];
      return { g: { n: ub.n, listed: ub.read, hidden: ub.hidden, median: ub.median }, word: "banks here", us: ub, period: ops.usBanks.period, named: false, bases: { complaints: ub.complaints, operating: ub.operating, where: "here" } };
    }
    return null;
  };
  /** The cards' shared reading (lib/atlas/cards.ts): the share pages, pictures and embeds read the same. */
  const cctx = useMemo<CardCtx>(() => ({ realDefs, realOrg, layersOrg, defs, org: ops.org }), [realDefs, realOrg, layersOrg, defs, ops]);
  /** A place's Organisational Health (lib/atlas/cards.ts, orgAtOf): for US banks, momentum minus disorder; for every other
   *  group, the side it has, alone, with a note; All sectors and a sector across sources, each group weighted by its size. */
  const orgAt = (layerId: string, region: string | null, atP: string | null): OrgView => orgAtOf(cctx, layerId, region, atP);
  const setLens = (k: Lens) => { setLensRaw(k); setSel(null); setPlaying(false); };
  /** The US grid of states for a sector, when it is read by state: the map opens on it. */
  const usGridFor = (sec: Sector): string | null => {
    if (sec === "all") return Object.keys(layers[ALL]?.regions || {}).some((k) => k.startsWith("US-")) ? ALL : null;
    return realDefs.find((d) => d.sector === sec && real[d.id]?.regionKind === "state" && real[d.id].countries.includes("840"))?.id ?? null;
  };
  const [states, setStates] = useState<string | null>(null);   // the full-screen states view (no longer opened: the grid sits on the map)
  const [pins, setPins] = useState<string[]>([]);
  const [sheet, setSheet] = useState<"" | "movers" | "about" | "you" | "search">("");
  const [moverTab, setMoverTab] = useState<"up" | "down" | "hot">("down");
  const [q, setQ] = useState("");
  // The layers the map reads for the chosen sector; "All sectors" is its own combined layer (lib/atlas/allSectors.ts).
  const inSector = useMemo(() => inView(sector, realDefs, layers), [realDefs, layers, sector]);
  const periods = useMemo(() => [...new Set(inSector.flatMap(({ l }) => (l.national.trend || []).map((t) => t.period)))].sort(), [inSector]);
  const [pi, setPi] = useState<number | null>(null);   // null: the latest
  const at = pi === null || pi >= periods.length - 1 ? null : periods[pi];
  const [playing, setPlaying] = useState(false);
  useEffect(() => { setPi(null); setPlaying(false); }, [sector]);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setPi((i) => { const n = (i === null ? -1 : i) + 1; if (n >= periods.length - 1) { setPlaying(false); return null; } return n; }), 650);
    return () => clearInterval(t);
  }, [playing, periods.length]);

  // ── names and groups ──────────────────────────────────────────────────────
  const cname = useCallback((iso: string) => world.countries.find((c) => c.id === iso)?.name || iso, [world]);
  // Where Explore shows figures: a country on its own once a group there has at
  // least the layer's minimum; a layer across many countries is named by its
  // scope ("Europe").
  const whereList = useMemo(() => {
    const out: string[] = [];
    for (const d of realDefs) {
      const l = real[d.id];
      if (l.countries.length === 1) { const n = l.countries[0] === "840" ? "the United States" : cname(l.countries[0]); if (!out.includes(n)) out.push(n); continue; }
      // A layer across many countries is named by its scope ("Europe"), however finely it is broken up.
      const n = l.scope.split(" (")[0]; if (!out.includes(n)) out.push(n);
    }
    return out;
  }, [realDefs, real, cname]);
  const shownWhere = whereList.length > 1 ? `${whereList.slice(0, -1).join(", ")} and ${whereList[whereList.length - 1]}` : whereList[0] || "";
  // A US state names its country ("Alaska, US"), so states and countries can't be mistaken in one list.
  const stateName = (code: string) => { const n = STATE_NAME[code] || code; return n.startsWith("US ") ? n : `${n}, US`; };
  const place = useCallback((l: AtlasLayer, region: string) => (region.startsWith("US-") ? stateName(region.slice(3)) : l.regionKind === "state" ? stateName(region) : l.regions[region]?.area || cname(region)), [cname]);
  const groupOf = useCallback((s: NonNullable<Sel>): { def: LayerDef; l: AtlasLayer; g: AtlasGroup; title: string } | null => {
    const l = layers[s.layerId]; const def = defs.find((d) => d.id === s.layerId);
    if (!l || !def) return null;
    if (s.region === null) return { def, l, g: l.national, title: def.title };
    const g = l.regionKind === "country" && l.countries.length === 1 && l.countries[0] === s.region ? l.national : l.regions[s.region];
    if (!g) return null;
    return { def, l, g, title: cardLabel(l, def, s.region, cname) };   // the one card title (lib/atlas/cards.ts), as /data/cards.json has it
  }, [layers, defs, cname]);

  // ── shareable cards and search (lib/atlas/cards.ts, lib/atlas/search.ts) ──
  const cardRefs = useMemo(() => allCards(cctx, cname), [cctx, cname]);
  /** A card's address and what it says, for Share and Embed. */
  const shareOf = (s: NonNullable<Sel>) => {
    const l = layersOrg[s.layerId]; if (!l) return null;
    const slug = slugOf(l, s.region, cname);
    const sum = cardSummary(cctx, { slug, layerId: s.layerId, region: s.region }, cname);
    return sum ? { slug, title: sum.title, line: cardLine(sum) } : null;
  };
  const sIndex = useMemo(() => searchIndex(cctx, cname), [cctx, cname]);
  // Follow and "since your last visit" (components/follow/Follow.tsx): a card's Organisational Health figures,
  // whatever lens is on, by its key ("us-banks:tx"); the newest period in the figures.
  // The same figures /data/cards.json publishes for the alert emails (lib/cards.ts).
  const cards = useMemo(() => cardsOf(data.layers, ops.org, cname).cards, [data, ops, cname]);
  const figOf = useCallback((key: string) => { const c = cards[key]; return c ? { score: c.score, stage: c.stageId, period: c.period } : null; }, [cards]);
  const latestPeriod = useMemo(() => data.layers.map((l) => l.asOf.slice(0, 7)).sort().at(-1) ?? "", [data]);

  // Each country's reading in the sector (the first layer that covers it).
  const atCountry = useCallback((iso: string) => { for (const { def, l } of inSector) { const g = countryGroup(l, iso); if (g) return { def, l, g }; } return null; }, [inSector]);

  // ── the map camera ───────────────────────────────────────────────────────
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 390, h: 800 });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const wide = size.w >= 900;
  const portrait = size.h > size.w;
  // On a wide screen the controls are a toolbar above the map, not over it: the map is drawn
  // in the space below (mapTop, mh). On a phone it fills the screen under a compact header.
  const topRef = useRef<HTMLElement>(null);
  const [topH, setTopH] = useState(0);
  const mapTop = wide ? topH : 0;
  const mh = Math.max(1, size.h - mapTop);
  // Units per pixel at zoom 1: the whole world's height on a phone, its width on a wide screen.
  const base = portrait ? world.h / mh : Math.max(world.w / size.w, world.h / mh);
  // On a phone the map opens on the Americas, framed so the US grid of states sits whole below the
  // header (measured: it is solid on a phone) and above the colour key and time slider.
  useEffect(() => {
    const el = topRef.current; if (!el) return;
    // The header is hidden on the other tabs (height 0): keep the last real height so the map doesn't jump.
    const read = () => { const h = Math.round(el.getBoundingClientRect().bottom - (box.current?.getBoundingClientRect().top ?? 0)); if (h > 0) setTopH(h); };
    const ro = new ResizeObserver(read); ro.observe(el); read();
    return () => ro.disconnect();
  }, []);
  // The colour key's top, measured like the header (kept while it is hidden): a phone's map is framed above it.
  // Measured on Organisational Health's key only: Operational Health's wraps taller, and the map must not move
  // when the lens is switched (both lenses share one view).
  const keyRef = useRef<HTMLParagraphElement | null>(null);
  const [keyTop, setKeyTop] = useState(0);
  const keyObs = useRef<ResizeObserver | null>(null);
  const setKeyEl = useCallback((el: HTMLParagraphElement | null) => {
    keyObs.current?.disconnect(); keyRef.current = el; if (!el) return;
    const read = () => { const t = Math.round(el.getBoundingClientRect().top - (box.current?.getBoundingClientRect().top ?? 0)); if (t > 0) setKeyTop(t); };
    keyObs.current = new ResizeObserver(read); keyObs.current.observe(el); read();
  }, []);
  /** The bounding box of some countries' outlines, in map units. */
  const boxOf = useCallback((ids: string[]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of world.countries) if (ids.includes(c.id)) for (const m of c.d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)) { x0 = Math.min(x0, +m[1]); x1 = Math.max(x1, +m[1]); y0 = Math.min(y0, +m[2]); y1 = Math.max(y1, +m[2]); }
    return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
  }, [world]);
  // Every place Explore covers, in map units: on a wide screen the map opens framed on all of them.
  const coveredBox = useMemo(() => {
    const ids = new Set([...realDefs.flatMap((d) => real[d.id].countries), ...opsCountries]);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of world.countries) if (ids.has(c.id)) for (const m of c.d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)) { x0 = Math.min(x0, +m[1]); x1 = Math.max(x1, +m[1]); y0 = Math.min(y0, +m[2]); y1 = Math.max(y1, +m[2]); }
    return Number.isFinite(x0) ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: world.w, y1: world.h };
  }, [world, realDefs, real, ops]);
  const home: Cam = useMemo(() => {
    if (!portrait) {
      // Kept clear of the round buttons on the right and the key and time slider at the bottom.
      const L = 16, R = 84, T = 12, B = 124, freeW = Math.max(100, size.w - L - R), freeH = Math.max(100, mh - T - B);
      const b = coveredBox, pad = 6, bw = b.x1 - b.x0 + 2 * pad, bh = b.y1 - b.y0 + 2 * pad;
      const uu = Math.max(bw / freeW, bh / freeH), zoom = base / uu;
      return { cx: (b.x0 + b.x1) / 2 - (L + freeW / 2 - size.w / 2) * uu, cy: (b.y0 + b.y1) / 2 - (T + freeH / 2 - mh / 2) * uu, zoom };
    }
    if (!topH) return { cx: 246, cy: 212, zoom: 1.15 };
    // A phone opens on the covered Americas, clear of the header above and the colour key below:
    // the US grid of states (12 by 8 tiles of 14 map units, from (160, 88)) and Colombia. Both
    // measures open on this same view (the owner, 14 Dec 2026: toggling the lens never moves the map).
    const grid = { x0: 160, y0: 88, x1: 160 + 12 * 14, y1: 88 + 8 * 14 };
    const join = (a: typeof grid, b: typeof grid | null) => (b ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : a);
    const t = join(grid, real["co-banks"] || real["co-insurers"] ? boxOf(["170"]) : null);
    // ...and clear of the round buttons on the right edge.
    const L = 12, R = 64, top = topH + 10, bottom = (keyTop > topH ? keyTop : mh - 112) - 10, freeH = Math.max(80, bottom - top), freeW = Math.max(100, size.w - L - R);
    const pad = 3, bw = t.x1 - t.x0 + 2 * pad, bh = t.y1 - t.y0 + 2 * pad;
    const uu = Math.max(bw / freeW, bh / freeH), zoom = Math.min(1.6, base / uu);
    const u2 = base / zoom;
    return { cx: (t.x0 + t.x1) / 2 - (L + freeW / 2 - size.w / 2) * u2, cy: (t.y0 + t.y1) / 2 - ((top + bottom) / 2 - mh / 2) * u2, zoom };
  }, [portrait, topH, keyTop, size.w, mh, base, coveredBox, boxOf, real]);
  const [cam, setCam] = useState<Cam>(home);
  // re-frame only when the framing itself changes (on a wide screen it never does)
  useEffect(() => { setCam(home); }, [home.cx, home.cy, home.zoom]);
  const u = base / cam.zoom;
  const vb = `${cam.cx - (size.w * u) / 2} ${cam.cy - (mh * u) / 2} ${size.w * u} ${mh * u}`;
  const anim = useRef<number | null>(null);
  const flyTo = useCallback((to: Cam) => {
    if (anim.current) cancelAnimationFrame(anim.current);
    const from = { ...cam }; const t0 = performance.now(); const dur = 650;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - k, 3);
      setCam({ cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e, zoom: from.zoom + (to.zoom - from.zoom) * e });
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, [cam]);
  // Switching the measure keeps the map where it is: the same zoom and centre on either lens, so toggling never jumps.
  const paths = useRef(new Map<string, SVGPathElement>());
  /** Fly so a country fills the part of the screen the card leaves free. */
  const flyToCountry = useCallback((iso: string) => {
    const p = paths.current.get(iso); if (!p) return;
    let b = p.getBBox();
    if (iso === "840") b = { x: 170, y: 117, width: 147, height: 76 } as DOMRect;   // the lower 48, not Alaska and the islands
    const freeW = wide ? size.w - 420 : size.w, freeH = wide ? mh - 120 : mh * 0.42;
    const zoom = Math.min(10, Math.max(1, Math.min(freeW / (b.width / base), freeH / (b.height / base)) * 0.6));
    const uu = base / zoom;
    const cx = b.x + b.width / 2 + (wide ? (420 / 2) * uu : 0);
    const cy = b.y + b.height / 2 + (wide ? 0 : (mh * 0.27) * uu);
    flyTo({ cx, cy, zoom });
  }, [wide, size, mh, base, flyTo]);


  // Drag to pan, pinch or wheel to zoom; a short press is a tap.
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  // The pointer is captured only once it drags, so a tap still reaches the tile or country under it.
  const onDown = (e: React.PointerEvent) => { ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current = 0; if (anim.current) cancelAnimationFrame(anim.current); };
  const onMove = (e: React.PointerEvent) => {
    const prev = ptrs.current.get(e.pointerId); if (!prev) return;
    const el = e.currentTarget as Element;
    if (moved.current > 4 && !el.hasPointerCapture(e.pointerId)) { try { el.setPointerCapture(e.pointerId); } catch { /* the pointer has gone */ } }
    const all = [...ptrs.current.entries()];
    if (all.length === 2) {
      const other = all.find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (d0 > 0) setCam((c) => ({ ...c, zoom: Math.min(12, Math.max(0.8, c.zoom * (d1 / d0))) }));
      moved.current += Math.abs(d1 - d0);
    } else {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      moved.current += Math.abs(dx) + Math.abs(dy);
      setCam((c) => ({ ...c, cx: c.cx - dx * (base / c.zoom), cy: c.cy - dy * (base / c.zoom) }));
    }
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onUp = (e: React.PointerEvent) => { ptrs.current.delete(e.pointerId); };
  const onWheel = (e: React.WheelEvent) => { setCam((c) => ({ ...c, zoom: Math.min(12, Math.max(0.8, c.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))) })); };

  // ── choosing ─────────────────────────────────────────────────────────────
  const tapCountry = (iso: string) => {
    if (moved.current > 8) return;
    if (lens === "ops") { setSel({ layerId: "ops", region: iso }); setStates(null); setSheet(""); flyToCountry(iso); return; }
    const r = atCountry(iso);
    if (!r) { setSel({ layerId: "", region: iso }); flyToCountry(iso); setSheet(""); return; }
    // The US opens state by state, where every quarter visibly moves the tiles.
    const byState = r.l.regionKind === "state" ? r.l.layer : r.def.id === ALL && iso === "840" && Object.keys(r.l.regions).some((k) => k.startsWith("US-")) ? ALL : null;
    if (byState) { setStates(null); setSel(byState === ALL ? { layerId: ALL, region: "840" } : { layerId: byState, region: null }); setSheet(""); return; }
    setSel({ layerId: r.def.id, region: r.l.regionKind === "state" ? null : r.l.countries.length === 1 ? null : r.def.id === ALL ? iso : regionKeyOf(r.l, iso) });
    setStates(null); setSheet(""); flyToCountry(iso);
  };
  const choose = (layerId: string, region: string | null) => {
    const def = defs.find((d) => d.id === layerId); const l = layers[layerId]; if (!def || !l) return;
    setSector(def.sector); setSheet(""); setQ("");
    if (l.regionKind === "state" && region) { setStates(null); setSel({ layerId, region }); setTimeout(() => flyToCountry("840"), 30); return; }
    setStates(null); setSel({ layerId, region });
    const iso = region ?? l.countries[0];
    setTimeout(() => flyToCountry(iso), 30);
  };
  const close = () => { setSel(null); if (!states) flyTo(home); };
  /** Open the Operational Health view on a country. */
  const openOps = (iso: string) => {
    setLensRaw("ops"); setPlaying(false); setView("map"); setSheet(""); setStates(null); setQ("");
    setSel({ layerId: "ops", region: iso });
    setTimeout(() => flyToCountry(iso), 30);
  };
  const pinKey = (s: NonNullable<Sel>) => `${s.layerId}|${s.region ?? ""}`;
  const togglePin = (s: NonNullable<Sel>) => { const k = pinKey(s); setPins((p) => (p.includes(k) ? p.filter((x) => x !== k) : p.length >= MAX_PINS ? p : [...p, k])); };
  // Compare tells you what happened: a short note under the button, read out politely.
  const [pinNote, setPinNote] = useState<{ text: string; view: boolean } | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = (text: string, view = false) => {
    setPinNote({ text, view });
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setPinNote(null), 7000);
  };
  useEffect(() => () => { if (noteTimer.current) clearTimeout(noteTimer.current); }, []);
  useEffect(() => { setPinNote(null); }, [sel?.layerId, sel?.region]);
  const pinFromCard = (s: NonNullable<Sel>) => {
    const k = pinKey(s);
    if (pins.includes(k)) { togglePin(s); say(pins.length - 1 ? `Removed — ${pins.length - 1} ${pins.length - 1 === 1 ? "place" : "places"} in comparison.` : "Removed from comparison."); return; }
    if (pins.length >= MAX_PINS) return;
    togglePin(s);
    const n = pins.length + 1;
    say(n === 1 ? `Added to comparison. Choose another place to compare (up to ${MAX_PINS}).` : `Added — ${n} places in comparison.`, n >= 2);
  };
  // "View comparison": on a phone the card closes so the tray shows; on a wide screen the tray is beside the card, so it takes focus.
  const trayHead = useRef<HTMLHeadingElement>(null);
  const [trayFlash, setTrayFlash] = useState(0);
  const viewComparison = () => {
    setPinNote(null); setSheet("");
    if (!wide) setSel(null);
    setTrayFlash((x) => x + 1);
  };
  useEffect(() => {
    if (!trayFlash) return;
    const t = setTimeout(() => trayHead.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [trayFlash]);

  // ── search ───────────────────────────────────────────────────────────────
  // Count a search (not what was typed) with the visit counter, once a query has settled.
  useEffect(() => {
    const v = (q || dirQ).trim();
    if (v.length < 2) return;
    const t = setTimeout(() => { try { (window as unknown as { pzt?: (e: string) => void }).pzt?.("search"); } catch { /* never in the way */ } trackOnce("searchUsed"); }, 1500);
    return () => clearTimeout(t);
  }, [q, dirQ]);
  const allGroups = useMemo(() => {
    // `hay`: what a search matches, without case or accents; an area ("Benelux and Ireland") also answers to its countries' names.
    const out: { layerId: string; region: string | null; label: string; g: AtlasGroup; hay: string }[] = [];
    for (const def of realDefs) {
      const l = layers[def.id];
      // A one-country layer also answers to its country's name ("Canada" finds "Canadian insurers").
      out.push({ layerId: def.id, region: null, label: def.title, g: l.national, hay: fold(`${def.title} ${def.sector}${l.countries.length === 1 ? ` ${cname(l.countries[0])}` : ""}`) });
      for (const [r, g] of Object.entries(l.regions)) if (!g.hidden && !(l.regionKind === "country" && l.countries.length === 1)) { const label = isCountryTotals(l) ? `${place(l, r)}: insurance, country totals` : `${place(l, r)}: ${NOUN[def.sector]}`; out.push({ layerId: def.id, region: r, label, g, hay: fold(`${label} ${def.sector} ${(g.members || []).map(cname).join(" ")}`) }); }
    }
    return out;
  }, [realDefs, layers, place, cname]);
  /** In the Operational Health view, a country it reads, by name: its place card. */
  const placeHit = useMemo(() => {
    if (lens !== "ops" || q.trim().length < 2) return null;
    const f = findPlaceIn(q); if (!f || f.place.kind !== "country" || f.rest.length) return null;
    const iso = f.place.iso; return ops.groups[iso] ? iso : null;
  }, [q, lens, ops]);
  const hits = useMemo(() => {
    if (q.trim().length < 2) return [];
    const words = fold(q).split(" ").filter(Boolean);
    return allGroups.filter((g) => words.every((w) => g.hay.includes(w))).slice(0, 8);
  }, [q, allGroups]);
  /** A search that found nothing: why, when it names a place Explore doesn't
   *  cover, one coming next, or one with nothing in the sector (lib/atlas/places.ts). */
  const whyEmpty = (text: string, chosen: Sector, setText: (s: string) => void, plain: React.ReactNode) => {
    const named = findSector(text);
    const ohiCov = layerCoverage(realDefs.map((d) => real[d.id])), opsCov = institutionCoverage(opsCovered);
    const o = explainEmpty(text, chosen !== "all" ? chosen : named, lens !== "ops" ? ohiCov : opsCov, NEXT, lens !== "ops" ? opsCov : ohiCov);
    if (!o) return plain;
    const covers = coversText({ ohi: whereList, ops: (["840", "826"] as const).filter((c) => !!ops.groups[c]).map((c) => (c === "840" ? "the United States" : "the United Kingdom")) });
    const s = sayEmpty(o, covers, (x) => NOUN[x as Sector] || x, lens === "ops" ? "ops" : "ohi");
    const toAll = () => { if (chosen !== "all") { setSector("all"); setSel(null); setStates(null); } if (named) setText(o.place.name.replace(/^the /, "")); };
    return (
      <div className="xa-why" role="status">
        <p>{s.text}</p>
        {(s.allSectors || s.ask || s.switchTo) && <p className="xa-why-do">{s.switchTo && <button type="button" className="xa-btn ghost" onClick={() => setLens(s.switchTo!)}>Switch to {MEASURE_NAME[s.switchTo]}</button>}{s.allSectors && <button type="button" className="xa-btn ghost" onClick={toAll}>Try all sectors</button>}{s.ask && <a href={ASK_URL}>Ask us to add it</a>}</p>}
      </div>
    );
  };

  // ── what is shown ────────────────────────────────────────────────────────
  const cur = sel && sel.layerId ? groupOf(sel) : null;
  const statesLayer = states ? layers[states] : null;
  const fill = (g: AtlasGroup | undefined) => {
    const v = valueAt(g, measure, at);
    if (v === undefined) return g && g.hidden ? COLOR.few : COLOR.none;
    return shade(v);
  };
  const insight = data.insights;
  const movers: (Mover | Hotspot)[] = moverTab === "up" ? insight.up : moverTab === "down" ? insight.down : insight.hotspots;
  // Markers: countries in this sector among the movers and hotspots.
  const markers = useMemo(() => {
    const m: { iso: string; color: string }[] = [];
    const add = (layer: string, region: string, kind: string, color: string) => {
      const l = layers[layer]; const def = defs.find((d) => d.id === layer); if (!l || !def || (sector !== "all" && def.sector !== sector)) return;
      const iso = kind === "state" ? l.countries[0] : region; if (iso === "840" && usGridFor(sector)) return; if (!m.some((x) => x.iso === iso)) m.push({ iso, color });
    };
    if (lens === "ops") return m;
    for (const x of insight.up.slice(0, 3)) add(x.layer, x.region, x.regionKind, COLOR.good);
    for (const x of insight.down.slice(0, 3)) add(x.layer, x.region, x.regionKind, COLOR.bad);
    return m;
  }, [insight, layers, defs, sector, lens]);
  // Every country's middle and width, measured once the map is drawn: where its number and marker sit.
  const [centres, setCentres] = useState<Record<string, [number, number, number]>>({});
  useEffect(() => {
    const c: Record<string, [number, number, number]> = {};
    for (const k of world.countries) c[k.id] = mainland(k.d);
    setCentres(c);
  }, [world]);
  /** Fly so several countries (a country-totals layer's) fill the part of the screen the card leaves free. */
  const flyToCountries = useCallback((isos: string[]) => {
    // From each country's largest piece of land (centres), so French Guiana does not pull the frame to South America.
    const pts = isos.map((i) => centres[i]).filter(Boolean); if (!pts.length) return;
    const b = { x0: Math.min(...pts.map((p) => p[0] - p[2] / 2)), x1: Math.max(...pts.map((p) => p[0] + p[2] / 2)), y0: Math.min(...pts.map((p) => p[1] - p[2] / 2)), y1: Math.max(...pts.map((p) => p[1] + p[2] / 2)) };
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    const freeW = wide ? size.w - 420 : size.w, freeH = wide ? mh - 120 : mh * 0.42;
    const zoom = Math.min(10, Math.max(1, Math.min(freeW / (bw / base), freeH / (bh / base)) * 0.85));
    const uu = base / zoom;
    flyTo({ cx: (b.x0 + b.x1) / 2 + (wide ? (420 / 2) * uu : 0), cy: (b.y0 + b.y1) / 2 + (wide ? 0 : (mh * 0.27) * uu), zoom });
  }, [centres, wide, size, mh, base, flyTo]);
  // Each covered country's reading at the chosen period: shown on the map, so the slider visibly moves it.
  const gridId = lens === "ops" ? null : usGridFor(sector);   // the US is drawn as its states, on the world map (financial view)
  // Operational Health: US banks drawn as the same state grid, each state coloured by its banks' operating-signals
  // median (FDIC filings: the only basis with enough banks in each state). Tap a state for its card, on both bases.
  const opsGridOn = lens === "ops" && !!ops.usBanks && (sector === "banks" || sector === "all");
  const showGrid = !!gridId || opsGridOn;
  /** One state tile: its group, its number, whether it is chosen, and what tapping it opens. */
  const tileOf = (code: string): { g: { n: number; hidden?: boolean } | undefined; v: number | undefined; on: boolean; open: () => void } => {
    if (opsGridOn) {
      const g = ops.usBanks.regions[code]?.operating;
      return { g, v: g && !g.hidden ? g.median : undefined, on: sel?.layerId === "ops-us" && sel?.region === code, open: () => { setSel({ layerId: "ops-us", region: code }); setSheet(""); } };
    }
    const key = gridId === ALL ? `US-${code}` : code; const g = gridId ? layers[gridId].regions[key] : undefined;
    return { g, v: valueAt(g, measure, at), on: sel?.layerId === gridId && sel?.region === key, open: () => { setSel({ layerId: gridId!, region: key }); setSheet(""); } };
  };
  /** A country's colour and number in the Operational Health view: its median, with enough scored institutions. */
  const opsFill = (iso: string) => { const g = opsAt(iso, sector); return !g ? (NEXT[iso] ? COLOR.next : COLOR.none) : g.hidden ? COLOR.few : shade(g.median!); };
  const opsLabels = useMemo(() => Object.keys(COUNTRY).map((iso) => ({ iso, g: opsAt(iso, sector) })).filter((x) => x.g && !x.g.hidden && centres[x.iso] && !(opsGridOn && x.iso === "840")).map((x) => ({ iso: x.iso, v: x.g!.median!, lim: !canRank(x.g!.n) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ops, sector, centres, opsGridOn]);
  const labels = useMemo(() => {
    const out: { iso: string; v: number; lim: boolean; totals?: boolean }[] = [];
    for (const c of world.countries) {
      if (gridId && c.id === "840") continue;
      const r = atCountry(c.id); if (!r || !centres[c.id]) continue;
      if (r.g.members && r.g.members[0] !== c.id) continue;   // an area's number sits once, on its largest country
      const v = valueAt(r.g, measure, at);
      if (v !== undefined) out.push(r.g.totals ? { iso: c.id, v, lim: false, totals: true } : { iso: c.id, v, lim: !canRank(r.g.n) });
    }
    return lens === "ops" ? opsLabels : out;
  }, [world, atCountry, centres, measure, at, gridId, lens, opsLabels]);
  // A multi-country layer where no country has enough organisations on its own
  // (Europe's largest banks: 105 banks, none of the 25 countries with 20) is
  // read as one region: a single badge with the region's score, and its
  // countries lightly tinted with that colour. No country is given a score of its own.
  const regionBadges = useMemo(() => {
    const out: { layerId: string; name: string; x: number; y: number; v: number; isos: string[] }[] = [];
    if (lens === "ops") return out;
    for (const def of realDefs) {
      if (sector !== "all" && def.sector !== sector) continue;
      const l = real[def.id];
      if (l.countries.length < 2 || Object.values(l.regions).some((g) => !g.hidden)) continue;
      const v = valueAt(l.national, measure, at); if (v === undefined) continue;
      const pts = l.countries.map((c) => centres[c]).filter(Boolean);
      if (!pts.length || out.some((b) => b.isos.join() === l.countries.join())) continue;
      // The middle of the region's larger countries, so small far-off members don't pull it into the sea.
      const big = [...pts].sort((a, b) => b[2] - a[2]).slice(0, Math.max(3, Math.ceil(pts.length / 3)));
      out.push({ layerId: def.id, name: l.scope.split(" (")[0].replace(/'s largest.*$/, ""), x: big.reduce((a, p) => a + p[0], 0) / big.length, y: big.reduce((a, p) => a + p[1], 0) / big.length, v, isos: l.countries });
    }
    return out;
  }, [realDefs, real, sector, measure, at, centres, lens]);
  const regionTint = useMemo(() => { const t: Record<string, string> = {}; for (const b of regionBadges) for (const i of b.isos) t[i] = `color-mix(in srgb, ${shade(b.v)} 45%, ${COLOR.few})`; return t; }, [regionBadges]);
  const unpinned = (k: string) => { const [layerId, region] = k.split("|"); return { layerId, region: region || null }; };

  // ── the card ─────────────────────────────────────────────────────────────
  const card = (() => {
    if (!sel) return null;
    if (sel.layerId === "ops") {
      const iso = sel.region!; const sec = opsSector(sector);
      if (!COUNTRY[iso] || sec === "none") return (
        <div className="xa-card-in">
          <div className="xa-card-h"><h2>{cname(iso)}</h2><button className="xa-x" onClick={close} aria-label="Close">×</button></div>
          <p className="xa-muted">Operational Health: no complaints data from a free, openly licensed source covers {sec === "none" ? `${NOUN[sector]} here` : "institutions here"} yet. Explore shows it for banks and credit unions in the United States and banks and insurers in the United Kingdom, as medians.</p>
        </div>
      );
      return <PlaceOpsCard country={iso} g={opsGroupAt(iso, sec)} sectorLabel={sec ? NOUN[sector as Sector] : iso === "826" ? "banks and insurers" : "banks and credit unions"} onClose={close}
        usBanks={iso === "840" && (sec === "banks" || sec === null) && ops.usBanks ? { g: ops.usBanks.national, period: ops.usBanks.period } : null} />;
    }
    if (sel.layerId === "ops-us" && sel.region) return <UsStateOpsCard name={STATE_NAME[sel.region] || sel.region} g={ops.usBanks?.regions[sel.region]} period={ops.usBanks?.period ?? ""} onClose={close} />;
    if (!sel.layerId) {
      const iso = sel.region!;
      return (
        <div className="xa-card-in">
          <div className="xa-card-h"><h2>{cname(iso)}</h2><button className="xa-x" onClick={close} aria-label="Close">×</button></div>
          <p className="xa-muted">{NEXT[iso] || CHECKED[iso] || ELSEWHERE}</p>
          {!!ops.groups[iso] && <div className="xa-btns"><button className="xa-btn" onClick={() => openOps(iso)}>See Operational Health ›</button></div>}
        </div>
      );
    }
    if (!cur) return null;
    const { def, l, g, title } = cur;
    if (isCountryTotals(l)) {
      // A country-level reading (EIOPA's country totals): labelled as such, never ranked or compared.
      const whole = sel.region === null;
      const v = valueAt(g, "ohi", at);
      const tr = (g.trend || []).filter((t) => t[measure] !== null);
      const each = whole ? Object.entries(l.regions).filter(([, rg]) => rg.totals).sort((a, b) => cname(a[0]).localeCompare(cname(b[0]))) : [];
      return (
        <div className="xa-card-in">
          <div className="xa-card-h"><h2>{whole ? "Europe: insurance, country totals" : title}</h2><button className="xa-x" onClick={close} aria-label="Close">×</button></div>
          <p className="xa-sub">{def.title} · {when(l, at || l.asOf)}</p>
          <p className="xa-totals" title={TOTALS_TIP}>{TOTALS_LABEL}</p>
          <p className="xa-totals-why">{whole ? <>The European Economic Area as a whole: EIOPA&apos;s totals for {g.undertakings ? `${n0(g.undertakings)} undertakings in ` : ""}{n0(g.n)} countries, read as one. </> : null}{TOTALS_WHY}</p>
          <div className="xa-stats">
            {whole && <div><small>countries</small><b>{n0(g.n)}</b></div>}
            {g.undertakings ? <div><small>undertakings in the totals</small><b>{n0(g.undertakings)}</b></div> : null}
          </div>
          <dl className="xa-measures">
            <div><dt>Organisational Health</dt><dd><b>{v ?? "—"}</b>{v !== undefined && <span>/100</span>}</dd><dd className="xa-mnote"><p>{whole ? "The EEA's" : "The country's"} published insurance totals, scored out of 100 by the same fixed levels as every other score: the average of the last four quarters. A country-level reading, not a median of insurers.</p></dd></div>
          </dl>
          {tr.length > 1 && (
            <>
              <Spark values={tr.map((t) => t[measure])} color={lineShade(tr.map((t) => t[measure]))} />
              <p className="xa-axis"><span>{when(l, tr[0].period)}</span><span>{lensWord}</span><span>{when(l, tr[tr.length - 1].period)}</span></p>
            </>
          )}
          {l.indicators && g.ind && <TotalsIndicators l={l} g={g} />}
          {whole && each.length > 0 && (
            <div className="xa-by">
              <p className="xa-label">Each country · A to Z, not ranked · tap to open</p>
              {each.map(([iso, rg]) => { const rv = valueAt(rg, measure, at);
                return (
                  <button key={iso} onClick={() => choose(l.layer, iso)}>
                    <span><b>{cname(iso)}</b><small>{rg.undertakings ? `${n0(rg.undertakings)} undertakings · ` : ""}country totals</small></span>
                    <em>{rv ?? "—"}</em>
                  </button>
                ); })}
            </div>
          )}
          <p className="xa-note">Not ranked or compared, and not counted in any median or total: a country-level reading from EIOPA&apos;s published country totals.</p>
          {l.terms && <Terms t={l.terms} />}
          {(() => { const sh = shareOf(sel); return sh ? <ShareEmbed key={sh.slug} {...sh} /> : null; })()}
        </div>
      );
    }
    const pinned = pins.includes(pinKey(sel));
    return (
      <div className="xa-card-in">
        <div className="xa-card-h"><h2>{sel.region === null && l.regionKind === "state" ? `${cname(l.countries[0])}: ${NOUN[def.sector]}` : title}</h2><button className="xa-x" onClick={close} aria-label="Close">×</button></div>
        <p className="xa-sub">{def.title} · {when(l, at || l.asOf)}</p>
        {g.nofin ? <><p className="xa-muted">{NO_FINANCIAL}</p><Measures v={undefined} org={orgAt(l.layer, sel.region, at)} fin={false} /></>
          : g.hidden ? <><Sample n={g.n} many={NOUN[def.sector]} /><p className="xa-muted">Not shown on their own, to lower the risk of one institution being picked out. They are counted in the totals.</p></> : (
          <>
            <div className="xa-stats">
              <div><small>{NOUN[def.sector]}</small><b>{n0(g.n)}</b></div>
            </div>
            <Sample n={g.n} many={NOUN[def.sector]} />
            <Measures v={g.fin !== undefined ? (at === null ? g.fin : undefined) : valueAt(g, "ohi", at)} org={orgAt(l.layer, sel.region, at)} fin={def.evidence === "financial"} finFirst={lens === "fin"} ops={opsForLayer(l, sel.region)} onOps={() => openOps("840")} />
            {(() => { const tr = (g.trend || []).filter((t) => t[measure] !== null);   // from its first reading: Brazil's starts in 2025
              return tr.length > 1 && (
              <>
                <Spark values={tr.map((t) => t[measure])} color={lineShade(tr.map((t) => t[measure]))} />
                <p className="xa-axis"><span>{when(l, tr[0].period)}</span><span>{lensWord}</span><span>{when(l, tr[tr.length - 1].period)}</span></p>
              </>
            ); })()}
            {g.states && !isCountryTotals(l) && g.n >= l.minGroup && <States g={g} many={NOUN[def.sector]} cadence={l.cadence} stay={STAY[def.id]} />}
            {l.indicators && g.ind && <Indicators l={l} g={g} publisher={def.publisher} />}
            {(() => { const o = opsForLayer(l, sel.region); return o?.us && o.period ? <UsBanksSignals g={o.us} period={o.period} /> : null; })()}
            {l.states && sel.region === null && (
              <div className="xa-by">
                <p className="xa-label">By state of head office</p>
                {Object.entries(l.states).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).map(([uf, sg]) => { const sv = valueAt(sg, measure, at);
                  return (
                    <div key={uf} className="xa-by-row">
                      <span><b>{BR_STATE[uf] || uf}</b><small>{n0(sg.n)} {sg.n === 1 ? NOUN[def.sector].replace(/ies$/, "y").replace(/s$/, "") : NOUN[def.sector]} · {sg.hidden || !canShow(sg.n) ? "too few for a median" : band(sg.n)}</small></span>
                      <em>{sg.hidden || !canShow(sg.n) ? "few" : sv ?? "—"}</em>
                    </div>
                  ); })}
                <p className="xa-note">Where each institution has its head office, not where it lends. Limited samples are never ranked or compared.</p>
              </div>
            )}
          </>
        )}
        {def.id === ALL && sel.region && (
          <div className="xa-by">
            <p className="xa-label">By sector · tap to open</p>
            {realDefs.map((d) => { const rl = real[d.id]; const st = sel.region!.startsWith("US-") ? sel.region!.slice(3) : null;
              const rg = st ? (rl.regionKind === "state" && rl.countries.includes("840") ? rl.regions[st] : null) : countryGroup(rl, sel.region!); if (!rg) return null;
              const rv = valueAt(rg, measure, at);
              return (
                <button key={d.id} onClick={() => choose(d.id, st ? st : rl.regionKind === "state" ? null : rl.countries.length === 1 ? null : sel.region)}>
                  <span><b>{SECTORS.find((x) => x.id === d.sector)?.label}</b><small>{rg.totals ? <>{TOTALS_LABEL}{rg.undertakings ? ` · ${n0(rg.undertakings)} undertakings` : ""} · not part of this place&apos;s figure</> : <>{n0(rg.n)} {NOUN[d.sector]} · {rg.hidden ? "too few for a median" : band(rg.n)} · {d.publisher}</>}</small></span>
                  <em>{rg.hidden ? "few" : rv ?? "—"}</em>
                </button>
              ); })}
          </div>
        )}
        <div className="xa-btns">
          {!g.hidden && canRank(g.n) && <button className={`xa-btn ghost${pinned ? " on" : ""}`} onClick={() => pinFromCard(sel)} aria-pressed={pinned}
            disabled={!pinned && pins.length >= MAX_PINS} aria-describedby={!pinned && pins.length >= MAX_PINS ? "xa-cmp-full" : undefined}
            title={pinned ? "In comparison: tap to remove" : undefined}>{pinned ? <>✓ In comparison<span className="xa-vh"> (tap to remove)</span></> : "+ Compare"}</button>}
          {pins.length > 0 && <button className="xa-btn view" onClick={viewComparison}>View comparison ({pins.length})</button>}
        </div>
        {!g.hidden && canRank(g.n) && !pinned && pins.length >= MAX_PINS && <p id="xa-cmp-full" className="xa-cmp-full">Comparison full — remove one to add another.</p>}
        {!g.hidden && !canRank(g.n) && <p className="xa-note">Not ranked or compared: a limited sample. Rankings and comparisons need at least {RANK_MIN}.</p>}
        <div className="xa-cmp-note" role="status" aria-live="polite">
          {pinNote && <><span>{pinNote.text}</span>{pinNote.view && <button className="xa-linkbtn" onClick={viewComparison}>View comparison</button>}</>}
        </div>
        {!g.hidden && !g.nofin && <WhyMoved why={whyFor(orgExtras as unknown as WhyExtras, l.layer, sel.region, sel.region === null ? layersOrg[l.layer]?.national : layersOrg[l.layer]?.regions[sel.region])} yearly={l.cadence === "yearly"} />}
        {(() => { const sh = shareOf(sel); return sh ? <ShareEmbed key={sh.slug} {...sh} /> : null; })()}
        {(() => { const tk = targetKey(def.id, sel.region); const c = cards[tk]; const fig = c ? figOf(tk) : null;
          return c && fig ? <CardFollow target={tk} label={c.label} fig={fig} /> : null; })()}
        <p className="xa-note">{def.id === ALL ? <>Each sector&apos;s median, weighted by how many organisations it has; a country-level reading from country totals (European insurance) is listed but not part of it. No institution is named in the financial figures.</> : <>{def.publisher}. No institution is named in the financial figures.</>}</p>
      </div>
    );
  })();

  const chips = (
    <div className="xa-chips" role="group" aria-label="Sector">
      {/* Live sectors only: a sector with no readings yet (universities) gets no chip. */}
      {[{ id: "all" as Sector, label: "All sectors", where: "Every sector, together" }, ...SECTORS.filter((s) => s.status === "live")].map((s) => (
        <button key={s.id} className={`xa-chip${sector === s.id ? " on" : ""}`} aria-pressed={sector === s.id}
          onClick={() => { setSector(s.id); setSel(null); setStates(null); flyTo(home); }} title={s.where}>
          {s.label}
        </button>
      ))}
    </div>
  );

  /** Which measure the map shows. The two are never blended. */
  const lensSeg = (
    <div className="xa-seg xa-lens" role="group" aria-label="Measure">
      {LENSES.map(({ id: k, label: w }) => (
        <button key={k} className={lens === k ? "on" : ""} aria-pressed={lens === k} onClick={() => setLens(k)}>{w}</button>
      ))}
    </div>
  );
  const logo = <a href="/"><img src={theme === "light" ? "/pulsus-explore-lockup.png" : "/pulsus-explore-lockup-night.png"} alt="Pulsus Explore — Live. Signal. Clarity." width={777} height={242} /></a>;
  const you = <button className="xa-you" onClick={() => setSheet(sheet === "you" ? "" : "you")}>Compare your organisation →</button>;
  const brand = <div className="xa-brand">{logo}{you}</div>;
  /** Open a place on the map, with its card. */
  const open = (layerId: string, region: string | null) => { setView("map"); choose(layerId, region); };
  const openSector = (id: Sector) => { setSector(id); setSel(null); setStates(null); setView("map"); flyTo(home); };
  /** The front card's links into the map: one of its three views (the lens is kept in the address, ?lens=…). */
  const goLens = (k: Lens) => { setLens(k); setSector("all"); setStates(null); setSheet(""); setView("map"); flyTo(home); };
  /** The map with its sector choice in reach: the first chip takes the focus. */
  const openSectorChips = () => { openSector(sector); setTimeout(() => (document.querySelector(".xa-chips .xa-chip") as HTMLElement | null)?.focus(), 120); };
  /** A sector card on the Overview: the map, on that sector, with its card open. */
  const openSectorCard = (id: Sector) => {
    const own = realDefs.filter((d) => d.sector === id && !isCountryTotals(real[d.id]));
    const layerId = own.length > 1 ? `sector-${id}` : own[0]?.id;
    if (!layerId) { openSector(id); return; }
    setSector(id); setStates(null); setView("map"); setSheet(""); setSel({ layerId, region: null });
    setTimeout(() => { if (own.length === 1 && layers[layerId].countries.length === 1) flyToCountry(layers[layerId].countries[0]); else flyTo(home); }, 30);
  };

  /** A search pick: a card on the map, a sector's card, or Operational Health for a country or a US state. */
  const pickSearch = (e: SearchEntry) => {
    const t = e.target;
    if (t.kind === "card") open(t.layerId, t.region);
    else if (t.kind === "sector") openSectorCard(t.sector as Sector);
    else if (t.kind === "ops") openOps(t.iso);
    else { setLensRaw("ops"); setSector("banks"); setView("map"); setStates(null); setSheet(""); setSel({ layerId: "ops-us", region: t.state }); setTimeout(() => flyToCountry("840"), 30); }
  };
  /** A pick in the Directory's search: a sector filters the list; a place opens its card. */
  const pickDirectory = (e: SearchEntry) => { if (e.target.kind === "sector") { setSector(e.target.sector as Sector); setDirQ(""); } else pickSearch(e); };
  // A shared card's link (/p/<slug> → /?card=<slug>): open the app on that card, then take the word out of the address.
  useEffect(() => {
    try {
      const u = new URL(window.location.href); const k = u.searchParams.get("card"); if (!k) return;
      u.searchParams.delete("card"); window.history.replaceState(null, "", u.pathname + u.search + u.hash);
      const r = cardRefs.find((x) => x.slug === k); if (r) setTimeout(() => open(r.layerId, r.region), 60);
    } catch { /* the front page, as usual */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Overview (the Pulse tab): the world of business at a glance ──────────────────────────────────────
  // The front page always reads Organisational Health, whatever lens the map is on.
  const allL = layersOrg[ALL];
  const sectorCards = SECTORS.filter((x) => x.status === "live").map((x) => {
    // Medians of institutions only: a country-totals layer is never part of a sector's total or shape.
    const ls = medianLayers(realDefs.filter((d) => d.sector === x.id).map((d) => realOrg[d.id]));
    return ls.length ? { x, l: ls.length === 1 ? ls[0] : allSectors(ls), n: ls.length } : null;
  }).filter(Boolean) as { x: (typeof SECTORS)[number]; l: AtlasLayer; n: number }[];
  /** A group as a tile: its median, how many, and the change on a year ago (four quarters back). */
  const cellOf = (l: AtlasLayer): Cell => {
    const t = (l.national.trend || []).filter((p) => p.ohi !== null);
    const now = l.national.ohi ?? null, ago = t.length > 4 ? t[t.length - 5].ohi : null;
    return { v: now, n: l.national.n, change: now !== null && ago !== null ? now - ago : null };
  };
  // Sector by region: every continent, so a reader sees what is covered and what is not yet.
  const continentOf = (l: AtlasLayer) => (l.countries.length === 1 ? CONTINENT_OF[l.countries[0]] : /europe/i.test(l.scope) ? "eu" : CONTINENT_OF[l.countries[0]]) || "other";
  const matrix: MatrixData = {
    why: EMPTY_WHY,
    rows: CONTINENTS.filter((ct) => realDefs.some((d) => continentOf(realOrg[d.id]) === ct.id)).map((ct) => {
      // A region's "All sectors" tile is a median of institutions: country-totals layers stay out of it.
      const ls = medianLayers(realDefs.map((d) => realOrg[d.id]).filter((l) => continentOf(l) === ct.id));
      const sub = ls.length ? [...new Set(ls.map((l) => (l.countries.length === 1 ? (l.countries[0] === "840" ? "United States" : cname(l.countries[0])) : `${l.countries.length} countries`)))].join(", ") : "Not covered yet";
      return { id: ct.id, label: ct.label, sub, globe: ct.globe, total: ls.length ? cellOf(ls.length === 1 ? ls[0] : allSectors(ls)) : null };
    }),
    cols: sectorCards.map(({ x, l }) => ({ id: x.id, label: x.label, icon: SECTOR_ICON[x.id] || I_ORGS, total: cellOf(l) })),
    cells: Object.fromEntries(CONTINENTS.map((ct) => [ct.id, Object.fromEntries(sectorCards.map(({ x }) => {
      const here = realDefs.filter((d) => d.sector === x.id && continentOf(realOrg[d.id]) === ct.id).map((d) => realOrg[d.id]);
      const ls = medianLayers(here);
      if (ls.length) return [x.id, cellOf(ls.length === 1 ? ls[0] : allSectors(ls))];
      // No medians here, but a country-level reading (EIOPA's European insurance): its own, distinct tile.
      const tot = here.find(isCountryTotals);
      return [x.id, tot ? { ...cellOf(tot), change: null, totals: { undertakings: tot.national.undertakings ?? null } } : null];
    }))])),
    all: cellOf(allL),
  };
  const shapeRows: ShapeRow[] = [
    ...sectorCards.map(({ x, l }) => ({ id: x.id, label: x.label, icon: SECTOR_ICON[x.id] || I_ORGS, n: l.national.n, median: l.national.ohi ?? null,
      scores: medianLayers(realDefs.filter((d) => d.sector === x.id).map((d) => realOrg[d.id])).flatMap((l) => l.peers?.all?.ohi || []) })),
    // A sector with no readings yet (universities) gets no empty "Next" row here.
  ];
  // The headline: Organisational Health, each group's Financial Health and Operational Health combined where both exist
  // (lib/atlas/orgHealth.ts). Its parts beside it: Financial Health (the financial sources only) and Operational Health by country.
  const orgNow = orgMix(data.layers, ops.org, null);
  const finL = allSectors(realDefs.filter((d) => d.evidence === "financial").map((d) => realFin[d.id]));
  // The line under the headline: Organisational Health quarter by quarter, mixed as the headline is; its last point is the headline.
  const beats = orgSeries(data.layers, ops.org).map((x) => ({ label: quarter(x.period), v: x.v, n: x.n }));
  // The front card's parts: Financial Health's scope, the stages, and the counts.
  const finScope = (() => { const ls = SECTORS.filter((x) => realDefs.some((d) => d.sector === x.id && d.evidence === "financial" && !isCountryTotals(realOrg[d.id]))).map((x) => x.label.toLowerCase()); return ls.length > 1 ? `${ls.slice(0, -1).join(", ")} and ${ls[ls.length - 1]}`.replace(/^./, (c) => c.toUpperCase()) : ls[0] ?? ""; })();
  const stages = stageMix(data.layers, ops.org);
  const pctOf = (id: string) => (stages.n ? Math.round((100 * (stages.counts[id] ?? 0)) / stages.n) : 0);
  const countriesN = new Set(realDefs.flatMap((d) => realOrg[d.id].countries)).size;
  const totalsUndertakings = realDefs.filter((d) => isCountryTotals(realOrg[d.id])).reduce((t, d) => t + (realOrg[d.id].national.undertakings ?? 0), 0);
  const pickCell = (sector: string, region: string) => {
    const all = realDefs.filter((d) => d.sector === sector && (!region || continentOf(realOrg[d.id]) === region)).map((d) => realOrg[d.id]);
    const ls = medianLayers(all);
    // A country-level reading's tile opens its own card: the area's totals, with each country A to Z.
    if (region && !ls.length && all.length === 1) { setSector(sector as Sector); setStates(null); setView("map"); setSheet(""); setSel({ layerId: all[0].layer, region: null }); setTimeout(() => flyToCountries(all[0].countries), 30); return; }
    openSectorCard(sector as Sector);
    if (region && ls.length === 1 && ls[0].countries.length === 1) setTimeout(() => flyToCountry(ls[0].countries[0]), 60);
  };
  // The movers and areas to watch, for the sector chosen on the Overview ("all": every sector).
  const ovInsight = ovSector === "all" ? insight
    : insightsOf(realDefs.filter((d) => d.sector === ovSector).map((d) => realOrg[d.id]), data.depth);
  const ovLabel = ovSector === "all" ? "All sectors" : SECTORS.find((x) => x.id === ovSector)?.label ?? "";
  const moverRow = (m: Mover | Hotspot) => {
    const l = layersOrg[m.layer]; const def = defs.find((d) => d.id === m.layer); if (!l || !def) return null;
    const mv = "change" in m;
    return (
      <button key={`${m.layer}|${m.region}`} onClick={() => open(m.layer, m.region)}>
        <span><b>{place(l, m.region)}</b><small>{NOUN[def.sector]}{mv ? ` · ${(m as Mover).from} → ${(m as Mover).to}` : ` · median of ${n0((m as Hotspot).n)} · ${band((m as Hotspot).n)}`}</small></span>
        <em style={{ color: mv ? ((m as Mover).change > 0 ? COLOR.good : COLOR.bad) : undefined }}>{mv ? <Delta n={(m as Mover).change} /> : (m as Hotspot).score}</em>
      </button>
    );
  };
  const overview = (
    <div className="xa-ov">
      <div className="xa-ov-search"><SearchBox ctx={cctx} index={sIndex} onPick={pickSearch} /></div>
      <section className="xa-panel xa-hero xa-hb">
        <p className="xa-tagline">Understand your industry. Benchmark your organisation. Improve your operations.</p>
        <p className="xa-label">The world of business at a glance · {when(allL, allL.asOf)}</p>
        <p className="xa-freebar"><span>Free to use</span> Public data from regulators · <button type="button" className="xa-linkbtn" onClick={() => setSheet("about")}>Sources</button></p>
        <div className="xa-fc-score">
          <button type="button" className="xa-fc-big" onClick={() => goLens("ohi")} aria-label={`Organisational Health ${orgNow.score ?? "not shown"}: open the map, Organisational view`}><strong style={{ color: orgNow.score != null ? shadeText(orgNow.score) : undefined }}>{orgNow.score ?? "—"}</strong></button>
          <div>
            <h2 className="xa-fc-name"><button type="button" className="xa-fc-go" onClick={() => goLens("ohi")}>Organisational Health<span className="xa-fc-chev" aria-hidden="true">›</span><span className="xa-sr">: open the map, Organisational view</span></button></h2>
            {beats.length > 1 && <p className="xa-fc-move">{moveLine(beats)}</p>}
            <small className="xa-what">Organisational health. Measured.</small>
            <small>Out of 100 · median across {n0(orgNow.n ?? allL.national.n)} organisations</small>
          </div>
        </div>
        <Heartbeat points={beats} shade={shade} label="Organisational Health" />
        <div className="xa-fc-pair">
          <div className="xa-fc-card is-link">
            <h3><button type="button" className="xa-fc-go xa-fc-stretch" onClick={() => goLens("fin")}>Financial Health<span className="xa-fc-chev" aria-hidden="true">›</span><span className="xa-sr">: open the map, Financial view</span></button></h3>
            <p className="xa-fc-fig"><b style={{ color: finL.national.ohi != null ? shadeText(finL.national.ohi) : undefined }}>{finL.national.ohi ?? "—"}</b><span>/100</span></p>
            <small>{finScope}, from published financial data</small>
          </div>
          <div className="xa-fc-card is-link" title={SAME_COUNTRY}>
            <h3><button type="button" className="xa-fc-go xa-fc-stretch" onClick={() => goLens("ops")}>Operational Health<span className="xa-fc-chev" aria-hidden="true">›</span><span className="xa-sr">: open the map, Operational view</span></button></h3>
            <p className="xa-fc-fig">{(["840", "826"] as const).map((c, i) => { const g = opsGroupAt(c, null), h = g?.complaintsBasis; const v = h ? (h.hidden ? null : h.median) : !g || g.hidden ? null : g.median;
              return <React.Fragment key={c}>{i > 0 && <span className="xa-fc-sep"> · </span>}<button type="button" className="xa-fc-cty" onClick={() => openOps(c)} aria-label={`${c === "840" ? "US" : "UK"} ${v ?? "—"}: ${c === "840" ? "United States" : "United Kingdom"} Operational Health${v == null ? " (not shown)" : ""}, open its card on the map`}><b><span className="xa-fc-cc">{c === "840" ? "US" : "UK"}</span> <span style={{ color: v != null ? shadeText(v) : undefined }}>{v ?? "—"}</span></b></button></React.Fragment>; })}</p>
            <small>From complaints data, each within its own country; no combined figure</small>
          </div>
        </div>
        {stages.n > 0 && (
          <div className="xa-life xa-fc-stages">
            <p className="xa-label">Organisations · stages</p>
            {/* The bar, for pointers; the legend under it is the same choice, as buttons, for everyone. */}
            <div className="xa-life-bar xa-fc-bar" aria-hidden="true">{FC_STAGES.map((s) => (stages.counts[s.id] ? <i key={s.id} className={`${s.cls}${stageOn === s.id ? " on" : ""}`} style={{ flexGrow: stages.counts[s.id] }} onClick={() => setStageOn(stageOn === s.id ? null : s.id)} /> : null))}</div>
            <ul className="xa-fc-legend" aria-label={`Stages of ${n0(stages.n)} organisations`}>{FC_STAGES.map((s) => <li key={s.id}><button type="button" aria-pressed={stageOn === s.id} aria-controls="xa-fc-say" onClick={() => setStageOn(stageOn === s.id ? null : s.id)}><b className={s.cls} aria-hidden="true" />{s.label} <span>{pctOf(s.id)}%</span></button></li>)}</ul>
            <p className="xa-fc-say" id="xa-fc-say" aria-live="polite">{(() => { const st = FC_STAGES.find((x) => x.id === stageOn); return st ? <><b>{st.label}</b>: {st.say}. {n0(stages.counts[st.id] ?? 0)} organisations.</> : <span className="xa-muted">Tap a stage to see what it means.</span>; })()}</p>
            <small className="xa-muted">Stages for {n0(stages.n)} organisations{stages.n < orgNow.n ? ` of ${n0(orgNow.n)}; the others have no stage yet` : ""}.</small>
          </div>
        )}
        <ul className="xa-stats xa-fc-counts" aria-label="What Explore covers">
          <li><button type="button" onClick={() => setView("directory")} aria-label={`${n0(allL.national.n)} organisations: open the directory`}><Ico d={I_ORGS} size={18} /><b>{n0(allL.national.n)}</b>{" "}<small>organisations</small></button></li>
          <li title={shownWhere}><button type="button" onClick={() => openSector("all")} aria-label={`${countriesN} countries: open the map`}><Ico d={I_GLOBE} size={18} /><b>{countriesN}</b>{" "}<small>countries</small></button></li>
          <li title={sectorCards.map(({ x }) => x.label).join(", ")}><button type="button" onClick={openSectorChips} aria-label={`${sectorCards.length} sectors: open the map's sector choice`}><Ico d={I_SECTORS} size={18} /><b>{sectorCards.length}</b>{" "}<small>sectors</small></button></li>
        </ul>
        {totalsUndertakings > 0 && <p className="xa-muted small xa-fc-note">Individual organisations. European insurance is read from <a href="/sources#eu-insurers">country totals</a> covering {n0(totalsUndertakings)} more undertakings, not counted here.</p>}
        <p className="xa-fc-links"><a href="/methodology">Methodology</a> · <a href="/sources">Data sources</a> · <a href="/history">History</a></p>
        <div className="xa-btns"><button className="xa-btn ghost" onClick={() => openSector("all")}>Open the map ›</button><button className="xa-btn ghost" onClick={() => { setLens("ops"); setSector("all"); setView("map"); flyTo(home); }}>Operational Health ›</button><button className="xa-btn ghost" onClick={() => setView("directory")}>Browse the directory</button></div>
        <details className="xa-how"><summary>How these scores work</summary>
          <p className="xa-note">Organisational Health, for US banks, is momentum minus disorder: momentum from the financial side (from FDIC quarterly filings; the inputs are in Understanding the scores), disorder from the operational side (complaints, where the CFPB publishes them for the bank), each read against one fixed reference so no single figure swamps the others, the two sides with equal weight, and each bank&apos;s stage read by the same engine as every stage in Explore. {ORG_ENGAGEMENT_NOTE} US credit unions and hospitals are read on momentum alone, from NCUA filings and Medicare cost reports, each against its own fixed reference (no complaints side, so not directly comparable with US banks). Every other group is read on the side it has, alone: government agencies on operational data only (financial measures aren&apos;t used for them yet), the rest on financial data only; a score from one side is not directly comparable with one from both. The headline weights each group by its number of organisations. Financial Health: each institution scored out of 100 from the financial figures its regulator publishes, each indicator against its own fixed levels; a place&apos;s score is the median of its institutions, and across sectors, each sector&apos;s median weighted by its number of organisations. The line above follows Organisational Health quarter by quarter, mixed the same way, from the first quarter US banks have a reading; its last point is the headline. Sectors share the 0 to 100 range but not their indicators, so comparisons across sectors are indicative. European insurance is different: EIOPA publishes country totals, not each insurer&apos;s figures, so each country is a country-level reading of its totals, shown dashed and tagged, and never counted in these medians. Operational Health: calculated from complaints data regulators publish by firm and, for US banks, operating signals from FDIC filings (how a bank is run, not its service quality); each country&apos;s figure here is from complaints data alone, the {(["840", "826"] as const).map((c) => `${c === "840" ? "US" : "UK"} median of the ${n0(opsGroupAt(c, null)?.complaintsBasis?.n ?? 0)} institutions with complaints data`).join(" and the ")}; US banks&apos; operating signals are shown on their own, state by state, on the map. {SAME_COUNTRY} Every median shows how many organisations it describes: under {SHOW_MIN}, no median; {SHOW_MIN} to {RANK_MIN - 1}, a {BAND_LABEL.limited.toLowerCase()}, never ranked; {RANK_MIN} to 49, a {BAND_LABEL.moderate.toLowerCase()}; 50 or more, a {BAND_LABEL.broad.toLowerCase()}. </p>
        </details>
      </section>
      <Invite />
      <section className="xa-panel xa-ov-sec xa-calcs" aria-labelledby="xa-calcs-h">
        <h2 id="xa-calcs-h" className="xa-box-h"><Ico d={I_CALC} size={18} /> Free calculators</h2>
        <p className="xa-sub">Put a yearly figure on five everyday costs, from your own numbers. They run in your browser: no sign-up, and nothing you type is sent or kept.</p>
        <ul className="xa-calc-list">
          <li><a href="/score"><b>Score your organisation</b><small>US banks · Organisational Health, privately</small></a></li>
          {CALCULATORS.map((c) => <li key={c.id}><a href={`/calculators/${c.id}`}><b>{c.title.replace(/ calculator$/, "")}</b><small>{c.app}</small></a></li>)}
        </ul>
        <div className="xa-btns"><a className="xa-btn ghost" href="/calculators">All calculators ›</a></div>
      </section>
      <section className="xa-panel xa-ov-sec" aria-labelledby="xa-shapes-h">
        <h2 id="xa-shapes-h" className="xa-box-h">The shape of each sector</h2>
        <p className="xa-sub">Every organisation in a sector, by its score. The taller the shape, the more organisations score there; the line is the median, the shaded band the middle half. Tap a sector to see it on the map.</p>
        <Shapes rows={shapeRows} shade={shade} icon={(d) => <Ico d={d} size={17} />} onPick={(id) => openSectorCard(id as Sector)} />
      </section>
      <section className="xa-panel xa-ov-sec" aria-labelledby="xa-mx-h">
        <h2 id="xa-mx-h" className="xa-box-h">Sector by region</h2>
        <p className="xa-sub">Each sector&apos;s median score in each part of the world. Tap a tile to see it on the map.</p>
        <details className="xa-how"><summary>How to read this</summary>
          <p className="xa-note">Each tile shows the median, how many organisations it describes and its change on a year ago. Regions with no usable public data yet are listed below the grid, with the reason. A dashed, hatched tile tagged &ldquo;country totals&rdquo; is a country-level reading from published country totals, not a median of organisations: its count is countries (and the undertakings in their totals), and it is not part of any row&apos;s or column&apos;s total.</p>
        </details>
        <p className="xa-mx-swipe">Swipe the grid sideways for every sector →</p>
        <Matrix m={matrix} shade={shade} icon={(d) => <Ico d={d} size={16} />} onPick={pickCell} />
        {CONTINENTS.some((ct) => !realDefs.some((d) => continentOf(realOrg[d.id]) === ct.id)) && (
          <div className="xa-mx-out">
            <p className="xa-label">Not yet in Explore</p>
            <ul>{CONTINENTS.filter((ct) => !realDefs.some((d) => continentOf(realOrg[d.id]) === ct.id)).map((ct) => (
              <li key={ct.id}><b>{ct.label}</b>: {NOT_COVERED[ct.id] || "no public data for each institution that Explore can use yet"}.</li>
            ))}</ul>
            <p className="xa-note"><b>The Caribbean</b>: {CARIBBEAN}.</p>
            <p className="xa-note">Explore only uses data its publisher allows to be reused, with figures for each institution that the score needs. Regions are added as such sources are confirmed.</p>
          </div>
        )}
      </section>
      <h2 className="xa-h2">What&apos;s moving · {ovLabel}</h2>
      <p className="xa-sub xa-hint">Choose a sector for the lists below. Tap a place to see it on the map.</p>
      <div className="xa-chips xa-ov-chips" role="group" aria-label="Sector for the lists below">
        {[{ id: "all" as Sector, label: "All sectors" }, ...sectorCards.map(({ x }) => ({ id: x.id as Sector, label: x.label }))].map((s) => (
          <button key={s.id} className={`xa-chip${ovSector === s.id ? " on" : ""}`} aria-pressed={ovSector === s.id} onClick={() => setOvSector(s.id)}>{s.label}</button>
        ))}
      </div>
      <div className="xa-cols">
        <section className="xa-panel"><h2 className="xa-h2 is-up"><Delta n={1} bare /> Improving Indicators</h2><p className="xa-sub">{ovLabel}</p><div className="xa-list">{ovInsight.up.length ? ovInsight.up.slice(0, 4).map(moverRow) : <p className="xa-sub">None over the last year.</p>}</div></section>
        <section className="xa-panel"><h2 className="xa-h2 is-down"><Delta n={-1} bare /> Declining Indicators</h2><p className="xa-sub">{ovLabel}</p><div className="xa-list">{ovInsight.down.length ? ovInsight.down.slice(0, 4).map(moverRow) : <p className="xa-sub">None over the last year.</p>}</div></section>
        <section className="xa-panel"><h2 className="xa-h2 is-hot">Areas to Watch</h2><p className="xa-sub">{ovLabel}: places with the lowest median Organisational Health</p><div className="xa-list">{ovInsight.hotspots.length ? ovInsight.hotspots.slice(0, 4).map(moverRow) : <p className="xa-sub">Not enough places to rank yet.</p>}</div></section>
      </div>
      <p className="xa-note">Organisational Health over the last year, among places with at least {INSIGHT_MIN} organisations. Scores are calculated by Pulsus from published regulatory data. They are not official regulatory ratings.</p>
    </div>
  );

  // ── Directory: every place and sector, searchable ────────────────────────
  const rows = useMemo(() => allGroups.map((r) => {
    const l = layers[r.layerId]; const def = defs.find((d) => d.id === r.layerId)!;
    // Organisational Health: the place's own score, or, for US banks, momentum minus disorder (whose change on a year ago
    // is not shown here).
    // The Financial lens: the place's published financial score.
    if (lens === "fin") return { ...r, l, def, v: valueAt(r.g, measure, null), ch: yearChange(r.g, measure) };
    const org = orgAt(r.layerId, r.region, null);
    return { ...r, l, def, v: org.score ?? undefined, ch: org.basis === "emm" ? null : yearChange(r.g, measure) };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [allGroups, layers, defs, measure, ops, lens]);
  const shown = useMemo(() => {
    const words = wordsOf(dirQ);
    const out = rows.filter((r) => (sector === "all" || r.def.sector === sector)
      && (!dirKind || (dirKind === "state") === (r.region !== null && r.l.regionKind === "state"))
      && words.every((w) => r.hay.includes(w) || fold(r.def.title).includes(w)));
    const by = { high: (a: typeof out[0], b: typeof out[0]) => (b.v ?? -1) - (a.v ?? -1), low: (a: typeof out[0], b: typeof out[0]) => (a.v ?? 999) - (b.v ?? 999), change: (a: typeof out[0], b: typeof out[0]) => Math.abs(b.ch ?? 0) - Math.abs(a.ch ?? 0), az: (a: typeof out[0], b: typeof out[0]) => a.label.localeCompare(b.label) }[dirSort];
    // Highest, lowest and biggest change rank: only groups of RANK_MIN or more; limited samples follow, A to Z, not ranked.
    // Country-level readings (r.g.totals) are never ranked: they follow, A to Z, with the limited samples.
    return dirSort === "az" ? out.sort(by) : rankedFirst(out, (r) => rankCount(r.g), by, (r) => r.label);
  }, [rows, dirQ, sector, measure, dirSort, dirKind]);
  /** The Operational Health directory: anonymous groups only (each country's sectors; US banks also by state). No institution is named. */
  const opsShown = useMemo(() => {
    const sec = opsSector(sector);
    type Row = { key: string; iso: string; sector: string; state: string | null; label: string; basis: string; g: { n: number; hidden: boolean; median?: number } };
    const out: Row[] = [];
    for (const iso of opsCountries) for (const [k, g] of Object.entries(ops.groups[iso] || {})) {
      if (!g || k === "all" || (sec !== null && sec !== k) || dirKind === "state") continue;
      // The US, like the UK, on complaints data (the front page's basis); the operating signals sit on the state rows.
      const cb = iso === "840" ? g.complaintsBasis : undefined;
      out.push({ key: `${iso}|${k}`, iso, sector: k, state: null, label: `${COUNTRY[iso]}: ${NOUN[k as Sector]}`, basis: "from complaints data", g: cb ? { n: cb.n, hidden: !!cb.hidden, median: cb.median } : g });
    }
    if (ops.usBanks && (sec === null || sec === "banks") && dirKind !== "country")
      for (const [st, b] of Object.entries(ops.usBanks.regions)) { const g = b.operating ?? { n: b.n, hidden: true as const }; out.push({ key: `840|banks|${st}`, iso: "840", sector: "banks", state: st, label: `${stateName(st)}: banks`, basis: "operating signals (FDIC filings)", g: { n: g.n, hidden: !!g.hidden, median: g.median } }); }
    const words = wordsOf(dirQ);
    const hit = out.filter((r) => words.every((w) => fold(`${r.label} ${r.sector}`).includes(w)));
    const az = (a: Row, b: Row) => a.label.localeCompare(b.label);
    // Scores compare institutions within the same country only: a sort by score orders each
    // country's groups on their own, the United States first, then the United Kingdom; and only
    // groups of RANK_MIN or more are ranked (limited samples follow, A to Z).
    const byCountry = (a: Row, b: Row) => b.iso.localeCompare(a.iso) || (a.state ? 1 : 0) - (b.state ? 1 : 0);   // and each basis on its own: countries, then US states
    const by = dirSort === "high" ? (a: Row, b: Row) => (b.g.median ?? -1) - (a.g.median ?? -1) || az(a, b) : dirSort === "low" ? (a: Row, b: Row) => (a.g.median ?? 999) - (b.g.median ?? 999) || az(a, b) : az;
    if (dirSort !== "high" && dirSort !== "low") return hit.sort(az);
    return [...hit.filter((r) => canRank(r.g.n) && !r.g.hidden).sort((a, b) => byCountry(a, b) || by(a, b)), ...hit.filter((r) => !canRank(r.g.n) || r.g.hidden).sort((a, b) => byCountry(a, b) || az(a, b))];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ops, dirQ, sector, dirKind, dirSort]);
  const directory = (
    <div className="xa-dir">
      <div className="xa-dir-tools">
        <SearchBox ctx={cctx} index={sIndex} value={dirQ} onChange={setDirQ} onPick={pickDirectory} label="Search the directory" placeholder="Search a place, a state or a sector" />
        <p className="xa-muted small xa-new-tools">New: search by place and sector, see why a place&apos;s score moved, share or embed any card, and <a href="/score">score your own bank privately</a>.</p>
        {chips}
        <div className="xa-seg xa-kind">{([["", "Everywhere"], ["country", "Countries"], ["state", "US states"]] as ["" | "country" | "state", string][]).map(([k, w]) => <button key={k || "all"} className={dirKind === k ? "on" : ""} onClick={() => setDirKind(k)}>{w}</button>)}</div>
        <div className="xa-dir-row">
          <label className="xa-sort"><span>Sort</span><select value={dirSort} onChange={(e) => setDirSort(e.target.value as typeof dirSort)}><option value="high">Highest first</option><option value="low">Lowest first</option><option value="change">Biggest change</option><option value="az">A to Z</option></select></label>
        </div>
        {lensSeg}
        <p className="xa-muted small">{LENS_PLAIN}</p>
        {lens !== "ops"
          ? <><p className="xa-sub">{shown.length} {shown.length === 1 ? "place" : "places"} · {lensWord} · places and sectors only; no institution is named</p>
            <p className="xa-muted small">Organisational Health: for US banks, the US and each state, momentum minus disorder (financial and operational data with equal weight); government agencies on operational data only (financial measures aren&apos;t used for them yet); every other place on financial data only. A score from one side is not directly comparable with one from both. <a href="/methodology#organisational">How it is read</a></p></>
          : <p className="xa-sub">{opsShown.length} {opsShown.length === 1 ? "group" : "groups"} · Operational Health, medians only; no institution is named · {SAME_COUNTRY} <a href="/methodology">How it is calculated</a></p>}
        {lens === "ops" && <NamedOnPlatform />}
      </div>
      {lens === "ops" ? (
        <ul className="xa-dir-list">
          {opsShown.map((r) => { const v = r.g.hidden || !canShow(r.g.n) ? null : r.g.median ?? null; return (
            <li key={r.key}>
              <button onClick={() => { if (r.state) { setLensRaw("ops"); setSector("banks"); setView("map"); setStates(null); setSheet(""); setSel({ layerId: "ops-us", region: r.state }); setTimeout(() => flyToCountry("840"), 30); } else { setSector(r.sector as Sector); openOps(r.iso); } }}>
                <span className="xa-dir-dot" style={{ background: v !== null ? shade(v) : COLOR.few }} />
                <span className="xa-dir-name"><b>{r.label}</b><small>{r.g.hidden || !canShow(r.g.n) ? `${n0(r.g.n)} with a score · too few for a median` : `${band(r.g.n)} · ${n0(r.g.n)} with a score`} · {r.basis}</small></span>
                <span className="xa-dir-v"><strong className={v === null ? "xa-dash" : undefined}>{v ?? "—"}</strong></span>
              </button>
            </li>
          ); })}
          {!opsShown.length && <li className="xa-muted xa-empty">{whyEmpty(dirQ, sector, setDirQ, "Nothing matches. Operational Health covers banks, credit unions and insurers in the US and the UK, as medians.")}</li>}
        </ul>
      ) : (
      <ul className="xa-dir-list">
        {shown.map((r) => (
          <li key={`${r.layerId}|${r.region}`}>
            <button onClick={() => open(r.layerId, r.region)}>
              <span className="xa-dir-dot" style={{ background: r.v !== undefined ? shade(r.v) : COLOR.few }} />
              <span className="xa-dir-name"><b>{r.region === null ? r.def.title : r.label}</b>{r.g.totals
                ? <small title={TOTALS_TIP}>{r.region === null ? `${n0(r.g.n)} countries · ` : ""}{r.g.undertakings ? `${n0(r.g.undertakings)} undertakings · ` : ""}<span className="xa-band is-limited">{TOTALS_LABEL}{dirSort !== "az" ? " · not ranked" : ""}</span> · {when(r.l, r.l.asOf)}</small>
                : r.g.nofin ? <small>{n0(r.g.n)} {NOUN[r.def.sector]} · {NO_FINANCIAL}</small>
                : <small>{n0(r.g.n)} {NOUN[r.def.sector]} · <span className={`xa-band is-${bandOf(r.g.n)}`}>{band(r.g.n)}{!canRank(r.g.n) && dirSort !== "az" ? " · not ranked" : ""}</span> · {when(r.l, r.l.asOf)}</small>}</span>
              <span className="xa-dir-v"><strong>{r.v ?? "—"}</strong>{!r.g.totals && r.ch !== null && r.ch !== 0 && <small style={{ color: r.ch > 0 ? COLOR.good : COLOR.bad }}><Delta n={r.ch} /></small>}</span>
            </button>
          </li>
        ))}
        {!shown.length && <li className="xa-muted xa-empty">{whyEmpty(dirQ, sector, setDirQ, "Nothing matches. Try another word, or all sectors.")}</li>}
      </ul>
      )}
    </div>
  );

  // ── About ────────────────────────────────────────────────────────────────
  const about = (
    <div className="xa-ab">
      <FollowingSettings />
      <section className="xa-panel">
        <h2 className="xa-h2">Plans &amp; Access</h2>
        <dl className="xa-plans">
          <div><dt>Explore</dt><dd>Explore organisational health ratings, historical trends and peer comparisons using public data. No account required.</dd><dd className="xa-price">Free</dd></div>
          <div><dt>Pulse</dt><dd>Monitor your organisation&apos;s health using its own data, with daily intelligence briefs and alerts.</dd><dd className="xa-price"><a href="mailto:support@pulsus.tech?subject=Pulsus%20Pulse%20enquiry" aria-label="Contact us about Pulse">Contact us</a></dd></div>
          <div><dt>Executive Intelligence</dt><dd>Everything in Pulse, plus organisational diagnostics, recommended interventions, recovery tracking, peer benchmarking and board reporting.</dd><dd className="xa-price"><a href="mailto:support@pulsus.tech?subject=Pulsus%20Executive%20Intelligence%20enquiry" aria-label="Contact us about Executive Intelligence">Contact us</a></dd></div>
          <div><dt>Oversight Intelligence</dt><dd>Monitor organisational health across multiple institutions, subsidiaries or portfolios.</dd><dd className="xa-price"><a href="mailto:support@pulsus.tech?subject=Pulsus%20Oversight%20Intelligence%20enquiry" aria-label="Contact us about Oversight Intelligence">Contact us</a></dd></div>
        </dl>
        <div className="xa-btns"><a className="xa-btn ghost" href={`${PLATFORM}/signup?product=platform`}>Start a 14-day trial</a></div>
        <p className="xa-note">Or <a href={`${ABOUT}/walkthrough/`}>talk to us about a plan</a>.</p>
        <p className="xa-note">Or email us at support@pulsus.tech.</p>
      </section>
      <section className="xa-panel">
        <h2 className="xa-h2">Take a Peek</h2>
        <p>See Pulsus <span className="xa-red">Platform</span> with fictional organisations, such as Meridian Financial Group: every screen, before you sign up.</p>
        <div className="xa-btns"><a className="xa-btn" href={`${ABOUT}/demo/?from=explore`}>Take a peek</a></div>
      </section>
      <section className="xa-panel xa-ab-row">
        <h2 className="xa-h2">Appearance</h2>
        <button className="xa-btn ghost" onClick={toggleTheme}><Ico d={theme === "dark" ? I_SUN : I_MOON} size={16} /> {theme === "dark" ? "Switch to day" : "Switch to night"}</button>
      </section>
      <section className="xa-panel">
        <h2 className="xa-h2">Updates</h2>
        <Subscribe />
      </section>
      <section className="xa-panel">
        <h2 className="xa-h2 is-name">About Pulsus Explore</h2>
        <p>Explore is the free, public intelligence layer of Pulsus <span className="xa-red">Platform</span>. It shows the health of organisations and sectors across countries and regions, using published financial and operational data.</p>
        <p>Pulsus <span className="xa-red">Platform</span> goes deeper: it reads your organisation through its own systems to show how it performs, operates and evolves. <a href={`${ABOUT}/#about`}>More about Pulsus <span className="xa-red">Platform</span> →</a></p>
        <p className="xa-about-line"><b>Explore looks across organisations. Platform looks within yours.</b></p>
        <div className="xa-sub-sec">
          <h3>Read more</h3>
          {readMore?.length ? <ReadMore items={readMore} /> : (
            <ul className="xa-about-links">{ABOUT_PAGES.map((p) => <li key={p.href}><a href={p.href}>{p.label}</a></li>)}</ul>
          )}
          <NamedOnPlatform />
          <p className="xa-legend"><span className="xa-scale"><i />Organisational Health, 0 to 100</span><span><b className="xa-sw-limited" />Limited sample ({SHOW_MIN}–{RANK_MIN - 1}), not ranked</span><span><b style={{ background: COLOR.few }} />Too few for a median (under {SHOW_MIN})</span><span><b style={{ background: COLOR.next }} />Coming next</span><span><b className="xa-k-totals" />Country-level reading from country totals (European insurance), not a median</span></p>
          <p className="xa-muted">Every place is scored out of 100. Explore does not sort scores into bands or categories: the colour moves smoothly from red at 0, through amber, to green at 100.</p>
          <p><a href="/technology">How Pulsus Explore works →</a></p>
        </div>
        <div className="xa-sub-sec">
          <h3>How the Numbers Are Made</h3>
          <ul className="xa-principles">
            <li><b>Calculated from published figures by fixed rules.</b> The same rules within each comparable group (for example, every US bank); each sector has its own measures.</li>
            <li><b>Consistent and reproducible.</b> Identical inputs and calculation settings produce identical results.</li>
            <li><b>Traceable.</b> Every score can be traced to its underlying indicators.</li>
          </ul>
          <p className="xa-muted">Scores are calculated by Pulsus from published regulatory and complaints data. They are not official regulatory ratings. Explore names no institution: every figure is a median of a group, and a group under {SHOW_MIN} shows no figure.</p>
        </div>
      </section>
      <section className="xa-panel">
        <h2 className="xa-h2">Terms of Use &amp; Privacy Policy</h2>
        <p><a href={`${PLATFORM}/legal/terms`}>Terms of Use</a> · <a href="/privacy">Privacy Policy</a></p>
      </section>
      <footer className="xa-foot">
        <p>Pulsus <span className="xa-red">Platform</span> · Explore</p>
        <p><a href="/technology">How Pulsus Explore works</a> · <a href="/calculators">Calculators</a></p>
        <p>© 2026 Tumblehill Holdings LLC</p>
        <p className="xa-patent">Patent pending · TAO: U.S. 19/362,373 · EMM: U.S. 19/362,400 · PCT/US26/22409</p>
      </footer>
    </div>
  );

  return (
    <SinceProvider latest={latestPeriod} current={figOf}>
    <div className={`xa${theme === "light" ? " is-light" : ""}${wide ? " is-wide" : ""}${sel ? " has-card" : ""} on-${view}`} style={{ "--maptop": `${mapTop}px` } as React.CSSProperties}>
    <a className="xa-skip" href="#xa-main">Skip to content</a>
    <div className="xa-stage" ref={box} id={view === "map" ? "xa-main" : undefined} tabIndex={view === "map" ? -1 : undefined}>
      {/* the map */}
      <svg className="xa-map" style={{ top: mapTop }} viewBox={vb} role="img" aria-label={`World map: ${lensWord} of ${NOUN[sector]} by country. Use search to choose a place.`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
        {/* A limited sample (10–19) is drawn lighter, under this hatch. */}
        <defs><pattern id="xa-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4" /></pattern></defs>
        <rect x={-2000} y={-2000} width={5000} height={5000} fill="transparent" onClick={() => { if (moved.current <= 8 && sel) close(); }} />
        {world.countries.map((c) => {
          const r = atCountry(c.id);
          const col = lens === "ops" ? (opsGridOn && c.id === "840" ? COLOR.none : opsFill(c.id)) : gridId && c.id === "840" ? COLOR.none : r && r.g.hidden && regionTint[c.id] ? regionTint[c.id] : r ? fill(r.g) : NEXT[c.id] ? COLOR.next : COLOR.none;
          const on = sel && ((sel.region === c.id) || (cur && sel.region === null && cur.l.countries.includes(c.id)) || (cur?.g.members?.includes(c.id) ?? false));
          const lim = lens === "ops" ? (opsGridOn && c.id === "840" ? "" : limCls(opsAt(c.id, sector))) : gridId && c.id === "840" ? "" : limCls(r?.g);
          const tot = lens !== "ops" && !!r?.g.totals && valueAt(r.g, measure, at) !== undefined;
          return (
            <React.Fragment key={c.id + c.name}>
              <path ref={(el) => { if (el) paths.current.set(c.id, el); }} d={c.d} style={{ fill: col }} className={`xa-c${on ? " on" : ""}${lim}${tot ? " is-totals" : ""}`} onClick={() => tapCountry(c.id)}><title>{lens === "ops" && !(opsGridOn && c.id === "840") && opsAt(c.id, sector) && !opsAt(c.id, sector)!.hidden ? `${c.name}: ${medianLabel(opsAt(c.id, sector)!.n)}${lim ? " (limited sample)" : ""}` : tot ? `${c.name}: ${TOTALS_LABEL}, ${valueAt(r!.g, measure, at)}. ${TOTALS_TIP}.` : r?.g.nofin && lens === "fin" ? `${c.name}: ${NO_FINANCIAL}` : lim ? `${c.name}: limited sample` : c.name}</title></path>
              {lim && <path d={c.d} className="xa-hatch" />}
            </React.Fragment>
          );
        })}
        {showGrid && wide && (() => {
          // Alaska and Hawaii on the world map take their state's colour too (the tiles cover only the lower 48's place).
          // On a phone the AK and HI tiles carry them: Alaska's land would sit under the header.
          const us = world.countries.find((c) => c.id === "840"); if (!us) return null;
          const parts = usOuterStates(us.d);
          return (["AK", "HI"] as const).map((code) => {
            if (!parts[code]) return null;
            const { g, v, on, open } = tileOf(code);
            const col = v !== undefined ? shade(v) : g?.hidden ? COLOR.few : COLOR.next;
            return <path key={code} d={parts[code]} style={{ fill: limCls(g) ? `color-mix(in srgb, ${col} 55%, var(--fade))` : col }} className={`xa-c${on ? " on" : ""}${limCls(g)}`}
              onClick={() => { if (moved.current > 8 || !g) return; open(); }}><title>{`${STATE_NAME[code]}: ${v ?? (g?.hidden ? "too few for a median" : "not shown")}${limCls(g) ? " (limited sample)" : ""}`}</title></path>;
          });
        })()}
        {showGrid && (() => {
          // The US as its states, laid out where the US sits on the map: each tile's colour and number follow the slider.
          const C = 14, X0 = 160, Y0 = 88;   // keep in step with the phone framing of `home`
          const showNum = C / u >= 18;   // numbers once a tile is big enough on screen; colours always
          return (
            <g className="xa-usgrid" aria-label={opsGridOn ? `United States banks by state: Operational Health, ${BASIS_O.replace(/^From o/, "o")}` : `United States by state: ${lensWord}`}>
              {TILES.map(([code, tx, ty]) => {
                const { g, v, on, open } = tileOf(code);
                const col = v !== undefined ? shade(v) : g?.hidden ? COLOR.few : COLOR.next;
                return (
                  <g key={code} transform={`translate(${X0 + tx * C} ${Y0 + ty * C})`} className={`xa-ut${on ? " on" : ""}${limCls(g)}`}
                    onClick={() => { if (moved.current > 8 || !g) return; open(); }}>
                    <title>{`${STATE_NAME[code]}: ${v ?? (g?.hidden ? "too few for a median" : "not shown")}${limCls(g) ? " (limited sample)" : ""}`}</title>
                    <rect width={C - 1.4} height={C - 1.4} rx={2} style={{ fill: col }} />
                    {limCls(g) && <rect className="xa-hatch" width={C - 1.4} height={C - 1.4} rx={2} />}
                    {showNum ? <>
                      <text x={(C - 1.4) / 2} y={C * 0.38} textAnchor="middle" className="xa-ut-c">{code}</text>
                      <text x={(C - 1.4) / 2} y={C * 0.78} textAnchor="middle" className="xa-ut-v">{v ?? "·"}</text>
                    </> : <text x={(C - 1.4) / 2} y={C * 0.62} textAnchor="middle" className="xa-ut-c">{code}</text>}
                  </g>
                );
              })}
            </g>
          );
        })()}
        {labels.map(({ iso, v, lim, totals }: { iso: string; v: number; lim: boolean; totals?: boolean }) => {
          const [x, y, w] = centres[iso];
          if (w / u < 26 && sel?.region !== iso) return null;   // too small on screen at this zoom: tap or zoom in
          return (
            <g key={iso} className={`xa-val${lim ? " is-limited" : ""}${totals ? " is-totals" : ""}`} transform={`translate(${x} ${y}) scale(${u})`}>
              <rect x={-16} y={8} width={32} height={19} rx={9.5} style={{ stroke: shade(v), strokeWidth: 2 }} /><text x={0} y={22} textAnchor="middle">{v}</text>
            </g>
          );
        })}
        {regionBadges.map((b) => (
          <g key={b.layerId} className="xa-val xa-region" transform={`translate(${b.x} ${b.y}) scale(${u})`} role="button" aria-label={`${b.name}: ${b.v}`}
            onClick={() => { if (moved.current > 8) return; setStates(null); setSel({ layerId: b.layerId, region: null }); setSheet(""); }}>
            <title>{`${b.name}, as one region: ${b.v}`}</title>
            <rect x={-34} y={-12} width={68} height={24} rx={12} style={{ stroke: shade(b.v), strokeWidth: 2 }} /><text x={0} y={4.5} textAnchor="middle">{b.name} {b.v}</text>
          </g>
        ))}
        {markers.map((m) => centres[m.iso] && (
          <g key={m.iso} className="xa-mark" transform={`translate(${centres[m.iso][0]} ${centres[m.iso][1]}) scale(${1 / cam.zoom})`}>
            <circle r="13" style={{ fill: m.color }} opacity="0.25" className="xa-pulse" /><circle r="5" className="xa-dot" style={{ fill: m.color }} strokeWidth="1.5" />
          </g>
        ))}
      </svg>

      {/* the states, when a country is read by state */}
      {statesLayer && (() => {
        const isAll = statesLayer.layer === ALL;
        const key = (st: string) => (isAll ? `US-${st}` : st);
        const whole = isAll ? statesLayer.regions["840"] : statesLayer.national;
        const wv = valueAt(whole, measure, at);
        const noun = isAll ? "organisations" : NOUN[defs.find((d) => d.id === statesLayer.layer)!.sector];
        return (
        <div className="xa-states">
          <nav className="xa-crumb" aria-label="Where you are"><button onClick={() => { setStates(null); setSel(null); flyTo(home); }}>‹ World</button><span>›</span>{cname("840")}<span>·</span>{isAll ? "all sectors" : noun}</nav>
          <div className="xa-states-h">
            <div><h2>{isAll ? "United States by state" : `US ${noun} by state`}</h2><p className="xa-sub">{lensWord} · {at ? when(statesLayer, at) : `latest, ${when(statesLayer, statesLayer.asOf)}`} · tap a state for its detail</p></div>
            <button className="xa-states-all" onClick={() => setSel(isAll ? { layerId: ALL, region: "840" } : { layerId: statesLayer.layer, region: null })}><small>Whole US</small><strong>{wv ?? "—"}</strong></button>
          </div>
          <div className="xa-tiles" role="group" aria-label="States">
            {TILES.map(([s, x, y]) => {
              const g = statesLayer.regions[key(s)]; const v = valueAt(g, measure, at);
              const col = v !== undefined ? shade(v) : g?.hidden ? COLOR.few : COLOR.next;
              return (
                <button key={s} className={`xa-tile${sel?.region === key(s) ? " on" : ""}${limCls(g)}`} style={{ gridColumn: x + 1, gridRow: y + 1, background: `color-mix(in srgb, ${col} 55%, transparent)`, transition: "background .3s" }}
                  aria-label={`${STATE_NAME[s]}: ${v ?? "not shown"}`} onClick={() => setSel({ layerId: statesLayer.layer, region: key(s) })}>
                  <b>{s}</b><span>{v ?? "·"}</span>
                </button>
              );
            })}
          </div>
          <p className="xa-muted xa-small">{isAll ? "Banks, credit unions and hospitals, state by state; US federal agencies are read for the country as a whole." : `Fewer than ${SHOW_MIN} ${noun}: no median. ${SHOW_MIN} to ${RANK_MIN - 1}: a limited sample, shown lighter and not ranked.`} Press ▶ to watch the quarters change.</p>
        </div>
        ); })()}

      {/* the top: brand, search, sectors */}
      <header className="xa-top" ref={topRef}>
        {wide ? (
          // A wide screen: the updates prompt sits in the header row, beside "Compare your organisation".
          <div className="xa-brand">{logo}<Invite />{you}</div>
        ) : brand}
        <div className="xa-tools">
        <button className="xa-search" onClick={() => setSheet("search")} aria-label="Search places and sectors"><Ico d={I_SEARCH} size={18} /> <span>Search places and sectors</span></button>
        {chips}
        {lensSeg}
        </div>
        {view === "map" && !sel && <SinceBanner />}
      </header>

      {/* the side buttons */}
      <div className="xa-fabs">
        <button className={sheet === "movers" ? "on" : ""} onClick={() => setSheet(sheet === "movers" ? "" : "movers")} aria-label="Improving and declining indicators, and areas to watch"><Ico d={I_MOVERS} /></button>
        <button onClick={() => { setSheet(""); setView("settings"); }} aria-label="About these figures"><Ico d={I_INFO} /></button>
        <button onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to day" : "Switch to night"} title={theme === "dark" ? "Day" : "Night"}><Ico d={theme === "dark" ? I_SUN : I_MOON} /></button>
      </div>

      {lens !== "ops" && at && !sel && !(sheet && !wide) && (
        <p className="xa-period" aria-live="polite"><b>{when(inSector[0]?.l || {}, at)}</b><span>{lensWord} then · the numbers and colours show that quarter</span></p>
      )}
      {!at && !sel && !sheet && !pins.length && (lens !== "ops"
        ? <p className="xa-key" ref={setKeyEl} aria-hidden="true"><span className="xa-scale"><i /><span className="xa-k-long">{lensWord}, 0 to 100</span><span className="xa-k-short">{lens === "fin" ? "Fin. Health 0–100" : "Org. Health 0–100"}</span></span><span><b className="xa-sw-limited" /><span className="xa-k-long">Limited sample</span><span className="xa-k-short">Limited</span></span><span><b style={{ background: COLOR.few }} />{lens === "fin" ? "Too few, or financial measures not used" : "Too few"}</span><span><b style={{ background: COLOR.next }} />Next</span>{inSector.some(({ l }) => isCountryTotals(l)) && <span title={TOTALS_TIP}><b className="xa-k-totals" /><span className="xa-k-long">Dashed: country-level reading (EIOPA totals)</span><span className="xa-k-short">Country totals</span></span>}</p>
        : <p className={`xa-key${opsGridOn ? " is-wrap" : ""}`} aria-hidden="true"><span className="xa-scale"><i /><span className="xa-k-long">Operational Health, 0 to 100 · {opsGridOn ? <>US states: Operating signals (FDIC filings) · UK: from complaints data</> : <>each country&apos;s median of the institutions with a score</>}</span><span className="xa-k-short">{opsGridOn ? <>Op. Health · US states: Operating signals (FDIC filings)</> : <>Op. Health 0–100</>}</span></span><span><b className="xa-sw-limited" /><span className="xa-k-long">Limited sample</span><span className="xa-k-short">Limited</span></span><span><b style={{ background: COLOR.few }} /><span className="xa-k-long">Fewer than {SHOW_MIN} scored</span><span className="xa-k-short">Under {SHOW_MIN}</span></span></p>
      )}

      {/* the time slider */}
      {lens !== "ops" && periods.length > 1 && !(sel && !wide) && !(sheet && !wide) && (
        <div className="xa-time">
          <button className="xa-play" onClick={() => { if (!playing && at === null) setPi(0); setPlaying(!playing); }} aria-label={playing ? "Pause" : "Play the years"}>{playing ? "❚❚" : "▶"}</button>
          <input type="range" min={0} max={periods.length - 1} value={pi === null ? periods.length - 1 : pi} onChange={(e) => { setPlaying(false); const i = Number(e.target.value); setPi(i >= periods.length - 1 ? null : i); }} aria-label="Period" />
          <span className="xa-when">{at ? when(inSector[0]?.l || {}, at) : "Latest"}</span>
        </div>
      )}

      {/* the card: a bottom sheet on a phone, a side panel on a wide screen */}
      {card && <aside className="xa-card" aria-live="polite" key={sel ? `${sel.layerId}|${sel.region}` : ""}>{card}</aside>}

      {/* compare */}
      {pins.length > 0 && !sheet && !(sel && !wide) && (
        <section key={trayFlash} className={`xa-tray${trayFlash ? " flash" : ""}`} aria-labelledby="xa-tray-h">
          <div className="xa-card-h"><h2 id="xa-tray-h" ref={trayHead} tabIndex={-1}>Comparing {pins.length} of {MAX_PINS}</h2><button className="xa-x" onClick={() => setPins([])} aria-label="Clear all from comparison" title="Clear all">×</button></div>
          <div className="xa-cmp">
            {pins.map((k) => { const s = unpinned(k); const r = groupOf(s); if (!r) return null; const v = valueAt(r.g, measure, at);
              return (
                <div key={k} className="xa-cmpc">
                  <button className="xa-x small" onClick={() => togglePin(s)} aria-label={`Remove ${r.title}`}>×</button>
                  <b>{s.region === null && r.l.regionKind === "state" ? `${cname(r.l.countries[0])}: ${NOUN[r.def.sector]}` : r.title}</b>
                  <strong>{v ?? "—"}</strong>
                  <small>{n0(r.g.n)} {NOUN[r.def.sector]} · {band(r.g.n)}</small>
                  <Spark values={(r.g.trend || []).map((t) => t[measure])} color={lineShade((r.g.trend || []).map((t) => t[measure]))} h={30} />
                </div>
              ); })}
            {pins.length === 1 && (
              <div className="xa-cmpc xa-cmp-hint">
                <b>Add another place to compare</b>
                <small>{wide ? "Choose a place on the map" : "Tap a place on the map"}, then + Compare (up to {MAX_PINS}).</small>
              </div>
            )}
          </div>
        </section>
      )}


      {/* the other tabs: pages over the map, which stays ready underneath */}
      {view !== "map" && (
        <main className="xa-page" id="xa-main" tabIndex={-1}>
          <header className="xa-page-top">
            {brand}
            {view === "settings" && <h1 className="xa-h1">Settings</h1>}
          </header>
          <SinceBanner />
          {view === "overview" && overview}
          {view === "directory" && directory}
          {view === "settings" && about}
        </main>
      )}

      {/* sheets */}
      {sheet === "search" && (
        <div className="xa-overlay" onClick={(e) => { if (e.target === e.currentTarget) setSheet(""); }}>
          <div className="xa-searchbox">
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="A country, a state or a sector" aria-label="Search places and sectors" />
            <button className="xa-x" onClick={() => { setSheet(""); setQ(""); }} aria-label="Close">×</button>
          </div>
          <div className="xa-results">
            {hits.map((h) => <button key={`${h.layerId}|${h.region}`} onClick={() => choose(h.layerId, h.region)}><b>{h.label}</b><small>{h.g.totals ? <>{SHORT.ohi} {h.g.ohi ?? "—"} · {TOTALS_LABEL}</> : <>{n0(h.g.n)} · {SHORT.ohi} {h.g.ohi ?? "—"} · {band(h.g.n)}</>}</small></button>)}
            {placeHit && <button onClick={() => openOps(placeHit)}><b>{COUNTRY[placeHit]}: Operational Health</b><small>{n0(opsGroupAt(placeHit, null)?.n ?? 0)} institutions with a score · medians only</small></button>}
            {q.trim().length >= 2 && lens === "ops" && <NamedOnPlatform />}
            {q.trim().length >= 2 && !hits.length && !placeHit && <div className="xa-muted">{whyEmpty(q, "all", setQ, <p>Nothing matches. Try a country, a US state, or banks, credit unions, insurers or agencies.</p>)}</div>}
            {q.trim().length < 2 && <p className="xa-muted">For example: “credit unions Texas”, “banks Germany”, “agencies”.</p>}
          </div>
        </div>
      )}

      {(sheet === "movers" || sheet === "about" || sheet === "you") && (
        <aside className="xa-sheet" role="dialog" aria-label={sheet}>
          <div className="xa-card-h"><h2>{sheet === "movers" ? "Movers and areas to watch" : sheet === "about" ? "About these figures" : "Compare your organisation"}</h2><button className="xa-x" onClick={() => setSheet("")} aria-label="Close">×</button></div>
          {sheet === "movers" && (
            <>
              <div className="xa-tabs" role="tablist">
                {([["up", "Improving Indicators"], ["down", "Declining Indicators"], ["hot", "Areas to Watch"]] as const).map(([k, w]) => <button key={k} role="tab" aria-selected={moverTab === k} className={moverTab === k ? "on" : ""} onClick={() => setMoverTab(k)}>{w}</button>)}
              </div>
              <p className="xa-sub">Organisational Health, over the last year · tap to go there</p>
              <div className="xa-list">
                {movers.map((m) => { const l = layers[m.layer]; const def = defs.find((d) => d.id === m.layer); if (!l || !def) return null;
                  const name = `${place(l, m.region)}`; const mv = "change" in m;
                  return (
                    <button key={`${m.layer}|${m.region}`} onClick={() => choose(m.layer, m.region)}>
                      <span><b>{name}</b><small>{NOUN[def.sector]}{mv ? ` · ${(m as Mover).from} → ${(m as Mover).to}` : ` · median of ${n0((m as Hotspot).n)} · ${band((m as Hotspot).n)}`}</small></span>
                      <em style={{ color: mv ? ((m as Mover).change > 0 ? COLOR.good : COLOR.bad) : undefined }}>{mv ? <Delta n={(m as Mover).change} /> : (m as Hotspot).score}</em>
                    </button>
                  ); })}
              </div>
            </>
          )}
          {sheet === "about" && (
            <div className="xa-about">
              <ul className="xa-principles">
                <li><b>Calculated from published figures by fixed rules.</b> The same rules within each comparable group (for example, every US bank); each sector has its own measures.</li>
                <li><b>Consistent and reproducible.</b> Identical inputs and calculation settings produce identical results.</li>
                <li><b>Traceable.</b> Every score can be traced to its underlying indicators.</li>
              </ul>
              <p>Scores are calculated by Pulsus from published regulatory data. They are not official regulatory ratings. No institution is named in the financial figures.</p>
              <p>Each publisher, the period it covers, its licence and its caveats: <a href="/sources">Data sources &amp; licences</a>. What the scores mean: <a href="/about#scores">Understanding the scores</a>.</p>
              {realDefs.some((d) => layers[d.id].licence) && <p className="small">{layers[realDefs.find((d) => layers[d.id].licence)!.id].licence!.attribution} The Brazil figures Explore publishes are made available under the <a href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License (ODbL)</a>.</p>}
              <p><a href="/methodology">How the scores are calculated</a></p>
              <div className="xa-btns"><a className="xa-btn ghost" href="/history">History: the track record ›</a></div>
              <p><a href="/privacy">Privacy</a> · © 2026 Tumblehill Holdings LLC</p>
            </div>
          )}
          {sheet === "you" && (
            <div className="xa-you-in">
              <div className="xa-you-score">
                <h3>Score your organisation</h3>
                <p>A US bank can enter its own figures and see its Organisational Health, worked out the same way as every bank here, and where it sits among them. Nothing you enter leaves your device or is saved.</p>
                <div className="xa-btns"><a className="xa-btn" href="/score">Score your organisation ›</a></div>
              </div>
              <p className="xa-free"><b>Explore is free, and stays free.</b> Public data from regulators, scored by fixed, published rules, open to everyone. Nothing here is for sale.</p>
              <h3>Want to see where your own organisation stands?</h3>
              <p className="xa-muted">Pulsus <span className="xa-red">Platform</span> reads your organisation from its own data, through the same engine, and places it among these institutions. That comparison, built on your data, is the paid service; the public data in Explore never is.</p>
              <div className="xa-btns"><a className="xa-btn" href={`${ABOUT}/demo/?from=explore`}>See the Platform</a><a className="xa-btn ghost" href={`${ABOUT}/walkthrough/`}>Talk to us</a></div>
              <p className="xa-note">See the Platform: a fictional organisation, no sign-up needed.</p>
              <h3>Subscribe for updates</h3>
              <Subscribe />
            </div>
          )}
        </aside>
      )}
    </div>
    <nav className="xa-tabs-bar" aria-label="Views">
      {([["overview", "Pulse", I_PULSE], ["directory", "Directory", I_LIST], ["map", "Map", I_MAP], ["calculators", "Calculators", I_CALC], ["settings", "Settings", I_GEAR]] as [View | "calculators", string, string][]).map(([k, w, d]) => k === "calculators"
        ? <a key={k} href="/calculators"><Ico d={d} size={22} /><span>{w}</span></a>
        : <button key={k} className={view === k ? "on" : ""} aria-current={view === k ? "page" : undefined} onClick={() => { setSheet(""); setView(k as View); }}><Ico d={d} size={22} /><span>{w}</span></button>
      )}
    </nav>
    </div>
    </SinceProvider>
  );
}

/** Subscribe for updates: just an email address, kept by Pulsus Platform. */
function Subscribe({ autoFocus = false, compact = false, onDone }: { autoFocus?: boolean; compact?: boolean; onDone?: () => void } = {}) {
  const started = useRef(Date.now());
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");   // never seen by people: bots fill it
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setState("sending"); setMsg("");
    try {
      const r = await fetch(`${PLATFORM}/api/leads`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "subscribe", email, consent: true, website, elapsedMs: Date.now() - started.current }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { setState("done"); try { localStorage.setItem(INVITE_KEY, "subscribed"); } catch { /* this visit only */ } onDone?.(); return; }
      setState("error"); setMsg(r.status === 429 ? "Too many tries just now. Please try again later." : "That email address doesn't look right.");
    } catch { setState("error"); setMsg("You seem to be offline. Try again when you have a connection."); }
  };
  if (state === "done") return <p className="xa-done" role="status">Thank you, you&apos;re subscribed.</p>;
  return (
    <form className={`xa-sub-form${compact ? " compact" : ""}`} onSubmit={submit}>
      <input required autoFocus={autoFocus} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} placeholder="Your email address" aria-label="Email" />
      <input className="xa-hp" aria-hidden="true" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      <button className="xa-btn" disabled={state === "sending"}>{state === "sending" ? "Subscribing" : "Subscribe"}</button>
      <p className="xa-muted small">{msg ? <span role="alert">{msg}</span> : <>New sectors and quarterly figures. No spam; unsubscribe any time. See <a href="/privacy">Privacy</a>.</>}</p>
    </form>
  );
}

/** "Get Pulsus Platform updates": a one-line invitation, as in GeoATM. It opens
 *  into an email field when tapped and goes away for good once dismissed or
 *  subscribed (remembered on this device only). */
const INVITE_KEY = "pulsus-explore.updates";
function Invite() {
  const [show, setShow] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => { try { setShow(!localStorage.getItem(INVITE_KEY)); } catch { setShow(true); } }, []);
  const remember = (v: "dismissed" | "subscribed") => { try { localStorage.setItem(INVITE_KEY, v); } catch { /* this visit only */ } };
  const dismiss = () => { remember("dismissed"); setShow(false); };
  if (!show) return null;
  const X = <button type="button" className="xa-inv-x" onClick={dismiss} aria-label="Dismiss"><Ico d="M6 6l12 12M18 6L6 18" size={16} /></button>;
  return (
    <div className="xa-invite" role="region" aria-label="Get Pulsus Platform updates">
      {!open ? (
        <div className="xa-inv-row">
          <span className="xa-inv-ic"><Ico d={I_MAIL} size={17} /></span>
          <span className="xa-inv-t">Get Pulsus <span className="xa-red">Platform</span> updates</span>
          <button type="button" className="xa-inv-go" onClick={() => setOpen(true)}>Subscribe</button>
          {X}
        </div>
      ) : (
        <div className="xa-inv-open">
          <div className="xa-inv-row"><span className="xa-inv-t">Get Pulsus <span className="xa-red">Platform</span> updates</span>{X}</div>
          <Subscribe autoFocus compact onDone={() => { remember("subscribed"); setTimeout(() => setShow(false), 2500); }} />
        </div>
      )}
    </div>
  );
}
