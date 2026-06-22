// Synthetic fixture parts. These replicate the documented SHAPE of distributor responses (sparse
// attribute lists of unit-bearing strings) WITHOUT committing verbatim proprietary data (ADR-0006).
// `value`/`unit` are intentionally absent here — the provider computes them via the normalization
// layer, exercising that path in tests.

export interface RawAttribute {
  key: string;
  label: string;
  rawValue: string;
  displayValue?: string;
}

export interface RawPart {
  mpn: string;
  manufacturer: string;
  description: string;
  category: string;
  datasheetUrl?: string;
  providerPartId: string;
  attributes: RawAttribute[];
}

export const FIXTURE_PARTS: RawPart[] = [
  {
    mpn: 'DHT22',
    manufacturer: 'Aosong',
    description: 'DHT22 temperature and humidity sensor module',
    category: 'Temperature & Humidity Sensors',
    providerPartId: 'fx-dht22',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V' },
      { key: 'interface', label: 'Interface', rawValue: 'Single-wire' },
      { key: 'package', label: 'Package / Case', rawValue: 'Module' },
    ],
  },
  {
    mpn: 'ESP32-WROOM-32',
    manufacturer: 'Espressif',
    description: 'ESP32 Wi-Fi + BLE microcontroller module',
    category: 'RF Microcontrollers',
    providerPartId: 'fx-esp32',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V' },
      { key: 'wifi', label: 'Wi-Fi', rawValue: 'Yes' },
      { key: 'package', label: 'Package / Case', rawValue: 'Module' },
    ],
  },
  {
    mpn: 'CF14JT220R',
    manufacturer: 'Stackpole',
    description: '220 ohm 1/4W through-hole resistor',
    category: 'Through Hole Resistors',
    providerPartId: 'fx-r220',
    attributes: [
      { key: 'resistance', label: 'Resistance', rawValue: '220 Ohms' },
      { key: 'power', label: 'Power (Watts)', rawValue: '0.25 W' },
      { key: 'tolerance', label: 'Tolerance', rawValue: '±5%' },
      { key: 'package', label: 'Package / Case', rawValue: 'Axial' },
    ],
  },
  {
    mpn: 'WP7113ID',
    manufacturer: 'Kingbright',
    description: '5mm red LED, through hole',
    category: 'LED Indication',
    providerPartId: 'fx-led-red',
    attributes: [
      { key: 'forward_voltage', label: 'Voltage - Forward (Vf)', rawValue: '2.0 V' },
      { key: 'forward_current', label: 'Current - Test', rawValue: '20 mA' },
      { key: 'package', label: 'Package / Case', rawValue: 'Through Hole' },
    ],
  },
  {
    // Synthetic temperature-ONLY sensor (M2 redesign, decision-2 fixture). Distinct from the DHT22
    // temp+humidity part: used as the negative control for job-fitness (swap it in for a humidity tag).
    mpn: 'DS18B20',
    manufacturer: 'Maxim',
    description: 'DS18B20 1-Wire digital temperature sensor',
    category: 'Temperature Sensors',
    providerPartId: 'fx-ds18b20',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V' },
      { key: 'interface', label: 'Interface', rawValue: '1-Wire' },
      { key: 'package', label: 'Package / Case', rawValue: 'TO-92' },
    ],
  },
  {
    // Synthetic relay-MODULE fixture (decision-2 shape-replica). Modeled as a MODULE with an integrated
    // driver (transistor + flyback diode + optocoupler), NOT a bare coil: a bare relay coil cannot be
    // driven directly from a 3.3 V GPIO (coil current exceeds GPIO source; inductive kickback needs a
    // flyback diode). The module exposes a logic-level IN a GPIO drives directly, plus VCC/GND and the
    // switched contacts. 3.3 V supply so it matches a 3.3 V rail (constraint-supply-rail). The structural
    // oracle CANNOT enforce the module-vs-bare-coil safety choice — see JOURNAL / ADR-0014 safety pack.
    mpn: 'RELAY-1CH-3V3-MOD',
    manufacturer: 'Generic',
    description: '1-channel 3.3 V-logic relay module with integrated driver + flyback diode',
    category: 'Relay Modules',
    providerPartId: 'fx-relay-1ch',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V' },
      { key: 'channels', label: 'Channels', rawValue: '1' },
      { key: 'package', label: 'Package / Case', rawValue: 'Module' },
    ],
  },
];
