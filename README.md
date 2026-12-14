# Pulsus Explore

A free window on the world's sectors: the health of banks, credit unions,
insurers and government agencies, read from public data. Served at
**explore.pulsus.tech**, installable as an app, and ready to wrap for the
Google Play Store.

Explore is the public front door. Its one way out is **"Connect your
organisation to see yours"**, which leads businesses to Pulsus Platform.
Everyday visitors and business customers never share a space: this app has no
sign-in, no accounts and no customer data. Visitors can **subscribe for
updates**; the form posts to Pulsus Platform's lead store
(`executive.pulsus.tech/api/leads`, which accepts explore.pulsus.tech), so
subscribers appear in the operator console under Leads.

## What is in this repo, and what is not

- **In:** the Explore screens, the sector catalogue, and the finished,
  anonymous figures in `lib/atlas/data/*.json` (medians, counts and the
  Stable / Steady / Fragile split by country, state and size).
- **Also in, by design:** Operational Health (`lib/atlas/operational.ts`,
  `lib/atlas/data/operational.json`): named banks, credit unions and insurers,
  from complaints data their regulators publish by firm under an open licence
  (US CFPB, UK FCA), scored by a public formula. It is built here, from the
  publishers' raw files in `data/operational/raw`, and documented at
  `/methodology`.
- **Not in, ever:** the Pulsus engine, its method or weights, any institution's
  financial figures by name, or any Pulsus Platform code. `npm test` checks this.

## Run it

```
npm install
npm run dev        # http://localhost:3000
npm test           # depth, anonymity, and no engine code
npm run build
```

Optional: `NEXT_PUBLIC_PLATFORM_URL` (default `https://executive.pulsus.tech`):
where subscriptions are sent and the trial button leads.

## Refreshing the figures (each quarter)

The figures are built from public data in the Pulsus Ops repo
(`scripts/atlas/*`). After a rebuild there, copy them here and commit:

```
npm run sync-data -- ../ops
npm test && npm run build
```

## Refreshing Operational Health (each half-year)

```
node --experimental-strip-types --no-warnings scripts/operational/build.mjs ../ops --fetch
npm test && npm run build
```

`--fetch` downloads only what is missing in `data/operational/raw` (delete a
file there to refresh it; change the periods at the top of the script for a new
half-year). Without it, the build reads only the raw files already there, so
they always give the same output. `../ops` supplies the named tables of the
banks and credit unions Explore reads (identifiers and total assets). Before a
refresh, check each source's licence page again (they are listed in
`lib/atlas/operational.ts`); the FCA's terms of use ask for consent to
automated downloads, so its file can instead be saved by hand into
`data/operational/raw`.

The same build writes US banks' Organisational Health (momentum minus disorder,
`lib/atlas/orgHealth.ts`, from `scripts/operational/org.mjs`) as medians by
place; it writes the named scores only into the Ops checkout given, so point it
at a copy when you only want Explore's output. The failed-bank back-test is
analysis only:
`node --experimental-strip-types --no-warnings scripts/operational/backtest-emm.mjs ../ops`.

## Deploying

Create a hosting project from this repo (framework: Next.js, no settings
needed) and point **explore.pulsus.tech** at it. Every page is static; there is
no database and no secret.

## The Google Play Store app

Explore is a Progressive Web App (manifest, icons, offline page and service
worker are all here), so it is published as a **Trusted Web Activity**: a thin
Android app that opens explore.pulsus.tech full screen. Updates to the site
reach the app with no new store release.

1. Deploy, and check https://explore.pulsus.tech opens.
2. Build the Android package with **PWABuilder** (pwabuilder.com: enter the
   address, choose Android) or Google's **Bubblewrap** (`npx @bubblewrap/cli init
   --manifest https://explore.pulsus.tech/manifest.webmanifest`).
   Package id suggestion: `tech.pulsus.explore`.
3. Upload the package in the Play Console. Under **App integrity → App
   signing**, copy the **SHA-256 certificate fingerprint**.
4. Add `public/.well-known/assetlinks.json` with that fingerprint and redeploy:

   ```json
   [{
     "relation": ["delegate_permission/common.handle_all_urls"],
     "target": { "namespace": "android_app", "package_name": "tech.pulsus.explore",
                 "sha256_cert_fingerprints": ["AA:BB:…"] }
   }]
   ```

   Without it the app still works, but shows a browser address bar.
5. Store listing: privacy policy URL **https://explore.pulsus.tech/privacy**.
   Data safety: only if the user subscribes, it collects the email
   address, for communications; optional; encrypted in transit; not shared;
   deletion on request. No accounts, so no in-app account deletion is needed. Icon:
   `public/icon-512.png`, the Pulsus Platform mark (vector source
   `public/icon.svg`).

© 2026 Tumblehill Holdings LLC.

## IndexNow

IndexNow key (Bing, Yandex and other engines): `6589a70edefc060c8df79e5dc92e2882`,
served from `public/6589a70edefc060c8df79e5dc92e2882.txt`. To resubmit the pages
in `app/sitemap.xml` after a change, run `node scripts/indexnow.mjs explore.pulsus.tech`
from the `pulsus-about` repo.

## Accessibility check

`npm run build && npx next start -p 3879 &` then
`A11Y_BASE=http://localhost:3879 npm run test:a11y` runs axe-core (WCAG 2.0, 2.1 and 2.2,
A and AA) on Explore and its pages, desktop and phone, day and night,
plus a keyboard walk (skip link first, visible focus, no trap). A serious or
critical violation fails it.
