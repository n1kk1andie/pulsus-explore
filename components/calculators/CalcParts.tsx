"use client";

// The pieces every calculator page shares: labelled number inputs, the note on
// example figures, the side-by-side with the app's published price, and the
// one-page sheet the browser prints. Nothing typed here leaves the page or is
// kept: the figures live in this page's memory until it is closed.
import { useEffect, useState, type ReactNode } from "react";
import { usd, type Errors } from "../../lib/calculators/common";
import { type Plan, type Price } from "../../lib/calculators/prices";

export type Unit = "usd" | "pct" | "count" | "hours";
export type FieldDef<K extends string> = { key: K; label: string; hint?: string; example: string; unit?: Unit; optional?: boolean };

export type FieldState<K extends string> = {
  values: Record<K, string>;
  set: (k: K, v: string) => void;
  visit: (k: K) => void;
  isExample: (k: K) => boolean;
  anyExample: boolean;
  showError: (k: K) => boolean;
  clear: () => void;
  reset: () => void;
};

/** The typed values of a calculator, which of them are still the example, and which have been visited. */
export function useFields<K extends string>(defs: FieldDef<K>[]): FieldState<K> {
  const start = () => Object.fromEntries(defs.map((d) => [d.key, d.example])) as Record<K, string>;
  const [values, setValues] = useState<Record<K, string>>(start);
  const [edited, setEdited] = useState<Partial<Record<K, boolean>>>({});
  const [visited, setVisited] = useState<Partial<Record<K, boolean>>>({});
  return {
    values,
    set: (k: K, v: string) => { setValues((o) => ({ ...o, [k]: v })); setEdited((o) => ({ ...o, [k]: true })); },
    visit: (k: K) => setVisited((o) => ({ ...o, [k]: true })),
    isExample: (k: K) => !edited[k] && values[k] !== "" && values[k] === defs.find((d) => d.key === k)?.example,
    anyExample: defs.some((d) => !edited[d.key] && d.example !== "" && values[d.key] === d.example),
    showError: (k: K) => Boolean(visited[k] || (edited[k] && values[k] !== "")),
    clear: () => { setValues(Object.fromEntries(defs.map((d) => [d.key, ""])) as Record<K, string>); setEdited(Object.fromEntries(defs.map((d) => [d.key, true])) as Record<K, boolean>); setVisited({}); },
    reset: () => { setValues(start()); setEdited({}); setVisited({}); },
  };
}

/** A field's label with its unit, for the printed sheet. */
export const labelWithUnit = (d: { label: string; unit?: Unit }) => d.label + (d.unit === "usd" ? " (US$)" : d.unit === "pct" ? " (%)" : "");

const UNIT_LABEL: Record<Unit, string> = { usd: "US$", pct: "%", count: "", hours: "hours" };

export function NumField({ id, label, hint, value, onChange, onBlur, error, example, unit, optional }: {
  id: string; label: string; hint?: string; value: string; onChange: (v: string) => void; onBlur?: () => void;
  error?: string; example?: boolean; unit?: Unit; optional?: boolean;
}) {
  const desc = [hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`pzc-field${error ? " has-error" : ""}`}>
      <label htmlFor={id}>
        {label}{unit === "usd" ? " (US$)" : unit === "pct" ? " (%)" : ""}
        {optional && <span className="pzc-opt"> · optional</span>}
        {example && <span className="pzc-ex-tag">Example</span>}
      </label>
      <div className="pzc-input">
        {unit === "usd" && <span className="pzc-unit" aria-hidden="true">US$</span>}
        <input id={id} type="text" inputMode="decimal" autoComplete="off" spellCheck={false} value={value}
          onChange={(e) => onChange(e.target.value)} onBlur={onBlur} aria-invalid={error ? true : undefined} aria-describedby={desc} />
        {(unit === "pct" || unit === "hours") && <span className="pzc-unit" aria-hidden="true">{UNIT_LABEL[unit]}</span>}
      </div>
      {hint && <p id={`${id}-hint`} className="pzc-hint">{hint}</p>}
      {error && <p id={`${id}-err`} className="pzc-err">{error}</p>}
    </div>
  );
}

/** A set of labelled inputs, from field definitions. */
export function Fields<K extends string>({ prefix, defs, f, errors }: { prefix: string; defs: FieldDef<K>[]; f: FieldState<K>; errors: Errors<K> }) {
  return (
    <div className="pzc-fields">
      {defs.map((d) => (
        <NumField key={d.key} id={`${prefix}-${d.key}`} label={d.label} hint={d.hint} unit={d.unit} optional={d.optional}
          value={f.values[d.key]} onChange={(v) => f.set(d.key, v)} onBlur={() => f.visit(d.key)}
          error={f.showError(d.key) ? errors[d.key] : undefined} example={f.isExample(d.key)} />
      ))}
    </div>
  );
}

export function ExampleNote({ any, onClear, onReset }: { any: boolean; onClear: () => void; onReset: () => void }) {
  return (
    <div className="pzc-exnote" role="note">
      <p>{any
        ? <>Fields marked <span className="pzc-ex-tag">Example</span> hold made-up starting figures, only to show how the calculator works. They are not industry figures or benchmarks: replace each one with your own.</>
        : <>Every figure here is your own. Nothing you type is sent anywhere or kept: it stays on this page until you close it.</>}</p>
      <div className="pzc-row">
        <button type="button" className="pz-btn pz-btn-quiet pz-btn-sm" onClick={onClear}>Clear all figures</button>
        <button type="button" className="pz-btn pz-btn-quiet pz-btn-sm" onClick={onReset}>Put the examples back</button>
      </div>
    </div>
  );
}

