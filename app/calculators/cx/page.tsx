import type { Metadata } from "next";
import CalcPage, { calcMeta } from "../../../components/calculators/CalcPage";
import CalcCx from "../../../components/calculators/CalcCx";
import "../calculators.css";

// NPS calculator: worked out in the browser from the visitor's own figures.
const { c, path, metadata: meta } = calcMeta("cx");
export const metadata: Metadata = meta;
export const dynamic = "force-static";

export default function Page() {
  return (
    <CalcPage path={path} name={meta.title} description={meta.description} title={c.title} lead={<p>{c.lead}</p>}>
      <CalcCx />
    </CalcPage>
  );
}
