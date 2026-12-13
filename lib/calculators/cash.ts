// Cash optimisation calculator: what idle cash, cash-outs and cash-in-transit
// cost a year, from the visitor's own figures, beside Pulsus Cash's price.
import { readAll, hasErrors, cents, type Raw, type Result } from "./common";
import { cashPrice, type Price } from "./prices";

export type CashField = "excess" | "yieldPct" | "cashOuts" | "cashOutCost" | "trips" | "tripCost" | "tills" | "vaults" | "atms";
export type CashInput = Partial<Record<CashField, Raw>>;
export type CashOutput = {
  excess: number; yieldPct: number; cashOuts: number; cashOutCost: number; trips: number; tripCost: number;
  tills: number; vaults: number; atms: number;
  idleYear: number; cashOutYear: number; tripYear: number; totalYear: number; price: Price;
};

export const CASH_RULES = {
  excess: { required: true },
  yieldPct: { required: true, max: 100 },
  cashOuts: {},
  cashOutCost: {},
  trips: {},
  tripCost: {},
  tills: { integer: true },
  vaults: { integer: true },
  atms: { integer: true },
} as const;

export const CASH_FORMULA = "Yearly cost = cash held above what you need × your yearly return on cash (%) ÷ 100, plus cash-outs a month × cost of each × 12, plus cash-in-transit trips a month × cost of each × 12.";

export function calcCash(input: CashInput): Result<CashOutput, CashField> {
  const { values: v, errors } = readAll<CashField>(input, CASH_RULES);
  if (hasErrors(errors)) return { ok: false, errors };
  const excess = v.excess!, yieldPct = v.yieldPct!;
  const cashOuts = v.cashOuts ?? 0, cashOutCost = v.cashOutCost ?? 0, trips = v.trips ?? 0, tripCost = v.tripCost ?? 0;
  const tills = v.tills ?? 12, vaults = v.vaults ?? 1, atms = v.atms ?? 10;
  const idleYear = cents((excess * yieldPct) / 100);
  const cashOutYear = cents(cashOuts * cashOutCost * 12);
  const tripYear = cents(trips * tripCost * 12);
  return { ok: true, value: { excess, yieldPct, cashOuts, cashOutCost, trips, tripCost, tills, vaults, atms, idleYear, cashOutYear, tripYear, totalYear: cents(idleYear + cashOutYear + tripYear), price: cashPrice(tills, vaults, atms) } };
}
