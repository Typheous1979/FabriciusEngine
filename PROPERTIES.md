# PROPERTIES — ratified Layer 1 invariants (M7, automated verification)

Contract file: WRITE-LOCKED, operator-authored (the property-statement registry — an exam, like evals/).
Loop-writable test code in tests/properties/ EXECUTES these statements; a property test may not cite an
ID that does not appear here (enforced by the registry meta-test). Each property quantifies over ANY
schema-valid Requirements input, generated seeded and reproducible (committed seed; failures print the
seed and the shrunk minimal counterexample).

## P1 — Conservation
Nothing requested is ever silently absent. For every schema-valid Requirements:
- Every requested function tag is fulfilled by a BOM part whose category is in the tag's allowed-category
  set, OR surfaced as a coverage line, OR provided by the selected MCU family per MCU_INTRINSIC_TAGS.
- A requested microcontroller (family other than 'none', or a named mcu.part) is resolved in the BOM or
  surfaced in coverage; a named part with no exact catalog match is surfaced even when a family-level
  alternative is selected (omitted or substituted — never silent).
- Every nonzero audited io count is accounted for by a selected consumer, folded into an unfulfilled
  mapped tag's coverage line, surfaced as an unaccounted-io line, or exempt by the ratified tables
  (uart: MCU-intrinsic; i2c: surfaced by its own rule). Scope: this clause is attribution-blind
  (zero-vs-nonzero) — cross-tag count absorption is #50's open decision, not a P1 violation.

## P2 — Oracle safety
recommend() never throws on any schema-valid Requirements: it resolves, and the emitted BOM and netlist
are schema-valid artifacts.

## P3 — Claim integrity
Every surfaced line renders from the ratified honesty vocabulary: every claim status is one of
satisfied / violated / unknown (rendered only via CLAIM_STATUS_WORD); no claim, coverage line, or
unaccounted-io line carries an empty request, reason, or scope; renderArtifactText() never throws on any
recommend() output.
