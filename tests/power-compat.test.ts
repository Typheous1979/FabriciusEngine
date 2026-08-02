// Power-connection compatibility predicate (#22, fail-closed power safety). The SINGLE SOURCE of the
// voltage-tolerance decision shared by net emission (serialize) and the supply-rail check — neither may
// re-implement the tolerance logic (binding condition 8). Three-valued, never boolean.

import { describe, it, expect } from 'vitest';
import { assessPowerCompat, candidateRails, SUPPLY_TOLERANCE_V } from '../src/checks/power-compat';

describe('assessPowerCompat — three-valued voltage-domain compatibility with structured evidence', () => {
  it('violated: a 3.3V part against a 5V rail, carrying observed rail + accepted part voltage', () => {
    const a = assessPowerCompat(3.3, [5]);
    expect(a.status).toBe('violated');
    expect(a.railVolts).toEqual([5]);
    expect(a.partVoltage).toBe(3.3);
  });

  it('satisfied: a 3.3V part against a 3.3V rail (within tolerance)', () => {
    expect(assessPowerCompat(3.3, [3.3]).status).toBe('satisfied');
    expect(assessPowerCompat(3.3 + SUPPLY_TOLERANCE_V, [3.3]).status).toBe('satisfied');
  });

  it('unknown: the part voltage is not on record (no guessing — absent data is not satisfied)', () => {
    const a = assessPowerCompat(undefined, [5]);
    expect(a.status).toBe('unknown');
    expect(a.partVoltage).toBeUndefined();
    expect(a.railVolts).toEqual([5]);
  });

  it('satisfied against ANY candidate rail (multi-rail union)', () => {
    expect(assessPowerCompat(3.3, [5, 3.3]).status).toBe('satisfied');
  });

  it('candidateRails unions the primary scalar with any declared rails, positive-only', () => {
    expect(candidateRails({ railVolts: 5, source: 'usb' })).toEqual([5]);
    expect(candidateRails({ railVolts: 0, source: 'unspecified' })).toEqual([]);
    expect(
      candidateRails({ railVolts: 5, source: 'usb', rails: [{ volts: 3.3 }] } as never),
    ).toEqual([5, 3.3]);
  });
});
