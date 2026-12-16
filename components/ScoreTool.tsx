"use client";

// Score your own organisation (/score): a US bank's own figures, read in this browser by the same functions as every US
// bank on Explore (lib/atlas/ownScore.ts → lib/atlas/orgHealth.ts), and placed among US banks from published percentile
// points only. NOTHING TYPED HERE LEAVES THE PAGE: no fetch, no beacon, no storage, no counter event (tests/score.test.mjs
// checks the source and, in a browser, that no request is made while figures are typed). The one count it makes,
// "scoreToolUsed" (lib/track.ts: once a day, the live site only), carries the event's name and nothing else.
import { useEffect, useMemo, useRef, useState } from "react";
import { trackOnce } from "../lib/track";
import { ExampleNote, Live, NumField, useFields, type FieldDef } from "./calculators/CalcParts";
import { ORG_CUTS, ORG_INPUTS, ORG_REF, type OrgInputId } from "../lib/atlas/orgHealth";
import { bandLabel, bandOfMillions, fourQuarter, ownReading, placeIn, placedWords, readQuarter, type Dist, type QuarterField } from "../lib/atlas/ownScore";
import { STATE_NAME } from "../lib/atlas/place-names";
import { HEALTH_BAND, STAGE_CYCLE } from "../lib/atlas/stages";
import extras from "../lib/atlas/data/org-extras.json";

