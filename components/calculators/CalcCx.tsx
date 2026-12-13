"use client";

// NPS calculator (/calculators/cx).
import { calcCx, CX_FORMULA, type CxField } from "../../lib/calculators/cx";
import { usd, num } from "../../lib/calculators/common";
import { PLANS } from "../../lib/calculators/prices";
import { useFields, Fields, ExampleNote, Formula, PriceBox, PrintButton, PrintSheet, Live, labelWithUnit, type FieldDef } from "./CalcParts";

const COUNTS: FieldDef<CxField>[] = [
  { key: "promoters", label: "Promoters (scored 9 or 10)", example: "120", unit: "count" },
  { key: "passives", label: "Passives (scored 7 or 8)", example: "50", unit: "count" },
  { key: "detractors", label: "Detractors (scored 0 to 6)", example: "30", unit: "count" },
];
const REVENUE: FieldDef<CxField>[] = [
  { key: "customers", label: "Customers", hint: "All your customers, not only those who answered.", example: "", unit: "count", optional: true },
  { key: "revenue", label: "Average yearly revenue per customer", example: "", unit: "usd", optional: true },
  { key: "leavePct", label: "Share of detractors you expect to leave in a year", hint: "Your own estimate, for example from your past closures.", example: "", unit: "pct", optional: true },
];
const PRICE_DEFS: FieldDef<CxField>[] = [
  { key: "points", label: "Survey points", hint: "Each branch, office or channel where you measure the experience: the mobile app, online banking, the contact centre. Leave blank for one.", example: "", unit: "count", optional: true },
  { key: "users", label: "Users", hint: "Five are included; view-only users are free. Leave blank for five.", example: "", unit: "count", optional: true },
];
const ALL = [...COUNTS, ...REVENUE, ...PRICE_DEFS];

export default function CalcCx() {
  const f = useFields(ALL);
  const r = calcCx(f.values);
  const errors = r.ok ? {} : r.errors;
  const v = r.ok ? r.value : null;
  const plan = PLANS.cx;
  const label = "Revenue at risk from detractors who leave";
  const results = v ? [
    { label: "Responses", value: num(v.responses) },
    { label: "Promoters / passives / detractors", value: `${num(v.promoterPct, 1)}% / ${num(v.passivePct, 1)}% / ${num(v.detractorPct, 1)}%` },
    { label: "Net Promoter Score", value: num(v.nps, 1) },
    ...(v.revenueAtRisk !== null ? [{ label: "Customers at risk of leaving", value: num(v.atRiskCustomers!, 0) }, { label: "Revenue at risk a year", value: usd(v.revenueAtRisk) }] : []),
  ] : [];
  const blankAs = (k: CxField, d: string) => (f.values[k] === "" ? d : f.values[k]);
  return (
    <>
      <ExampleNote any={f.anyExample} onClear={f.clear} onReset={f.reset} />
      <section className="pz-card pzc-card" aria-labelledby="in-h">
        <h2 id="in-h" className="pz-h3">Your survey answers</h2>
        <p className="pz-muted">How many people gave each score to &ldquo;How likely are you to recommend us?&rdquo;, on a scale of 0 to 10.</p>
        <Fields prefix="cx" defs={COUNTS} f={f} errors={errors} />
        <h2 className="pz-h3 pzc-sub">Revenue at risk (optional)</h2>
        <p className="pz-muted">Fill in all three to see what detractors who leave could cost you a year.</p>
        <Fields prefix="cx" defs={REVENUE} f={f} errors={errors} />
      </section>
      <section className="pz-card pzc-card pzc-result" aria-labelledby="out-h">
        <div className="pzc-result-head"><h2 id="out-h" className="pz-h3">Result</h2><PrintButton /></div>
        <Live text={v ? `Net Promoter Score ${num(v.nps, 1)}${v.revenueAtRisk !== null ? `, revenue at risk ${usd(v.revenueAtRisk)} a year` : ""}` : "No result yet: some figures are missing or not valid."} />
        {v ? (
          <>
            <p className="pzc-big"><span>Net Promoter Score</span><b>{num(v.nps, 1)}</b><small>on a scale from −100 to 100</small></p>
            <dl className="pzc-dl">
              {results.filter((x) => x.label !== "Net Promoter Score").map((x) => <div key={x.label}><dt>{x.label}</dt><dd>{x.value}</dd></div>)}
            </dl>
            {v.revenueAtRisk === null && <p className="pz-muted">Add customers, revenue per customer and the share of detractors you expect to leave to see revenue at risk.</p>}
            <Formula text={CX_FORMULA} working={<>{num(v.promoterPct, 1)}% − {num(v.detractorPct, 1)}% = {num(v.nps, 1)}{v.revenueAtRisk !== null && <>; {num(v.customers!)} × {num(v.detractorPct, 1)}% × {num(v.leavePct!)}% × {usd(v.revenue!)} = {usd(v.revenueAtRisk)}</>}.</>} />
          </>
        ) : <p className="pz-muted">Enter your figures above to see the result.</p>}
      </section>
      <PriceBox plan={plan} price={v?.price ?? null} problemYear={v?.revenueAtRisk ?? null} problemLabel={label}
        priceInputs={<Fields prefix="cx" defs={PRICE_DEFS} f={f} errors={errors} />} />
      <PrintSheet title="NPS calculator" plan={plan} price={v?.price ?? null} problemYear={v?.revenueAtRisk ?? null} problemLabel={label} formula={CX_FORMULA}
        inputs={ALL.map((d) => ({ label: labelWithUnit(d), value: d.key === "points" ? blankAs("points", "1") : d.key === "users" ? blankAs("users", "5 (included)") : blankAs(d.key, "—"), example: f.isExample(d.key) }))} results={results} />
    </>
  );
}
