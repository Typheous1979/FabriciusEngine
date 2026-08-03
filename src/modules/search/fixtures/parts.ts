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

/**
 * Catalog provenance (#85): retained FIXTURE-SIDE (the catalog source of record), deliberately not
 * serialized onto Part — the runtime consumes attributes; auditors consume this. REQUIRED (test-
 * enforced) for every part carrying power_* capability attributes: electrical evidence without
 * traceable provenance is not evidence.
 */
export interface FixtureProvenance {
  /** The authoritative source document identifier (manufacturer datasheet / product page). */
  sourceDocument: string;
  /** Document revision or version, where the source states one. */
  revision?: string;
  /** When the source was consulted (YYYY-MM-DD). */
  retrievedDate: string;
  /** Never 'machine-suggested' for promoted electrical data (#85 safety rules). */
  evidenceLevel: 'datasheet-verified' | 'manufacturer-documentation' | 'machine-suggested';
  /** The catalog schema version this entry was authored against. */
  schemaVersion: number;
}

export interface RawPart {
  mpn: string;
  manufacturer: string;
  description: string;
  category: string;
  datasheetUrl?: string;
  providerPartId: string;
  attributes: RawAttribute[];
  provenance?: FixtureProvenance;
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
      // Power-source hardware slice (#68): the module's HONEST direct power-input path. The
      // ESP32-WROOM-32 is a MODULE with NO onboard regulator — VDD accepts 3.0–3.6 V, full stop
      // (recommended operating conditions, Espressif datasheet). A claimed "onboard conversion" from
      // any higher source is therefore PROVEN incompatible, never merely unknown. Output rail equals
      // the input rail: this is a direct path, not regulation.
      { key: 'power_input_path', label: 'Power Input Path', rawValue: 'VDD' },
      { key: 'power_input_min', label: 'VDD Input Minimum', rawValue: '3.0 V' },
      { key: 'power_input_max', label: 'VDD Input Maximum', rawValue: '3.6 V' },
      { key: 'power_output_rail', label: 'Supplied Rail', rawValue: '3.3 V' },
      {
        key: 'power_path_evidence',
        label: 'Power Path Evidence',
        rawValue: 'Espressif ESP32-WROOM-32 Datasheet (esp32-wroom-32_datasheet_en, v3.6), Recommended Operating Conditions: VDD33 min 3.0 V / typ 3.3 V / max 3.6 V; direct supply pin 2 (3V3) — the module has no onboard regulator',
      },
      { key: 'wifi', label: 'Wi-Fi', rawValue: 'Yes' },
      { key: 'package', label: 'Package / Case', rawValue: 'Module' },
    ],
    provenance: {
      sourceDocument:
        'Espressif ESP32-WROOM-32 Datasheet, espressif.com/sites/default/files/documentation/esp32-wroom-32_datasheet_en.pdf',
      revision: 'v3.6',
      retrievedDate: '2026-08-03',
      evidenceLevel: 'datasheet-verified',
      schemaVersion: 1,
    },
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
  {
    // Synthetic tactile-pushbutton fixture (decision-2 shape-replica). A passive momentary switch — NO
    // supply_voltage (it has no rail of its own), so constraint-supply-rail is decided by the MCU, not
    // the button. The recommender wires it active-low with an EXPLICIT external pull-up resistor.
    mpn: 'TS-1187A-B',
    manufacturer: 'Generic',
    description: '6mm tactile momentary pushbutton, through-hole',
    category: 'Tactile Switches',
    providerPartId: 'fx-btn-tactile',
    attributes: [
      { key: 'type', label: 'Type', rawValue: 'Tactile, Momentary' },
      { key: 'package', label: 'Package / Case', rawValue: 'Through Hole' },
    ],
  },
  {
    // Synthetic I²C OLED display fixture (decision-2 shape-replica). The canonical 0.96" 128x64 hobbyist
    // OLED, I²C interface. 3.3 V supply so it matches a 3.3 V rail (constraint-supply-rail).
    mpn: 'OLED-096-I2C',
    manufacturer: 'Generic',
    description: '0.96" 128x64 I2C OLED display module (SSD1306-class)',
    category: 'OLED Displays',
    providerPartId: 'fx-oled-096',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V' },
      { key: 'interface', label: 'Interface', rawValue: 'I2C' },
      { key: 'package', label: 'Package / Case', rawValue: 'Module' },
    ],
  },
  {
    // Synthetic I²C character-LCD fixture (#21 vocabulary increment): the hobbyist 16x2 with a PCF8574
    // I²C backpack. Modeled as a 3.3 V-logic module per the synthetic-fixture convention (matches the
    // 3.3 V rail / constraint-supply-rail, like the relay + OLED); a realistic 5 V variant waits on the
    // multi-rail power model (#22).
    mpn: 'LCD1602-I2C',
    manufacturer: 'Generic',
    description: '16x2 character LCD module with I2C backpack (PCF8574-class)',
    category: 'Character LCD Displays',
    providerPartId: 'fx-lcd-1602',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V' },
      { key: 'interface', label: 'Interface', rawValue: 'I2C' },
      { key: 'package', label: 'Package / Case', rawValue: 'Module' },
    ],
  },
  {
    // Synthetic I²C RTC fixture (#21 vocabulary increment): a DS3231-class real-time-clock module.
    // 3.3 V supply so it matches a 3.3 V rail (constraint-supply-rail).
    mpn: 'DS3231-MOD',
    manufacturer: 'Generic',
    description: 'DS3231 real-time clock module, I2C',
    category: 'RTC Modules',
    providerPartId: 'fx-rtc-ds3231',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V' },
      { key: 'interface', label: 'Interface', rawValue: 'I2C' },
      { key: 'package', label: 'Package / Case', rawValue: 'Module' },
    ],
  },
  {
    // Synthetic ATmega328/Arduino-Uno-class MCU board (#30). Modeled as a BOARD (folds in the crystal +
    // regulator + USB, like the relay MODULE convention) so it is directly usable. HONEST 5V logic — the
    // Uno is a 5V part; NOT fudged to 3.3V to match the fixture convention. On the current single-rail
    // model a 5V Uno with 3.3V I2C peripherals trips constraint-supply-rail — the real multi-rail tension
    // #22 addresses; surfaced honestly, not papered here. Resolved via MCU_QUERIES['atmega328-arduino'] =
    // 'atmega328' (a substring of this description only).
    mpn: 'ARDUINO-UNO-R3',
    manufacturer: 'Arduino',
    description: 'Arduino Uno R3 development board (ATmega328P, 5V logic)',
    category: 'Microcontrollers',
    providerPartId: 'fx-arduino-uno',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '5 V' },
      { key: 'package', label: 'Package / Case', rawValue: 'Board' },
    ],
  },
  {
    // Synthetic RP2040/Raspberry-Pi-Pico-class MCU board (#30). 3.3V logic — matches a 3.3V rail and the
    // 3.3V peripheral fixtures, so an RP2040 design is the fully-clean demonstrator. Resolved via
    // MCU_QUERIES['rp2040'] = 'rp2040' (a substring of this description only).
    mpn: 'RASPBERRY-PI-PICO',
    manufacturer: 'Raspberry Pi',
    description: 'Raspberry Pi Pico development board (RP2040, 3.3V logic)',
    category: 'Microcontrollers',
    providerPartId: 'fx-rpi-pico',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V' },
      { key: 'package', label: 'Package / Case', rawValue: 'Board' },
      // Pin/path-specific intrinsic power capability (power-chain feasibility; convention documented
      // in checks/power-chain.ts). ALL FIVE attributes are required for the capability to exist —
      // including the evidence citation — and the range belongs to the NAMED path only: a claim
      // against VBUS or the 3V3 pin never borrows this VSYS data. Values per the Raspberry Pi Pico
      // datasheet ("Powering Pico"): VSYS input 1.8–5.5 V, onboard SMPS produces the 3.3 V rail.
      { key: 'power_input_path', label: 'Power Input Path', rawValue: 'VSYS' },
      { key: 'power_input_min', label: 'VSYS Input Minimum', rawValue: '1.8 V' },
      { key: 'power_input_max', label: 'VSYS Input Maximum', rawValue: '5.5 V' },
      { key: 'power_output_rail', label: 'Onboard Regulator Output', rawValue: '3.3 V' },
      {
        key: 'power_path_evidence',
        label: 'Power Path Evidence',
        rawValue: 'Raspberry Pi Pico datasheet, "Powering Pico": VSYS accepts 1.8-5.5 V; onboard buck-boost SMPS generates the 3.3 V rail',
      },
    ],
    provenance: {
      sourceDocument:
        'Raspberry Pi Pico Datasheet, datasheets.raspberrypi.com/pico/pico-datasheet.pdf, "Powering Pico"',
      retrievedDate: '2026-08-02',
      evidenceLevel: 'datasheet-verified',
      schemaVersion: 1,
    },
  },
  {
    // Increment C (#25 evidence): EC11-class quadrature rotary encoder. A passive electromechanical
    // part — NO supply_voltage (no rail of its own; the tactile-switch precedent), quadrature A/B on
    // two GPIOs (CATEGORY_IO_CONSUMPTION['rotary-encoder'] = digitalIn: 2, entry pre-existing).
    mpn: 'EC11',
    manufacturer: 'ALPS',
    description: 'EC11 rotary encoder, quadrature output, through-hole',
    category: 'Rotary Encoders',
    providerPartId: 'fx-encoder-ec11',
    attributes: [
      { key: 'type', label: 'Type', rawValue: 'Incremental, Quadrature' },
      { key: 'package', label: 'Package / Case', rawValue: 'Through Hole' },
    ],
  },
  {
    // Increment C (#25 evidence): active buzzer MODULE with logic-level drive (the relay-module
    // convention: driver folded into the part, a GPIO drives IN directly). 3.3 V supply so it
    // matches a 3.3 V rail (constraint-supply-rail).
    mpn: 'BUZZER-3V3-ACT',
    manufacturer: 'Generic',
    description: 'Active magnetic buzzer module, 3.3 V logic drive',
    category: 'Buzzers',
    providerPartId: 'fx-buzzer-act',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V' },
      { key: 'type', label: 'Type', rawValue: 'Active, Magnetic' },
      { key: 'package', label: 'Package / Case', rawValue: 'Module' },
    ],
  },
  {
    // Increment C (#25 evidence), OPERATOR REVERSAL: the HC-SR04 by name — two brief-pool personas ask
    // for it, and function parts have no substitution-declaration mechanism (unlike mcu.part), so a
    // different brand would be a silent substitution (#21/#72 class). HONEST 5 V supply — on 3.3 V
    // builds constraint-supply-rail fires "not met" (the tracked #23 exposure); the ECHO pin is 5 V
    // logic and needs a divider/level shifter on 3.3 V MCUs (a constraint no v1 check models).
    mpn: 'HC-SR04',
    manufacturer: 'Generic',
    description: 'HC-SR04 ultrasonic distance sensor module (5V, TRIG/ECHO)',
    category: 'Distance Sensors',
    providerPartId: 'fx-hcsr04',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '5 V' },
      { key: 'interface', label: 'Interface', rawValue: 'TRIG/ECHO (digital)' },
      { key: 'package', label: 'Package / Case', rawValue: 'Module' },
    ],
  },
  {
    // Increment C (#25 evidence): microSD breakout, SPI, 3.3 V-only (honest — a 5 V-tolerant
    // level-shifted module would hide the rail question). Single-device point-to-point SPI wiring;
    // there is deliberately no SPI bus-sharing pass (see the SDCARD template).
    mpn: 'MICROSD-SPI-MOD',
    manufacturer: 'Generic',
    description: 'microSD card breakout module, SPI, 3.3 V',
    category: 'SD Card Modules',
    providerPartId: 'fx-microsd-spi',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V' },
      { key: 'interface', label: 'Interface', rawValue: 'SPI' },
      { key: 'package', label: 'Package / Case', rawValue: 'Module' },
    ],
  },
  {
    // Increment D (#46, C's ratified principle — the part novices actually name): the NEO-6M by
    // name (three run-2 conversations asked for it). HONEST 3.3 V — the module's own logic level;
    // many carrier boards add a 5 V-tolerant input regulator (documented here, not modeled). On a
    // 5 V-Uno build the rail check fires "3.3V vs rail(s) 5V" — the tracked #23 pattern, expected
    // and visible, never hidden. UART interface; TX/RX wire as GPIO-role point-to-point nets (no
    // uart-typed pin model exists — see the GPS template).
    mpn: 'NEO-6M',
    manufacturer: 'u-blox',
    description: 'NEO-6M GPS receiver module, UART serial',
    category: 'GPS Modules',
    providerPartId: 'fx-gps-neo6m',
    attributes: [
      { key: 'supply_voltage', label: 'Voltage - Supply', rawValue: '3.3 V' },
      { key: 'interface', label: 'Interface', rawValue: 'UART' },
      { key: 'package', label: 'Package / Case', rawValue: 'Module' },
    ],
  },
  {
    // Increment D (#46 rider, conv-6's exact ask): a bare reed switch SOLD WITH its magnet as a
    // set ("most kits sold for Arduino projects include both together"). Passive magnetic contacts
    // — NO supply_voltage (the tactile-switch precedent); wired active-low with an explicit
    // pull-up, the BUTTON topology. Conv-7's pre-made 3-wire MODULE form stays unrepresentable
    // (form is not a requirement the schema carries — #21/#75 territory, recorded plainly).
    mpn: 'REED-SW-MAGNET-SET',
    manufacturer: 'Generic',
    description: 'Magnetic reed switch with matching magnet, normally-open door-sensor set',
    category: 'Reed Switches',
    providerPartId: 'fx-reed-magnet-set',
    attributes: [
      { key: 'type', label: 'Type', rawValue: 'Reed, Normally Open, with magnet' },
      { key: 'package', label: 'Package / Case', rawValue: 'Through Hole / Set' },
    ],
  },
  {
    // Power-source hardware slice (#68/#85): a REAL, exactly-identified 4xAA holder. Passive — no
    // supply_voltage of its own (the tactile-switch/reed-switch precedent); cell_count/cell_size are
    // the selection data (matched against sourceVolts.cellCount, never guessed).
    mpn: '2478',
    manufacturer: 'Keystone Electronics',
    description: 'Battery holder, open frame, 4 x AA cells in series, 6 inch (152.4 mm) wire leads',
    category: 'Battery Holders',
    providerPartId: 'fx-keystone-2478',
    attributes: [
      { key: 'cell_count', label: 'Number of Cells', rawValue: '4' },
      { key: 'cell_size', label: 'Battery Cell Size', rawValue: 'AA' },
      { key: 'termination', label: 'Termination', rawValue: 'Wire Leads' },
    ],
    provenance: {
      sourceDocument:
        'Keystone Electronics product record: 4 AA Cell Holder with 6 inch wires, P/N 2478, keyelco.com/product.cfm/product_id/1040',
      retrievedDate: '2026-08-03',
      evidenceLevel: 'manufacturer-documentation',
      schemaVersion: 1,
    },
  },
  {
    // Power-source hardware slice (#68/#85): a REAL, exactly-identified fixed 3.3 V step-down
    // switching regulator with a datasheet-bounded input window and named VIN/GND/VOUT paths — the
    // first catalog part that can PROVE a via:'part' source-to-rail transition. Values from the Traco
    // Power "TSR 1 Series" datasheet: Vin 4.75-36 VDC, Vout 3.3 VDC (TSR 1-2433), Iout 1 A, SIP-3.
    mpn: 'TSR 1-2433',
    manufacturer: 'Traco Power',
    description: 'TSR 1 series step-down switching regulator module, 3.3 V / 1 A output, SIP-3 through-hole',
    category: 'DC DC Converters',
    providerPartId: 'fx-tsr1-2433',
    attributes: [
      { key: 'power_input_path', label: 'Input Path (+Vin, pin 1)', rawValue: 'VIN' },
      { key: 'power_input_min', label: 'VIN Input Minimum', rawValue: '4.75 V' },
      { key: 'power_input_max', label: 'VIN Input Maximum', rawValue: '36 V' },
      { key: 'power_output_rail', label: 'Regulated Output', rawValue: '3.3 V' },
      { key: 'power_output_path', label: 'Output Path (+Vout, pin 3)', rawValue: 'VOUT' },
      { key: 'power_ground_path', label: 'Ground Path (GND, pin 2)', rawValue: 'GND' },
      { key: 'output_current', label: 'Output Current Max', rawValue: '1 A' },
      {
        key: 'power_path_evidence',
        label: 'Power Path Evidence',
        rawValue: 'Traco Power "TSR 1 Series" datasheet: TSR 1-2433 Vin 4.75-36 VDC, Vout 3.3 VDC, Iout 1 A, SIP-3 pinout +Vin / GND / +Vout',
      },
    ],
    provenance: {
      sourceDocument: 'Traco Power TSR 1 Series datasheet, tracopower.com/tsr1-datasheet (model TSR 1-2433)',
      retrievedDate: '2026-08-03',
      evidenceLevel: 'datasheet-verified',
      schemaVersion: 1,
    },
  },
];
