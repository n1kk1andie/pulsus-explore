// The Explore layers: finished, anonymous aggregates built by Pulsus and
// copied here (npm run sync-data). Only totals by region and size; no
// institution's identity or figures, and none of the method that read them.
// Operational Health is the same: medians by country, sector and US state, from
// complaints data and FDIC filings, scored by a public formula (lib/atlas/operational.ts,
// scripts/operational). The scores by name are built for Pulsus Platform only and
// never reach this app.

import usBanks from "./data/us-banks.json";
import euBanks from "./data/eu-banks.json";
import coBanks from "./data/co-banks.json";
import brBanks from "./data/br-banks.json";
import brCreditCoops from "./data/br-credit-coops.json";
import usCreditUnions from "./data/us-credit-unions.json";
import coInsurers from "./data/co-insurers.json";
import euInsurers from "./data/eu-insurers.json";
import usGovernment from "./data/us-government.json";
import usHospitals from "./data/us-hospitals.json";
import caInsurers from "./data/ca-insurers.json";
import ukGovernment from "./data/uk-government.json";
import operational from "./data/operational.json";
import type { OpsPublic } from "./operational";
import { withLimited, type AtlasLayer } from "./layers";
import { LAYERS } from "./catalog";
import { exploreAt, type ExploreData } from "./explore";
import { normStageData } from "./stages";

const BY_ID: Record<string, unknown> = {
  "us-banks": usBanks, "eu-banks": euBanks, "co-banks": coBanks, "br-banks": brBanks, "br-credit-coops": brCreditCoops,
  "us-credit-unions": usCreditUnions, "co-insurers": coInsurers, "eu-insurers": euInsurers, "us-government": usGovernment, "us-hospitals": usHospitals,
  "ca-insurers": caInsurers, "uk-government": ukGovernment,
};

// Groups of 10–19 are opened here, on the server, as limited samples; 1–9 keep only their count.
// Stage keys are read through normStageData: the layers are synced from Pulsus Ops, which may still write the fifth stage's
// old key ("Turnaround"); Explore reads it as "Renewal" (lib/atlas/stages.ts).
export const ALL_LAYERS: AtlasLayer[] = LAYERS.map((d) => normStageData(BY_ID[d.id] as AtlasLayer)).filter(Boolean).map(withLimited);

/** Everyone gets everything: Explore is free and needs no account. */
export const exploreData = (): ExploreData => exploreAt(ALL_LAYERS, "full");

/** Operational Health: anonymous medians only, by country and sector, and US banks by state; and US banks' Organisational
 *  Health (momentum minus disorder) as medians and state counts by place. No institution is named. */
export const opsData = () => { const o = normStageData(operational as unknown as OpsPublic); return { built: o.built, groups: o.groups, usBanks: o.usBanks, org: o.org }; };
