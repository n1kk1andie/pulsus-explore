import type { Metadata } from "next";
import CalcPage, { calcMeta } from "../../../components/calculators/CalcPage";
import CalcRecon from "../../../components/calculators/CalcRecon";
import "../calculators.css";

// Reconciliation cost calculator: worked out in the browser from the visitor's own figures.
const { c, path, metadata: meta } = calcMeta("recon");
export const metadata: Metadata = meta;
export const dynamic = "force-static";

export default function Page() {
  return (
    <CalcPage path={path} name={meta.title} description={meta.description} title={c.title} lead={<p>{c.lead}</p>}>
      <CalcRecon />
    </CalcPage>
  );
}
