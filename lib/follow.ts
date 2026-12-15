// Follow a place by email (no accounts, no sign-in). Explore sends the address and the card's key to
// Pulsus Platform's POST /api/explore/follow, which emails one confirmation link (double opt-in); nothing
// is followed until it is opened. The answer is always "check your inbox", whatever is already known.
//
// On this device, a list of what was followed here (localStorage "pz-follows"), for showing only: the
// server's list is the one that counts, managed from the link in any email.
//
// The key is "<layer>:<region>" in lower case, "all" for the whole layer: "us-banks:tx",
// "eu-banks:276", "co-banks:all". Pulsus Platform reads the same key (lib/explore/followTargets.ts).

const PLATFORM = (process.env.NEXT_PUBLIC_PLATFORM_URL || "https://executive.pulsus.tech").replace(/\/+$/, "");
export const FOLLOW_URL = `${PLATFORM}/api/explore/follow`;
export const MANAGE_LINK_URL = `${PLATFORM}/api/explore/follow/manage-link`;
export const FOLLOWS_KEY = "pz-follows";
export const MAX_LOCAL = 25;

/** The follow key: one definition, with the card's slug beside it (lib/atlas/cards.ts, cardKey and slugOf). */
export { cardKey as targetKey } from "./atlas/cards";
export const isTargetKey = (k: unknown): k is string => typeof k === "string" && /^[a-z0-9-]{1,40}:[a-z0-9-]{1,20}$/.test(k);
export const EMAIL_RE = /^[^@\s<>"',;]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

export interface LocalFollow { target: string; label: string; at: string }
type Store = Pick<Storage, "getItem" | "setItem"> | null;
const store = (): Store => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };

/** What was followed on this device, newest first. Never throws. */
export function readLocalFollows(s: Store = store()): LocalFollow[] {
  try {
    const v = JSON.parse(s?.getItem(FOLLOWS_KEY) || "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is LocalFollow => !!x && isTargetKey((x as LocalFollow).target) && typeof (x as LocalFollow).label === "string").slice(0, MAX_LOCAL) : [];
  } catch { return []; }
}
export function saveLocalFollow(f: { target: string; label: string }, s: Store = store(), now = new Date()): LocalFollow[] {
  const next = [{ target: f.target, label: f.label.slice(0, 120), at: now.toISOString() }, ...readLocalFollows(s).filter((x) => x.target !== f.target)].slice(0, MAX_LOCAL);
  try { s?.setItem(FOLLOWS_KEY, JSON.stringify(next)); } catch { /* this visit only */ }
  return next;
}
export function removeLocalFollow(target: string, s: Store = store()): LocalFollow[] {
  const next = readLocalFollows(s).filter((x) => x.target !== target);
  try { s?.setItem(FOLLOWS_KEY, JSON.stringify(next)); } catch { /* this visit only */ }
  return next;
}

export type SendResult = { ok: true } | { ok: false; error: "email" | "busy" | "unavailable" | "network" };
/** Ask to follow. `marketing` only when the person ticked the separate box. */
export async function requestFollow(email: string, target: string, marketing: boolean, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  if (!EMAIL_RE.test(email.trim())) return { ok: false, error: "email" };
  return post(FOLLOW_URL, { email: email.trim(), target, ...(marketing ? { marketing: true } : {}) }, fetchImpl);
}
/** Ask for a link to manage follows, by email. */
export async function requestManageLink(email: string, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  if (!EMAIL_RE.test(email.trim())) return { ok: false, error: "email" };
  return post(MANAGE_LINK_URL, { email: email.trim() }, fetchImpl);
}
async function post(url: string, body: unknown, fetchImpl: typeof fetch): Promise<SendResult> {
  try {
    const r = await fetchImpl(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), mode: "cors", credentials: "omit" });
    if (r.ok) return { ok: true };
    if (r.status === 400) return { ok: false, error: "email" };
    if (r.status === 429) return { ok: false, error: "busy" };
    return { ok: false, error: "unavailable" };
  } catch { return { ok: false, error: "network" }; }
}
