// Netlist — netlist-SHAPED, not EDA-complete (ADR-0002). Components, pins, pin roles, nets only.
// No footprints, packages/layout, net classes, or electrical-type modeling. Schema-validity is a
// STRUCTURAL gate; semantic correctness is the eval harness's job.

export const PIN_ROLES = ['power', 'GND', 'GPIO', 'passive', 'signal'] as const;
export type PinRole = (typeof PIN_ROLES)[number];

export interface Pin {
  id: string;
  name: string;
  role: PinRole;
}

export interface NetlistComponent {
  ref: string; // e.g. "U1", "R1", "D1"
  kind: string; // e.g. "mcu", "resistor", "led"
  mpn?: string;
  provider?: string;
  pins: Pin[];
}

export interface NetConnection {
  component: string; // references NetlistComponent.ref
  pin: string; // references Pin.id
}

export interface Net {
  name: string;
  connections: NetConnection[];
}

export interface Netlist {
  components: NetlistComponent[];
  nets: Net[];
}

export const netlistSchema = {
  $id: 'fabricius:netlist',
  type: 'object',
  additionalProperties: false,
  required: ['components', 'nets'],
  properties: {
    components: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['ref', 'kind', 'pins'],
        properties: {
          ref: { type: 'string', minLength: 1 },
          kind: { type: 'string' },
          mpn: { type: 'string' },
          provider: { type: 'string' },
          pins: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'name', 'role'],
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                role: { enum: [...PIN_ROLES] },
              },
            },
          },
        },
      },
    },
    nets: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'connections'],
        properties: {
          name: { type: 'string' },
          connections: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['component', 'pin'],
              properties: {
                component: { type: 'string' },
                pin: { type: 'string' },
              },
            },
          },
        },
      },
    },
  },
};
