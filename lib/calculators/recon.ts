// Reconciliation cost calculator: what reconciling by hand costs a year, from
// the visitor's own figures, beside Pulsus Recon's published price.
import { readAll, hasErrors, cents, type Raw, type Result } from "./common";
import { reconPrice, type Price } from "./prices";

export type ReconField = "processes" | "hours" | "rate" | "writeOff" | "users";
export type ReconInput = Partial<Record<ReconField, Raw>>;
export type ReconOutput = {
  processes: number; hours: number; rate: number; writeOff: number; users: number;
  hoursYear: number; staffYear: number; writeOffYear: number; totalYear: number; price: Price;
};

export const RECON_RULES = {
  processes: { required: true, integer: true },
  hours: { required: true },
  rate: { required: true },
  writeOff: {},
  users: { integer: true },
} as const;

export const RECON_FORMULA = "Yearly cost = processes × hours per process a month × loaded hourly cost × 12, plus the monthly amount written off or left unexplained × 12.";

export function calcRecon(input: ReconInput): Result<ReconOutput, ReconField> {
  const { values: v, errors } = readAll<ReconField>(input, RECON_RULES);
  if (hasErrors(errors)) return { ok: false, errors };
  const processes = v.processes!, hours = v.hours!, rate = v.rate!, writeOff = v.writeOff ?? 0, users = v.users ?? 5;
  const hoursYear = cents(processes * hours * 12);
  const staffYear = cents(processes * hours * rate * 12);
  const writeOffYear = cents(writeOff * 12);
  return { ok: true, value: { processes, hours, rate, writeOff, users, hoursYear, staffYear, writeOffYear, totalYear: cents(staffYear + writeOffYear), price: reconPrice(processes, users) } };
}
