// JSON-schema validators for the four data models. Validity is a STRUCTURAL gate only; semantic
// correctness is governed by the eval harness (ADR-0002, ADR-0004), not by these validators.

import AjvModule from 'ajv';
import type { ValidateFunction } from 'ajv';
import { requirementsSchema } from './requirements';
import { partSchema } from './part';
import { netlistSchema } from './netlist';
import { bomSchema } from './bom';

// ajv ships a default export; this interop guard works under both native ESM and bundlers.
const Ajv = (AjvModule as unknown as { default?: typeof AjvModule }).default ?? AjvModule;

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const ajv = new Ajv({ allErrors: true, strict: false });

function makeValidator(schema: object): (data: unknown) => ValidationResult {
  const fn: ValidateFunction = ajv.compile(schema);
  return (data: unknown): ValidationResult => {
    const valid = fn(data);
    if (valid) {
      return { valid: true, errors: [] };
    }
    const errors = (fn.errors ?? []).map(
      (e) => `${e.instancePath || '/'} ${e.message ?? ''}`.trim(),
    );
    return { valid: false, errors };
  };
}

export const validateRequirements = makeValidator(requirementsSchema);
export const validatePart = makeValidator(partSchema);
export const validateNetlist = makeValidator(netlistSchema);
export const validateBom = makeValidator(bomSchema);
