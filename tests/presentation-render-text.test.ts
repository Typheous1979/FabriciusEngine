// The plain-text artifact renderer (the CLI's view) must carry the ADR-0014 honesty invariant: a claim
// verdict is "met / not met / not determined", NEVER a bare checkmark, "passed", or "validated". The
// phrasing comes from the SINGLE source of truth (src/presentation/honesty.ts) shared with the React
// artifact view, so the terminal and the screen cannot drift. This test pins both the framing (inline
// snapshot, for eyeballing) AND the invariant (explicit negative assertions, which a snapshot alone
// would not enforce — a careless future edit could re-introduce "✓ passed" and silently update a snapshot).

import { describe, it, expect } from 'vitest';
import { renderArtifactText } from '../src/presentation/render-text';
import {
  CLAIMS_HEADING,
  CLAIMS_DISCLAIMER,
  UNVERIFIED_SUGGESTION,
  UNACCOUNTED_IO_HEADING,
} from '../src/presentation/honesty';
import type { RecommendationResult } from '../src/modules/recommend/recommender';

// A representative I²C-OLED result covering ALL THREE claim statuses (satisfied / violated / unknown).
const result: RecommendationResult = {
  bom: {
    lines: [
      { mpn: 'ESP32-WROOM-32', provider: 'fixture', quantity: 1, role: 'microcontroller' },
      { mpn: 'OLED-096-I2C', provider: 'fixture', quantity: 1, role: 'OLED display' },
      { mpn: 'CF14JT220R', provider: 'fixture', quantity: 2, role: 'I²C bus pull-up' },
    ],
  },
  netlist: {
    components: [],
    nets: [
      {
        name: 'VCC',
        connections: [
          { component: 'U1', pin: 'VCC' },
          { component: 'DS1', pin: 'VCC' },
          { component: 'R1', pin: '1' },
          { component: 'R2', pin: '1' },
        ],
      },
      {
        name: 'I2C1_SDA',
        connections: [
          { component: 'U1', pin: 'SDA1' },
          { component: 'DS1', pin: 'SDA' },
          { component: 'R1', pin: '2' },
        ],
      },
      {
        name: 'GND',
        connections: [
          { component: 'U1', pin: 'GND' },
          { component: 'DS1', pin: 'GND' },
        ],
      },
    ],
  },
  claims: [
    {
      verifierId: 'netlist-graph',
      tier: 'structural',
      status: 'satisfied',
      scope: 'no dangling refs; no floating power/GND pin',
    },
    {
      verifierId: 'pullup-present',
      tier: 'structural',
      status: 'violated',
      scope: 'I²C bus declared but no pull-up to VCC found',
    },
    {
      verifierId: 'max-current',
      tier: 'structural',
      status: 'unknown',
      scope: 'current draw not in catalog',
    },
  ],
  coverage: [],
  // #42 Part 2a intent-preserving update: RecommendationResult gained the required `unaccountedIo`
  // sibling; empty here — this fixture's intent (claims rendering) is unchanged, and the empty case
  // doubles as the omits-when-empty lock below.
  unaccountedIo: [],
};

describe('renderArtifactText — legible artifact with ADR-0014 honesty framing', () => {
  it('renders BOM, wiring, and tier-labeled structural checks (snapshot for eyeballing)', () => {
    expect(renderArtifactText(result)).toMatchInlineSnapshot(`
      "Bill of Materials
        1× ESP32-WROOM-32 (fixture) — microcontroller
        1× OLED-096-I2C (fixture) — OLED display
        2× CF14JT220R (fixture) — I²C bus pull-up

      Wiring suggestion
      Unverified suggestion — not an electrically-checked schematic.
        VCC: U1.VCC — DS1.VCC — R1.1 — R2.1
        I2C1_SDA: U1.SDA1 — DS1.SDA — R1.2
        GND: U1.GND — DS1.GND

      Structural wiring checks (not a safety review)
      These are structural checks only — not an electrical-correctness or safety check.
        - Structural check — no dangling refs; no floating power/GND pin: met
        - Structural check — I²C bus declared but no pull-up to VCC found: not met
        - Structural check — current draw not in catalog: not determined"
    `);
  });

  it('uses the shared honesty phrasing (one source of truth), not re-typed', () => {
    const out = renderArtifactText(result);
    expect(out).toContain(CLAIMS_HEADING);
    expect(out).toContain(CLAIMS_DISCLAIMER);
    expect(out).toContain(UNVERIFIED_SUGGESTION);
    // all three verdict words present, covering satisfied / violated / unknown
    expect(out).toContain(': met');
    expect(out).toContain(': not met');
    expect(out).toContain(': not determined');
  });

  it('is a legible parts list + wiring, not a JSON dump', () => {
    const out = renderArtifactText(result);
    expect(out).toContain('1× ESP32-WROOM-32 (fixture) — microcontroller');
    expect(out).toContain('2× CF14JT220R (fixture) — I²C bus pull-up');
    expect(out).toContain('VCC: U1.VCC — DS1.VCC — R1.1 — R2.1'); // net as "name: comp.pin — comp.pin"
    expect(out).not.toContain('{'); // no object/JSON braces
  });

  it('a verdict is NEVER a bare checkmark, "passed", "validated", or "failed" (ADR-0014)', () => {
    const out = renderArtifactText(result);
    expect(out).not.toMatch(/passed/i);
    expect(out).not.toMatch(/validated/i);
    expect(out).not.toContain('✓');
    expect(out).not.toContain('✔');
    expect(out).not.toContain('failed');
  });
});

// #42 Part 2a: the unaccounted-io section — declared io counts nothing selected accounts for. Heading
// sourced from honesty.ts (never re-typed) and the section renders ONLY when non-empty, mirroring the
// coverage block. The counts are extraction-DECLARED, never asserted as truth (#24) — the line wording
// carries that two-sidedness.
describe('renderArtifactText — unaccounted io (#42 Part 2a)', () => {
  it('renders the section under the shared honesty heading when lines exist', () => {
    const withAudit: RecommendationResult = {
      ...result,
      unaccountedIo: [
        {
          field: 'analogIn',
          declared: 3,
          request: '3 analog inputs (from the conversation)',
          reason:
            'no part in this list uses an analog input — if you asked for knobs, sliders, or plain-voltage sensors, they are missing here; if you did not, this may be over-counted',
        },
      ],
    };
    const out = renderArtifactText(withAudit);
    expect(out).toContain(UNACCOUNTED_IO_HEADING);
    expect(out).toContain(
      '- 3 analog inputs (from the conversation): no part in this list uses an analog input',
    );
  });

  it('omits the section entirely when empty (the base result)', () => {
    expect(renderArtifactText(result)).not.toContain(UNACCOUNTED_IO_HEADING);
  });
});
