// Barrel for the check framework (M2). Re-exports the framework types, the context builder, the
// structural checks, and the registry/runner. Model types used by check authors are re-exported for
// convenience so callers import the check surface from one place.

export * from './types';
export * from './context';
export * from './result';
export * from './units';
export * from '../shared/models/part-category';
export * from './structural';
export * from './value';
export * from './constraint';
export * from './job-fitness';
export * from './rule';
export * from './registry';

export type { Part, ParametricAttribute } from '../shared/models/part';
export type { BillOfMaterials, BomLine } from '../shared/models/bom';
export type { Netlist } from '../shared/models/netlist';
export type { Requirements, FunctionTag } from '../shared/models/requirements';
