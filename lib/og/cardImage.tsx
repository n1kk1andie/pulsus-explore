// A card as a picture, for sharing (1200×630 for links; 1080×1080 for posts): the place, the sector, its Organisational
// Health, its stage, the quarter and its line, with Explore's name and address. Medians only: no institution.
import { ImageResponse } from "next/og";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { stageWords, type CardSummary } from "../atlas/cards";

import { NIGHT, shadeHex as shadeOn } from "./cardSpark";
/** The night map's colour for a score, on the picture's dark ground. */
const shadeHex = (v: number) => shadeOn(v, NIGHT);

let logo: Promise<string> | null = null;
const logoData = () => (logo ??= readFile(join(process.cwd(), "public/pulsus-explore-logo-night.png"), "base64").then((b) => `data:image/png;base64,${b}`));

function spark(vs: number[], w: number, h: number) {
  if (vs.length < 2) return null;
  const lo = Math.min(...vs) - 2, hi = Math.max(...vs) + 2;
  const pts = vs.map((v, i) => `${((i / (vs.length - 1)) * w).toFixed(1)},${(h - ((v - lo) / (hi - lo)) * h).toFixed(1)}`).join(" ");
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}><polyline points={pts} fill="none" stroke={shadeHex(vs[vs.length - 1])} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

export async function cardImage(s: CardSummary, format: "wide" | "square") {
  const sq = format === "square", W = sq ? 1080 : 1200, H = sq ? 1080 : 630;
  const col = s.score === null ? "#8b93b8" : shadeHex(s.score);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0a0f2c", padding: sq ? "72px 72px" : "52px 64px", color: "#eef1ff" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <img src={await logoData()} width={sq ? 330 : 290} height={sq ? 90 : 79} alt="" />
          <div style={{ display: "flex", fontSize: sq ? 30 : 26, color: "#c6cae3" }}>{s.when}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: sq ? 64 : 54, fontWeight: 800, letterSpacing: -1.5, lineHeight: 1.05 }}>{s.place}</div>
          <div style={{ display: "flex", fontSize: sq ? 40 : 34, color: "#c6cae3", marginTop: 8 }}>{s.sector}</div>
          <div style={{ display: "flex", alignItems: "flex-end", marginTop: sq ? 48 : 26, gap: 28 }}>
            <div style={{ display: "flex", fontSize: sq ? 220 : 160, fontWeight: 800, lineHeight: 0.9, color: col }}>{s.score ?? "—"}</div>
            <div style={{ display: "flex", flexDirection: "column", paddingBottom: 10 }}>
              <div style={{ display: "flex", fontSize: sq ? 38 : 32, fontWeight: 700 }}>Organisational Health</div>
              <div style={{ display: "flex", fontSize: sq ? 30 : 26, color: "#c6cae3", marginTop: 6 }}>{s.score === null ? "Too few for a median" : `Median, out of 100 · ${s.n.toLocaleString("en-US")} ${s.sector}`}</div>
              {s.stage && <div style={{ display: "flex", fontSize: sq ? 30 : 26, color: "#eef1ff", marginTop: 6 }}>{stageWords(s.stage)}</div>}
            </div>
          </div>
          {sq && <div style={{ display: "flex", marginTop: 56 }}>{spark(s.trend, 936, 150)}</div>}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", fontSize: sq ? 30 : 26, color: "#c6cae3" }}>explore.pulsus.tech · public data, no institution named</div>
          {!sq && spark(s.trend, 300, 70)}
        </div>
        <div style={{ display: "flex", height: 10, borderRadius: 5, background: "linear-gradient(90deg, #ff4f6d, #f5b947, #3ddc97)" }} />
      </div>
    ),
    { width: W, height: H },
  );
}
