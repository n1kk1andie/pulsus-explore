"use client";

// The Settings view's "Read more" list: each part opens in place, inside the app, from the same content as its page
// (components/readmore, rendered on the server and handed in by app/page.tsx), so the two can't drift apart. A part's
// body is only put on the page once it is opened; a long part (Methodology, Data sources) opens to its own headings,
// each closed until opened. Each opened part keeps a link to open it as a page, for sharing.
import { useId, useState, type ReactNode } from "react";
import type { ReadContent } from "./readmore/types";

export type ReadMoreItem = { id: string; label: string; blurb: string; href: string; content: ReadContent };

/** One disclosure: a button that says whether it is open, and the region it opens. */
function Fold({ title, level, children, className, sub }: { title: ReactNode; level: 4 | 5; children: () => ReactNode; className?: string; sub?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const H = level === 4 ? "h4" : "h5";
  return (
    <div className={`xa-rm-fold${open ? " is-open" : ""}${className ? ` ${className}` : ""}`}>
      <H className="xa-rm-h">
        <button type="button" className="xa-rm-btn" id={`${id}-b`} aria-expanded={open} aria-controls={`${id}-r`} onClick={() => setOpen((o) => !o)}>
          <span className="xa-rm-chev" aria-hidden="true" />{title}
        </button>
      </H>
      {sub}
      <div className="xa-rm-region" id={`${id}-r`} role="region" aria-labelledby={`${id}-b`} hidden={!open}>{open ? children() : null}</div>
    </div>
  );
}

export default function ReadMore({ items }: { items: ReadMoreItem[] }) {
  return (
    <ul className="xa-about-links xa-rm">
      {items.map((it) => (
        <li key={it.id}>
          <Fold title={it.label} level={4} sub={<small>{it.blurb}</small>}>
            {() => (
              <div className="xa-rm-body">
                {it.content.intro}
                {it.content.sections.map((s) => (
                  <Fold key={s.id} title={s.title} level={5} className="xa-rm-sub">{() => s.body}</Fold>
                ))}
                <p className="xa-rm-page"><a href={it.href}>Open as a page →</a></p>
              </div>
            )}
          </Fold>
        </li>
      ))}
    </ul>
  );
}
