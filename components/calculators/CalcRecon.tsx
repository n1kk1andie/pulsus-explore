"use client";

// Reconciliation cost calculator (/calculators/recon).
import { calcRecon, RECON_FORMULA, type ReconField } from "../../lib/calculators/recon";
import { usd, num } from "../../lib/calculators/common";
import { PLANS } from "../../lib/calculators/prices";
import { useFields, Fields, ExampleNote, Formula, PriceBox, PrintButton, PrintSheet, Live, labelWithUnit, type FieldDef } from "./CalcParts";

const DEFS: FieldDef<ReconField>[] = [
  { key: "processes", label: "Reconciliation processes you run", hint: "Each separate reconciliation: for example bank against ledger for one currency, or ATM cash.", example: "8", unit: "count" },
  { key: "hours", label: "Staff hours per process, a month", hint: "Preparing, matching, chasing breaks and reviewing, across everyone involved.", example: "20", unit: "hours" },
  { key: "rate", label: "Loaded hourly staff cost", hint: "Salary plus benefits and overheads, per hour worked.", example: "35", unit: "usd" },
  { key: "writeOff", label: "Written off or left unexplained, a month", hint: "Differences written off, or still unexplained at month-end. Leave blank if none.", example: "", unit: "usd", optional: true },
];
const PRICE_DEFS: FieldDef<ReconField>[] = [
  { key: "users", label: "People who would use it", hint: "Five are included; people who only view don't count. Leave blank for five.", example: "", unit: "count", optional: true },
];
const ALL = [...DEFS, ...PRICE_DEFS];

export default function CalcRecon() {
  const f = useFields(ALL);
  const r = calcRecon(f.values);
  const errors = r.ok ? {} : r.errors;
  const v = r.ok ? r.value : null;
  const plan = PLANS.recon;
  const label = "Cost of reconciling as you do now";
  const results = v ? [
    { label: "Staff hours a year", value: num(v.hoursYear) },
    { label: "Staff cost a year", value: usd(v.staffYear) },
    { label: "Written off or unexplained a year", value: usd(v.writeOffYear) },
    { label: "Yearly cost", value: usd(v.totalYear) },
  ] : [];
  return (
    <>
      <ExampleNote any={f.anyExample} onClear={f.clear} onReset={f.reset} />
      <section className="pz-card pzc-card" aria-labelledby="in-h"><h2 id="in-h" className="pz-h3">Your figures</h2><Fields prefix="recon" defs={DEFS} f={f} errors={errors} /></section>
      <section className="pz-card pzc-card pzc-result" aria-labelledby="out-h">
        <div className="pzc-result-head"><h2 id="out-h" className="pz-h3">Result</h2><PrintButton /></div>
        <Live text={v ? `Yearly cost ${usd(v.totalYear)}` : "No result yet: some figures are missing or not valid."} />
        {v ? (
          <>
            <p className="pzc-big"><span>Yearly cost</span><b>{usd(v.totalYear)}</b></p>
            <dl className="pzc-dl">{results.slice(0, 3).map((x) => <div key={x.label}><dt>{x.label}</dt><dd>{x.value}</dd></div>)}</dl>
            <Formula text={RECON_FORMULA} working={<>{num(v.processes)} × {num(v.hours)} hours × {usd(v.rate)} × 12 = {usd(v.staffYear)}; plus {usd(v.writeOff)} × 12 = {usd(v.writeOffYear)}; total {usd(v.totalYear)}.</>} />
          </>
        ) : <p className="pz-muted">Enter your figures above to see the result.</p>}
      </section>
      <PriceBox plan={plan} price={v?.price ?? null} problemYear={v?.totalYear ?? null} problemLabel={label}
        priceInputs={<Fields prefix="recon" defs={PRICE_DEFS} f={f} errors={errors} />} />
      <PrintSheet title="Reconciliation cost calculator" plan={plan} price={v?.price ?? null} problemYear={v?.totalYear ?? null} problemLabel={label} formula={RECON_FORMULA}
        inputs={ALL.map((d) => ({ label: labelWithUnit(d), value: f.values[d.key] === "" ? (d.key === "users" ? "5 (included)" : "—") : f.values[d.key], example: f.isExample(d.key) }))} results={results} />
    </>
  );
}
