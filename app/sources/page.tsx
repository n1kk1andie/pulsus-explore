import type { Metadata } from "next";
import operational from "../../lib/atlas/data/operational.json";
import PageLd from "../../components/PageLd";
import AboutNav from "../../components/AboutNav";
import { ALL_LAYERS } from "../../lib/atlas/serve";
import { LAYERS } from "../../lib/atlas/catalog";
import { isOdbl, licenceTitle } from "../../lib/atlas/layers";
import { OPS_SOURCES, OP_SOURCE, type OpsPublic } from "../../lib/atlas/operational";

const TITLE = "Data sources and licences · Pulsus Explore";
const DESCRIPTION = "Where every figure in Pulsus Explore comes from: the regulators and governments that publish it, the periods it covers, and each source's licence, attribution and caveats.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/sources" },
  openGraph: { type: "article", url: "/sources", siteName: "Pulsus Explore", title: TITLE, description: DESCRIPTION, locale: "en_GB", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image"] },
};
export const dynamic = "force-static";

const pub = operational as unknown as OpsPublic;
const h2 = { marginTop: 28 };
const item = { margin: "10px 0 14px" };
const line = { margin: "2px 0" };
const quarter = (p: string, cadence?: string) => (cadence === "yearly" ? `FY${p.slice(0, 4)}` : `Q${Math.ceil(Number(p.slice(5, 7)) / 3)} ${p.slice(0, 4)}`);

// Data sources and licences: each publisher, the period its figures cover, its licence, the attribution it asks for and its
// own caveats. Moved here from the app's About view and the methodology page, so each says it once.
export default function Sources() {
  const layers = LAYERS.map((d) => ({ d, l: ALL_LAYERS.find((x) => x.layer === d.id) })).filter((x) => x.l);
  return (
    <main className="pz pz-xp-page"><PageLd path="/sources" name={TITLE} description={DESCRIPTION} /><div className="pz-main pz-xp-main" style={{ maxWidth: 820 }}>
      <p className="pz-eyebrow"><a className="pz-link-btn" href="/">← Explore</a></p>
      <h1>Data sources and licences</h1>
      <AboutNav here="/sources" />
      <p>Explore uses only data its publisher allows to be reused. Each source is listed with the period its figures cover, its licence and the attribution it asks for. Scores are calculated by Pulsus; no publisher endorses them, and they are not official regulatory ratings.</p>

      <h2 className="pz-h3" style={h2} id="financial">Financial Health, and government agencies&apos; operational measures</h2>
      {layers.map(({ d, l }) => { const lc = l!.licence, tm = l!.terms; return (
        <div key={d.id} style={item}>
          <p style={{ margin: 0 }}><b>{d.title}</b> · {d.publisher} · latest {quarter(l!.asOf, l!.cadence)}</p>
          {lc && isOdbl(lc) && <><p style={line}>Licence: <a className="pz-link-btn" href={lc.url}>Open Database License (ODbL) 1.0</a> · <a className="pz-link-btn" href="/data/brazil">the data, to download</a></p><p style={line}>{lc.attribution} The figures Explore publishes from it are made available under the ODbL.</p></>}
          {lc && !isOdbl(lc) && <><p style={line}>Licence: <a className="pz-link-btn" href={lc.url}>{licenceTitle(lc)}</a>{lc.checked ? ` (terms read ${lc.checked})` : ""}</p><p style={line}>{lc.attribution}</p></>}
          {tm && <><p style={line}>Country-level reading: each country read from EIOPA&apos;s published totals, not a median of insurers; never ranked, compared or counted in a median. <a className="pz-link-btn" href="/technology#totals">Its limits →</a></p><p style={line}>{tm.acknowledgement}</p><p style={line}>{tm.disclaimer}</p><p style={line}>{tm.free} <a className="pz-link-btn" href={tm.data}>EIOPA insurance statistics</a> · <a className="pz-link-btn" href={tm.url}>EIOPA legal notice</a></p></>}
          {!tm && l!.note && <p style={line}>{l!.note}</p>}
        </div>
      ); })}
      <p>The size measures for US institutions come from the FDIC (BankFind Suite) and the NCUA (call reports), public US government data.</p>

      <h2 className="pz-h3" style={h2} id="operational">Operational Health, and the disorder side of Organisational Health</h2>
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

      <h2 className="pz-h3" style={h2} id="caveats">The publishers&apos; caveats</h2>
      {OPS_SOURCES.filter((s) => s.used).map((s) => <blockquote key={s.id} style={{ margin: "8px 0", paddingLeft: 12, borderLeft: "3px solid #d99a12" }}>{s.caveat}</blockquote>)}

      <p className="pz-muted" style={{ marginTop: 24 }}>Pulsus <span style={{ color: "var(--pz-brand-ink, #d0284a)" }}>Platform</span> · Explore · © 2026 Tumblehill Holdings LLC. Not affiliated with or endorsed by any regulator named here. They are not official regulatory ratings.</p>
    </div></main>
  );
}
