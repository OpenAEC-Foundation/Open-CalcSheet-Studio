// ============================================================
// Monthly solar gain per window (NTA 8800 §7)
// ============================================================
//
// Per window and month:
//
//   Q_sol[m] = A_w × F_f × g_gl × F_sh;ob × F_sh[m] × I_sol(orientation, tilt)[m]
//
// with F_sh[m] = fcSummer for april..september (SUMMER_MONTHS) and fcWinter
// for the rest of the year.
//
// The suite covers the spec cases (a)-(f):
//   (a) the formula, as one fully closed-form number per month;
//   (b) a shading type with fcWinter = 1 reduces only april..september;
//   (c) a fixed overhang (0.60/0.90) reduces every month;
//   (d) tilt 45 differs from tilt 90 and matches the climate table;
//   (e) glass fraction and obstruction factor scale the result linearly;
//   (f) a window with area 0 or g = 0 contributes nothing.

import { describe, it, expect } from 'vitest';

import {
  calculateMonthlySolarGain,
  calculateMonthlySolarGainByOrientation,
  calculateMonthlySolarGainByWindow,
} from '../MonthlySolarGain.js';
import { getSolarEnergyMonthly, getSolarEnergyMonthlyRounded } from '../ClimateData.js';
import { SUMMER_MONTHS, WINDOW_SHADING_DEFAULTS } from '../Constants.js';
import { normalizeWindow } from '../window.js';
import type { ISurface, IWindow, IZone, Orientation, SurfaceType } from '../types.js';

// ------------------------------------------------------------
// Building blocks
// ------------------------------------------------------------

type WindowInput = Partial<Omit<IWindow, 'shading'>> & {
  orientation: Orientation;
  shading?: Partial<IWindow['shading']>;
};

/** One zone, one surface, carrying the given windows. */
function zoneWith(windows: WindowInput[], surfaceType: SurfaceType = 'wall'): IZone[] {
  const surface: ISurface = {
    id: 's1',
    name: 'Facade',
    type: surfaceType,
    area: 100,
    orientation: 'S',
    constructionId: 'c1',
    zoneId: 'z1',
    windows: windows.map((win, i) =>
      normalizeWindow({ id: `w${i}`, name: `Window ${i}`, surfaceId: 's1', ...win }),
    ),
  };
  return [
    {
      id: 'z1',
      name: 'Zone 1',
      floorArea: 100,
      volume: 250,
      height: 2.5,
      surfaces: [surface],
      thermalBridges: [],
      airTightness: { qv10: 0 },
    },
  ];
}

/** The 12 monthly gains of the single window in a one-window zone. */
function gainOf(window: WindowInput) {
  const byWindow = calculateMonthlySolarGainByWindow(zoneWith([window]));
  if (byWindow.length !== 1) {
    throw new Error(`Expected exactly one window gain, got ${byWindow.length}`);
  }
  return byWindow[0].monthly;
}

const WINTER_MONTHS = [0, 1, 2, 9, 10, 11];

// ------------------------------------------------------------
// (a) the formula itself
// ------------------------------------------------------------

describe('calculateMonthlySolarGainByWindow – the formula', () => {
  // A south window, vertical (tilt 90), with every factor set to a value
  // that is not 1, so a dropped factor cannot pass unnoticed:
  //   A_w = 2.5 m², F_f = 0.8, g = 0.6, F_sh;ob = 0.95,
  //   shading = exterior_manual (Fc 0.45 summer, 1.00 winter).
  //
  // The product of the factors that do not depend on the month is
  //   2.5 × 0.8 × 0.6 × 0.95 = 1.14 m² of "effective glass".
  //
  // The vertical south irradiance (NTA 8800 table 17.2, β = 90°) is
  // 60.1 W/m² in january and 109.7 W/m² in july; with 744 h in both months
  // that is 44.71 and 81.62 kWh/m² (the table's own 0.01 precision).
  //
  //   january: 1.14 × 1.00 × 44.71 = 50.9694 kWh
  //   july:    1.14 × 0.45 × 81.62 = 41.87106 kWh
  const shadedSouthWindow: WindowInput = {
    orientation: 'S',
    area: 2.5,
    gValue: 0.6,
    tilt: 90,
    frameFraction: 0.8,
    obstructionFactor: 0.95,
    shading: { type: 'exterior_manual' },
  };

  it('(a) matches the hand-computed value in a winter month', () => {
    expect(gainOf(shadedSouthWindow)[0]).toBeCloseTo(50.9694, 10);
  });

  it('(a) matches the hand-computed value in a summer month', () => {
    expect(gainOf(shadedSouthWindow)[6]).toBeCloseTo(41.87106, 10);
  });

  it('(a) applies every factor of the formula in all 12 months', () => {
    const radiation = getSolarEnergyMonthlyRounded('S', 90);
    const monthly = gainOf(shadedSouthWindow);

    for (let m = 0; m < 12; m++) {
      const fSh = SUMMER_MONTHS.includes(m)
        ? WINDOW_SHADING_DEFAULTS.exterior_manual.fcSummer
        : WINDOW_SHADING_DEFAULTS.exterior_manual.fcWinter;
      expect(monthly[m]).toBeCloseTo(2.5 * 0.8 * 0.6 * 0.95 * fSh * radiation[m], 10);
    }
  });

  it('keeps the window orientation and the parent surface type on every entry', () => {
    const byWindow = calculateMonthlySolarGainByWindow(
      zoneWith([{ orientation: 'E', area: 1, gValue: 0.6 }], 'roof'),
    );
    expect(byWindow[0].orientation).toBe('E');
    expect(byWindow[0].surfaceType).toBe('roof');
  });
});

