// ============================================================
// Ventilation balance (NTA 8800 paragraph 11 structure)
// Cases (a)-(h) from the design document, section 8.
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  resolveZoneVentilation,
  ventilationDesignFlow,
  ventilationOperatingTimeFactor,
  ventilationControlFactor,
  ventilationHeatTransfer,
  ventilationFanEnergy,
} from '../MonthlyVentilationLoss.js';
import { normalizeVentilationSystem } from '../ventilationSystem.js';
import {
  VENTILATION_DESIGN_FLOW_RATE,
  HEAT_RECOVERY_EFFECTIVENESS_FACTOR,
  VENTILATION_CONTROL_FACTOR,
  VENTILATION_TIME_FRACTION,
  VENTILATION_FAN_TIME_FRACTION,
} from '../Constants.js';
import type { IZone, IVentilationSystem, VentilationType, VentilationControl } from '../types.js';

// ------------------------------------------------------------
// Fixtures
// ------------------------------------------------------------

function makeZone(floorArea: number, ventilationSystemId?: string): IZone {
  return {
    id: 'zone-' + floorArea + '-' + (ventilationSystemId ?? 'default'),
    name: 'Zone',
    floorArea,
    volume: floorArea * 2.6,
    height: 2.6,
    surfaces: [],
    thermalBridges: [],
    airTightness: { qv10: 0.4 },
    ventilationSystemId,
  };
}

function makeSystem(
  id: string,
  type: VentilationType,
  overrides: Partial<IVentilationSystem> = {},
): IVentilationSystem {
  return normalizeVentilationSystem({ id, name: id, type, ...overrides });
}

/** 0.34 Wh/(m3*K) x 3.6 (dm3/s -> m3/h) = the W/K per dm3/s used throughout. */
const W_PER_K_PER_DM3S = 0.34 * 3.6;

// ------------------------------------------------------------
// (a) type C and type D with eta = 0 behave identically
// ------------------------------------------------------------

describe('(a) type D with 0% heat recovery equals type C', () => {
  it('gives the same heating-mode H_v', () => {
    const zone = makeZone(100);
    const typeC = makeSystem('c', 'type_c', { heatRecoveryEfficiency: 0 });
    const typeD = makeSystem('d', 'type_d', { heatRecoveryEfficiency: 0 });

    const hC = ventilationHeatTransfer(zone, 'residential_detached', typeC, 'heating');
    const hD = ventilationHeatTransfer(zone, 'residential_detached', typeD, 'heating');

    expect(hD).toBeCloseTo(hC, 10);
    // Residential: q_spec 0.9 dm3/(s*m2), f_time 1.0, f_reg 1.0 (control 'none')
    expect(hC).toBeCloseTo(W_PER_K_PER_DM3S * 0.9 * 100, 10);
  });
});

// ------------------------------------------------------------
// (b) type D with eta = 0.85 is (1 - 0.85 x 0.95) times type C
// ------------------------------------------------------------

describe('(b) heat recovery only counts for type D, with the effectiveness factor', () => {
  it('scales H_v by (1 - eta x 0.95)', () => {
    const zone = makeZone(100);
    const typeC = makeSystem('c', 'type_c', { heatRecoveryEfficiency: 0 });
    const typeD = makeSystem('d', 'type_d', { heatRecoveryEfficiency: 0.85 });

    const hC = ventilationHeatTransfer(zone, 'residential_detached', typeC, 'heating');
    const hD = ventilationHeatTransfer(zone, 'residential_detached', typeD, 'heating');

    expect(hD).toBeCloseTo(hC * (1 - 0.85 * HEAT_RECOVERY_EFFECTIVENESS_FACTOR), 10);
  });

  it('ignores a heat recovery efficiency entered on a type B or C system', () => {
    const zone = makeZone(100);
    // Not physically possible: a type B/C system has no heat exchanger. The
    // engine must not credit it even if the field carries a value.
    const typeC = makeSystem('c', 'type_c', { heatRecoveryEfficiency: 0.85 });
    const typeB = makeSystem('b', 'type_b', { heatRecoveryEfficiency: 0.85 });
    const reference = makeSystem('c0', 'type_c', { heatRecoveryEfficiency: 0 });

    const hRef = ventilationHeatTransfer(zone, 'residential_detached', reference, 'heating');
    expect(ventilationHeatTransfer(zone, 'residential_detached', typeC, 'heating')).toBeCloseTo(hRef, 10);
    expect(ventilationHeatTransfer(zone, 'residential_detached', typeB, 'heating')).toBeCloseTo(hRef, 10);
  });
});

