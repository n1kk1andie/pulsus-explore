"use client";

// Employee turnover cost calculator (/calculators/talent).
import { calcTalent, TALENT_FORMULA, type TalentField } from "../../lib/calculators/talent";
import { usd, num } from "../../lib/calculators/common";
import { PLANS } from "../../lib/calculators/prices";
import { useFields, Fields, ExampleNote, Formula, PriceBox, PrintButton, PrintSheet, Live, labelWithUnit, type FieldDef } from "./CalcParts";

const DEFS: FieldDef<TalentField>[] = [
  { key: "employees", label: "Employees today", example: "150", unit: "count" },
  { key: "leavers", label: "Leavers in the last 12 months", hint: "Everyone who left, for any reason, whom you replaced or will replace.", example: "18", unit: "count" },
  { key: "salary", label: "Average yearly salary of a leaver", example: "30,000", unit: "usd" },
  { key: "replacePct", label: "Replacement cost, as a share of salary", hint: "Your own estimate of recruiting, onboarding, training and lost output for each leaver. The starting figure is only an example, not a benchmark: replace it with yours.", example: "20", unit: "pct" },
];

export default function CalcTalent() {
  const f = useFields(DEFS);
  const r = calcTalent(f.values);
  const errors = r.ok ? {} : r.errors;
  const v = r.ok ? r.value : null;
  const plan = PLANS.talent;
  const label = "Cost of replacing leavers";
  const rate = v ? (v.turnoverPct === null ? "— (no employees)" : `${num(v.turnoverPct)}%`) : "";
  const results = v ? [
    { label: "Turnover rate", value: rate },
    { label: "Replacement cost per leaver", value: usd(v.costPerLeaver) },
    { label: "Yearly cost", value: usd(v.totalYear) },
  ] : [];
  return (
    <>
      <ExampleNote any={f.anyExample} onClear={f.clear} onReset={f.reset} />
      <section className="pz-card pzc-card" aria-labelledby="in-h"><h2 id="in-h" className="pz-h3">Your figures</h2><Fields prefix="talent" defs={DEFS} f={f} errors={errors} /></section>
      <section className="pz-card pzc-card pzc-result" aria-labelledby="out-h">
        <div className="pzc-result-head"><h2 id="out-h" className="pz-h3">Result</h2><PrintButton /></div>
        <Live text={v ? `Yearly cost ${usd(v.totalYear)}, turnover rate ${rate}` : "No result yet: some figures are missing or not valid."} />
        {v ? (
          <>
            <p className="pzc-big"><span>Yearly cost</span><b>{usd(v.totalYear)}</b></p>
            <dl className="pzc-dl">{results.slice(0, 2).map((x) => <div key={x.label}><dt>{x.label}</dt><dd>{x.value}</dd></div>)}</dl>
            <p className="pz-muted">The rate here divides by today&apos;s headcount; your HR team may divide by the average headcount over the year instead.</p>
            <Formula text={TALENT_FORMULA} working={<>{v.turnoverPct === null ? "No employees, so no rate" : <>{num(v.leavers)} ÷ {num(v.employees)} × 100 = {num(v.turnoverPct)}%</>}; {num(v.leavers)} × {usd(v.salary)} × {num(v.replacePct)}% = {usd(v.totalYear)}.</>} />
          </>
        ) : <p className="pz-muted">Enter your figures above to see the result.</p>}
      </section>
      <PriceBox plan={plan} price={v?.price ?? null} problemYear={v?.totalYear ?? null} problemLabel={label}
        priceInputs={<p className="pz-muted">Priced on the employees you entered above.</p>} />
      <PrintSheet title="Employee turnover cost calculator" plan={plan} price={v?.price ?? null} problemYear={v?.totalYear ?? null} problemLabel={label} formula={TALENT_FORMULA}
        inputs={DEFS.map((d) => ({ label: labelWithUnit(d), value: f.values[d.key] || "—", example: f.isExample(d.key) }))} results={results} />
    </>
  );
}