// ------------------------------------------------------------
// (b) + (c) shading per month
// ------------------------------------------------------------

describe('window shading F_sh', () => {
  const base: WindowInput = { orientation: 'S', area: 2, gValue: 0.6 };
  const unshaded = gainOf({ ...base, shading: { type: 'none' } });

  it('(b) a type with fcWinter = 1 reduces april..september only', () => {
    const monthly = gainOf({ ...base, shading: { type: 'exterior_automatic' } });

    for (const m of SUMMER_MONTHS) {
      expect(monthly[m]).toBeCloseTo(unshaded[m] * 0.3, 10);
      expect(monthly[m]).toBeLessThan(unshaded[m]);
    }
    for (const m of WINTER_MONTHS) {
      expect(monthly[m]).toBeCloseTo(unshaded[m], 10);
    }
  });

  it('(b) interior, manual shading uses its own summer forfait', () => {
    const monthly = gainOf({ ...base, shading: { type: 'interior_manual' } });
    expect(monthly[6]).toBeCloseTo(unshaded[6] * 0.75, 10);
    expect(monthly[0]).toBeCloseTo(unshaded[0], 10);
  });

  it('(c) a fixed overhang reduces every month of the year', () => {
    const monthly = gainOf({ ...base, shading: { type: 'fixed_overhang' } });

    for (const m of SUMMER_MONTHS) {
      expect(monthly[m]).toBeCloseTo(unshaded[m] * 0.6, 10);
    }
    for (const m of WINTER_MONTHS) {
      expect(monthly[m]).toBeCloseTo(unshaded[m] * 0.9, 10);
      expect(monthly[m]).toBeLessThan(unshaded[m]);
    }
  });

  it('uses the Fc values on the window, not the type label', () => {
    // A product declaration (productverklaring) overrides the forfait.
    const monthly = gainOf({
      ...base,
      shading: { type: 'exterior_manual', fcSummer: 0.2, fcWinter: 0.5 },
    });
    expect(monthly[6]).toBeCloseTo(unshaded[6] * 0.2, 10);
    expect(monthly[0]).toBeCloseTo(unshaded[0] * 0.5, 10);
  });
});

// ------------------------------------------------------------
// (d) tilt
// ------------------------------------------------------------

describe('window tilt', () => {
  const base: WindowInput = { orientation: 'S', area: 2, gValue: 0.6 };

  it('(d) tilt 45 gives a different result than tilt 90', () => {
    const tilted = gainOf({ ...base, tilt: 45 });
    const vertical = gainOf({ ...base, tilt: 90 });
    expect(tilted[6]).not.toBeCloseTo(vertical[6], 6);
  });

  it('(d) tilt 45 equals the climate table at 45° times the other factors', () => {
    const monthly = gainOf({ ...base, tilt: 45 });
    const radiation = getSolarEnergyMonthlyRounded('S', 45);
    const unrounded = getSolarEnergyMonthly('S', 45);

    for (let m = 0; m < 12; m++) {
      expect(monthly[m]).toBeCloseTo(2 * 0.9 * 0.6 * radiation[m], 10);
      // The rounding to 0.01 kWh/m² (see getSolarEnergyMonthlyRounded,
      // which reproduces the previous engine's derived table for
      // compatibility, not because that precision is normative) never
      // moves the radiation by more than half a unit in the last place.
      expect(Math.abs(radiation[m] - unrounded[m])).toBeLessThanOrEqual(0.005 + 1e-9);
    }
  });

  it('a horizontal window uses the horizontal radiation row', () => {
    const monthly = gainOf({ orientation: 'horizontal', area: 2, gValue: 0.6, tilt: 0 });
    const radiation = getSolarEnergyMonthlyRounded('horizontal', 0);
    for (let m = 0; m < 12; m++) {
      expect(monthly[m]).toBeCloseTo(2 * 0.9 * 0.6 * radiation[m], 10);
    }
  });
});