// ------------------------------------------------------------
// (c) natural ventilation ignores the control strategy
// ------------------------------------------------------------

describe('(c) natural ventilation ignores control', () => {
  const controls: VentilationControl[] = ['none', 'time', 'co2', 'zone'];

  it('uses f_reg = 1.0 for every control setting', () => {
    const zone = makeZone(100);
    const values = controls.map(control =>
      ventilationHeatTransfer(
        zone,
        'residential_detached',
        makeSystem('nat', 'natural', { control }),
        'heating',
      ),
    );
    for (const v of values) {
      expect(v).toBeCloseTo(values[0], 10);
      expect(v).toBeCloseTo(W_PER_K_PER_DM3S * 0.9 * 100, 10);
    }
    expect(ventilationControlFactor(makeSystem('nat', 'natural', { control: 'co2' }))).toBe(1.0);
  });

  it('does apply f_reg for mechanical systems', () => {
    const zone = makeZone(100);
    const base = ventilationHeatTransfer(
      zone, 'residential_detached', makeSystem('c', 'type_c', { control: 'none' }), 'heating',
    );
    const co2 = ventilationHeatTransfer(
      zone, 'residential_detached', makeSystem('c', 'type_c', { control: 'co2' }), 'heating',
    );
    expect(co2).toBeCloseTo(base * VENTILATION_CONTROL_FACTOR.co2, 10);
  });
});

// ------------------------------------------------------------
// (d) assembly 100 m2 without override
// ------------------------------------------------------------

describe('(d) forfaitair design flow rate per building function', () => {
  it('assembly 100 m2 gives q_v = 150 dm3/s and f_time = 0.46', () => {
    const zone = makeZone(100);
    const system = makeSystem('d', 'type_d', { heatRecoveryEfficiency: 0 });

    expect(VENTILATION_DESIGN_FLOW_RATE.assembly).toBe(1.5);
    expect(ventilationDesignFlow(zone, 'assembly', system)).toBeCloseTo(150, 10);
    // f_time = 0.40 + 0.1 x (1 - 0.40) = 0.46
    expect(ventilationOperatingTimeFactor('assembly')).toBeCloseTo(0.46, 10);
    expect(ventilationHeatTransfer(zone, 'assembly', system, 'heating'))
      .toBeCloseTo(W_PER_K_PER_DM3S * 150 * 0.46, 10);
  });

  it('residential has f_time = 1.0 (continuous operation)', () => {
    expect(ventilationOperatingTimeFactor('residential_detached')).toBeCloseTo(1.0, 10);
    expect(ventilationOperatingTimeFactor('residential_apartment')).toBeCloseTo(1.0, 10);
  });
});

// ------------------------------------------------------------
// (e) override wins from the table
// ------------------------------------------------------------

describe('(e) designFlowRateOverride wins from the forfaitair table', () => {
  it('uses the override for the design flow rate', () => {
    const zone = makeZone(100);
    const system = makeSystem('d', 'type_d', {
      heatRecoveryEfficiency: 0,
      designFlowRateOverride: 2.0,
    });
    expect(ventilationDesignFlow(zone, 'assembly', system)).toBeCloseTo(200, 10);
    expect(ventilationHeatTransfer(zone, 'assembly', system, 'heating'))
      .toBeCloseTo(W_PER_K_PER_DM3S * 200 * 0.46, 10);
  });

  it('an override of 0 is respected (not treated as "missing")', () => {
    const zone = makeZone(100);
    const system = makeSystem('d', 'type_d', { designFlowRateOverride: 0 });
    expect(ventilationDesignFlow(zone, 'assembly', system)).toBe(0);
  });
});

// ------------------------------------------------------------
// (f) zone to system assignment
// ------------------------------------------------------------

