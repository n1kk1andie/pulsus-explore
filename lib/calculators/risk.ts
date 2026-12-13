// Risk exposure calculator: the expected yearly loss of a short list of risks,
// each from the visitor's own likelihood and impact, beside Pulsus Risk's price.
import { readField, cents, type Raw } from "./common";
import { riskPrice, type Price } from "./prices";

export type RiskRowInput = { name?: string; likelihood?: Raw; impact?: Raw };
export type RiskRow = { name: string; likelihood: number; impact: number; expected: number };
export type RiskInput = { risks: RiskRowInput[]; users?: Raw };
export type RiskRowErrors = { likelihood?: string; impact?: string };
export type RiskErrors = { rows?: Record<number, RiskRowErrors>; users?: string; list?: string };
export type RiskOutput = { rows: RiskRow[]; top: RiskRow[]; totalYear: number; users: number; price: Price };

export const RISK_MAX_ROWS = 12;
export const RISK_FORMULA = "Expected yearly loss of a risk = its likelihood in a year (%) ÷ 100 × its impact if it happens (US$). The total is the sum over every risk listed.";

const blank = (x: Raw | string) => x === undefined || x === null || String(x).trim() === "";

export function calcRisk(input: RiskInput): { ok: true; value: RiskOutput } | { ok: false; errors: RiskErrors } {
  const errors: RiskErrors = {};
  const rows: RiskRow[] = [];
  const list = input.risks ?? [];
  list.forEach((r, i) => {
    // An empty row is skipped; a row with anything in it needs both numbers.
    if (blank(r.name) && blank(r.likelihood) && blank(r.impact)) return;
    const l = readField(r.likelihood, { required: true, max: 100 });
    const m = readField(r.impact, { required: true });
    if (l.error || m.error) { (errors.rows ??= {})[i] = { ...(l.error && { likelihood: l.error }), ...(m.error && { impact: m.error }) }; return; }
    rows.push({ name: (r.name ?? "").trim() || `Risk ${i + 1}`, likelihood: l.value!, impact: m.value!, expected: cents((l.value! / 100) * m.value!) });
  });
  const u = readField(input.users, { integer: true });
  if (u.error) errors.users = u.error;
  if (!errors.rows && !errors.users && rows.length === 0) errors.list = "Add at least one risk with its likelihood and impact.";
  if (errors.rows || errors.users || errors.list) return { ok: false, errors };
  const users = u.value ?? 5;
  const top = [...rows].sort((a, b) => b.expected - a.expected).slice(0, 3);
  return { ok: true, value: { rows, top, totalYear: cents(rows.reduce((t, r) => t + r.expected, 0)), users, price: riskPrice(users) } };
}
