// Shared helpers for Explore's public calculators. Pure functions only: every
// figure a calculator shows comes from what the visitor typed, nothing else.

export type Raw = string | number | null | undefined;

export type Field = {
  /** Blank is an error when true; otherwise blank reads as "not given". */
  required?: boolean;
  /** Smallest value allowed (default 0: no negatives). */
  min?: number;
  /** Largest value allowed, if any (for example 100 for a percentage). */
  max?: number;
  /** Whole numbers only (counts of people, processes, responses). */
  integer?: boolean;
};

export type Read = { value: number | null; error?: string };

/** Turn what was typed into a number: commas, spaces, "US$", "$" and "%" are ignored. */
export function parseNumber(raw: Raw): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  const s = raw.replace(/us\$|\$|%|,|\s/gi, "");
  if (s === "") return null;
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  return Number(s);
}

/** Read one input against its rules, giving the value or a plain error. */
export function readField(raw: Raw, rule: Field = {}): Read {
  const n = parseNumber(raw);
  const min = rule.min ?? 0;
  if (n === null) return rule.required ? { value: null, error: "Enter a number." } : { value: null };
  if (Number.isNaN(n)) return { value: null, error: "Enter a number, using digits only." };
  if (n < min) return { value: null, error: min === 0 ? "Enter zero or more; it can't be negative." : `Enter at least ${min}.` };
  if (rule.max !== undefined && n > rule.max) return { value: null, error: `Enter ${rule.max} or less.` };
  if (rule.integer && !Number.isInteger(n)) return { value: null, error: "Enter a whole number." };
  return { value: n };
}

export type Errors<K extends string> = Partial<Record<K, string>>;
export type Result<T, K extends string> = { ok: true; value: T } | { ok: false; errors: Errors<K> };

/** Read every field of an input object; collect the errors by field. */
export function readAll<K extends string>(input: Partial<Record<K, Raw>>, rules: Record<K, Field>): { values: Record<K, number | null>; errors: Errors<K> } {
  const values = {} as Record<K, number | null>;
  const errors: Errors<K> = {};
  for (const k of Object.keys(rules) as K[]) {
    const r = readField(input[k], rules[k]);
    values[k] = r.value;
    if (r.error) errors[k] = r.error;
  }
  return { values, errors };
}

export const hasErrors = (e: object) => Object.keys(e).length > 0;

/** Round to cents, so sums never show floating-point dust. */
export const cents = (n: number) => Math.round(n * 100) / 100;

/** US dollars, whole dollars for large amounts and cents below 100. */
export function usd(n: number): string {
  const whole = Math.abs(n) >= 100 || Number.isInteger(n);
  return `US$${n.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })}`;
}

/** A plain number with thousands separators and up to `dp` decimals. */
export const num = (n: number, dp = 2) => n.toLocaleString("en-US", { maximumFractionDigits: dp });