describe('(f) zone to system assignment', () => {
  const first = makeSystem('vent-1', 'type_c');
  const second = makeSystem('vent-2', 'type_d', { heatRecoveryEfficiency: 0.85 });

  it('uses the first system when the zone has no assignment', () => {
    const zone = makeZone(100);
    expect(resolveZoneVentilation(zone, [first, second])).toBe(first);
  });

  it('uses the assigned system when the zone names one', () => {
    const zone = makeZone(100, 'vent-2');
    expect(resolveZoneVentilation(zone, [first, second])).toBe(second);
  });

  it('falls back to the first system when the assigned id does not exist', () => {
    const zone = makeZone(100, 'vent-missing');
    expect(resolveZoneVentilation(zone, [first, second])).toBe(first);
  });

  it('resolves to natural ventilation without fan when there are no systems', () => {
    const zone = makeZone(100);
    expect(resolveZoneVentilation(zone, [])).toBeNull();
    // Natural: full design flow, no heat recovery, f_reg 1.0
    expect(ventilationHeatTransfer(zone, 'residential_detached', null, 'heating'))
      .toBeCloseTo(W_PER_K_PER_DM3S * 0.9 * 100, 10);
    expect(ventilationFanEnergy([zone], [], 'residential_detached')).toBe(0);
  });

  it('gives no fan energy for a natural ventilation system', () => {
    const zone = makeZone(100);
    const natural = makeSystem('nat', 'natural');
    expect(ventilationFanEnergy([zone], [natural], 'residential_detached')).toBe(0);
  });
});

// ------------------------------------------------------------
// (g) cooling mode and summer bypass
// ------------------------------------------------------------

describe('(g) cooling mode honours the summer bypass', () => {
  const zone = makeZone(100);

  it('ignores heat recovery when the bypass is present', () => {
    const system = makeSystem('d', 'type_d', {
      heatRecoveryEfficiency: 0.85,
      summerBypass: true,
    });
    expect(ventilationHeatTransfer(zone, 'residential_detached', system, 'cooling'))
      .toBeCloseTo(W_PER_K_PER_DM3S * 0.9 * 100, 10);
  });

  it('applies heat recovery in cooling mode without a bypass', () => {
    const system = makeSystem('d', 'type_d', {
      heatRecoveryEfficiency: 0.85,
      summerBypass: false,
    });
    const heating = ventilationHeatTransfer(zone, 'residential_detached', system, 'heating');
    expect(ventilationHeatTransfer(zone, 'residential_detached', system, 'cooling'))
      .toBeCloseTo(heating, 10);
  });

  it('the bypass is irrelevant for a type C system', () => {
    const withBypass = makeSystem('c', 'type_c', { summerBypass: true });
    const withoutBypass = makeSystem('c', 'type_c', { summerBypass: false });
    expect(ventilationHeatTransfer(zone, 'residential_detached', withoutBypass, 'cooling'))
      .toBeCloseTo(ventilationHeatTransfer(zone, 'residential_detached', withBypass, 'cooling'), 10);
  });
});

// ------------------------------------------------------------
// Design (peak) mode, used by the heat pump sizing calculation
// ------------------------------------------------------------

describe('design mode uses the design flow rate without yearly averaging', () => {
  const zone = makeZone(100);

  it('ignores f_time and f_reg, because at design conditions the system runs at design flow', () => {
    const system = makeSystem('c', 'type_c', { control: 'co2' });
    expect(ventilationHeatTransfer(zone, 'assembly', system, 'design'))
      .toBeCloseTo(W_PER_K_PER_DM3S * 150, 10);
  });

  it('still applies type D heat recovery with the effectiveness factor', () => {
    const system = makeSystem('d', 'type_d', { heatRecoveryEfficiency: 0.85 });
    expect(ventilationHeatTransfer(zone, 'residential_detached', system, 'design'))
      .toBeCloseTo(W_PER_K_PER_DM3S * 90 * (1 - 0.85 * HEAT_RECOVERY_EFFECTIVENESS_FACTOR), 10);
  });

  it('equals heating mode for a continuously operated, unregulated system', () => {
    const system = makeSystem('c', 'type_c', { control: 'none' });
    expect(ventilationHeatTransfer(zone, 'residential_detached', system, 'design'))
      .toBeCloseTo(ventilationHeatTransfer(zone, 'residential_detached', system, 'heating'), 10);
  });
});

