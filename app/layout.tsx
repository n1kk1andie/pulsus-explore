import type { Metadata, Viewport } from "next";
import "./explore.css";
import CountUsage from "../components/CountUsage";

export const metadata: Metadata = {
  metadataBase: new URL("https://explore.pulsus.tech"),
  title: "Pulsus Platform · Explore",
  description: "A free window on the world's sectors: the health of banks, credit unions, insurers and government agencies, read from public data. Financial condition by place; Operational Health for named institutions, from regulators' published complaints data.",
  applicationName: "Pulsus Platform",
  authors: [{ name: "Nicola Anderson", url: "https://www.linkedin.com/in/nicolaanderson/" }],
  creator: "Nicola Anderson",
  publisher: "Tumblehill Holdings LLC",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Pulsus" },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0a0f2c" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0f2c" },
  ],
};

// The reader's chosen theme before the first paint.
// Day or night before first paint: the reader's own choice if they made one, otherwise night
// (owner, 13 Dec 2026: Explore opens dark for everyone who hasn't chosen; the switch stays).
const THEME = `(function(){var t=null;try{t=localStorage.getItem("pz-theme")}catch(e){}document.documentElement.dataset.pzTheme=(t==="light"||t==="dark")?t:"dark"})()`;
// Offline support (and what makes it installable as an app).
const SW = `if("serviceWorker"in navigator){window.addEventListener("load",function(){navigator.serviceWorker.register("/sw.js").catch(function(){})})}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body style={{ margin: 0 }}>
        {children}
        <script dangerouslySetInnerHTML={{ __html: SW }} />
        {/* Anonymous daily totals of visits and button uses (lib/track.ts): no cookies, nothing that identifies anyone. */}
        <CountUsage />
        {/* Visit counter (no cookies; no IP address is kept): executive.pulsus.tech/t.js */}
        <script src="https://executive.pulsus.tech/t.js" async />
      </body>
    </html>
  );
}
