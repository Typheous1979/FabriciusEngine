// Recommender — the eval target (ADR-0001). A near-pure function of (Requirements, catalog) that
// produces a BillOfMaterials + Netlist. Per ADR-0010 the implementation reasons in prose first and
// only serializes to schema at the end. v1 defines the contract here; a trivial implementation
// arrives in M1 and quality iteration in M3 (governed by the eval harness).

import type { Requirements, BillOfMaterials, Netlist, UnaccountedIo } from '../../shared/models';
import type { AudioResolved } from '../../checks/audio-chain';
import type { ComponentSearchProvider } from '../search/component-search-provider';

/**
 * A tier-labeled validation claim — the validation seam (ADR-0014). Produced by running the shared
 * `src/checks/` rule layer over the emitted artifact. `tier` is a single-member union (`'structural'`)
 * by design, so adding a tier later is a compiler-tracked change. A claim is STRUCTURAL-only and never
 * asserts electrical correctness or safety (ADR-0013 §10; SPEC §4); the UI must render it alongside the
 * standing "unverified suggestion" disclaimer, with text that names the tier checked.
 */
export interface ValidationClaim {
  verifierId: string; // the check id, e.g. "netlist-graph"
  tier: 'structural';
  status: 'satisfied' | 'violated' | 'unknown';
  scope: string; // what was checked / the verdict detail
}

/**
 * A requested capability the recommender could NOT represent in the catalog — surfaced honestly so the
 * output never silently OMITS or substitutes (the silent-omission defect). A coverage gap is a
 * representability statement, NOT a structural verification verdict, so it is kept OUT of `claims`
 * (ADR-0014 tier-labeled checks) and rendered under its own honest heading. It catches OUTRIGHT OMISSION
 * (a function/MCU with no matching catalog part), not wrong-category SUBSTITUTION upstream (e.g. an LCD
 * mis-tagged `display-oled`) — that needs vocabulary the catalog lacks.
 */
export interface UnmetRequest {
  request: string; // what was asked for, e.g. "rtc (function)" or "microcontroller family atmega328-arduino"
  reason: string; // why it could not be represented, e.g. "no matching part category in the catalog"
}

/**
 * A power connection the recommender withheld because the endpoints' declared voltage domains are
 * deterministically incompatible (#22, fail-closed power safety). Three-valued like every power check:
 * `violated` = a proven mismatch (part voltage known, no compatible rail); `unknown` = the deciding
 * voltage data is absent (never guessed). Like `coverage`, this is a REPRESENTABILITY / honesty
 * surfacing, NOT a structural verification verdict — kept OUT of `claims`, rendered under its own
 * novice-visible heading. It asserts nothing about electrical correctness or safety (ADR-0013 §10;
 * SPEC §4); it records only that a direct tie was NOT generated and what would resolve it.
 */
export interface WithheldPowerConnection {
  source: string; // the declared rail (or a component.pin) that would have supplied power
  sourceVoltage: number[]; // the observed source/rail voltage(s)
  destComponent: string; // destination component ref
  destPin: string; // destination pin id
  destAcceptedVoltage?: number; // the destination's accepted supply voltage, when on record
  status: 'violated' | 'unknown';
  reason: string;
  resolutionKind: 'compatible-rail-required' | 'voltage-data-required';
}

export interface RecommendationResult {
  bom: BillOfMaterials;
  netlist: Netlist;
  claims: ValidationClaim[];
  /**
   * Power connections withheld by the fail-closed power-safety pass (#22). OPTIONAL and OMITTED when
   * empty, so an artifact with no withheld connection serializes byte-identically to the pre-#22 output.
   */
  withheldPower?: WithheldPowerConnection[];
  /** Requested capabilities with no matching catalog part — omitted honestly, never silently or substituted. */
  coverage: UnmetRequest[];
  /**
   * Declared io counts nothing selected accounts for (#42 Part 2a) — the backstop for requirements that
   * arrive ONLY as counts and so bypass the tag-keyed coverage walk. Like `coverage`, a surfacing to the
   * human and NOT a verification verdict (never folded into `claims`; the scored oracle rule is Part 2b,
   * deferred and gated on #24 because the counts are extraction-declared and may be confabulated).
   */
  unaccountedIo: UnaccountedIo[];
  /**
   * The values a failed extraction rejected (#56) — CONVERSATION state, populated at the session seam
   * (generateDesign), never by recommend(): the recommender cannot know them from Requirements. Rendered
   * verbatim under the unrepresentable heading (deduped against coverage — one surfaced limitation
   * renders exactly once).
   */
  unrepresentable?: string[];
  /**
   * Requirements.notes, passed through VERBATIM by recommend() (#56) — the extraction's designated
   * honest landing place for parts no tag can represent (the #47/#49 corrective guidance routes them
   * here). Rendered so the notes promise ("recorded in the design notes") is visible in the deliverable,
   * not just in the conversation.
   */
  designNotes?: string;
  /**
   * The source→rail power-chain verdict (power-chain feasibility; single-sourced in
   * checks/power-chain.ts). Present ONLY when the Requirements carried engaging power-chain data
   * (sourceVolts/transitions) — OMITTED on legacy shapes so their artifacts serialize byte-identically.
   * A non-'satisfied' status means the design's power chain is UNPROVEN OR IMPOSSIBLE: the recommender
   * withholds every direct power tie (defence in depth) and the presentation reports Blocked, never
   * Ready.
   */
  powerChain?: {
    status: 'satisfied' | 'violated' | 'unknown';
    /** Novice-readable unresolved lines (empty when satisfied). */
    unresolved: string[];
  };
  /**
   * The controller→amplifier→speaker audio-chain verdict (#68/#85 slice 2; single-sourced in
   * checks/audio-chain.ts). Present ONLY when the Requirements carried an audio function tag
   * ('speaker' / 'audio-amplifier') — OMITTED on every other shape so legacy artifacts serialize
   * byte-identically. A non-'satisfied' status means NO audio hardware was placed (nothing unsafe
   * exists to withhold); `resolved` carries the exact placed identities when satisfied. A satisfied
   * chain is a catalog voltage/impedance/rated-power claim for a simple controller-generated TONE
   * only — never loudness, fidelity, or music/recorded-audio playback.
   */
  audioChain?: {
    status: 'satisfied' | 'violated' | 'unknown';
    /** Novice-readable unresolved lines (empty when satisfied). */
    unresolved: string[];
    resolved?: AudioResolved;
  };
}

export interface Recommender {
  recommend(requirements: Requirements, provider: ComponentSearchProvider): Promise<RecommendationResult>;
}
