// The front page's line, read quarter by quarter (components/PulseOverview.tsx, Heartbeat): what each quarter reads
// out, and where the arrow keys take the reading.

export interface Beat { label: string; v: number; n?: number }

/** One quarter, read out: "Q3 2023 · 58 · 12,871 organisations · the low". */
export function beatReading(points: Beat[], i: number): string {
  const p = points[i], vs = points.map((x) => x.v), lowI = vs.indexOf(Math.min(...vs)), last = points.length - 1;
  return `${p.label} · ${p.v}${p.n ? ` · ${p.n.toLocaleString("en-US")} organisations` : ""}${i === lowI && i !== last ? " · the low" : i === last ? " · latest" : ""}`;
}

/** Where a key takes the reading: left and down a quarter back, right and up a quarter on, Home the first, End the
 *  latest, Escape back to the latest (null). undefined: the key does nothing here. */
export function beatKey(key: string, cur: number, last: number): number | null | undefined {
  const step = key === "ArrowLeft" || key === "ArrowDown" ? -1 : key === "ArrowRight" || key === "ArrowUp" ? 1 : 0;
  if (step) return Math.max(0, Math.min(last, cur + step));
  if (key === "Home") return 0;
  if (key === "End") return last;
  if (key === "Escape") return null;
  return undefined;
}
