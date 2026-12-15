"use client";

// Follow a place and sector by email from its card (lib/follow.ts), and "what changed since your last visit"
// (lib/sinceLastVisit.ts), both kept apart from the card so MapApp only places them. No accounts, no sign-in.
import React, { createContext, useCallback, useContext, useEffect, useId, useMemo, useState } from "react";
import s from "./follow.module.css";
import { readLocalFollows, removeLocalFollow, requestFollow, requestManageLink, saveLocalFollow, type LocalFollow, type SendResult } from "../../lib/follow";
import { changeOf, markSeen, noteCard, periodWords, readSeen, startVisit, writeSeen, type CardFigure, type Seen } from "../../lib/sinceLastVisit";

const STAGE_LABEL: Record<string, string> = { Growth: "Growth", Steady: "Stability", Turnaround: "Renewal (Turnaround)", Drift: "Drift", Distress: "Decay" };
const stageWord = (id: string | null) => (id ? STAGE_LABEL[id] ?? id : "no stage");
const store = () => { try { return window.localStorage; } catch { return null; } };
const WORDS: Record<Exclude<SendResult, { ok: true }>["error"], string> = {
  email: "Please enter a valid email address.",
  busy: "Too many tries from here just now. Please try again in an hour.",
  unavailable: "Following isn't available right now. Please try again later.",
  network: "Couldn't reach Pulsus. Check your connection and try again.",
};

// ── since your last visit ─────────────────────────────────────────────────────────────────────────
interface SinceApi { newPeriod: string | null; seen: Seen; note: (key: string, fig: CardFigure) => void; mark: () => void }
const SinceCtx = createContext<SinceApi | null>(null);

/** Holds this device's "last seen" record for the app. `latest`: the newest period in the figures; `current(key)`: a card's figures now. */
export function SinceProvider({ latest, current, children }: { latest: string; current: (key: string) => CardFigure | null; children: React.ReactNode }) {
  const [seen, setSeen] = useState<Seen>({ period: null, cards: {} });
  const [newPeriod, setNewPeriod] = useState<string | null>(null);
  useEffect(() => {
    const st = store();
    const r = startVisit(readSeen(st), latest);
    writeSeen(st, r.seen);
    setSeen(r.seen);
    setNewPeriod(r.newPeriod);
  }, [latest]);
  const note = useCallback((key: string, fig: CardFigure) => setSeen((cur) => {
    if (!cur.period) return cur;   // not loaded yet
    const next = noteCard(cur, key, fig);
    if (next !== cur) writeSeen(store(), next);
    return next;
  }), []);
  const mark = useCallback(() => {
    const next = markSeen(readSeen(store()), latest, current);
    writeSeen(store(), next);
    setSeen(next);
    setNewPeriod(null);
  }, [latest, current]);
  const api = useMemo(() => ({ newPeriod, seen, note, mark }), [newPeriod, seen, note, mark]);
  return <SinceCtx.Provider value={api}>{children}</SinceCtx.Provider>;
}

/** "Updated with Q4 2026 since your last visit", with "Mark as seen". Nothing on a first visit or when nothing is new. */
export function SinceBanner() {
  const api = useContext(SinceCtx);
  if (!api?.newPeriod) return null;
  const changed = Object.keys(api.seen.cards).length;
  return (
    <div className={s.banner} role="status" data-testid="since-banner">
      <span>Updated with <b>{periodWords(api.newPeriod)}</b> since your last visit{changed ? ". Cards you looked at show what changed." : "."}</span>
      <button type="button" className="xa-btn ghost" onClick={api.mark}>Mark as seen</button>
    </div>
  );
}

// ── the card's part ───────────────────────────────────────────────────────────────────────────────
/** On a place and sector card: the "changed" badge (when there is one) and the Follow button. */
export function CardFollow({ target, label, fig }: { target: string; label: string; fig: CardFigure }) {
  const api = useContext(SinceCtx);
  const note = api?.note;
  const ready = !!api?.seen.period;   // the device's record has been read (the provider's effect runs after this one)
  useEffect(() => { if (ready) note?.(target, fig); }, [note, ready, target, fig.score, fig.stage, fig.period]); // eslint-disable-line react-hooks/exhaustive-deps
  const ch = api ? changeOf(api.seen.cards[target], fig) : null;
  return (
    <>
      {ch && (
        <p className={s.badge} data-testid="changed-badge">
          <b>Changed</b>
          {ch.stageChanged && <span>Stage: {stageWord(ch.from.stage)} → {stageWord(ch.to.stage)}</span>}
          {ch.scoreMoved && <span>Score: {ch.from.score} → {ch.to.score}</span>}
          <span>since {periodWords(ch.from.period)}</span>
        </p>
      )}
      <FollowButton target={target} label={label} />
    </>
  );
}

