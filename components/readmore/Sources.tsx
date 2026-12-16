// The content of Data sources and licences, shared by the /sources page and the app's Settings view (components/ReadMore.tsx), so the two
// can't drift apart: an opening, then each section under its heading, then a closing line.
import operational from "../../lib/atlas/data/operational.json";
import { ALL_LAYERS } from "../../lib/atlas/serve";
import { LAYERS } from "../../lib/atlas/catalog";
import { isOdbl, licenceTitle } from "../../lib/atlas/layers";
import { OPS_SOURCES, OP_SOURCE, type OpsPublic } from "../../lib/atlas/operational";
import type { ReadContent } from "./types";

const pub = operational as unknown as OpsPublic;
const item = { margin: "10px 0 14px" };
const line = { margin: "2px 0" };
const quarter = (p: string, cadence?: string) => (cadence === "yearly" ? `FY${p.slice(0, 4)}` : `Q${Math.ceil(Number(p.slice(5, 7)) / 3)} ${p.slice(0, 4)}`);

// Data sources and licences: each publisher, the period its figures cover, its licence, the attribution it asks for and its
// own caveats. Moved here from the app's About view and the methodology page, so each says it once.
export function sourcesContent(): ReadContent {
  const layers = LAYERS.map((d) => ({ d, l: ALL_LAYERS.find((x) => x.layer === d.id) })).filter((x) => x.l);
  return {
    intro: (
      <>
      <p>Explore uses only data its publisher allows to be reused. Each source is listed with the period its figures cover, its licence and the attribution it asks for. Scores are calculated by Pulsus; no publisher endorses them, and they are not official regulatory ratings.</p>
      </>
    ),
    sections: [
      { id: "financial", title: <>Financial Health, and government agencies&apos; operational measures</>, body: (
        <>
      {layers.map(({ d, l }) => { const lc = l!.licence, tm = l!.terms; return (
        <div key={d.id} id={d.id} style={item}>
          <p style={{ margin: 0 }}><b>{d.title}</b> · {d.publisher} · latest {quarter(l!.asOf, l!.cadence)}</p>
          {lc && isOdbl(lc) && <><p style={line}>Licence: <a className="pz-link-btn" href={lc.url}>Open Database License (ODbL) 1.0</a> · <a className="pz-link-btn" href="/data/brazil">the data, to download</a></p><p style={line}>{lc.attribution} The figures Explore publishes from it are made available under the ODbL.</p></>}
          {lc && !isOdbl(lc) && <><p style={line}>Licence: <a className="pz-link-btn" href={lc.url}>{licenceTitle(lc)}</a>{lc.checked ? ` (terms read ${lc.checked})` : ""}</p><p style={line}>{lc.attribution}</p></>}
          {tm && <><p style={line}>Country-level reading: each country read from EIOPA&apos;s published totals, not a median of insurers; never ranked, compared or counted in a median. <a className="pz-link-btn" href="/technology#totals">Its limits →</a></p><p style={line}>{tm.acknowledgement}</p><p style={line}>{tm.disclaimer}</p><p style={line}>{tm.free} <a className="pz-link-btn" href={tm.data}>EIOPA insurance statistics</a> · <a className="pz-link-btn" href={tm.url}>EIOPA legal notice</a></p></>}
          {!tm && l!.note && <p style={line}>{l!.note}</p>}
        </div>
      ); })}
      <p>The size measures for US institutions come from the FDIC (BankFind Suite) and the NCUA (call reports), public US government data.</p>
        </>
      ) },
      { id: "operational", title: <>Operational Health, and the disorder side of Organisational Health</>, body: (
        <>
      {OPS_SOURCES.map((s) => (
        <div key={s.id} style={item}>
          <p style={{ margin: 0 }}><b>{s.publisher}: {s.dataset}</b> · {s.used ? "used" : "not used"}</p>
          <p style={line}>Licence: <a className="pz-link-btn" href={s.licenceUrl}>{s.licence}</a> (checked on the publisher&apos;s own pages, {s.checked}). <a className="pz-link-btn" href={s.url}>Source</a></p>
          {s.used ? <p style={line}>Attribution: {s.attribution}{s.period ? ` Period: ${s.period}.` : ""}</p> : <p style={line}>{s.why}</p>}
        </div>
      ))}
      <div style={item}>
        <p style={{ margin: 0 }}><b>{OP_SOURCE.publisher}: {OP_SOURCE.dataset}</b> · used, for the operating signals and for momentum</p>
        <p style={line}>Licence: <a className="pz-link-btn" href={OP_SOURCE.licenceUrl}>{OP_SOURCE.licence}</a> (checked {OP_SOURCE.checked}). <a className="pz-link-btn" href={OP_SOURCE.url}>Source</a></p>
        <p style={line}>{OP_SOURCE.attribution} No FDIC logo or branding is used. Period: {pub.usBanks.period}.</p>
      </div>
        </>
      ) },
      { id: "caveats", title: <>The publishers&apos; caveats</>, body: (
        <>
      {OPS_SOURCES.filter((s) => s.used).map((s) => <blockquote key={s.id} style={{ margin: "8px 0", paddingLeft: 12, borderLeft: "3px solid #d99a12" }}>{s.caveat}</blockquote>)}
        </>
      ) },
    ],
    foot: (
      <p className="pz-muted" style={{ marginTop: 24 }}>Pulsus <span style={{ color: "var(--pz-brand-ink, #d0284a)" }}>Platform</span> · Explore · © 2026 Tumblehill Holdings LLC. Not affiliated with or endorsed by any regulator named here. They are not official regulatory ratings.</p>
    ),
  };
}
