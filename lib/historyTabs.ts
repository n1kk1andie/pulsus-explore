// The History page's tabs (components/history/HistoryTabs.tsx): which tab a hash opens, and where each arrow key moves.
// Pure, so the tests can read it.

/** The tabs, in order: one idea each. Their ids are the hashes that open them (/history#log). */
export const HISTORY_TABS = [
  { id: "banks", label: "Banks" },
  { id: "credit-unions", label: "Credit unions" },
  { id: "hospitals", label: "Hospitals" },
  { id: "log", label: "Log" },
  { id: "how", label: "How we test" },
] as const;
export type HistoryTabId = (typeof HISTORY_TABS)[number]["id"];

/** The tab a hash names, or the first. */
export function tabFromHash(hash: string, ids: readonly string[]): string {
  let h = hash.replace(/^#/, "");
  try { h = decodeURIComponent(h); } catch { /* a malformed hash opens the first tab */ }
  return ids.includes(h) ? h : ids[0];
}

/** The tab a key moves to from `current` (arrows wrap round; Home and End go to the ends), or null for any other key. */
export function tabAfterKey(key: string, current: string, ids: readonly string[]): string | null {
  const i = Math.max(0, ids.indexOf(current)), n = ids.length;
  if (key === "ArrowRight" || key === "ArrowDown") return ids[(i + 1) % n];
  if (key === "ArrowLeft" || key === "ArrowUp") return ids[(i - 1 + n) % n];
  if (key === "Home") return ids[0];
  if (key === "End") return ids[n - 1];
  return null;
}
