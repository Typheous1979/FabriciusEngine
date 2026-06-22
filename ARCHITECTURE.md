# Fabricius Engine — Architecture (v1)
_Status: active · Last updated: 2026-06-15_

> Durable contract, read-only to the loop. Module boundaries and data-model shapes here are binding.

## Shape
Modular monolith. TypeScript end-to-end (Node backend + React frontend). Single test/CI surface (one
runner). Clean module interfaces sized for *possible* future service extraction — but v1 builds **no**
distribution/RPC/serialization scaffolding (SPEC §4 non-goal).

## The central seam (ADR-0001)
Conversation and recommendation are separate units joined by a typed `Requirements` object:
- `ConversationModule: (transcript) => Requirements` — extraction tested on frozen transcripts by
  equality/containment (no LLM judge).
- `Recommender: (Requirements, catalog) => { bom: BillOfMaterials, netlist: Netlist, claims: ValidationClaim[] }`
  — a near-pure function; the eval target. Reasons in prose first, then serializes to schema (ADR-0010).
  `claims` is the **validation seam** (ADR-0014): each claim is produced by running the shared `checks/`
  layer over the emitted artifact. v1 carries a single tier (`'structural'`); the field is the
  tier-labeled slot where deeper verifiers attach later. It is **structural-only** and never implies
  electrical correctness (ADR-0013 §10; SPEC §4).

## Modules
- `modules/conversation` — drives the dialogue, extracts `Requirements`.
- `modules/search` — `ComponentSearchProvider` adapter + a **normalization layer** (below).
- `modules/recommend` — the recommender.
- `shared/models` — data models + JSON-schema validators, and the **`PartCategory` controlled
  vocabulary** (`part-category.ts`: `PartCategory` / `PART_CATEGORIES`, the `CATEGORY_TO_ENUM`
  normalization of `Part`'s free-text `category`, `partCategoryOf`, and the `FUNCTION_ALLOWED_CATEGORIES`
  function→category map). It is a model/vocabulary, **not** a check — it depends only on `Part` +
  `FunctionTag` — and both `checks/` (job-fitness) and `modules/` (catalog-driven selection) consume it
  downward. Relocated from `src/checks/` (ADR-0014; M4 prereq).
- `shared/llm` — `LlmClient` interface.
- `checks` (`src/checks/`) — **shared deterministic verification layer**: the structural +
  decidable-physics rule checks (graph/topology, job-fitness, supply-rail, …) and the typed,
  sparsity-safe Part-attribute accessor (`checks/attr/`). A peer of `shared/`, relocated from
  `src/evals/checks/` + `src/evals/attr/` (ADR-0014). The `PartCategory` vocabulary that `job-fitness`
  uses now lives one layer lower in `shared/models/` (it is a model, not a check); `checks/` imports it
  downward. **Both `modules/` (the product — the validation seam runs these checks over the emitted
  artifact) and `evals/` (the harness — scores with them) depend DOWNWARD on `checks/`.** This direction
  RESOLVES the would-be product→harness import inversion (the recommender must never reach up into the
  `evals/` namespace); it does not create one.
- `server` — thin Node API binding the modules.
- `web` — minimal React chat + artifact view (M1).
- `evals` — harness runner + data (evals/README.md); the rule checks no longer live here — it now
  consumes the shared `checks/` layer.

## Interface contracts (all have fixture/mock impls; tests never touch live API/creds)
- `ComponentSearchProvider` — `search(query): Promise<Part[]>`, `getByMpn(mpn): Promise<Part | null>`,
  `searchByCategory(category: PartCategory): Promise<Part[]>`. The third is the **M4 structured category
  query** (ADR-0014): an EXACT controlled-`PartCategory` match — it normalizes each Part's free-text
  `category` through the shared `shared/models/part-category` vocabulary, NOT a substring match — and is
  **additive** to the free-text `search` and `getByMpn`. It is the capability that lets selection be
  driven by the controlled vocabulary instead of free-text (catalog-driven selection, M5).
- `LlmClient` — provider-agnostic chat/completion + a structured-output call (used only at serialization).
- `Recommender` — `recommend(req: Requirements, provider: ComponentSearchProvider): Promise<{bom, netlist, claims}>`,
  where `claims: ValidationClaim[]` and `ValidationClaim = { verifierId: string; tier: 'structural';
  status: 'satisfied' | 'violated' | 'unknown'; scope: string }` (ADR-0014 validation seam; tier-labeled,
  structural-only in v1).
