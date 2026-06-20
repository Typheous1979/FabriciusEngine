// Unit conversion for the value-based checks. The normalizer (modules/search/normalize) canonicalizes
// unit tokens (mA, µA, kΩ, ...); here we reduce a (value, unit) pair to a base SI quantity for
// arithmetic. Returns `undefined` for an unrecognized unit — the caller maps that to `unknown` rather
// than guessing a scale.

/** Convert a current reading to amps. `undefined` if the unit is unrecognized (don't guess). */
export function toAmps(value: number, unit: string | null): number | undefined {
  switch (unit) {
    case 'A':
      return value;
    case 'mA':
      return value / 1e3;
    case 'µA':
      return value / 1e6;
    default:
      return undefined;
  }
}

/** Convert a resistance reading to ohms. A bare number (no unit) is taken as ohms by convention. */
export function toOhms(value: number, unit: string | null): number | undefined {
  switch (unit) {
    case 'Ω':
    case null:
      return value;
    case 'kΩ':
      return value * 1e3;
    case 'mΩ':
      return value / 1e3;
    default:
      return undefined;
  }
}
