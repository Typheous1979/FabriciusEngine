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

## Evidence (2026-06-15, from official docs)
- **Octopart/Nexar (GraphQL Supply API):** specs as `specs { attribute{name} value displayValue unitsName }`;
  sparse ("not every component will have every attribute"); OAuth2 client-credentials; free evaluation
  tier (~1000 matched parts/mo); ToS: "no cached data > 24h" (applicability to specs unconfirmed).
- **Digi-Key (Product Information V4):** `Parameters: [{ParameterId, ParameterText, ValueText, ...}]`;
  values are unit-bearing strings; within-category reliable, cross-category sparse; OAuth2; **free
  Sandbox tier with fabricated data**; User Agreement §5.1(e) prohibits using data to build your own DB.
- **Mouser (Search API v2):** `ProductAttributes: [{AttributeName, AttributeValue}]`; sparse/often empty;
  free API key; terms prohibit caching/storing Mouser content.

## Consequences
- A normalization layer (`modules/search/normalize`) is required; deterministic checks must handle "unknown".
- CI fixtures are synthetic shape-replicas, not committed dumps of proprietary responses.
- A persisted parts database is **out of scope** for v1 AND the scaling phase. Before ANY production
  persistence of provider data, distributor ToS must be cleared with the human (HARD-GATE).
