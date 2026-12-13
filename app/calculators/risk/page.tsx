import type { Metadata } from "next";
import CalcPage, { calcMeta } from "../../../components/calculators/CalcPage";
import CalcRisk from "../../../components/calculators/CalcRisk";
import "../calculators.css";

// Risk exposure calculator: worked out in the browser from the visitor's own figures.
const { c, path, metadata: meta } = calcMeta("risk");
export const metadata: Metadata = meta;
export const dynamic = "force-static";

export default function Page() {
  return (
    <CalcPage path={path} name={meta.title} description={meta.description} title={c.title} lead={<p>{c.lead}</p>}>
      <CalcRisk />
    </CalcPage>
  );
}