// ------------------------------------------------------------
// (h) fan energy per system
// ------------------------------------------------------------

describe('(h) fan energy per system', () => {
  it('is SFP x q_v x f_reg x f_fan x 8760 / 1000', () => {
    const zone = makeZone(200);
    const system = makeSystem('c', 'type_c', { sfp: 0.5, control: 'none' });
    // office: q_spec 1.3 dm3/(s*m2), f_fan = VENTILATION_FAN_TIME_FRACTION
    // (0.45) — the fan follows the average operating regime, not the heat
    // balance's f_time (0.505, which carries the 10% base flow).
    const expected = 0.5 * (1.3 * 200) * 1.0 * 0.45 * 8760 / 1000;
    expect(ventilationFanEnergy([zone], [system], 'office')).toBeCloseTo(expected, 8);
  });

  it('uses the fan operating regime, not the heat balance f_time', () => {
    // A continuously ventilated function has f_time = 1.0 (the design flow
    // rate is exchanged all year) but f_fan = 0.67: the fan runs at the low
    // or medium setting for most of the year. Driving the fans with f_time
    // overstated residential fan energy by ~40-50% against the reference
    // data (2467: 1217 vs 822 kWh, 2522: 613 vs 443 kWh).
    const zone = makeZone(100);
    const system = makeSystem('c', 'type_c', { sfp: 0.5 });

    expect(ventilationOperatingTimeFactor('residential_detached')).toBeCloseTo(1.0, 10);
    expect(VENTILATION_FAN_TIME_FRACTION.residential_detached).toBeCloseTo(0.67, 10);

    const expected = 0.5 * (0.9 * 100) * 1.0 * 0.67 * 8760 / 1000;
    expect(ventilationFanEnergy([zone], [system], 'residential_detached'))
      .toBeCloseTo(expected, 8);
  });

  it('keeps f_fan equal to the heat balance fraction for non-continuous functions', () => {
    // Only the continuously ventilated functions differ; every other value
    // is derived from VENTILATION_TIME_FRACTION so the two cannot drift.
    for (const fn of ['office', 'education', 'assembly', 'retail', 'sport'] as const) {
      expect(VENTILATION_FAN_TIME_FRACTION[fn]).toBe(VENTILATION_TIME_FRACTION[fn]);
    }
  });

  it('sums per system instead of averaging the SFP', () => {
    const zoneA = makeZone(100, 'vent-a');
    const zoneB = makeZone(300, 'vent-b');
    const a = makeSystem('vent-a', 'type_c', { sfp: 0.5 });
    const b = makeSystem('vent-b', 'type_d', { sfp: 1.0, heatRecoveryEfficiency: 0.85 });

    const fFan = 0.67; // residential fan regime
    const expected =
      0.5 * (0.9 * 100) * fFan * 8760 / 1000 +
      1.0 * (0.9 * 300) * fFan * 8760 / 1000;

    const actual = ventilationFanEnergy([zoneA, zoneB], [a, b], 'residential_detached');
    expect(actual).toBeCloseTo(expected, 8);

    // An unweighted average SFP over the two systems would give a different
    // answer, which is exactly what this replaces.
    const averaged = 0.75 * (0.9 * 400) * fFan * 8760 / 1000;
    expect(Math.abs(actual - averaged)).toBeGreaterThan(1);
  });

  it('reduces fan energy with a demand-driven control strategy', () => {
    const zone = makeZone(100);
    const none = makeSystem('c', 'type_c', { sfp: 0.5, control: 'none' });
    const co2 = makeSystem('c', 'type_c', { sfp: 0.5, control: 'co2' });
    expect(ventilationFanEnergy([zone], [co2], 'office')).toBeCloseTo(
      ventilationFanEnergy([zone], [none], 'office') * VENTILATION_CONTROL_FACTOR.co2,
      8,
    );
  });
});
