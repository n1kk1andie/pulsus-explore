// Where a place's organisations stand (the five stages, lib/atlas/stages.ts, in cycle order) and the outlook for
// the next reading: Organisational Health's cards and Operational Health's alike. Counts and an average
// only: no organisation is named.
import React from "react";
import { STAGE_KEYS, STAGE_SAY, stageLabel } from "../lib/atlas/stages";

const n0 = (x: number) => x.toLocaleString("en-US");

/** The stages an organisation can be in, from its direction of travel, in cycle order, and what each means in plain words.
 *  `id` is the engine's own name (Pulsus Ops, scripts/atlas/lib.mjs, LIFE_STATES), kept as the key in the data files;
 *  `label` is the name Explore shows, from the one label map (lib/atlas/stages.ts). `cls`: the colour, by key. */
const CLS: Record<string, string> = { Growth: "is-growth", Steady: "is-stability", Drift: "is-drift", Distress: "is-strain", Turnaround: "is-renewal" };
export const LIFE: { id: string; label: string; say: string; cls: string }[] = STAGE_KEYS.map((id) => ({ id, label: stageLabel(id), say: STAGE_SAY[id], cls: CLS[id] }));
/** A stage's name as Explore shows it, from the engine's key. */
export const stateLabel = stageLabel;
export type Cadence = "quarterly" | "half-yearly" | "yearly";
/** How many of a place's organisations sit in each state, and the outlook for the next reading. Counts only: no organisation is named.
 *  `basis`: what the block is read from, when a card shows more than one (Operational Health's two bases).
 *  `from`: what each one's run of readings is, in the note ("each organisation's own run of published figures"). */
export function States({ g, many, cadence, basis, from, stay }: { g: { states?: Record<string, number>; outlook?: Record<string, number> }; many: string; cadence?: Cadence; basis?: string; from?: string; stay?: Record<string, { per100: number; transitions: number; few: boolean }> }) {
  const st = g.states;
  const total = st ? LIFE.reduce((a, s) => a + (st[s.id] || 0), 0) : 0;
  if (!st || !total) return null;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return (
    <div className="xa-life">
      <p className="xa-label">Stages{basis ? ` · ${basis}` : ""} · {n0(total)} {many}</p>
      <div className="xa-life-bar" aria-hidden="true">{LIFE.map((s) => (st[s.id] ? <i key={s.id} className={s.cls} style={{ flexGrow: st[s.id] }} /> : null))}</div>
      <div className="xa-life-row xa-life-head" aria-hidden="true"><span /><em>Now</em><strong>{stay ? "Stayed" : "Next reading"}</strong></div>
      {LIFE.map((s) => (
        <div key={s.id} className="xa-life-row">
          <span><b className={s.cls} /><span>{s.label}<small>{s.say}</small></span></span>
          <em>{n0(st[s.id] || 0)}<small>{pct((st[s.id] || 0) / total)}</small></em>
          {stay
            ? <strong title={`Of ${many} in ${s.label}, how many were still in it at the next reading (${n0(stay[s.id]?.transitions ?? 0)} moves seen)`}>{stay[s.id] ? <>{stay[s.id].per100} in 100{stay[s.id].few && <small>few seen</small>}</> : "—"}</strong>
            : <strong title="Average chance of this stage at the next reading">{g.outlook && g.outlook[s.id] !== undefined ? pct(g.outlook[s.id]) : "—"}</strong>}
        </div>
      ))}
      {stay
        ? <p className="xa-note">Now: how many sit in each stage. Stayed: of {many} in each stage, how many in 100 were still in it at the next {cadence ?? "quarterly"} reading, in past years. Most stay where they are; this outlook rarely calls a change in advance, so no next stage is forecast. Read from {from ?? "each organisation's own run of published figures"} over at least three years. Counts only: no organisation is named.</p>
        : <p className="xa-note">Now: how many sit in each stage. Next reading: the outlook, the average chance across them of each stage at the next {cadence ?? "quarterly"} reading. Read from {from ?? "each organisation's own run of published figures"} over at least three years. Counts only: no organisation is named.</p>}
    </div>
  );
}
