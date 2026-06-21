// Regression guard for the composite-key NUL delimiter. Two places join two fields into one Map/Set
// key with a NUL-char delimiter so distinct pairs never collide:
//   - structural.ts netlistGraph connectivity, keyed on (component, pin)
//   - trivial-recommender.ts BOM aggregation, keyed on (mpn, provider)
// The delimiter must survive as a real NUL character at runtime while staying ASCII in source (written
// as the six-char escape, not a raw NUL byte). If the delimiter is dropped -- `${a}${b}` -- then
// 'R1'+'23' and 'R12'+'3' both become 'R123', a collision that can mask a floating pin or merge BOM
// lines. The third test drives the REAL netlistGraph and FAILS on a delimiter-deleted source.

import { describe, it, expect } from 'vitest';
import { netlistGraph } from '../src/evals/checks/structural';
import { makeCheckContext } from '../src/evals/checks/context';
import { applyRequirementsDefaults } from '../src/shared/models/requirements';
import type { Netlist } from '../src/shared/models/netlist';

const literalKey = (a: string, b: string): string => `${a}\u0000${b}`; // source escape (perl-substituted)
const joinKey = (a: string, b: string): string => `${a}${String.fromCharCode(0)}${b}`; // runtime NUL join
const deletionKey = (a: string, b: string): string => `${a}${b}`; // the bug: no delimiter

describe('composite-key NUL delimiter', () => {
  it('the source delimiter literal is byte-identical to a runtime NUL join', () => {
    expect(literalKey('U1', 'VCC')).toBe(joinKey('U1', 'VCC'));
    expect(literalKey('U1', 'VCC')).toHaveLength(6); // 'U1' + NUL + 'VCC' = 2 + 1 + 3
    expect(literalKey('U1', 'VCC').charCodeAt(2)).toBe(0); // the delimiter is an actual NUL char
  });

  it('delimited keys keep colliding pairs DISTINCT; deletion merges them', () => {
    expect(literalKey('R1', '23')).not.toBe(literalKey('R12', '3')); // delimiter: distinct
    expect(deletionKey('R1', '23')).toBe(deletionKey('R12', '3')); // deletion: COLLIDES (the bug)
  });

  // Code-level proof against the REAL netlistGraph. R12.3 is connected; R1.23 floats. With the
  // delimiter their keys differ; under deletion both are 'R123', so the connected R12.3 masks the
  // floating R1.23 and the violation is MISSED.
  it('netlistGraph catches a floating power pin that collides under deletion (R1.23 vs R12.3)', () => {
    const netlist: Netlist = {
      components: [
        { ref: 'R12', kind: 'resistor', pins: [{ id: '3', name: 'p3', role: 'power' }] },
        { ref: 'R1', kind: 'resistor', pins: [{ id: '23', name: 'p23', role: 'power' }] },
      ],
      nets: [{ name: 'N1', connections: [{ component: 'R12', pin: '3' }] }], // connects R12.3 only; R1.23 floats
    };
    const ctx = makeCheckContext({
      requirements: applyRequirementsDefaults({}),
      bom: { lines: [] },
      netlist,
      parts: new Map(),
    });
    const result = netlistGraph(ctx);
    expect(result.status).toBe('violated'); // under deletion this returns 'satisfied' (collision masks it)
    expect(result.detail).toContain('R1.23');
  });
});
