// Part — shaped by the M0 realism check (ADR-0006). Real distributor APIs return parametric specs
// as a SPARSE, generic attribute list of unit-bearing strings, not typed numeric fields. So a Part
// carries `attributes: ParametricAttribute[]`; typed access goes through the normalization layer
// (modules/search/normalize). Sparsity is first-class: any spec may be absent.

export interface ParametricAttribute {
  key: string; // normalized slug, e.g. "supply_voltage"
  label: string; // provider label, e.g. "Voltage - Supply"
  rawValue: string; // unit-bearing string, e.g. "3.3 V"
  value: number | string | boolean | null; // normalized; null if unparseable/absent
  unit: string | null; // e.g. "V"
  displayValue: string;
}

export interface Part {
  mpn: string;
  manufacturer: string;
  description: string;
  category: string;
  datasheetUrl?: string;
  provider: string; // which adapter produced this
  providerPartId: string;
  attributes: ParametricAttribute[];
}

export const partSchema = {
  $id: 'fabricius:part',
  type: 'object',
  additionalProperties: false,
  required: ['mpn', 'manufacturer', 'description', 'category', 'provider', 'providerPartId', 'attributes'],
  properties: {
    mpn: { type: 'string', minLength: 1 },
    manufacturer: { type: 'string' },
    description: { type: 'string' },
    category: { type: 'string' },
    datasheetUrl: { type: 'string' },
    provider: { type: 'string' },
    providerPartId: { type: 'string' },
    attributes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'label', 'rawValue', 'value', 'unit', 'displayValue'],
        properties: {
          key: { type: 'string' },
          label: { type: 'string' },
          rawValue: { type: 'string' },
          value: { type: ['number', 'string', 'boolean', 'null'] },
          unit: { type: ['string', 'null'] },
          displayValue: { type: 'string' },
        },
      },
    },
  },
};
