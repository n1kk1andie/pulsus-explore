// The published prices of the five Pulsus apps the calculators compare with.
// Each figure and each quoted line is copied from the app's own plans page
// (https://about<app>.pulsus.tech/plans/); change them only when that page
// changes. Prices are in US dollars, a month.

export type AppId = "risk" | "cash" | "recon" | "cx" | "talent";

export type Plan = {
  /** The app's name. */
  name: string;
  /** Its product page and plans page. */
  url: string;
  plans: string;
  /** The plans page's own words, quoted exactly. */
  quote: string[];
};

const about = (id: AppId) => `https://about${id}.pulsus.tech/`;

export const TRIAL = "14-day free trial, no card.";

export const PLANS: Record<AppId, Plan> = {
  risk: {
    name: "Pulsus Risk", url: about("risk"), plans: `${about("risk")}plans/`,
    quote: [
      "US$1,200 a month",
      "Includes 5 users. Extra users are US$75 each a month.",
      "14-day free trial, no card. Prices in US dollars. Volume pricing or your own hosting? Talk to us about Enterprise.",
    ],
  },
  cash: {
    name: "Pulsus Cash", url: about("cash"), plans: `${about("cash")}plans/`,
    quote: [
      "US$500 a month minimum, which includes 12 tills, 1 vault and 10 ATMs in use. Each extra till is US$29 a month, each extra vault US$59 and each extra ATM US$19, added to a US$407 base; you pay that total or US$500, whichever is more.",
      "14-day free trial, no card. Prices in US dollars. Tills, vaults and ATMs are counted while in use; a till marked as a branch vault counts as a vault. Volume pricing? Talk to us.",
    ],
  },
  recon: {
    name: "Pulsus Recon", url: about("recon"), plans: `${about("recon")}plans/`,
    quote: [
      "Each band's price applies only to the processes inside it, so a growing team never pays more for the ones it already had.",
      "1st to 5th: US$500 · 6th to 20th: US$400 · 21st to 50th: US$300 · More than 50: Enterprise quotation (price per process, a month)",
      "Users: 5 included with every plan. Extra users are US$50 each a month. People who only view don't count.",
      "14-day free trial, no card. At least one process. Prices in US dollars.",
    ],
  },
  cx: {
    name: "Pulsus CX", url: about("cx"), plans: `${about("cx")}plans/`,
    quote: [
      "US$249 a month",
      "Includes your first survey point and 5 users. Each extra survey point, branch or channel, is US$49 a month. Extra users are US$15 a month each. View-only users are free.",
      "More than 25 survey points or 50 users? Talk to us for an Enterprise quotation.",
      "14-day free trial, no card. Prices in US dollars.",
    ],
  },
  talent: {
    name: "Pulsus Talent", url: about("talent"), plans: `${about("talent")}plans/`,
    quote: [
      "US$11 per employee a month (minimum US$1,000 a month)",
      "More than 200 people? Talk to us about Enterprise, for larger organisations and groups of companies.",
      "14-day free trial, no card. Prices in US dollars.",
    ],
  },
};

/** A monthly price worked out from the plans page, or an Enterprise quotation. */
export type Price = { monthly: number | null; yearly: number | null; enterprise: boolean; working: string; note?: string };

const priced = (monthly: number, working: string, note?: string): Price => ({ monthly, yearly: monthly * 12, enterprise: false, working, note });
const quotation = (working: string): Price => ({ monthly: null, yearly: null, enterprise: true, working });
const extra = (n: number, included: number) => Math.max(0, Math.floor(n) - included);
const $ = (n: number) => `US$${n.toLocaleString("en-US")}`;

/** Pulsus Risk: US$1,200 a month with 5 users; US$75 for each extra user. */
export function riskPrice(users = 5): Price {
  const x = extra(users, 5);
  return priced(1200 + 75 * x, x ? `${$(1200)} + ${x} extra ${x === 1 ? "user" : "users"} × ${$(75)}` : `${$(1200)}, with 5 users included`);
}

/** Pulsus Cash: the US$407 base plus extra tills, vaults and ATMs, or US$500, whichever is more. */
export function cashPrice(tills = 12, vaults = 1, atms = 10): Price {
  const t = extra(tills, 12), v = extra(vaults, 1), a = extra(atms, 10);
  const total = 407 + 29 * t + 59 * v + 19 * a;
  const m = Math.max(500, total);
  const parts = `${$(407)} base + ${t} × ${$(29)} + ${v} × ${$(59)} + ${a} × ${$(19)} = ${$(total)}`;
  return priced(m, total > 500 ? parts : `${parts}, so the ${$(500)} minimum applies`);
}

/** Pulsus Recon: graduated bands per process (at least one), and US$50 per user beyond 5. Over 50 processes or 50 users: a quotation. */
export function reconPrice(processes: number, users = 5): Price {
  const p = Math.max(1, Math.floor(processes));
  if (p > 50 || users > 50) return quotation("More than 50 processes or 50 users: Enterprise, by quotation");
  const bands: [number, number, number][] = [[1, 5, 500], [6, 20, 400], [21, 50, 300]];
  let sum = 0;
  const steps: string[] = [];
  for (const [lo, hi, rate] of bands) {
    const inBand = Math.max(0, Math.min(p, hi) - lo + 1);
    if (inBand) { sum += inBand * rate; steps.push(`${inBand} × ${$(rate)}`); }
  }
  const x = extra(users, 5);
  if (x) { sum += 50 * x; steps.push(`${x} extra ${x === 1 ? "user" : "users"} × ${$(50)}`); }
  return priced(sum, steps.join(" + "), processes < 1 ? "The plan has at least one process." : undefined);
}

/** Pulsus CX: US$249 for the first survey point with 5 users; US$49 per extra point; US$15 per extra user. Over 25 points or 50 users: a quotation. */
export function cxPrice(points = 1, users = 5): Price {
  const pts = Math.max(1, Math.floor(points));
  if (pts > 25 || users > 50) return quotation("More than 25 survey points or 50 users: an Enterprise quotation");
  const xp = pts - 1, xu = extra(users, 5);
  const steps = [$(249)];
  if (xp) steps.push(`${xp} extra survey ${xp === 1 ? "point" : "points"} × ${$(49)}`);
  if (xu) steps.push(`${xu} extra ${xu === 1 ? "user" : "users"} × ${$(15)}`);
  return priced(249 + 49 * xp + 15 * xu, steps.join(" + "));
}

/** Pulsus Talent: US$11 per employee a month, minimum US$1,000 a month. */
export function talentPrice(employees: number): Price {
  const e = Math.max(0, Math.floor(employees));
  const raw = 11 * e;
  const working = raw >= 1000 ? `${e.toLocaleString("en-US")} employees × ${$(11)}` : `${e.toLocaleString("en-US")} employees × ${$(11)} = ${$(raw)}, so the ${$(1000)} minimum applies`;
  return priced(Math.max(1000, raw), working, e > 200 ? "More than 200 people: Enterprise pricing is also available on request." : undefined);
}
