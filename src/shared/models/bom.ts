// BillOfMaterials — line items referencing Parts by (mpn, provider) + quantity + role-in-design.

export interface BomLine {
  mpn: string;
  provider: string;
  quantity: number;
  role: string; // role in the design, e.g. "microcontroller", "current-limiting resistor"
}

export interface BillOfMaterials {
  lines: BomLine[];
}

export const bomSchema = {
  $id: 'fabricius:bom',
  type: 'object',
  additionalProperties: false,
  required: ['lines'],
  properties: {
    lines: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['mpn', 'provider', 'quantity', 'role'],
        properties: {
          mpn: { type: 'string', minLength: 1 },
          provider: { type: 'string' },
          quantity: { type: 'integer', minimum: 1 },
          role: { type: 'string' },
        },
      },
    },
  },
};
