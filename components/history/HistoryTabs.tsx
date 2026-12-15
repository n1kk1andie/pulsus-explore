"use client";
// The History page's tabs: one idea per tab. ARIA tabs (a tablist of buttons, each controlling its panel), moved through
// with the arrow keys, Home and End; the open tab is kept in the address's hash (#banks, #log, …), so a link opens it and
// Back returns to the tab before. The panels are rendered on the server; this only shows one at a time.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { tabAfterKey, tabFromHash } from "../../lib/historyTabs";

export interface HistoryTab { id: string; label: string; panel: ReactNode }

export default function HistoryTabs({ tabs }: { tabs: HistoryTab[] }) {
  const ids = tabs.map((t) => t.id);
  const [open, setOpen] = useState(ids[0]);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  // The hash on load and on Back/Forward.
  useEffect(() => {
    const read = () => setOpen(tabFromHash(window.location.hash, ids));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [ids.join("|")]);

  const choose = useCallback((id: string, focus = false) => {
    setOpen(id);
    if (window.location.hash !== `#${id}`) history.pushState(null, "", `#${id}`);
    if (focus) refs.current[id]?.focus();
  }, []);

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const to = tabAfterKey(e.key, open, ids);
    if (!to) return;
    e.preventDefault();
    choose(to, true);
  };

  return (
    <div className="pz-hist">
      <div className="pz-hist-tabs" role="tablist" aria-label="History">
        {tabs.map((t) => (
          <button key={t.id} ref={(el) => { refs.current[t.id] = el; }} type="button" role="tab" id={`tab-${t.id}`} aria-controls={`panel-${t.id}`}
            aria-selected={open === t.id} tabIndex={open === t.id ? 0 : -1} className={open === t.id ? "on" : undefined}
            onClick={() => choose(t.id)} onKeyDown={onKey}>{t.label}</button>
        ))}
      </div>
      {tabs.map((t) => (
        <section key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} tabIndex={0} hidden={open !== t.id} className="pz-hist-panel">
          {t.panel}
        </section>
      ))}
    </div>
  );
}