const X = extras as unknown as { asOf: string; points: number[]; dist: { national: Dist | null; states: Record<string, Dist>; sizes: Record<string, Dist> } };
const quarter = (p: string) => `Q${Math.ceil(Number(p.slice(5, 7)) / 3)} ${p.slice(0, 4)}`;
const n0 = (x: number) => x.toLocaleString("en-US");
const f1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 });
const f2 = (x: number) => (Math.round(x * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
export const PLATFORM_SIGNUP = "https://executive.pulsus.tech/signup?product=platform";
export const PRIVATE_LINE = "Nothing you enter leaves your device or is saved.";

type Q = Exclude<QuarterField, "ncl" | "loans" | "nclPct"> | "ncl" | "loans" | "nclPct";
const LATEST: FieldDef<Q>[] = [
  { key: "assets", label: "Total assets, latest quarter (US$ millions)", example: "1,250", hint: "As in your call report (RC, total assets), in millions of dollars." },
  { key: "assetsYearAgo", label: "Total assets, same quarter a year earlier (US$ millions)", example: "1,180", hint: "So growth over the year can be worked out." },
  { key: "efficiency", label: "Efficiency ratio", example: "62", unit: "pct", hint: "Non-interest expense divided by revenue." },
  { key: "nclPct", label: "Noncurrent loans to total loans", example: "0.5", unit: "pct", hint: "Or leave this blank and give the two amounts below." },
  { key: "ncl", label: "Noncurrent loans (US$ millions)", example: "", optional: true },
  { key: "loans", label: "Total loans (US$ millions)", example: "", optional: true },
  { key: "tier1", label: "Tier 1 leverage ratio", example: "10.5", unit: "pct" },
  { key: "complaints", label: "Complaints received in the last 12 months", example: "", optional: true, unit: "count", hint: "Counted as the CFPB counts them. Under 50, the reading uses momentum alone, as for every bank Explore reads." },
];
const EARLIER: FieldDef<Q>[] = LATEST.map((d) => ({ ...d, example: "", hint: undefined, label: d.label.replace("latest quarter", "that quarter").replace("same quarter a year earlier", "a year before that quarter").replace("in the last 12 months", "in the 12 months to that quarter") }));
const INPUT_WORD: Record<OrgInputId, { name: string; unit: (v: number) => string }> = {
  liquidity: { name: "Liquidity (days cash on hand; hospitals only, not a bank input)", unit: (v) => `${Math.round(v)} days` },
  growth: { name: "Growth (total assets over the year)", unit: (v) => `${f1(v)}%` },
  efficiency: { name: "Efficiency ratio", unit: (v) => `${f1(v)}%` },
  roa: { name: "Return on assets (credit unions only, not a bank input)", unit: (v) => `${f2(v)}%` },
  loanQuality: { name: "Noncurrent loans to loans", unit: (v) => `${f2(v)}%` },
  capital: { name: "Tier 1 leverage ratio", unit: (v) => `${f1(v)}%` },
  complaints: { name: "Complaints per $1bn of total assets", unit: (v) => f1(v) },
};
const values = (f: { values: Record<Q, string> }) => f.values;

function QuarterFields({ prefix, defs, f, errors }: { prefix: string; defs: FieldDef<Q>[]; f: ReturnType<typeof useFields<Q>>; errors: Partial<Record<Q, string>> }) {
  return (
    <div className="pzc-fields">
      {defs.map((d) => (
        <NumField key={d.key} id={`${prefix}-${d.key}`} label={d.label} hint={d.hint} unit={d.unit} optional={d.optional}
          value={f.values[d.key]} onChange={(v) => f.set(d.key, v)} onBlur={() => f.visit(d.key)}
          error={f.showError(d.key) ? errors[d.key] : undefined} example={f.isExample(d.key)} />
      ))}
    </div>
  );
}

export default function ScoreTool() {
  const f = useFields(LATEST);
  const e1 = useFields(EARLIER), e2 = useFields(EARLIER), e3 = useFields(EARLIER);
  const [state, setState] = useState("");
  const r = readQuarter(values(f));
  const own = r.ok ? ownReading(r.raw) : null;
  const earlier = [e1, e2, e3].map((x) => { const touched = Object.values(x.values).some((v) => String(v).trim() !== ""); const q = readQuarter(values(x)); return { touched, q, reading: q.ok ? ownReading(q.raw) : null }; });
  const four = own && earlier.every((x) => x.reading) ? fourQuarter([earlier[2].reading!.score, earlier[1].reading!.score, earlier[0].reading!.score, own.score]) : null;
  // Counted once a day, on the first reading worked out: the event's name only, never a figure (lib/track.ts).
  const counted = useRef(false);
  useEffect(() => { if (own && !counted.current) { counted.current = true; trackOnce("scoreToolUsed"); } }, [own]);
  const band = r.assets !== null && r.assets > 0 ? bandOfMillions(r.assets) : null;
  const places = useMemo(() => {
    if (!own) return [];
    const out: { label: string; d: Dist | null; why?: string }[] = [{ label: "All US banks", d: X.dist.national }];
    if (state) out.push({ label: `Banks in ${STATE_NAME[state]}`, d: X.dist.states[state] ?? null, why: `Too few banks with a reading in ${STATE_NAME[state]} to compare with (Explore compares groups of 20 or more).` });
    if (band) out.push({ label: `Banks of ${bandLabel(band)} in total assets`, d: X.dist.sizes[band] ?? null, why: "Too few banks of this size to compare with (Explore compares groups of 20 or more)." });
    return out;
  }, [own, state, band]);
  const errs = r.errors as Partial<Record<Q, string>>;
  return (
    <>
      <p className="pzc-private" role="note"><b>{PRIVATE_LINE}</b> The score is worked out on this page, in your browser, by the same published method Explore uses for every US bank. Close the page and the figures are gone.</p>
      <ExampleNote any={f.anyExample} onClear={f.clear} onReset={f.reset} />
      <section className="pz-card pzc-card" aria-labelledby="sc-in-h">
        <h2 id="sc-in-h" className="pz-h3">Your bank, latest quarter</h2>
        <p className="pz-muted">For a US bank: the figures from its call report for the latest quarter, and its total assets a year earlier.</p>
        <QuarterFields prefix="sc0" defs={LATEST} f={f} errors={errs} />
        <div className="pzc-field pzc-state">
          <label htmlFor="sc-state">State of head office <span className="pzc-opt"> · optional</span></label>
          <div className="pzc-input"><select id="sc-state" value={state} onChange={(e) => setState(e.target.value)}>
            <option value="">Not chosen</option>
            {Object.entries(STATE_NAME).sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
          <p className="pzc-hint">To place the reading among banks in the same state.</p>
        </div>
      </section>

      <section className="pz-card pzc-card pzc-result" aria-labelledby="sc-out-h">
        <h2 id="sc-out-h" className="pz-h3">Organisational Health</h2>
        <Live text={own ? `Organisational Health ${own.score} out of 100` : "No reading yet: some figures are missing or not valid."} />
        {own ? (
          <>
            <p className="pzc-big"><span>Your reading, out of 100</span><b>{own.score}</b><small>Read against the same fixed reference as every US bank on Explore, not against this quarter&apos;s peers.</small></p>
            <dl className="pzc-dl">
              <div><dt>Momentum (financial side)</dt><dd>{Math.round(100 * own.momentum)} / 100</dd></div>
              <div><dt>Disorder (complaints)</dt><dd>{own.disorder === undefined ? "Not used" : `${Math.round(100 * own.disorder)} / 100`}</dd></div>
            </dl>
            <p className="pz-muted">{own.disorder === undefined
              ? <>With no complaints figure{r.complaintsNote ? " of 50 or more" : ""}, the reading is momentum alone: the average of the four financial inputs, each read against its fixed reference.</>
              : <>Momentum and disorder carry equal weight: half of the reading is momentum, half is one minus disorder.</>}</p>
            {r.complaintsNote && <p className="pz-muted">{r.complaintsNote}</p>}
            <div className="pzc-scroll"><table className="pzc-table">
              <caption className="pz-sr">What each input adds to the reading</caption>
              <thead><tr><th scope="col">Input</th><th scope="col">Yours</th><th scope="col">Reference median</th><th scope="col">Adds</th></tr></thead>
              <tbody>{own.reads.map((x) => (
                <tr key={x.id}><th scope="row">{INPUT_WORD[x.id].name}</th><td>{INPUT_WORD[x.id].unit(x.value)}</td>
                  <td>{x.id === "complaints" ? f1(10 ** ORG_REF.complaints!.median) : INPUT_WORD[x.id].unit(ORG_REF[x.id]!.median)}</td>
                  <td>{f1(own.parts[x.id] ?? 0)} pts</td></tr>
              ))}</tbody>
            </table></div>
            <p className="pz-muted small">&ldquo;Adds&rdquo; is each input&apos;s share of the reading in points; together they make the score before rounding. The reference medians are those of every US bank-quarter from 2006 to 2014 (complaints: 2012 to 2014).</p>
          </>
        ) : <p className="pz-muted">Enter the figures above to see the reading.</p>}
      </section>

      {own && (
        <section className="pz-card pzc-card" aria-labelledby="sc-where-h">
          <h2 id="sc-where-h" className="pz-h3">Where it sits among US banks</h2>
          <p className="pz-muted">From the spread of US banks&apos; readings in {quarter(X.asOf)}, published as percentile points only: no bank&apos;s own figures are in this page.</p>
          <ul className="pzc-places">
            {places.map((p) => (
              <li key={p.label}><b>{p.label}</b>{p.d ? <span>Your reading is {placedWords(placeIn(own.score, p.d, X.points))} ({n0(p.d.n)} banks; their median {f1(p.d.q[X.points.indexOf(50)])}).</span> : <span className="pz-muted">{p.why}</span>}</li>
            ))}
          </ul>
          {!state && <p className="pz-muted small">Choose a state above to compare with banks there too.</p>}
        </section>
      )}

      <section className="pz-card pzc-card" aria-labelledby="sc-stage-h">
        <h2 id="sc-stage-h" className="pz-h3">Stage</h2>
        <p>A stage ({STAGE_CYCLE}) is read from a rolling four-quarter average of readings, so it needs four quarters. Add the three quarters before the latest one to see the four-quarter average and where it sits against the stage cut points ({ORG_CUTS.weak} and {ORG_CUTS.healthy}).</p>
        <details className="pzc-more">
          <summary>Add the three earlier quarters</summary>
          {earlier.map((x, i) => (
            <fieldset key={i} className="pzc-q">
              <legend>{i === 0 ? "One quarter before the latest" : i === 1 ? "Two quarters before" : "Three quarters before"}</legend>
              <QuarterFields prefix={`sc${i + 1}`} defs={EARLIER} f={[e1, e2, e3][i]} errors={x.touched ? (x.q.errors as Partial<Record<Q, string>>) : {}} />
              {x.reading && <p className="pz-muted">Reading that quarter: <b>{x.reading.score}</b></p>}
            </fieldset>
          ))}
        </details>
        {four ? (
          <div className="pzc-four" aria-live="polite">
            <p className="pzc-big"><span>Four-quarter average</span><b>{f1(four.avg)}</b></p>
            <p>Health band: <b>{HEALTH_BAND[four.zone]}</b> ({four.zone === "weak" ? `below ${ORG_CUTS.weak}` : four.zone === "middle" ? `${ORG_CUTS.weak} to under ${ORG_CUTS.healthy}` : `${ORG_CUTS.healthy} or more`}).</p>
            <p className="pz-muted">Which of the five stages this is also depends on how the readings have moved over at least three years, read by Pulsus&apos;s engine with a buffer so a bank on a boundary does not flip back and forth. That engine does not run in a browser, so this page shows the level only, not a stage. Pulsus Platform reads the stage in full.</p>
          </div>
        ) : <p className="pz-muted">{own ? "A stage needs four quarters: add the three earlier quarters above." : "Enter the latest quarter first."}</p>}
      </section>

      <section className="pz-card pzc-card" aria-labelledby="sc-other-h">
        <h2 id="sc-other-h" className="pz-h3">Not a US bank?</h2>
        <p>The full Organisational Health score is for US banks today: its inputs and reference come from US bank filings. Explore reads US credit unions and hospitals on momentum alone, from their own filings and against their own reference (<a href="/methodology#organisational">how</a>); this tool does not work those out yet. A Financial Health reading for other sectors is coming.</p>
      </section>

      <section className="pz-card pzc-card pzc-cta-card" aria-labelledby="sc-cta-h">
        <h2 id="sc-cta-h" className="pz-h3">Go further</h2>
        <p>Pulsus Platform reads your organisation from its own data, through the same engine, and places it among these institutions, with its stage.</p>
        <div className="pzc-row"><a className="pz-btn" href={PLATFORM_SIGNUP}>See your organisation in full on Pulsus Platform</a></div>
      </section>
    </>
  );
}
export const SCORE_INPUT_IDS = ORG_INPUTS.map((d) => d.id);
