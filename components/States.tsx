// Where a place's organisations stand (Growth, Stability, Renewal (Turnaround), Drift, Decay) and the outlook for
// the next reading: Organisational Health's cards and Operational Health's alike. Counts and an average
// only: no organisation is named.
import React from "react";

const n0 = (x: number) => x.toLocaleString("en-US");

/** The states an organisation can be in, from its direction of travel, and what each means in plain words. `id` is the
 *  engine's own name (Pulsus Ops, scripts/atlas/lib.mjs, LIFE_STATES), kept as the key in the data files; `label` is the
 *  name Explore shows, mapped here at the boundary, one to one. */
export const LIFE: { id: string; label: string; say: string; cls: string }[] = [
  { id: "Growth", label: "Growth", say: "getting stronger", cls: "is-growth" },
  { id: "Steady", label: "Stability", say: "holding its level", cls: "is-steady" },
  { id: "Turnaround", label: "Renewal (Turnaround)", say: "recovering after a weak spell", cls: "is-turn" },
  { id: "Drift", label: "Drift", say: "slipping", cls: "is-drift" },
  { id: "Distress", label: "Decay", say: "under strain", cls: "is-distress" },
];
/** A state's name as Explore shows it, from the engine's key. */
export const stateLabel = (id: string) => LIFE.find((s) => s.id === id)?.label ?? id;
export type Cadence = "quarterly" | "half-yearly" | "yearly";
/** How many of a place's organisations sit in each state, and the outlook for the next reading. Counts only: no organisation is named.
 *  `basis`: what the block is read from, when a card shows more than one (Operational Health's two bases).
 *  `from`: what each one's run of readings is, in the note ("each organisation's own run of published figures"). */
export function States({ g, many, cadence, basis, from }: { g: { states?: Record<string, number>; outlook?: Record<string, number> }; many: string; cadence?: Cadence; basis?: string; from?: string }) {
  const st = g.states;
  const total = st ? LIFE.reduce((a, s) => a + (st[s.id] || 0), 0) : 0;
  if (!st || !total) return null;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return (
    <div className="xa-life">
      <p className="xa-label">Where they stand{basis ? ` · ${basis}` : ""} · {n0(total)} {many}</p>
      <div className="xa-life-bar" aria-hidden="true">{LIFE.map((s) => (st[s.id] ? <i key={s.id} className={s.cls} style={{ flexGrow: st[s.id] }} /> : null))}</div>
      <div className="xa-life-row xa-life-head" aria-hidden="true"><span /><em>Now</em><strong>Next reading</strong></div>
      {LIFE.map((s) => (
        <div key={s.id} className="xa-life-row">
          <span><b className={s.cls} /><span>{s.label}<small>{s.say}</small></span></span>
          <em>{n0(st[s.id] || 0)}<small>{pct((st[s.id] || 0) / total)}</small></em>
          <strong title="Average chance of this state at the next reading">{g.outlook && g.outlook[s.id] !== undefined ? pct(g.outlook[s.id]) : "—"}</strong>
        </div>
      ))}
      <p className="xa-note">Now: how many sit in each state. Next reading: the outlook, the average chance across them of each state at the next {cadence ?? "quarterly"} reading. Read from {from ?? "each organisation's own run of published figures"} over at least three years. Counts only: no organisation is named.</p>
    </div>
  );
}
