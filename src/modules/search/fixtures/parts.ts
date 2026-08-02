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
];