export function Formula({ text, working }: { text: string; working?: ReactNode }) {
  return (
    <div className="pzc-formula">
      <p><b>How it is worked out.</b> {text}</p>
      {working && <p className="pzc-working"><b>With your figures:</b> {working}</p>}
    </div>
  );
}

/** The yearly cost of the problem beside the app's yearly price. Two figures, side by side: never a promise of savings. */
export function PriceBox({ plan, price, problemYear, problemLabel, priceInputs }: {
  plan: Plan; price: Price | null; problemYear: number | null; problemLabel: string; priceInputs?: ReactNode;
}) {
  return (
    <section className="pz-card pzc-compare" aria-labelledby="pzc-compare-h">
      <h2 id="pzc-compare-h" className="pz-h3">Beside the published price of {plan.name}</h2>
      {priceInputs}
      <div className="pzc-vs">
        <div><span>{problemLabel}</span><b>{problemYear === null ? "—" : usd(problemYear)}</b><small>a year, from your figures</small></div>
        <div><span>{plan.name} at its published price</span><b>{!price ? "—" : price.enterprise ? "By quotation" : usd(price.yearly!)}</b>
          <small>{!price ? "" : price.enterprise ? price.working : `a year: ${usd(price.monthly!)} a month × 12 (${price.working})`}</small></div>
      </div>
      {price?.note && <p className="pz-muted">{price.note}</p>}
      <p>These are two separate figures set side by side; it is not a promise of savings. What {plan.name} changes depends on your own work and how you use it, and only you can judge that.</p>
      <figure className="pzc-quote">
        <figcaption>The price, as {plan.name}&apos;s plans page publishes it:</figcaption>
        <blockquote cite={plan.plans}>{plan.quote.map((q) => <p key={q}>{q}</p>)}</blockquote>
      </figure>
      <div className="pzc-row pzc-cta">
        <a className="pz-btn" href={plan.url}>About {plan.name}</a>
        <a className="pz-btn pz-btn-quiet" href={plan.plans}>Plans and the free trial</a>
      </div>
    </section>
  );
}

/** Tells screen readers the headline result as it changes, without reading the whole card again. */
export function Live({ text }: { text: string }) {
  return <p className="pz-sr" aria-live="polite" aria-atomic="true">{text}</p>;
}

export function PrintButton() {
  return <button type="button" className="pz-btn pz-btn-sm pzc-print-btn" onClick={() => window.print()}>Print or save as PDF</button>;
}

export type SheetRow = { label: string; value: string; example?: boolean };

/** The one page the browser prints: the inputs, the result, the formula and the price. Hidden on screen. */
export function PrintSheet({ title, inputs, results, formula, plan, price, problemYear, problemLabel, extra }: {
  title: string; inputs: SheetRow[]; results: SheetRow[]; formula: string; plan: Plan; price: Price | null;
  problemYear: number | null; problemLabel: string; extra?: ReactNode;
}) {
  const [date, setDate] = useState("");
  useEffect(() => { setDate(new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })); }, []);
  const anyExample = inputs.some((r) => r.example);
  return (
    <section className="pzc-print" aria-hidden="true">
      <p className="pzc-print-brand">Pulsus Explore · Calculators · explore.pulsus.tech/calculators</p>
      <h1>{title}</h1>
      <p className="pzc-print-meta">{date && <>Worked out on {date}. </>}Every figure below was entered by the reader; Pulsus supplied none of them.{anyExample && " Figures marked (example) are the page's made-up starting values, not the reader's own."}</p>
      <h2>Inputs</h2>
      <table><tbody>{inputs.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td>{r.value}{r.example ? " (example)" : ""}</td></tr>)}</tbody></table>
      <h2>Result</h2>
      {results.length ? <table><tbody>{results.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td>{r.value}</td></tr>)}</tbody></table> : <p>Not worked out: some figures are missing or not valid.</p>}
      {extra}
      <h2>Formula</h2>
      <p>{formula}</p>
      <h2>Beside the published price of {plan.name}</h2>
      <table><tbody>
        <tr><th scope="row">{problemLabel}, a year</th><td>{problemYear === null ? "—" : usd(problemYear)}</td></tr>
        <tr><th scope="row">{plan.name}, a year</th><td>{!price ? "—" : price.enterprise ? `By quotation (${price.working})` : `${usd(price.yearly!)} (${usd(price.monthly!)} a month × 12: ${price.working})`}</td></tr>
      </tbody></table>
      <p>Two separate figures set side by side; not a promise of savings.</p>
      <p>Published price, quoted from {plan.plans}: {plan.quote.join(" ")}</p>
      <p>{plan.name}: {plan.url} · Plans and the 14-day free trial (no card): {plan.plans}</p>
      <p>Worked out with the free Pulsus Explore calculators: https://explore.pulsus.tech/calculators</p>
    </section>
  );
}