// ------------------------------------------------------------
// (e) glass fraction and obstruction
// ------------------------------------------------------------

describe('glass fraction F_f and obstruction factor F_sh;ob', () => {
  const base: WindowInput = { orientation: 'S', area: 2, gValue: 0.6 };

  it('(e) the glass fraction scales the gain linearly', () => {
    const full = gainOf({ ...base, frameFraction: 1 });
    const half = gainOf({ ...base, frameFraction: 0.5 });
    for (let m = 0; m < 12; m++) {
      expect(half[m]).toBeCloseTo(full[m] * 0.5, 10);
    }
  });

  it('(e) the obstruction factor scales the gain linearly', () => {
    const free = gainOf({ ...base, obstructionFactor: 1 });
    const obstructed = gainOf({ ...base, obstructionFactor: 0.75 });
    for (let m = 0; m < 12; m++) {
      expect(obstructed[m]).toBeCloseTo(free[m] * 0.75, 10);
    }
  });
});

describe('window area A_w', () => {
  const base: WindowInput = { orientation: 'S', area: 2, gValue: 0.6 };

  it('(e) area scales the gain linearly', () => {
    const small = gainOf({ ...base, area: 2 });
    const large = gainOf({ ...base, area: 5 });
    for (let m = 0; m < 12; m++) {
      expect(large[m]).toBeCloseTo(small[m] * 2.5, 10);
    }
  });
});

// ------------------------------------------------------------
// (f) degenerate windows
// ------------------------------------------------------------

describe('windows without a solar gain', () => {
  it('(f) a window with area 0 is skipped entirely', () => {
    // Skipped rather than zeroed, so it cannot produce a phantom
    // orientation in the per-orientation split downstream.
    const zones = zoneWith([{ orientation: 'W', area: 0, gValue: 0.6 }]);
    expect(calculateMonthlySolarGainByWindow(zones)).toEqual([]);
    expect(calculateMonthlySolarGainByOrientation(zones)).toEqual({});
    expect(calculateMonthlySolarGain(zones)).toEqual(new Array(12).fill(0));
  });

  it('(f) a window with g = 0 (a door) contributes nothing', () => {
    const monthly = gainOf({ orientation: 'S', area: 2.1, gValue: 0 });
    expect(monthly).toEqual(new Array(12).fill(0));
  });

  it('a fully obstructed window contributes nothing', () => {
    const monthly = gainOf({ orientation: 'S', area: 2, gValue: 0.6, obstructionFactor: 0 });
    expect(monthly).toEqual(new Array(12).fill(0));
  });
});

// ------------------------------------------------------------
// Aggregation
// ------------------------------------------------------------

describe('aggregation over windows', () => {
  it('sums windows of the same orientation and keeps the others apart', () => {
    const zones = zoneWith([
      { orientation: 'S', area: 2, gValue: 0.6 },
      { orientation: 'S', area: 3, gValue: 0.6 },
      { orientation: 'N', area: 1, gValue: 0.6 },
    ]);

    const byOrientation = calculateMonthlySolarGainByOrientation(zones);
    expect(Object.keys(byOrientation).sort()).toEqual(['N', 'S']);

    const radiationS = getSolarEnergyMonthlyRounded('S', 90);
    for (let m = 0; m < 12; m++) {
      expect(byOrientation.S?.[m]).toBeCloseTo(5 * 0.9 * 0.6 * radiationS[m], 10);
    }

    const total = calculateMonthlySolarGain(zones);
    for (let m = 0; m < 12; m++) {
      expect(total[m]).toBeCloseTo((byOrientation.S?.[m] ?? 0) + (byOrientation.N?.[m] ?? 0), 10);
    }
  });
});
