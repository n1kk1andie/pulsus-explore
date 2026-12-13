"use client";

// Cash optimisation calculator (/calculators/cash).
import { calcCash, CASH_FORMULA, type CashField } from "../../lib/calculators/cash";
import { usd, num } from "../../lib/calculators/common";
import { PLANS } from "../../lib/calculators/prices";
import { useFields, Fields, ExampleNote, Formula, PriceBox, PrintButton, PrintSheet, Live, labelWithUnit, type FieldDef } from "./CalcParts";

const IDLE: FieldDef<CashField>[] = [
  { key: "excess", label: "Cash held above what you need", hint: "Across tills, vaults and ATMs, on an ordinary day: the amount beyond what you would keep if you could plan it exactly.", example: "1,500,000", unit: "usd" },
  { key: "yieldPct", label: "Your yearly return on cash", hint: "What that money would earn you in a year if it were not sitting idle: your own rate, for example on overnight placements.", example: "4", unit: "pct" },
];
const MOVES: FieldDef<CashField>[] = [
  { key: "cashOuts", label: "Cash-outs a month", hint: "Times a till, branch or ATM ran out, or needed an unplanned delivery.", example: "3", unit: "count", optional: true },
  { key: "cashOutCost", label: "Cost of each cash-out", hint: "Emergency delivery fees, lost transactions and staff time, as you count them.", example: "400", unit: "usd", optional: true },
  { key: "trips", label: "Cash-in-transit trips a month", example: "40", unit: "count", optional: true },
  { key: "tripCost", label: "Cost of each trip", hint: "What your carrier charges per trip, or your own cost per trip.", example: "150", unit: "usd", optional: true },
];
const PRICE_DEFS: FieldDef<CashField>[] = [
  { key: "tills", label: "Tills in use", hint: "Twelve are included. Leave blank for twelve.", example: "", unit: "count", optional: true },
  { key: "vaults", label: "Vaults in use", hint: "One is included. Leave blank for one.", example: "", unit: "count", optional: true },
  { key: "atms", label: "ATMs in use", hint: "Ten are included. Leave blank for ten.", example: "", unit: "count", optional: true },
];
const ALL = [...IDLE, ...MOVES, ...PRICE_DEFS];

export default function CalcCash() {
  const f = useFields(ALL);
  const r = calcCash(f.values);
  const errors = r.ok ? {} : r.errors;
  const v = r.ok ? r.value : null;
  const plan = PLANS.cash;
  const label = "What these items cost you now";
  const results = v ? [
    { label: "Return given up on idle cash", value: usd(v.idleYear) },
    { label: "Cash-outs", value: usd(v.cashOutYear) },
    { label: "Cash-in-transit trips", value: usd(v.tripYear) },
    { label: "Yearly cost", value: usd(v.totalYear) },
  ] : [];
  const blankAs = (k: CashField, d: string) => (f.values[k] === "" ? d : f.values[k]);
  return (
    <>
      <ExampleNote any={f.anyExample} onClear={f.clear} onReset={f.reset} />
      <section className="pz-card pzc-card" aria-labelledby="in-h">
        <h2 id="in-h" className="pz-h3">Cash sitting idle</h2><Fields prefix="cash" defs={IDLE} f={f} errors={errors} />
        <h2 className="pz-h3 pzc-sub">Moving cash</h2><Fields prefix="cash" defs={MOVES} f={f} errors={errors} />
      </section>
      <section className="pz-card pzc-card pzc-result" aria-labelledby="out-h">
        <div className="pzc-result-head"><h2 id="out-h" className="pz-h3">Result</h2><PrintButton /></div>
        <Live text={v ? `Yearly cost ${usd(v.totalYear)}` : "No result yet: some figures are missing or not valid."} />
        {v ? (
          <>
            <p className="pzc-big"><span>Yearly cost</span><b>{usd(v.totalYear)}</b></p>
            <dl className="pzc-dl">{results.slice(0, 3).map((x) => <div key={x.label}><dt>{x.label}</dt><dd>{x.value}</dd></div>)}</dl>
            <p className="pz-muted">This is what these items cost you today. It is not a saving: some cash must always be held, and some trips will always be needed.</p>
            <Formula text={CASH_FORMULA} working={<>{usd(v.excess)} × {num(v.yieldPct)}% = {usd(v.idleYear)}; {num(v.cashOuts)} × {usd(v.cashOutCost)} × 12 = {usd(v.cashOutYear)}; {num(v.trips)} × {usd(v.tripCost)} × 12 = {usd(v.tripYear)}; total {usd(v.totalYear)}.</>} />
          </>
        ) : <p className="pz-muted">Enter your figures above to see the result.</p>}
      </section>
      <PriceBox plan={plan} price={v?.price ?? null} problemYear={v?.totalYear ?? null} problemLabel={label}
        priceInputs={<Fields prefix="cash" defs={PRICE_DEFS} f={f} errors={errors} />} />
      <PrintSheet title="Cash optimisation calculator" plan={plan} price={v?.price ?? null} problemYear={v?.totalYear ?? null} problemLabel={label} formula={CASH_FORMULA}
        inputs={ALL.map((d) => ({ label: labelWithUnit(d), value: d.key === "tills" ? blankAs("tills", "12 (included)") : d.key === "vaults" ? blankAs("vaults", "1 (included)") : d.key === "atms" ? blankAs("atms", "10 (included)") : blankAs(d.key, "—"), example: f.isExample(d.key) }))} results={results} />
    </>
  );
}
