import type { Metadata } from "next";
import AppPage from "../../components/AppPage";

const TITLE = "Privacy · Pulsus Platform · Explore";
const DESCRIPTION = "What Explore collects: nothing about you, unless you subscribe or follow a place by email. Explore has no accounts, no sign-in, no advertising and no tracking cookies.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/privacy" },
  openGraph: { type: "article", url: "/privacy", siteName: "Pulsus Explore", title: TITLE, description: DESCRIPTION, locale: "en_GB", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image"] },
};

// Plain and short, because there is little to say: Explore collects nothing.
export default function Privacy() {
  return (
    <AppPage path="/privacy" name={TITLE} description={DESCRIPTION} maxWidth={720}>
      <h1>Privacy</h1>
      <p className="pz-muted">Last updated 15 December 2026.</p>
      <h2 className="pz-h3">What Explore collects</h2>
      <p>Nothing about you, unless you subscribe or follow a place by email. Explore has no accounts, no sign-in, no advertising and no tracking cookies. It does not read your contacts, location or anything else on your device.</p>
      <p>We measure visits to our websites and demos (country, pages viewed, time spent, and, where available, the visiting organisation&apos;s network name) to improve the service; we don&apos;t store your IP address.</p>
      <p>Explore counts page visits and button uses as anonymous daily totals; nothing identifies you, and no cookies are used.</p>
      <h2 className="pz-h3">If you subscribe for updates</h2>
      <p>Subscribing asks only for your email address. It goes to Pulsus <span style={{ color: "var(--pz-brand-ink, #d0284a)" }}>Platform</span>, is stored encrypted, and is used only to send you updates about Pulsus Platform. It is never sold or shared. To unsubscribe or have it deleted, reply to any update or contact us (below), and we will remove it.</p>
      <h2 className="pz-h3">If you follow a place</h2>
      <p>There are still no accounts or sign-in. If you choose to follow a place, Explore stores your email address and what you follow, to email you when a place&apos;s stage changes or its median score moves, and for nothing else. Nothing is sent until you confirm from the first email. We send news about Pulsus <span style={{ color: "var(--pz-brand-ink, #d0284a)" }}>Platform</span> only if you tick that box. Every email has a one-click unsubscribe, which stops every email and deletes what you followed; the link in any email also lets you remove one place.</p>
      <h2 className="pz-h3">What is stored on your device</h2>
      <p>Your light or dark theme choice, the day each usage count was last sent (so it is counted once a day), the places you followed on this device, and, for &ldquo;since your last visit&rdquo;, the latest quarter you saw and the figures of the cards you looked at. Also a copy of the app and its public figures so it opens without a connection. Both stay on your device; clearing the app&apos;s data removes them.</p>
      <h2 className="pz-h3">What our servers see</h2>
      <p>Like any website, our hosting provider receives standard technical request information (such as IP address and browser type) to deliver the pages and protect the service. We do not use it to identify or profile you.</p>
      <h2 className="pz-h3">The figures</h2>
      <p>Explore shows aggregated readings of institutions&apos; public financial and operational data, published by regulators and governments. In these, no institution is named, Operational Health included, and groups too small to keep anonymous are hidden. <a className="pz-link-btn" href="/technology">How Pulsus Explore works</a>.</p>
      <p>Operational Health is read from complaints data that regulators publish by firm under an open licence; Explore shows it as medians of groups and names no bank, credit union or insurer (see <a className="pz-link-btn" href="/methodology">how it is calculated</a>). It contains counts and percentages only, never any complainant&apos;s details.</p>
      <h2 className="pz-h3">Contact</h2>
      <p>Tumblehill Holdings LLC · <a className="pz-link-btn" href="https://about.pulsus.tech">about.pulsus.tech</a></p>
    </AppPage>
  );
}
