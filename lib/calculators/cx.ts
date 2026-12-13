// NPS calculator: the Net Promoter Score from the visitor's own counts and,
// if they give the figures, the yearly revenue at risk from detractors who
// leave, beside Pulsus CX's price.
import { readAll, hasErrors, cents, type Raw, type Result } from "./common";
import { cxPrice, type Price } from "./prices";

export type CxField = "promoters" | "passives" | "detractors" | "customers" | "revenue" | "leavePct" | "points" | "users";
export type CxInput = Partial<Record<CxField, Raw>>;
export type CxOutput = {
  promoters: number; passives: number; detractors: number; responses: number;
  promoterPct: number; passivePct: number; detractorPct: number;
  /** −100 to 100, to one decimal place. */
  nps: number;
  customers: number | null; revenue: number | null; leavePct: number | null;
  /** Null unless customers, revenue per customer and the share expected to leave are all given. */
  atRiskCustomers: number | null; revenueAtRisk: number | null;
  points: number; users: number; price: Price;
};

export const CX_RULES = {
  promoters: { required: true, integer: true },
  passives: { required: true, integer: true },
  detractors: { required: true, integer: true },
  customers: { integer: true },
  revenue: {},
  leavePct: { max: 100 },
  points: { integer: true },
  users: { integer: true },
} as const;

export const CX_FORMULA = "NPS = % of responses that are promoters (9 or 10) − % that are detractors (0 to 6), from −100 to 100. Revenue at risk a year = customers × share of responses that are detractors × share of detractors you expect to leave × average yearly revenue per customer.";

export function calcCx(input: CxInput): Result<CxOutput, CxField> {
  const { values: v, errors } = readAll<CxField>(input, CX_RULES);
  if (hasErrors(errors)) return { ok: false, errors };
  const promoters = v.promoters!, passives = v.passives!, detractors = v.detractors!;
  const responses = promoters + passives + detractors;
  if (responses === 0) return { ok: false, errors: { promoters: "Enter at least one response: the score needs some answers to count." } };
  const pct = (n: number) => (n / responses) * 100;
  const nps = Math.round((pct(promoters) - pct(detractors)) * 10) / 10;
  const { customers, revenue, leavePct } = v;
  const full = customers !== null && revenue !== null && leavePct !== null;
  const atRiskCustomers = full ? cents(customers * (detractors / responses) * (leavePct / 100)) : null;
  const revenueAtRisk = full ? cents(atRiskCustomers! * revenue) : null;
  const points = v.points ?? 1, users = v.users ?? 5;
  return {
    ok: true,
    value: {
      promoters, passives, detractors, responses,
      promoterPct: cents(pct(promoters)), passivePct: cents(pct(passives)), detractorPct: cents(pct(detractors)), nps: Object.is(nps, -0) ? 0 : nps,
      customers, revenue, leavePct, atRiskCustomers, revenueAtRisk, points, users, price: cxPrice(points, users),
    },
  };
}
