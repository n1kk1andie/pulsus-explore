/** @type {import('next').NextConfig} */
import { fileURLToPath } from "url";
import { dirname } from "path";

const projectRoot = dirname(fileURLToPath(import.meta.url));

// Explore is a public, read-only window: no sign-in, no forms, no third-party
// scripts. Fonts come from Google Fonts; everything else is same-origin.
const cspWith = (frameAncestors) => [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  `frame-ancestors ${frameAncestors}`,
  "form-action 'self'",
  "img-src 'self' data:",
  "font-src 'self' https://fonts.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "script-src 'self' https://executive.pulsus.tech 'unsafe-inline'",
  `connect-src 'self' https://executive.pulsus.tech ${(process.env.NEXT_PUBLIC_PLATFORM_URL || "https://executive.pulsus.tech").replace(/\/+$/, "")}`,
  "worker-src 'self'",
  "manifest-src 'self'",
].join("; ");
// Every page may be framed only by Explore itself and Pulsus's own sites, as before; the embeddable cards (/embed/*) by
// any site, which is what they are for. They are never indexed (their canonical is the card's own page, /p/<slug>).
const csp = cspWith("'self' https://*.pulsus.tech");
const EMBED_CSP = cspWith("*");

const nextConfig = {
  reactStrictMode: true,
  turbopack: { root: projectRoot },
  outputFileTracingRoot: projectRoot,
  async headers() {
    return [
      { source: "/:path*", headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
      ] },
      // The embeddable cards: any site may frame them (this entry comes after the one above, so its policy replaces it).
      { source: "/embed/:path*", headers: [
        { key: "Content-Security-Policy", value: EMBED_CSP },
        { key: "X-Robots-Tag", value: "noindex" },
      ] },
      // The service worker must be able to control the whole app.
      { source: "/sw.js", headers: [{ key: "Service-Worker-Allowed", value: "/" }, { key: "Cache-Control", value: "no-cache" }] },
      // Android's app link check (Play Store app): served as JSON.
      { source: "/.well-known/assetlinks.json", headers: [{ key: "Content-Type", value: "application/json" }] },
    ];
  },
};

export default nextConfig;