- `ConversationModule` — `extract(transcript): Requirements`.

## Data models (frozen in M0; validators in `shared/models`)

### Part — informed by the M0 realism check (ADR-0006)
Real distributor APIs (Octopart/Nexar, Digi-Key, Mouser) **do not** return typed numeric spec fields.
They return a **generic attribute list** of unit-bearing strings, **sparsely populated per category**.
Therefore:
```
Part = {
  mpn: string                 // manufacturer part number
  manufacturer: string
  description: string
  category: string
  datasheetUrl?: string
  provider: string            // which adapter produced this
  providerPartId: string
  attributes: ParametricAttribute[]   // raw, provider-shaped specs
}
ParametricAttribute = {
  key: string                 // normalized slug, e.g. "supply_voltage"
  label: string               // provider label, e.g. "Voltage - Supply"
  rawValue: string            // unit-bearing string, e.g. "3.3 V"
  value: number | string | boolean | null   // normalized; null if unparseable/absent
  unit: string | null         // e.g. "V"
  displayValue: string
}
```
A **normalization layer** (`modules/search/normalize`) parses unit-bearing strings → typed `value`+`unit`.
Typed access is via helpers (e.g. `numericAttr(part, "supply_voltage")`), never assumed present.
**Sparsity is first-class**: any spec may be absent; consumers must distinguish "unknown" from "violates".

### Requirements (ADR-0003) — typed/enumerated; only `notes` is free text and is excluded from
assertions/scoring:
```
Requirements = {
  projectType: 'sensor-logger'|'actuator-control'|'indicator-display'|'power-supply'|'data-comm'|'audio'|'robotics'|'other'
  mcu: { family: 'esp32'|'esp8266'|'rp2040'|'atmega328-arduino'|'stm32'|'none'|'other', part?: string }
  supply: { railVolts: number, source: 'usb'|'battery'|'mains-adapter'|'unspecified' }
  io: { digitalIn: int, digitalOut: int, analogIn: int, pwmOut: int, i2c: int, spi: int, uart: int }   // default 0
  functions: Array<'temperature'|'humidity'|'soil-moisture'|'motion-pir'|'distance'|'light'|'display-oled'|'display-led'|'button'|'relay'|'motor-dc'|'motor-servo'|'buzzer'|'rtc'|'sd-storage'|'wifi'|'ble'|...>
  constraints: Array<
      {kind:'budget', maxUsd:number}
    | {kind:'battery-powered', value:boolean}
    | {kind:'max-current-ma', value:number}
    | {kind:'through-hole-only', value:boolean}
    | {kind:'form-factor', value:string}
  >
  notes?: string              // human-readable only; NOT asserted, NOT scored
}
```
Exact enum members are finalized in M0 alongside the realism check + the initial archetype list.
`unspecified`/`none`/empty are first-class values (the dialogue may not pin everything).

### Netlist (ADR-0002) — components, pins, pin roles `{power|GND|GPIO|passive|signal}`, nets.
Netlist-shaped, **NOT EDA-complete**: no footprints, packages/layout, net classes, or electrical-type
modeling. Schema-validity is a **STRUCTURAL** gate only; semantic correctness lives in the harness.

### BillOfMaterials — line items referencing Parts by `(mpn, provider)` + quantity + role-in-design.

## Catalog access model (ADR-0006)
Distributor ToS broadly prohibit persisting their data into an owned database (Digi-Key §5.1(e); Mouser
caching prohibition; Octopart 24h cache limit). Binding for v1 **and** the later scaling phase:
- The catalog is a **live query surface**, not an owned datastore. Do NOT build a persisted parts DB
  from provider data.
- Tests use **synthetic fixtures that replicate the documented response *shape*** (attribute lists,
  unit-bearing strings, sparse fields) — not committed verbatim dumps of proprietary responses.
- The deferred live spike (M4) uses **Digi-Key's sandbox tier** (fabricated data, correct structure) to
  validate the adapter contract without ToS-sensitive content.

## Test/CI topology
One runner (vitest). Lint + typecheck + unit tests per push. Eval harness: smoke subset per push, full
set nightly/on-demand (evals/README.md). **No live API or live credentials in CI, ever** (ADR-0006).
