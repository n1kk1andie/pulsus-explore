// Anonymous usage counts: each event at most once per device per day, sent to
// Pulsus Platform's POST /api/explore/count, which keeps only daily and monthly
// totals (no IP address, id, cookie or browser details). A localStorage flag
// per event ("pz-c:<event>" = the day it was last sent) is all that is kept on
// the device. Fire-and-forget: never awaited, never throws, never blocks.
//
// Other parts of Explore call trackOnce("shareClicked"), trackOnce("embedCopied"),
// trackOnce("whyOpened") and so on where those controls are.

export const TRACK_EVENTS = ["visit", "scoreToolUsed", "shareClicked", "embedCopied", "signupClicked", "platformClicked", "searchUsed", "whyOpened"] as const;
export type TrackEvent = (typeof TRACK_EVENTS)[number];

/** Only the live site sends; previews and local builds count nothing. */
export const TRACK_ORIGIN = "https://explore.pulsus.tech";
const PLATFORM = (process.env.NEXT_PUBLIC_PLATFORM_URL || "https://executive.pulsus.tech").replace(/\/+$/, "");
export const COUNT_URL = `${PLATFORM}/api/explore/count`;
export const flagKey = (e: TrackEvent) => `pz-c:${e}`;

interface Env {
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  origin: string;
  send: (url: string, body: string) => void;
  today: string;
}

/** The decision and the flag (pure apart from the env given, for the tests): true when it sent. */
export function trackWith(event: TrackEvent, env: Env): boolean {
  if (!(TRACK_EVENTS as readonly string[]).includes(event)) return false;
  if (env.origin !== TRACK_ORIGIN || !env.storage) return false;
  try {
    if (env.storage.getItem(flagKey(event)) === env.today) return false;
    env.storage.setItem(flagKey(event), env.today);
  } catch { return false; }   // no storage, no count: "once a day" can't be kept
  try { env.send(COUNT_URL, JSON.stringify({ event })); } catch { /* never in the way */ }
  return true;
}

/** Count this event for today, once per device. Safe to call anywhere, any number of times. */
export function trackOnce(event: TrackEvent): void {
  if (typeof window === "undefined") return;
  let storage: Storage | null = null;
  try { storage = window.localStorage; } catch { /* blocked */ }
  trackWith(event, {
    storage,
    origin: window.location.origin,
    today: new Date().toISOString().slice(0, 10),
    // text/plain, no credentials: a simple request with no preflight.
    send: (url, body) => { fetch(url, { method: "POST", body, keepalive: true, mode: "cors", credentials: "omit" }).catch(() => {}); },
  });
}

/** Which event a click is, from the element clicked: a data-count attribute, or a Platform link. */
export function eventForClick(el: { closest(sel: string): { getAttribute(n: string): string | null } | null } | null): TrackEvent | null {
  if (!el) return null;
  const tagged = el.closest("[data-count]")?.getAttribute("data-count");
  if (tagged && (TRACK_EVENTS as readonly string[]).includes(tagged)) return tagged as TrackEvent;
  const href = el.closest("a[href]")?.getAttribute("href") || "";
  if (!/^https:\/\//.test(href)) return null;
  try {
    const u = new URL(href);
    if (u.hostname === new URL(PLATFORM).hostname && /^\/signup\b/.test(u.pathname)) return "signupClicked";
    if (u.hostname === new URL(PLATFORM).hostname && /^\/login\b/.test(u.pathname)) return "platformClicked";
    if (u.hostname === "about.pulsus.tech" && (/^\/(demo|walkthrough)\b/.test(u.pathname) || u.hash === "#about")) return "platformClicked";
  } catch { /* not a URL */ }
  return null;
}
