"use client";

// Day or night, one choice for the whole of Explore: the app (components/MapApp.tsx)
// and the pages outside it (components/ThemeSwitch.tsx) all keep it in
// localStorage "pz-theme" and on <html data-pz-theme> (set before first paint by
// app/layout.tsx). Until the reader chooses, the device's own setting.
//
// A page can come back without reloading: the browser's Back button restores it
// as it was left (the back/forward cache), and another tab can change the choice.
// So the choice is read again whenever the page is shown, made visible or the
// stored value changes, and every page follows the latest one.
import { useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "pz-theme";

function stored(): Theme | null {
  try { const t = localStorage.getItem(KEY); return t === "light" || t === "dark" ? t : null; } catch { return null; }
}

function current(): Theme {
  const s = stored();
  if (s) { document.documentElement.dataset.pzTheme = s; return s; }
  const cur = document.documentElement.dataset.pzTheme;
  if (cur === "dark" || cur === "light") return cur;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/** The current theme (null until read on the device) and a toggle that saves the choice for every page. */
export function useTheme(initial: Theme | null = null): [Theme | null, () => void] {
  const [t, setT] = useState<Theme | null>(initial);
  useEffect(() => {
    const sync = () => setT(current());
    sync();
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) sync(); };
    const onVisible = () => { if (document.visibilityState === "visible") sync(); };
    window.addEventListener("pageshow", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("focus", sync);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  const toggle = () => {
    const next: Theme = (t ?? current()) === "dark" ? "light" : "dark";
    document.documentElement.dataset.pzTheme = next;
    try { localStorage.setItem(KEY, next); } catch { /* storage blocked: this visit only */ }
    setT(next);
  };
  return [t, toggle];
}
