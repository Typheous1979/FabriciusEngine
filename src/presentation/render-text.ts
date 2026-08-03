// Plain-text renderer for a RecommendationResult — the CLI's artifact view AND the adversary-judged
// surface. Produces a readable parts list + wiring, never a JSON dump. Section order, headings, and
// verdict wording MIRROR the web design-result screen: both consume the ONE canonical presentation
// model (./presentation-model), so the two surfaces cannot drift and NO derivation lives here — this
// file is pure text LAYOUT over the model. Output is BYTE-IDENTICAL to the pre-model renderer (locked
// by the inline snapshot in tests/presentation-render-text.test.ts): the model carries strictly the
// same derivations this file used to inline. The web additionally renders the not-checked ceiling;
// this text surface deliberately does not (append here would shift the adversary-judged bytes).

import type { RecommendationResult } from '../modules/recommend/recommender';
import { designPresentationModel } from './presentation-model';

const INDENT = '  ';

/** Render a RecommendationResult as plain text. Pure: no IO, no color, no side effects. */
export function renderArtifactText(result: RecommendationResult): string {
  const m = designPresentationModel(result);
  const lines: string[] = [];

  // 1. Bill of Materials — a readable parts list.
  lines.push('Bill of Materials');
  if (m.parts.length === 0) {
    lines.push(`${INDENT}(no parts)`);
  } else {
    for (const line of m.parts) {
      lines.push(`${INDENT}${line.quantity}× ${line.mpn} (${line.provider}) — ${line.role}`);
    }
  }
  // Honest-aggregate note (#2): present on the model exactly when a multi-unit part is wired once.
  if (m.multiUnitNote !== undefined) {
    lines.push(`${INDENT}${m.multiUnitNote}`);
  }

  // 2. Coverage — requested capabilities with no matching catalog part: OMITTED, never substituted (#1).
  if (m.omitted.length > 0) {
    lines.push('');
    lines.push(m.headings.omitted);
    for (const unmet of m.omitted) {
      lines.push(`${INDENT}- ${unmet.request}: ${unmet.reason}`);
    }
  }

  // 2b. Unaccounted io (#42 Part 2a) — declared io counts nothing selected accounts for. Shown only
  //     when non-empty; the per-line wording carries the declared-not-asserted two-sidedness (#24).
  if (m.unaccountedIo.length > 0) {
    lines.push('');
    lines.push(m.headings.unaccountedIo);
    for (const line of m.unaccountedIo) {
      lines.push(`${INDENT}- ${line.request}: ${line.reason}`);
    }
  }

  // 2c. In-conversation honesty (#56) — the model applies the operator-ratified dedup (a value already
  //     surfaced as a coverage line renders exactly once).
  if (m.unrepresentable.length > 0 || (m.designNotes !== undefined && m.designNotes !== '')) {
    lines.push('');
    lines.push(m.headings.unrepresentable);
    for (const v of m.unrepresentable) {
      lines.push(`${INDENT}- ${v}${m.headings.unrepresentableSuffix}`);
    }
    if (m.designNotes) {
      lines.push(`${INDENT}${m.headings.designNotesLabel}${m.designNotes}`);
    }
  }

  // 3. Wiring suggestion — the standing honest-framing line AND the nets, cohering under one heading so
  //    the wiring reads as the suggestion it is, not as the output of the structural checks below.
  lines.push('');
  lines.push('Wiring suggestion');
  lines.push(m.disclaimers.unverified);
  if (m.connections.length === 0) {
    lines.push(`${INDENT}(no connections)`);
  } else {
    for (const net of m.connections) {
      lines.push(`${INDENT}${net.name}: ${net.pins}`);
    }
  }

  // 3b. Power connections not generated (#22, fail-closed power safety) — withheld ties, surfaced.
  //     Conservation (P1): a withheld tie is surfaced here, never silently dropped.
  if (m.withheldPower.length > 0) {
    lines.push('');
    lines.push(m.headings.withheldPower);
    for (const w of m.withheldPower) {
      lines.push(`${INDENT}- ${w.endpoint}: ${w.reason}; connection not generated.`);
    }
  }

  // 3c. Power-chain scope note (#68 slice 1) — present ONLY on engaged shapes, so every legacy
  //     render stays byte-identical. Voltage compatibility is stated as exactly that, nothing more.
  if (m.powerChainNote !== undefined) {
    lines.push('');
    lines.push(m.powerChainNote);
  }

  // 3d. Audio output (#68/#85 slice 2) — present ONLY on audio-engaged shapes (legacy renders stay
  //     byte-identical). The resolved relationships are catalog comparisons; the capability boundary
  //     and the audio not-checked ceiling render unconditionally with the block.
  if (m.audio !== undefined) {
    lines.push('');
    lines.push(m.audio.heading);
    if (m.audio.resolved !== undefined) {
      lines.push(`${INDENT}${m.audio.resolved.amplifier}`);
      lines.push(`${INDENT}${m.audio.resolved.speaker}`);
      lines.push(`${INDENT}Signal path: ${m.audio.resolved.signalPath}`);
      lines.push(`${INDENT}${m.audio.resolved.speakerImpedance}`);
      lines.push(`${INDENT}${m.audio.resolved.supplyRelationship}`);
      lines.push(`${INDENT}${m.audio.resolved.outputPowerRelationship}`);
      for (const s of m.audio.resolved.supportComponents) {
        lines.push(`${INDENT}${s}`);
      }
      for (const c of m.audio.resolved.controlStates) {
        lines.push(`${INDENT}${c}`);
      }
    } else {
      for (const line of m.audio.unresolved) {
        lines.push(`${INDENT}- ${line}`);
      }
    }
    lines.push(`${INDENT}${m.audio.capabilityNote}`);
    lines.push(`${INDENT}${m.audio.notCheckedNote}`);
  }

  // 3(final). Structural checks — tier-labeled verdicts in the shared honesty wording (ADR-0014),
  //    rendered LAST so the wiring above is never read as the output of these checks.
  lines.push('');
  lines.push(m.headings.checks);
  lines.push(m.disclaimers.checks);
  if (m.checks.length === 0) {
    lines.push(`${INDENT}(no checks run)`);
  } else {
    for (const check of m.checks) {
      lines.push(`${INDENT}- ${check.tierLabel} check — ${check.scope}: ${check.statusWord}`);
    }
  }

  return lines.join('\n');
}
