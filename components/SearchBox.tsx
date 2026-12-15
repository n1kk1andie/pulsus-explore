"use client";

// The search at the top of the Pulse page and the Directory: a place, a US state, a sector or a phrase ("banks in Texas"),
// with suggestions as you type, arrow keys and Enter, and examples before anything is typed. Plain matching on Explore's
// own lists (lib/atlas/search.ts): no AI service, and what is typed is sent nowhere (a pick counts "searchUsed", the
// name only, once a day: lib/track.ts).
import { useId, useMemo, useRef, useState } from "react";
import { SEARCH_EXAMPLES, searchFor, type SearchEntry } from "../lib/atlas/search";
import type { CardCtx } from "../lib/atlas/cards";
import { trackOnce } from "../lib/track";

export default function SearchBox({ ctx, index, onPick, value, onChange, label = "Search places and sectors", placeholder = "A place, a state or a sector: “banks in Texas”" }: {
  ctx: CardCtx; index: SearchEntry[]; onPick: (e: SearchEntry) => void;
  /** When the box also filters a list (the Directory), its text is kept by the caller. */
  value?: string; onChange?: (v: string) => void; label?: string; placeholder?: string;
}) {
  const [own, setOwn] = useState("");
  const text = value ?? own, setText = (v: string) => (onChange ? onChange(v) : setOwn(v));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const id = useId(), list = `${id}-list`;
  const input = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => searchFor(text, ctx, index), [text, ctx, index]);
  const examples = text.trim() === "";
  const options: { key: string; label: string; hint?: string; run: () => void }[] = examples
    ? SEARCH_EXAMPLES.map((x) => ({ key: `ex:${x}`, label: x, hint: "Example", run: () => { setText(x); setActive(-1); setOpen(true); input.current?.focus(); } }))
    : hits.map((h) => ({ key: h.id, label: h.label, hint: h.hint, run: () => { setOpen(false); setActive(-1); trackOnce("searchUsed"); onPick(h); } }));
  const show = open && (options.length > 0 || !examples);
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => (options.length ? (a + 1) % options.length : -1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setOpen(true); setActive((a) => (options.length ? (a <= 0 ? options.length - 1 : a - 1) : -1)); }
    else if (e.key === "Enter") { const o = options[active >= 0 ? active : examples ? -1 : 0]; if (o) { e.preventDefault(); o.run(); } }
    else if (e.key === "Escape") { if (open) { e.preventDefault(); setOpen(false); setActive(-1); } else if (text) setText(""); }
  };
  return (
    <div className="xa-sb" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) { setOpen(false); setActive(-1); } }}>
      <label className="xa-sb-field">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" /></svg>
        <span className="xa-vh">{label}</span>
        <input ref={input} type="search" role="combobox" aria-expanded={show} aria-controls={list} aria-autocomplete="list"
          aria-activedescendant={show && active >= 0 ? `${id}-o${active}` : undefined} autoComplete="off" spellCheck={false}
          value={text} placeholder={placeholder} onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }}
          onFocus={() => setOpen(true)} onKeyDown={onKey} />
      </label>
      {show && (
        <div className="xa-sb-pop">
          {examples && <p className="xa-sb-hint" id={`${id}-ex`}>Try a place, a US state, a sector, or both:</p>}
          <ul role="listbox" id={list} aria-label={examples ? "Examples" : "Suggestions"} className="xa-sb-list">
            {options.map((o, i) => (
              <li key={o.key} id={`${id}-o${i}`} role="option" aria-selected={i === active} className={i === active ? "on" : ""}
                onMouseDown={(e) => e.preventDefault()} onClick={o.run} onMouseEnter={() => setActive(i)}>
                <b>{o.label}</b>{o.hint && <small>{o.hint}</small>}
              </li>
            ))}
          </ul>
          {!examples && !options.length && <p className="xa-sb-hint" role="status">Nothing matches. Try a country, a US state, or banks, credit unions, insurers, hospitals or government.</p>}
        </div>
      )}
    </div>
  );
}
