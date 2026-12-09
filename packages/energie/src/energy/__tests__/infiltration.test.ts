import { describe, it, expect } from 'vitest';
import {
  infiltrationFlow,
  infiltrationHeatTransfer,
  calculateMonthlyVentilationLoss,
} from '../MonthlyVentilationLoss.js';
import { calculateHeatPumpSizing, DESIGN_OUTDOOR_TEMP } from '../HeatPumpSizingCalc.js';
import { INFILTRATION_FACTOR } from '../Constants.js';
import {
  MONTHLY_AVERAGE_TEMPERATURE,
  HOURS_PER_MONTH,
  HEATING_SETPOINT,
} from '../ClimateData.js';
import type { IZone } from '../types.js';

// ------------------------------------------------------------
// Fixtures
// ------------------------------------------------------------

function zone(partial: Partial<IZone> & { floorArea: number; volume: number }): IZone {
  return {
    id: partial.id ?? 'z1',
    name: partial.name ?? 'Zone',
    floorArea: partial.floorArea,
    volume: partial.volume,
    height: partial.height ?? partial.volume / partial.floorArea,
    surfaces: partial.surfaces ?? [],
    thermalBridges: partial.thermalBridges ?? [],
    airTightness: partial.airTightness ?? { qv10: 1.0 },
  };
}

// ------------------------------------------------------------
// Dimensional correctness
// ------------------------------------------------------------

describe('infiltrationFlow', () => {
  it('scales with floor area, not with volume', () => {
    // qv10 is dm³/(s·m²) of USABLE FLOOR AREA (A_g), so a taller zone with the
    // same floor area must give exactly the same infiltration flow.
    const low = zone({ floorArea: 100, volume: 300 });
    const high = zone({ floorArea: 100, volume: 600 });

    expect(infiltrationFlow(high)).toBeCloseTo(infiltrationFlow(low), 10);
  });

  it('is INFILTRATION_FACTOR x qv10 x floor area (dm3/s)', () => {
    const z = zone({ floorArea: 100, volume: 300, airTightness: { qv10: 1.0 } });

    expect(infiltrationFlow(z)).toBeCloseTo(INFILTRATION_FACTOR * 1.0 * 100, 10);
  });

  it('is linear in floor area and in qv10', () => {
    const base = zone({ floorArea: 100, volume: 300, airTightness: { qv10: 1.0 } });
    const doubleArea = zone({ floorArea: 200, volume: 600, airTightness: { qv10: 1.0 } });
    const doubleQv10 = zone({ floorArea: 100, volume: 300, airTightness: { qv10: 2.0 } });

    expect(infiltrationFlow(doubleArea)).toBeCloseTo(2 * infiltrationFlow(base), 10);
    expect(infiltrationFlow(doubleQv10)).toBeCloseTo(2 * infiltrationFlow(base), 10);
  });
});

describe('infiltrationHeatTransfer', () => {
  it('applies the dm3/s -> m3/h conversion and the volumetric heat capacity of air', () => {
    // flow [dm³/s] x 3.6 = [m³/h]; x 0.34 Wh/(m³·K) = [W/K]
    const z = zone({ floorArea: 100, volume: 300, airTightness: { qv10: 1.0 } });
    const flow = infiltrationFlow(z); // dm³/s
    const flowM3PerHour = flow * 3.6;

    expect(infiltrationHeatTransfer(z)).toBeCloseTo(0.34 * flowM3PerHour, 10);
  });

  it('yields a plausible H_inf for a well insulated detached house (reference house A)', () => {
    // A_g 133.06 m², qv10 0.98 dm³/(s·m²): a realistic H_inf is 8-12 W/K.
    const woningA = zone({ floorArea: 133.06, volume: 345.96, airTightness: { qv10: 0.98 } });

    const hInf = infiltrationHeatTransfer(woningA);
    expect(hInf).toBeGreaterThanOrEqual(8);
    expect(hInf).toBeLessThanOrEqual(12);
  });
});

// ------------------------------------------------------------
// The engine uses the helper
// ------------------------------------------------------------

describe('calculateMonthlyVentilationLoss', () => {
  it('derives the monthly infiltration loss from infiltrationHeatTransfer', () => {
    const z = zone({ floorArea: 100, volume: 300, airTightness: { qv10: 1.0 } });
    const { infiltrationLoss } = calculateMonthlyVentilationLoss([z], [], 'residential_detached');
    const hi = infiltrationHeatTransfer(z);

    for (let m = 0; m < 12; m++) {
      const deltaT = Math.max(0, HEATING_SETPOINT - MONTHLY_AVERAGE_TEMPERATURE[m]);
      const expected = hi * deltaT * HOURS_PER_MONTH[m] / 1000;
      expect(infiltrationLoss[m]).toBeCloseTo(expected, 8);
    }
  });

  it('does not change the infiltration loss when only the zone volume changes', () => {
    const low = zone({ floorArea: 100, volume: 300, airTightness: { qv10: 1.0 } });
    const high = zone({ floorArea: 100, volume: 600, airTightness: { qv10: 1.0 } });

    const a = calculateMonthlyVentilationLoss([low], [], 'residential_detached').infiltrationLoss;
    const b = calculateMonthlyVentilationLoss([high], [], 'residential_detached').infiltrationLoss;

    for (let m = 0; m < 12; m++) {
      expect(b[m]).toBeCloseTo(a[m], 8);
    }
  });
});

// ------------------------------------------------------------
// Engine and heat pump sizing agree
// ------------------------------------------------------------

describe('engine and heat pump sizing', () => {
  it('use the same H_inf for the same zone', () => {
    const z = zone({ floorArea: 133.06, volume: 345.96, airTightness: { qv10: 0.98 } });

    const sizing = calculateHeatPumpSizing({
      zones: [z],
      constructions: [],
      buildingFunction: 'residential_detached',
      ventilationSystems: [],
    });

    const deltaT = 20 - DESIGN_OUTDOOR_TEMP;
    const hInfFromSizing = sizing.zones[0].infiltrationLoss / deltaT; // W/K

    expect(hInfFromSizing).toBeCloseTo(infiltrationHeatTransfer(z), 8);
  });
});
