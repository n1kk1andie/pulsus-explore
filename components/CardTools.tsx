"use client";

// Under a place/sector card: "Why it moved" (its Organisational Health against a year earlier and, for US banks, what each
// input added), Share (the system's share sheet where there is one; copy link and the card's picture otherwise) and
// Embed (the snippet to put the card on another site). Medians only: no institution is named. Nothing here is sent
// anywhere but the anonymous counts (lib/track.ts: shareClicked, embedCopied, whyOpened; once a day, the name only):
// copying uses the clipboard, sharing hands the link to the device's own share sheet.
import { useId, useState } from "react";
import { embedSnippet, shareUrl } from "../lib/atlas/cards";
import { changeWords, type WhyView } from "../lib/atlas/why";
import { trackOnce } from "../lib/track";

export function WhyMoved({ why, yearly = false }: { why: WhyView; yearly?: boolean }) {
  const d = why.change ? why.change.to - why.change.from : 0;
  return (
    <details className="xa-why-moved" onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) trackOnce("whyOpened"); }}>
      <summary>Why it moved</summary>
      <div className="xa-wm-in">
        <p className="xa-wm-change">{why.change ? <><b style={{ color: d > 0 ? "var(--good-t, var(--good))" : d < 0 ? "var(--bad-t, var(--bad))" : undefined }}>{changeWords(why.change, yearly)}</b>{why.lines.length ? "." : ""}</> : "No change to show: there is no reading a year earlier."}</p>
        {why.lines.length > 0 && (
          <ol className="xa-wm-list" aria-label="What moved it, largest first">
            {why.lines.map((x) => <li key={x.id}>{x.text}{x.contrib !== null && Math.abs(x.contrib) >= 0.05 ? <small> · {x.contrib > 0 ? "+" : "−"}{Math.abs(x.contrib).toFixed(1)} pts</small> : null}</li>)}
          </ol>
        )}
        <p className="xa-note">{why.note}</p>
      </div>
    </details>
  );
}

async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export function ShareEmbed({ slug, title, line }: { slug: string; title: string; line: string }) {
  const [open, setOpen] = useState<"" | "share" | "embed">("");
  const [said, setSaid] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const id = useId();
  const url = shareUrl(slug), snippet = embedSnippet(slug, title, theme);
  const share = async () => {
    setSaid(""); trackOnce("shareClicked");
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (typeof nav.share === "function") {
      try { await nav.share({ title: `${title} · Pulsus Explore`, text: line, url }); return; } catch (e) { if ((e as Error)?.name === "AbortError") return; }
    }
    setOpen(open === "share" ? "" : "share");
  };
  const say = (t: string) => { setSaid(t); setTimeout(() => setSaid(""), 5000); };
  return (
    <div className="xa-share">
      <div className="xa-btns">
        <button type="button" className="xa-btn ghost" onClick={share} aria-expanded={open === "share"} aria-controls={`${id}-share`}>Share</button>
        <button type="button" className="xa-btn ghost" onClick={() => setOpen(open === "embed" ? "" : "embed")} aria-expanded={open === "embed"} aria-controls={`${id}-embed`}>Embed</button>
        {open !== "share" && <button type="button" className="xa-linkbtn" onClick={() => setOpen("share")}>More ways to share</button>}
      </div>
      {open === "share" && (
        <div className="xa-share-box" id={`${id}-share`}>
          <label className="xa-share-url"><span>Link to this card</span><input readOnly value={url} onFocus={(e) => e.currentTarget.select()} /></label>
          <div className="xa-btns">
            <button type="button" className="xa-btn ghost" onClick={async () => say((await copy(url)) ? "Link copied." : "Couldn't copy: select the link above and copy it.")}>Copy link</button>
            <a className="xa-btn ghost" href={`/p/${slug}/image/wide`} download={`pulsus-explore-${slug}.png`}>Download image</a>
            <a className="xa-btn ghost" href={`/p/${slug}/image/square`} download={`pulsus-explore-${slug}-square.png`}>Square image</a>
          </div>
          <p className="xa-note">The link opens this card in Explore, and shows its picture where it is shared. Medians only: no institution is named.</p>
        </div>
      )}
      {open === "embed" && (
        <div className="xa-share-box" id={`${id}-embed`}>
          <div className="xa-seg" role="group" aria-label="Embed colours">
            {(["light", "dark"] as const).map((t) => <button key={t} type="button" className={theme === t ? "on" : ""} aria-pressed={theme === t} onClick={() => setTheme(t)}>{t === "light" ? "Light" : "Dark"}</button>)}
          </div>
          <label className="xa-share-url"><span>Paste this into your page</span><textarea readOnly rows={4} value={snippet} onFocus={(e) => e.currentTarget.select()} /></label>
          <div className="xa-btns"><button type="button" className="xa-btn ghost" onClick={async () => { const ok = await copy(snippet); if (ok) trackOnce("embedCopied"); say(ok ? "Embed code copied." : "Couldn't copy: select the code above and copy it."); }}>Copy embed code</button></div>
          <p className="xa-note">A small box with this card&apos;s score, stage, quarter and line, and a link back here. It updates when Explore does.</p>
        </div>
      )}
      <p className="xa-vh" role="status" aria-live="polite">{said}</p>
      {said && <p className="xa-share-said" aria-hidden="true">{said}</p>}
    </div>
  );
}
