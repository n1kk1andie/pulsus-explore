"use client";

// Operational Health on Explore's cards: a named institution's score with each
// indicator, its source and period, and the publisher's own caveat; and a
// place's median, shown only with enough scored institutions. The method is
// lib/atlas/operational.ts; /methodology explains it in full.

import React from "react";
import { GROUP_WEIGHTS, INDICATORS, MIN_COMPLAINTS, MIN_OP_INDICATORS, OPS_MIN_GROUP, OPS_SOURCES, OP_INDICATORS, OP_SOURCE, SIZE_BANDS, opsGroup, scoreOf, type Basis, type IndicatorId, type OpIndicatorId, type OpsGroup, type OpsInstitution, type OpSignals, type SourceId, type UsBanksGroup, type UsBanksOps } from "../lib/atlas/operational";
import { BAND_LABEL, SHOW_MIN, bandOf, canRank, sampleText } from "../lib/atlas/bands";

export interface OpsData { institutions: OpsInstitution[]; built: string; usBanks?: UsBanksOps }

/** What the operating signals are, in plain words: shown wherever they are. */
export const OP_PLAIN = "Operating signals show how a bank is run (its staffing, its offices and whether its customers' deposits are staying), not the quality of its service.";
/** An operating indicator's value, as shown: a signed change, or assets per employee against the size band. */
export const fmtOp = (id: OpIndicatorId, v: number, astempm?: number) =>
  id === "ape" ? `${v.toFixed(2)}× its size band's median${astempm !== undefined ? ` ($${astempm.toFixed(2)}m per employee)` : ""}` : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`;
const BASIS_TEXT: Record<Basis, string> = {
  both: `From published complaints data (${GROUP_WEIGHTS.complaints}%) and operating signals from regulatory filings (${GROUP_WEIGHTS.operating}%).`,
  complaints: "From published complaints data: how many are received relative to size, and how quickly they are handled.",
  operating: `From operating signals in regulatory filings alone: there are too few complaints for the complaints group. ${OP_PLAIN}`,
};

/** The same continuous scale as Organisational Health: red at 0, amber at 50, green at 100. */
export const shade = (v: number) => {
  const x = Math.max(0, Math.min(100, v));
  return x <= 50 ? `color-mix(in oklab, var(--watch) ${x * 2}%, var(--bad))` : `color-mix(in oklab, var(--good) ${(x - 50) * 2}%, var(--watch))`;
};
/** The same colour for a score written as text: darker by day, so it reads at 4.5:1 (--good-t and friends, app/map.css). */
export const shadeText = (v: number) => {
  const x = Math.max(0, Math.min(100, v));
  return x <= 50 ? `color-mix(in oklab, var(--watch-t,var(--watch)) ${x * 2}%, var(--bad-t,var(--bad)))` : `color-mix(in oklab, var(--good-t,var(--good)) ${(x - 50) * 2}%, var(--watch-t,var(--watch)))`;
};
export const COUNTRY: Record<string, string> = { "840": "United States", "826": "United Kingdom" };
const ONE: Record<string, string> = { banks: "bank", "credit-unions": "credit union", insurance: "insurer" };
const MANY: Record<string, string> = { banks: "banks", "credit-unions": "credit unions", insurance: "insurers", all: "institutions" };
export const groupWord = (country: string, sector: string | null) => `${country === "840" ? "US" : "UK"} ${MANY[sector || "all"]}`;
export const srcOf = (id: SourceId) => OPS_SOURCES.find((s) => s.id === id)!;
/** Shown wherever a score is: US and UK scores are never ranked or compared with each other. */
export const SAME_COUNTRY = "Scores compare institutions within the same country only.";
/** The label for a group's median, with its real count. */
export const medianLabel = (n: number) => `median of the ${n.toLocaleString("en-US")} ${n === 1 ? "institution" : "institutions"} with a score`;
const UPHELD_LABEL = "Complaints upheld by the firm";
const UPHELD_NOTE = "Shown for information, not scored: a firm that rejects more complaints would otherwise score higher.";

/** An indicator's name for each source: the measures differ a little between publishers. */
export function indLabel(id: IndicatorId, src: SourceId): string {
  if (id === "rate") return src === "cfpb" ? "Complaints received per $1bn of total assets, a year" : "Complaints opened per 1,000 accounts or policies, half-year";
  if (id === "timely") return src === "cfpb" ? "Complaints with a timely company response" : "Complaints closed within 8 weeks";
  return "Scam losses reimbursed";
}
export const fmtInd = (id: IndicatorId, v: number) => (id === "rate" ? (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) : `${v.toFixed(1)}%`);

function Caveat({ src }: { src: SourceId }) {
  const s = srcOf(src);
  return (
    <div className="xa-ops-cav">
      <p className="xa-label">The publisher&apos;s caveat</p>
      <blockquote>{s.caveat}</blockquote>
      <p className="xa-src-line">{s.attribution} <a href={s.licenceUrl}>{s.licence}</a> · <a href={s.url}>{s.dataset}</a></p>
    </div>
  );
}

/** The score, large, or a dash with its reason; the upheld rate beside it, not scored. */
function Score({ v, reason, upheld, upheldWord, basis }: { v: number | null; reason?: string; upheld?: number; upheldWord?: string; basis?: Basis | null }) {
  return (
    <div className="xa-ops-score">
      <dt>Operational Health</dt>
      <dd>{v === null ? <b className="xa-dash">—</b> : <><b style={{ color: shadeText(v) }}>{v}</b><span>/100</span></>}</dd>
      <p>{v === null ? reason : BASIS_TEXT[basis || "complaints"]} {SAME_COUNTRY}</p>
      {upheld !== undefined && <p className="xa-ops-upheld"><b>{UPHELD_LABEL}{upheldWord ? ` (${upheldWord})` : ""}: {upheld.toFixed(1)}%</b> · {UPHELD_NOTE}</p>}
    </div>
  );
}

export function InstitutionCard({ i, all, onClose, onPlace }: { i: OpsInstitution; all: OpsInstitution[]; onClose: () => void; onPlace: () => void }) {
  const s = scoreOf(i);
  const g = opsGroup(all, i.country, i.sector);
  const src = srcOf(i.source);
  return (
    <div className="xa-card-in">
      <div className="xa-card-h"><h2>{i.name}</h2><button className="xa-x" onClick={onClose} aria-label="Close">×</button></div>
      <p className="xa-sub">{COUNTRY[i.country]} · {ONE[i.sector]}{i.id ? ` · ${i.idKind} ${i.id}` : ""}{i.group && i.group.toLowerCase() !== i.name.toLowerCase() ? ` · group: ${i.group}` : ""}</p>
      <dl className="xa-measures">
        <Score v={s.score} reason={s.reason} upheld={i.upheld} basis={s.basis} />
        <div><dt>Organisational Health</dt><dd><b className="xa-dash">—</b></dd><p>Financial condition is shown for places, not for single institutions, in Explore. The two measures are kept apart.</p></div>
      </dl>
      <div className="xa-ind">
        <p className="xa-label">Complaints{s.basis === "both" ? ` · ${GROUP_WEIGHTS.complaints}% of the score` : ""} · {i.period}</p>
        {s.basis === "operating" && <p className="xa-muted small">{s.complaints.reason} Not part of this score.</p>}
        <table className="xa-ops-t">
          <thead><tr><th>Indicator</th><th>Value</th><th>Reads as</th><th>Weight</th></tr></thead>
          <tbody>
            {s.parts.map((p) => <tr key={p.id}><td>{indLabel(p.id, i.source)}</td><td>{fmtInd(p.id, p.value)}</td><td>{Math.round(p.sub)}</td><td>{Math.round(p.weight)}%</td></tr>)}
            {INDICATORS.filter((d) => !s.parts.some((p) => p.id === d.id)).map((d) => <tr key={d.id} className="is-none"><td>{indLabel(d.id, i.source)}</td><td colSpan={3}>{d.id === "scam" ? "No free per-firm source" : "Not published for this firm"}</td></tr>)}
          </tbody>
        </table>
        {i.op && <OpTable op={i.op} weight={s.basis === "both" ? GROUP_WEIGHTS.operating : s.basis === "operating" ? 100 : null} />}
        {i.size && <p className="xa-src-line">Size measure for complaints: {i.size.label}, {i.size.unit === "USD millions" ? `$${(i.size.value / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })}bn` : i.size.value.toLocaleString("en-US")} ({i.size.source}).</p>}
        {i.context && i.context.length > 0 && (
          <>
            <p className="xa-label xa-ctx-h">Shown for context, not part of the score</p>
            <dl>{i.context.map((c) => <div key={c.label}><dt>{c.label}</dt><dd>{c.value}</dd></div>)}</dl>
          </>
        )}
        <p className="xa-src-line">Source: {src.publisher}, {src.dataset} · {i.period}. Published as {i.listedAs.map((n) => `“${n}”`).join(" and ")}. {i.match}.</p>
        {/* How it compares: only with OPS_MIN_GROUP (20) or more scored peers. A limited sample (10–19) is not compared with. */}
        <p className="xa-ops-peer">{g.hidden
          ? <>{sampleText(g.n, `scored ${groupWord(i.country, i.sector)}`)}, so no group median or comparison is shown.</>
          : !canRank(g.n)
            ? <>{sampleText(g.n, `scored ${groupWord(i.country, i.sector)}`)}: not compared with this firm (comparisons need at least {OPS_MIN_GROUP}). <button className="xa-linkbtn" onClick={onPlace}>See them all</button></>
            : <>{groupWord(i.country, i.sector)}, {medianLabel(g.n)}: <b style={{ color: shadeText(g.median!) }}>{g.median}</b> · {BAND_LABEL[bandOf(g.n)]}. {SAME_COUNTRY} <button className="xa-linkbtn" onClick={onPlace}>See them all</button></>}</p>
        <HowOps />
      </div>
      <Caveat src={i.source} />
      <p className="xa-note">Complaints received are not findings of wrongdoing. Scores are calculated by Pulsus from published complaints data and, for US banks, FDIC call report data. They are not official regulatory ratings. No regulator endorses them.</p>
    </div>
  );
}

/** The operating signals of one bank: each indicator, its reading and weight, and the FDIC's dated branch moves (context only). */
function OpTable({ op, weight }: { op: OpSignals; weight: number | null }) {
  const s = scoreOf({ source: "cfpb", complaints: 0, ind: {}, op }).operating;
  const band = SIZE_BANDS.find((b) => b.id === op.band)?.label;
  return (
    <div className="xa-ops-op">
      <p className="xa-label">Operating signals, from regulatory filings{weight === null ? " · not scored" : weight < 100 ? ` · ${weight}% of the score` : ""} · {op.period}</p>
      <p className="xa-muted small">{OP_PLAIN}</p>
      <table className="xa-ops-t">
        <thead><tr><th>Signal</th><th>Value</th><th>Reads as</th><th>Weight</th></tr></thead>
        <tbody>
          {s.parts.map((p) => <tr key={p.id}><td>{OP_INDICATORS.find((d) => d.id === p.id)!.short}</td><td>{fmtOp(p.id, p.value, p.id === "ape" ? op.astempm : undefined)}</td><td>{Math.round(p.sub)}</td><td>{Math.round(p.weight)}%</td></tr>)}
          {OP_INDICATORS.filter((d) => !s.parts.some((p) => p.id === d.id)).map((d) => <tr key={d.id} className="is-none"><td>{d.short}</td><td colSpan={3}>Not in its filings for both years</td></tr>)}
        </tbody>
      </table>
      {s.score === null && <p className="xa-muted small">{s.reason}</p>}
      <p className="xa-src-line">Size band: {band}. Branch openings and closings the FDIC recorded in the same year, for context only (not scored): {op.opened ?? 0} opened, {op.closed ?? 0} closed.</p>
      <p className="xa-src-line">{OP_SOURCE.attribution} <a href={OP_SOURCE.licenceUrl}>{OP_SOURCE.licence}</a></p>
    </div>
  );
}

/** A place's operating signals for US banks: each indicator's median, with the count, and the FDIC's dated branch moves. No bank is named. */
export function UsBanksSignals({ g, period }: { g: UsBanksGroup; period: string }) {
  if (g.hidden || !g.ind) return null;
  return (
    <div className="xa-ind">
      <p className="xa-label">Operating signals · {medianLabel(g.n)} · {BAND_LABEL[bandOf(g.n)]}</p>
      <dl>{OP_INDICATORS.filter((d) => g.ind![d.id] !== undefined).map((d) => <div key={d.id}><dt>{d.short}</dt><dd>{fmtOp(d.id, g.ind![d.id]!, d.id === "ape" ? g.astempm : undefined)}</dd></div>)}</dl>
      {g.opened !== undefined && <p className="xa-src-line">Branch openings and closings the FDIC recorded for these banks in the year, for context only: {g.opened.toLocaleString("en-US")} opened, {(g.closed ?? 0).toLocaleString("en-US")} closed.</p>}
      <p className="xa-src-line">{period}. {OP_SOURCE.attribution}</p>
    </div>
  );
}

/** The method in brief, in the cards' "How this score was calculated" style. */
export function HowOps() {
  return (
    <details className="xa-how">
      <summary>How this score was calculated</summary>
      <p>The Pulsus Operational Health Score, out of 100, is calculated by Pulsus from two groups of published figures. Each indicator is read against fixed levels, the same for every institution.</p>
      <p><b>Complaints</b>, from complaints data that regulators publish by firm, weighted {INDICATORS.map((d) => `${d.label.toLowerCase()} ${d.weight}`).join(", ")}. When an indicator is not published for an institution, its weight is shared among the others (scam reimbursement has no free per-firm source yet, so every complaints reading today is {Math.round(INDICATORS[0].weight / (INDICATORS[0].weight + INDICATORS[1].weight) * 100)}% complaint rate and {Math.round(INDICATORS[1].weight / (INDICATORS[0].weight + INDICATORS[1].weight) * 100)}% timeliness). It needs at least {MIN_COMPLAINTS} complaints in the period. {UPHELD_LABEL} is shown beside UK scores but is not part of them: a firm that rejects more complaints would otherwise score higher.</p>
      <p><b>Operating signals, from regulatory filings</b> (US banks only, from FDIC call reports): {OP_INDICATORS.map((d) => d.label.toLowerCase()).join("; ")}, equal weights, at least {MIN_OP_INDICATORS} of the {OP_INDICATORS.length}. {OP_PLAIN}</p>
      <p>A bank with both is read {GROUP_WEIGHTS.complaints}% on complaints and {GROUP_WEIGHTS.operating}% on operating signals; a bank with only one group is read on that group alone, and says so. {SAME_COUNTRY}</p>
      <p>A group median needs at least {SHOW_MIN} scored institutions, and is labelled with how many it describes ({SHOW_MIN} to {OPS_MIN_GROUP - 1}: a limited sample); any comparison with peers needs at least {OPS_MIN_GROUP}. The score itself is not placed into bands or categories, and it is kept separate from Organisational Health.</p>
      <p><a href="/methodology">The full method, its levels and its sources →</a></p>
    </details>
  );
}

/** A place in the Operational Health view: its median (with enough institutions), its indicators' medians, and every named institution, A to Z. */
export function PlaceOpsCard({ country, sector, all, sectorLabel, onClose, onInst }: { country: string; sector: string | null; all: OpsInstitution[]; sectorLabel: string; onClose: () => void; onInst: (key: string) => void }) {
  const rows = all.filter((i) => i.country === country && (!sector || i.sector === sector)).sort((a, b) => a.name.localeCompare(b.name));
  const g: OpsGroup = opsGroup(all, country, sector);
  const src = rows[0]?.source;
  return (
    <div className="xa-card-in">
      <div className="xa-card-h"><h2>{COUNTRY[country] || ""}: {sectorLabel}</h2><button className="xa-x" onClick={onClose} aria-label="Close">×</button></div>
      {!rows.length ? <p className="xa-muted">No complaints data from a free, openly licensed source covers these institutions here yet.</p> : (
        <>
          <p className="xa-sub">Operational Health · {srcOf(src!).publisher}</p>
          <dl className="xa-measures">
            <Score v={g.hidden ? null : g.median!} reason="No median: too few institutions here have a score. Each institution's own score is below." upheld={g.hidden ? undefined : g.upheld} upheldWord={g.hidden ? undefined : "median"} />
          </dl>
          <p className={`xa-sample is-${bandOf(g.n)}`}>{g.hidden && <b>{BAND_LABEL.insufficient} · </b>}{sampleText(g.n, "scored institutions", "scored institution")}</p>
          <p className="xa-muted small">{g.n} of {rows.length} named institutions have enough operational data for a score.{!g.hidden && ` The score shown is the ${medianLabel(g.n)}.`}{!g.hidden && !canRank(g.n) && " A limited sample: not ranked or compared."}</p>
          {!g.hidden && g.ind && Object.keys(g.ind).length > 0 && (
            <div className="xa-ind"><p className="xa-label">Indicators · {medianLabel(g.n)} · {BAND_LABEL[bandOf(g.n)]}</p>
              <dl>{INDICATORS.filter((d) => g.ind![d.id] !== undefined).map((d) => <div key={d.id}><dt>{indLabel(d.id, src!)}</dt><dd>{fmtInd(d.id, g.ind![d.id]!)}</dd></div>)}</dl>
            </div>
          )}
          <p className="xa-label">Named institutions · A to Z · tap for detail</p>
          <div className="xa-by xa-ops-list">
            {rows.map((i) => { const s = scoreOf(i).score; return (
              <button key={i.key} onClick={() => onInst(i.key)}>
                <span><b>{i.name}</b><small>{ONE[i.sector]} · {i.complaints.toLocaleString("en-US")} complaints received{scoreOf(i).basis === "operating" ? " · scored on operating signals alone" : ""}</small></span>
                <em style={s !== null ? { color: shadeText(s) } : undefined} className={s === null ? "xa-dash" : undefined}>{s ?? "—"}</em>
              </button>
            ); })}
          </div>
          <HowOps />
          <Caveat src={src!} />
        </>
      )}
    </div>
  );
}
