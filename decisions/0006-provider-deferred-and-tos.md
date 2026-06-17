# ADR-0006: Provider deferred; fixtures-only; Part shape & catalog access from the M0 realism check
Status: Accepted (2026-06-15)

## Context
The component-data provider was TBD. Tests must never hit a live API or use live credentials. Before
freezing the `Part`/`Requirements` schema we ran a read-only realism check against the official docs of
three providers (Octopart/Nexar, Digi-Key, Mouser).

## Decision
1. **Defer** committing to a live provider. Build v1 against **synthetic fixtures that replicate the
   documented response shape**; the deferred live spike (M4) uses **Digi-Key's sandbox tier** (fabricated
   data, correct structure) — no ToS-sensitive content, no metered cost.
2. `Part` stores a **sparse attribute list of unit-bearing strings** (`ParametricAttribute[]`) plus a
   **normalization layer**; never assume typed numeric spec fields. Sparsity is first-class
   ("unknown" ≠ "violates").
3. Treat the catalog as a **live query surface** — do NOT persist provider data into an owned database.

## Evidence (2026-06-15)
**Method:** review of each provider's **official API documentation + documented sample responses** (and
public schema/Swagger where available). **No live or metered calls were made** — live calls stay gated
to the M4 sandbox spike (HARD-GATE; never in CI). Population reliability below is read from the providers'
documented per-category schemas, not from executed queries. Probe categories considered (the kinds of
parts v1 must resolve): a 3.3 V temperature sensor, a current-limiting resistor, an MCU dev board.

- **Octopart/Nexar (GraphQL Supply API):**
  - Spec container: `specs { attribute { name shortname } value displayValue unitsName }` — name/value/units
    rows keyed by `attribute.shortname`; **no** top-level typed `supplyVoltage`/`package` fields.
  - Real attribute short-names observed in docs: `case_package` ("0805", "SSOP"), `maxoutputvoltage`,
    `capacitance`, `numberofpins`, `rohs` ("Compliant"), `lifecyclestatus`.
  - Population: **sparse** — docs state "Not every component will have every attribute"; cannot filter on
    attribute existence. → voltage/current/package present only where the category defines them.
  - Auth: OAuth2 client-credentials. Free evaluation tier (~1000 matched parts/mo).
  - ToS: "no cached data > 24h"; applicability to *parametric specs* (vs proprietary assets) is unconfirmed.
  - Source: nexar.com support docs (supply sorting/filtering; authorization); octopart-api caching thread.
- **Digi-Key (Product Information V4):**
  - Spec container: `Parameters: [{ ParameterId, ParameterText, ParameterType, ValueId, ValueText }]`;
    `ValueText` is a **unit-bearing display string** (e.g. "±20%", "0805 (2012 Metric)") — must be parsed.
  - Real `ParameterText` names: "Tolerance", "ESR (Equivalent Series Resistance)" (both quoted in a sample
    response); "Voltage - Supply", "Current - Supply", "Package / Case", "Supplier Device Package",
    "Mounting Type" (from Digi-Key's parametric taxonomy — high-confidence, not quoted from a sample).
  - Population: **within-category reliable, cross-category sparse** (a resistor has no "Voltage - Supply").
    No official quantified fill-rate found.
  - Auth: OAuth2 (30-min token). **Free Sandbox tier returns correctly-structured fabricated data** →
    chosen for the M4 spike. ~120 req/min.
  - ToS: User Agreement §5.1(e) prohibits using Data "to update or create your own database"; §9 destroy on
    termination. → no persisted catalog.
  - Source: developer.digikey.com (Product Information V4 / productsearch); api-user-agreement.
- **Mouser (Search API v2):**
  - Spec container (from V2 Swagger): `MouserPart.ProductAttributes: [{ AttributeName, AttributeValue,
    AttributeCost }]`; **no** typed numeric voltage/current/package fields on `MouserPart`.
  - Real `AttributeName` strings could **not** be verified verbatim from a captured response (none found);
    site-facet names ("Voltage - Supply", "Package / Case") are plausible but **unconfirmed** — flagged, not asserted.
  - Population: **sparse / often empty** — multiple developer reports of blank `ProductAttributes`; one
    third-party teardown states the API returns price/availability/datasheet/basic fields but **not** full specs.
  - Auth: free API key (no public sandbox). ~30 req/min, ~1000/day (third-party figures; not officially published).
  - ToS: prohibits caching/recording/storing "any portion of Mouser Content".
  - Source: api.mouser.com V2 Swagger; mouser.com/apiterms.

**Cross-provider conclusion:** none expose typed numeric spec fields; all use sparse attribute lists of
unit-bearing strings → the `Part` attribute-list + normalization design (Decision 2). All three restrict
persisting their data → live query surface, synthetic fixtures, Digi-Key sandbox for M4 (Decisions 1, 3).

## Consequences
- A normalization layer (`modules/search/normalize`) is required; deterministic checks must handle "unknown".
- CI fixtures are synthetic shape-replicas, not committed dumps of proprietary responses.
- A persisted parts database is **out of scope** for v1 AND the scaling phase. Before ANY production
  persistence of provider data, distributor ToS must be cleared with the human (HARD-GATE).
