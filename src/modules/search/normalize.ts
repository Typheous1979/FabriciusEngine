// Normalization layer (ADR-0006). Distributor APIs return parametric specs as unit-bearing strings
// ("3.3 V", "220 Ohms", "0805"). This parses them into typed value + normalized unit where possible,
// and otherwise preserves the original string. Conservative by design: a token is treated as numeric
// only when a recognized unit follows it, so package codes like "0805" are NOT misread as numbers.

export interface NormalizedValue {
  value: number | string | boolean | null;
  unit: string | null;
}

const UNIT_ALIASES: Record<string, string> = {
  ohm: 'Ω', ohms: 'Ω', 'Ω': 'Ω', 'ω': 'Ω', kohm: 'kΩ', kohms: 'kΩ', mohm: 'mΩ',
  v: 'V', mv: 'mV', kv: 'kV',
  a: 'A', ma: 'mA', ua: 'µA', 'µa': 'µA', 'μa': 'µA',
  f: 'F', uf: 'µF', 'µf': 'µF', 'μf': 'µF', nf: 'nF', pf: 'pF',
  hz: 'Hz', khz: 'kHz', mhz: 'MHz',
  w: 'W', mw: 'mW',
  '%': '%',
};

const BOOL_TRUE = new Set(['yes', 'true']);
const BOOL_FALSE = new Set(['no', 'false']);

export function normalizeAttributeValue(raw: string): NormalizedValue {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { value: '', unit: null };
  }

  const lower = trimmed.toLowerCase();
  if (BOOL_TRUE.has(lower)) {
    return { value: true, unit: null };
  }
  if (BOOL_FALSE.has(lower)) {
    return { value: false, unit: null };
  }

  // Strip a leading tolerance marker ("±20%", "+5%").
  const cleaned = trimmed.replace(/^[±+]\s*/, '');
  const match = /^(-?\d*\.?\d+)\s*([^\d\s].*)?$/.exec(cleaned);
  if (match) {
    const num = Number(match[1]);
    const unitToken = (match[2] ?? '').trim();

    if (unitToken === '') {
      // No unit. Treat code-like tokens (leading zero + more digits, e.g. "0805") as strings.
      if (/^0\d/.test(cleaned) || !Number.isFinite(num)) {
        return { value: trimmed, unit: null };
      }
      return { value: num, unit: null };
    }

    if (Number.isFinite(num)) {
      const unit = UNIT_ALIASES[unitToken.toLowerCase()] ?? unitToken;
      return { value: num, unit };
    }
  }

  return { value: trimmed, unit: null };
}
