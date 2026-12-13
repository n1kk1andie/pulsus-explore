// Employee turnover cost calculator: the turnover rate and what replacing
// leavers costs a year, from the visitor's own figures, beside Pulsus Talent's price.
import { readAll, hasErrors, cents, type Raw, type Result } from "./common";
import { talentPrice, type Price } from "./prices";

export type TalentField = "employees" | "leavers" | "salary" | "replacePct";
export type TalentInput = Partial<Record<TalentField, Raw>>;
export type TalentOutput = {
  employees: number; leavers: number; salary: number; replacePct: number;
  /** Leavers ÷ employees × 100; null with no employees. */
  turnoverPct: number | null;
  costPerLeaver: number; totalYear: number; price: Price;
};

export const TALENT_RULES = {
  employees: { required: true, integer: true },
  leavers: { required: true, integer: true },
  salary: { required: true },
  replacePct: { required: true },
} as const;

export const TALENT_FORMULA = "Turnover rate = leavers in the last 12 months ÷ employees today × 100. Yearly cost = leavers × average yearly salary × replacement cost (% of salary) ÷ 100.";

export function calcTalent(input: TalentInput): Result<TalentOutput, TalentField> {
  const { values: v, errors } = readAll<TalentField>(input, TALENT_RULES);
  if (hasErrors(errors)) return { ok: false, errors };
  const employees = v.employees!, leavers = v.leavers!, salary = v.salary!, replacePct = v.replacePct!;
  const costPerLeaver = cents((salary * replacePct) / 100);
  return {
    ok: true,
    value: { employees, leavers, salary, replacePct, turnoverPct: employees > 0 ? cents((leavers / employees) * 100) : null, costPerLeaver, totalYear: cents(leavers * costPerLeaver), price: talentPrice(employees) },
  };
}