export function FollowButton({ target, label }: { target: string; label: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState(false);
  const [email, setEmail] = useState("");
  const [news, setNews] = useState(false);
  const [state, setState] = useState<"" | "sending" | "done">("");
  const [error, setError] = useState("");
  useEffect(() => { setMine(readLocalFollows().some((f) => f.target === target)); setOpen(false); setState(""); setError(""); setNews(false); }, [target]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setState("sending");
    const r = await requestFollow(email, target, news);
    if (r.ok) { saveLocalFollow({ target, label }); setMine(true); setState("done"); return; }
    setState(""); setError(WORDS[r.error]);
  };
  return (
    <div className={s.box}>
      {!open ? (
        <div className="xa-btns" style={{ marginTop: 0 }}>
          <button type="button" className="xa-btn ghost" aria-expanded={false} aria-controls={`${id}-f`} onClick={() => setOpen(true)} data-testid="follow-button">
            {mine ? "✓ Following · follow again" : "Follow"}
          </button>
        </div>
      ) : state === "done" ? (
        <p className={s.status} role="status" data-testid="follow-done"><b>Check your inbox to confirm.</b> Nothing is sent until you open the link in the email.</p>
      ) : (
        <form id={`${id}-f`} className={s.form} onSubmit={submit} noValidate>
          <label htmlFor={`${id}-e`}>Get an email when <b>{label}</b> changes stage or its median score moves.</label>
          <input id={`${id}-e`} className={s.input} type="email" inputMode="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className={s.check}><input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} /> Also send me occasional news about Pulsus Platform</label>
          <p className={s.note}>No account needed. We keep your email and what you follow only to send these emails; every email has a one-click unsubscribe. <a href="/privacy">Privacy</a></p>
          <div className="xa-btns" style={{ marginTop: 0 }}>
            <button type="submit" className="xa-btn" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Follow by email"}</button>
            <button type="button" className="xa-btn ghost" onClick={() => setOpen(false)}>Cancel</button>
          </div>
          {error && <p className={`${s.status} ${s.err}`} role="alert">{error}</p>}
        </form>
      )}
    </div>
  );
}

// ── Settings ──────────────────────────────────────────────────────────────────────────────────────
/** "Following on this device", and a link to manage by email (the server's list is the one that counts). */
export function FollowingSettings() {
  const id = useId();
  const [list, setList] = useState<LocalFollow[]>([]);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setList(readLocalFollows()); }, []);
  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const r = await requestManageLink(email);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: "If that address follows anything, a link to manage it is on its way. Check your inbox." } : { ok: false, text: WORDS[r.error] });
  };
  return (
    <section className="xa-panel" aria-labelledby={`${id}-h`} data-testid="following-settings">
      <h2 className="xa-h2" id={`${id}-h`}>Following on this device</h2>
      {list.length ? (
        <ul className={s.list}>{list.map((f) => (
          <li key={f.target}><span>{f.label}</span><button type="button" className={s.link} onClick={() => setList(removeLocalFollow(f.target))} aria-label={`Forget ${f.label} on this device`}>Forget here</button></li>
        ))}</ul>
      ) : <p>Nothing yet. Open a place and tap <b>Follow</b> to get an email when its stage changes.</p>}
      <p className={s.note}>This list stays on this device and is for showing only. &ldquo;Forget here&rdquo; doesn&apos;t stop the emails: use the link in any email, or ask for one below.</p>
      <form className={s.form} onSubmit={ask} noValidate>
        <label htmlFor={`${id}-m`}>Manage what you follow by email</label>
        <input id={`${id}-m`} className={s.input} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <div className="xa-btns" style={{ marginTop: 0 }}><button type="submit" className="xa-btn ghost" disabled={busy}>{busy ? "Sending…" : "Email me a link"}</button></div>
        {msg && <p className={`${s.status}${msg.ok ? "" : ` ${s.err}`}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      </form>
    </section>
  );
}
