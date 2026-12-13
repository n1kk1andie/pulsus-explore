"use client";

// Risk exposure calculator (/calculators/risk): a short list of risks, each
// with its likelihood in a year and its impact; the expected yearly loss.
import { useRef, useState } from "react";
import { calcRisk, RISK_FORMULA, RISK_MAX_ROWS } from "../../lib/calculators/risk";
import { usd, num } from "../../lib/calculators/common";
import { PLANS } from "../../lib/calculators/prices";
import { ExampleNote, Formula, NumField, PriceBox, PrintButton, PrintSheet, Live } from "./CalcParts";

type Row = { id: number; name: string; likelihood: string; impact: string; edited: boolean };
const EXAMPLES: Omit<Row, "id" | "edited">[] = [
  { name: "Core system down for a full day", likelihood: "10", impact: "250,000" },
  { name: "Payment fraud", likelihood: "5", impact: "400,000" },
  { name: "Key supplier fails", likelihood: "20", impact: "50,000" },
];
const start = (): Row[] => EXAMPLES.map((r, i) => ({ ...r, id: i + 1, edited: false }));
const empty = (id: number): Row => ({ id, name: "", likelihood: "", impact: "", edited: true });

export default function CalcRisk() {
  const [rows, setRows] = useState<Row[]>(start);
  const [users, setUsers] = useState("");
  const [visited, setVisited] = useState<Record<string, boolean>>({});
  const next = useRef(EXAMPLES.length + 1);
  const r = calcRisk({ risks: rows, users });
  const v = r.ok ? r.value : null;
  const plan = PLANS.risk;
  const label = "Expected yearly loss from these risks";
  const anyExample = rows.some((x) => !x.edited);
  const edit = (id: number, k: "name" | "likelihood" | "impact", val: string) => setRows((o) => o.map((x) => (x.id === id ? { ...x, [k]: val, edited: true } : x)));
  const visit = (id: number, k: string) => setVisited((o) => ({ ...o, [`${id}-${k}`]: true }));
  // A row's error shows once the reader has started on that row or left the field.
  const started = (row: Row, k: string) => Boolean(visited[`${row.id}-${k}`] || row.name || row.likelihood || row.impact);
  const add = () => { if (rows.length < RISK_MAX_ROWS) setRows((o) => [...o, empty(next.current++)]); };
  const remove = (id: number) => setRows((o) => o.filter((x) => x.id !== id));
  const clear = () => { setRows([empty(next.current++)]); setUsers(""); setVisited({}); };
  const reset = () => { setRows(start()); setUsers(""); setVisited({}); };
  const results = v ? [
    ...v.rows.map((x) => ({ label: x.name, value: `${num(x.likelihood)}% × ${usd(x.impact)} = ${usd(x.expected)} a year` })),
    { label: "Expected yearly loss, all risks", value: usd(v.totalYear) },
  ] : [];
  const share = (n: number) => (v && v.totalYear > 0 ? `${num((n / v.totalYear) * 100, 0)}% of the total` : "");
  const userErr = !r.ok ? r.errors.users : undefined;
  const listErr = !r.ok ? r.errors.list : undefined;
  return (
    <>
      <ExampleNote any={anyExample} onClear={clear} onReset={reset} />
      <section className="pz-card pzc-card" aria-labelledby="in-h">
        <h2 id="in-h" className="pz-h3">Your risks</h2>
        <p className="pz-muted">Up to {RISK_MAX_ROWS} risks. For each, how likely it is to happen in the next year, and what it would cost if it did. Empty rows are left out.</p>
        <ol className="pzc-risks">
          {rows.map((row, i) => {
            const re = (!r.ok && r.errors.rows?.[i]) || {};
            const ex = !row.edited;
            return (
              <li key={row.id} className="pzc-risk">
                <div className="pzc-field pzc-risk-name">
                  <label htmlFor={`risk-${row.id}-name`}>Risk {i + 1}{ex && <span className="pzc-ex-tag">Example</span>}</label>
                  <div className="pzc-input"><input id={`risk-${row.id}-name`} type="text" autoComplete="off" value={row.name} placeholder="Name of the risk" onChange={(e) => edit(row.id, "name", e.target.value)} /></div>
                </div>
                <NumField id={`risk-${row.id}-l`} label="Likelihood in a year" unit="pct" value={row.likelihood} example={ex}
                  onChange={(val) => edit(row.id, "likelihood", val)} onBlur={() => visit(row.id, "likelihood")}
                  error={started(row, "likelihood") ? re.likelihood : undefined} />
                <NumField id={`risk-${row.id}-i`} label="Impact if it happens" unit="usd" value={row.impact} example={ex}
                  onChange={(val) => edit(row.id, "impact", val)} onBlur={() => visit(row.id, "impact")}
                  error={started(row, "impact") ? re.impact : undefined} />
                {rows.length > 1 && <button type="button" className="pz-link-btn pzc-remove" onClick={() => remove(row.id)} aria-label={`Remove risk ${i + 1}${row.name ? `: ${row.name}` : ""}`}>Remove</button>}
              </li>
            );
          })}
        </ol>
        <button type="button" className="pz-btn pz-btn-quiet pz-btn-sm" onClick={add} disabled={rows.length >= RISK_MAX_ROWS}>Add a risk</button>
      </section>
      <section className="pz-card pzc-card pzc-result" aria-labelledby="out-h">
        <div className="pzc-result-head"><h2 id="out-h" className="pz-h3">Result</h2><PrintButton /></div>
        <Live text={v ? `Expected yearly loss ${usd(v.totalYear)}` : "No result yet: some figures are missing or not valid."} />
        {v ? (
          <>
            <p className="pzc-big"><span>Expected yearly loss</span><b>{usd(v.totalYear)}</b></p>
            <h3 className="pzc-h4">The risks that carry most of it</h3>
            <ol className="pzc-top3">{v.top.map((x, i) => <li key={`${i}-${x.name}`}><b>{x.name}</b>: {usd(x.expected)} a year{share(x.expected) && <span className="pz-muted"> · {share(x.expected)}</span>}</li>)}</ol>
            <p className="pz-muted">An expected loss is an average over many years, not a forecast: in a year when a risk happens, it costs its full impact; in most years, nothing.</p>
            <Formula text={RISK_FORMULA} working={<>{v.rows.map((x) => `${num(x.likelihood)}% × ${usd(x.impact)}`).join(" + ")} = {usd(v.totalYear)}.</>} />
          </>
        ) : <p className="pz-muted">{listErr || "Enter your figures above to see the result."}</p>}
      </section>
      <PriceBox plan={plan} price={v?.price ?? null} problemYear={v?.totalYear ?? null} problemLabel={label}
        priceInputs={<div className="pzc-fields"><NumField id="risk-users" label="People who would use it" hint="Five are included. Leave blank for five." unit="count" optional value={users} onChange={setUsers} error={users !== "" ? userErr : undefined} /></div>} />
      <PrintSheet title="Risk exposure calculator" plan={plan} price={v?.price ?? null} problemYear={v?.totalYear ?? null} problemLabel={label} formula={RISK_FORMULA}
        inputs={[
          ...rows.filter((x) => x.name || x.likelihood || x.impact).map((x, i) => ({ label: x.name || `Risk ${i + 1}`, value: `likelihood ${x.likelihood || "—"}% · impact US$${x.impact || "—"}`, example: !x.edited })),
          { label: "People who would use it", value: users === "" ? "5 (included)" : users },
        ]}
        results={results} />
    </>
  );
}
