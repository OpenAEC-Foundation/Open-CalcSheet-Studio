import { describe, it, expect } from 'vitest';
import { calculateBENGLimits, calculateFormFactor } from '../BENGLimits.js';
import { normalizeWindow } from '../window.js';
import type { IProject, ISurface, IZone } from '../types.js';

// ------------------------------------------------------------
// Fixtures
// ------------------------------------------------------------

function surface(partial: Partial<ISurface> & { area: number }): ISurface {
  return {
    id: partial.id ?? 's1',
    name: partial.name ?? 'Surface',
    type: partial.type ?? 'wall',
    area: partial.area,
    orientation: partial.orientation ?? 'N',
    constructionId: partial.constructionId ?? 'c1',
    zoneId: partial.zoneId ?? 'z1',
    windows: partial.windows ?? [],
  };
}

function zone(floorArea: number, surfaces: ISurface[], id = 'z1'): IZone {
  return {
    id,
    name: `Zone ${id}`,
    floorArea,
    volume: floorArea * 2.6,
    height: 2.6,
    surfaces,
    thermalBridges: [],
    airTightness: { qv10: 0.4 },
  };
}

function project(zones: IZone[]): IProject {
  return {
    id: 'p1',
    name: 'Test',
    description: '',
    buildingFunction: 'residential_detached',
    address: '',
    city: '',
    zones,
    heatingSystems: [],
    ventilationSystems: [],
    coolingSystems: [],
    hotWaterSystems: [],
    solarPV: [],
    solarThermal: [],
    constructions: [],
  };
}

// ------------------------------------------------------------
// calculateBENGLimits
// ------------------------------------------------------------

describe('calculateBENGLimits', () => {
  describe('residential_detached (grondgebonden woning)', () => {
    it('uses the base limit 55/30/50 at or below form factor 1.5', () => {
      const limits = calculateBENGLimits('residential_detached', 1.0);
      expect(limits.applicable).toBe(true);
      expect(limits.beng1).toBeCloseTo(55, 6);
      expect(limits.beng2).toBeCloseTo(30, 6);
      expect(limits.beng3).toBeCloseTo(50, 6);
      expect(limits.formFactor).toBeCloseTo(1.0, 6);
    });

    it('keeps the base limit exactly at the 1.5 breakpoint', () => {
      expect(calculateBENGLimits('residential_detached', 1.5).beng1).toBeCloseTo(55, 6);
    });

    // Reference project 2467: A_ls/A_g = 2.88 -> BENG1 limit 96.4 kWh/(m2.a)
    it('reproduces the reference limit 96.4 at form factor 2.88', () => {
      expect(calculateBENGLimits('residential_detached', 2.88).beng1).toBeCloseTo(96.4, 1);
    });

    it('is continuous at the 3.0 breakpoint (100 kWh/(m2.a))', () => {
      expect(calculateBENGLimits('residential_detached', 3.0).beng1).toBeCloseTo(100, 6);
    });

    // Reference project 2522: A_ls/A_g ~ 3.47 (rounded) -> BENG1 limit 123.39
    it('reproduces the reference limit 123.39 above form factor 3.0', () => {
      expect(calculateBENGLimits('residential_detached', 3.47).beng1).toBeCloseTo(123.39, 0);
      expect(calculateBENGLimits('residential_detached', 3.4678).beng1).toBeCloseTo(123.39, 1);
    });
  });

  describe('residential_apartment (woongebouw)', () => {
    it('uses the base limit 65/50/40 at or below form factor 1.83', () => {
      const limits = calculateBENGLimits('residential_apartment', 1.0);
      expect(limits.beng1).toBeCloseTo(65, 6);
      expect(limits.beng2).toBeCloseTo(50, 6);
      expect(limits.beng3).toBeCloseTo(40, 6);
      expect(calculateBENGLimits('residential_apartment', 1.83).beng1).toBeCloseTo(65, 6);
    });

    it('follows 55 + 30 * (f - 1.5) between 1.83 and 3.0', () => {
      expect(calculateBENGLimits('residential_apartment', 2.0).beng1).toBeCloseTo(70, 6);
      expect(calculateBENGLimits('residential_apartment', 2.83).beng1).toBeCloseTo(94.9, 6);
    });

    it('is continuous at both breakpoints (64.9 at 1.83, 100 at 3.0)', () => {
      // Just above 1.83 the sloped branch resumes at 55 + 30 * 0.33 = 64.9.
      expect(calculateBENGLimits('residential_apartment', 1.8300001).beng1).toBeCloseTo(64.9, 4);
      expect(calculateBENGLimits('residential_apartment', 3.0).beng1).toBeCloseTo(100, 6);
    });

    it('uses the 100 + 50 branch above form factor 3.0', () => {
      expect(calculateBENGLimits('residential_apartment', 3.5).beng1).toBeCloseTo(125, 6);
    });
  });

  describe('office (kantoor)', () => {
    it('is 90 at form factor 1.8', () => {
      const limits = calculateBENGLimits('office', 1.8);
      expect(limits.beng1).toBeCloseTo(90, 6);
      expect(limits.beng2).toBeCloseTo(40, 6);
      expect(limits.beng3).toBeCloseTo(30, 6);
    });

    it('is 105 at form factor 2.3', () => {
      expect(calculateBENGLimits('office', 2.3).beng1).toBeCloseTo(105, 6);
    });
  });

  describe('assembly (bijeenkomst)', () => {
    // Reference project 2786: A_ls/A_g ~ 3.10 (rounded) -> BENG1 limit 128.85
    it('reproduces the reference limit 128.85 at form factor ~3.10', () => {
      expect(calculateBENGLimits('assembly', 3.1).beng1).toBeCloseTo(128.85, 0);
      expect(calculateBENGLimits('assembly', 3.095).beng1).toBeCloseTo(128.85, 1);
    });

    it('uses BENG2 = 60 and BENG3 = 30', () => {
      const limits = calculateBENGLimits('assembly', 1.0);
      expect(limits.beng1).toBeCloseTo(90, 6);
      expect(limits.beng2).toBeCloseTo(60, 6);
      expect(limits.beng3).toBeCloseTo(30, 6);
    });
  });

  describe('other utility functions', () => {
    it('education: 190 base, +30 per unit, BENG2 70, BENG3 40', () => {
      expect(calculateBENGLimits('education', 1.8).beng1).toBeCloseTo(190, 6);
      expect(calculateBENGLimits('education', 2.8).beng1).toBeCloseTo(220, 6);
      expect(calculateBENGLimits('education', 1.0).beng2).toBeCloseTo(70, 6);
      expect(calculateBENGLimits('education', 1.0).beng3).toBeCloseTo(40, 6);
    });

    it('retail: 70 base, +30 per unit, BENG2 60, BENG3 30', () => {
      expect(calculateBENGLimits('retail', 1.8).beng1).toBeCloseTo(70, 6);
      expect(calculateBENGLimits('retail', 2.8).beng1).toBeCloseTo(100, 6);
      expect(calculateBENGLimits('retail', 1.0).beng2).toBeCloseTo(60, 6);
    });

    it('healthcare without beds: 90 base, +35 per unit, BENG2 50, BENG3 40', () => {
      expect(calculateBENGLimits('healthcare', 1.8).beng1).toBeCloseTo(90, 6);
      expect(calculateBENGLimits('healthcare', 2.8).beng1).toBeCloseTo(125, 6);
      expect(calculateBENGLimits('healthcare', 1.0).beng2).toBeCloseTo(50, 6);
      expect(calculateBENGLimits('healthcare', 1.0).beng3).toBeCloseTo(40, 6);
    });

    it('healthcare with beds: flat 350, independent of form factor', () => {
      expect(calculateBENGLimits('healthcare_beds', 1.0).beng1).toBeCloseTo(350, 6);
      expect(calculateBENGLimits('healthcare_beds', 4.0).beng1).toBeCloseTo(350, 6);
      expect(calculateBENGLimits('healthcare_beds', 1.0).beng2).toBeCloseTo(130, 6);
      expect(calculateBENGLimits('healthcare_beds', 1.0).beng3).toBeCloseTo(30, 6);
    });

    it('sport: 40 base, +15 per unit, BENG2 90, BENG3 30', () => {
      expect(calculateBENGLimits('sport', 1.8).beng1).toBeCloseTo(40, 6);
      expect(calculateBENGLimits('sport', 2.8).beng1).toBeCloseTo(55, 6);
      expect(calculateBENGLimits('sport', 1.0).beng2).toBeCloseTo(90, 6);
    });

    it('lodging: 100 base, +35 per unit, BENG2 130, BENG3 40', () => {
      expect(calculateBENGLimits('lodging', 1.8).beng1).toBeCloseTo(100, 6);
      expect(calculateBENGLimits('lodging', 2.8).beng1).toBeCloseTo(135, 6);
      expect(calculateBENGLimits('lodging', 1.0).beng2).toBeCloseTo(130, 6);
      expect(calculateBENGLimits('lodging', 1.0).beng3).toBeCloseTo(40, 6);
    });

    it('cell: 160 base, +35 per unit, BENG2 120, BENG3 30', () => {
      expect(calculateBENGLimits('cell', 1.8).beng1).toBeCloseTo(160, 6);
      expect(calculateBENGLimits('cell', 2.8).beng1).toBeCloseTo(195, 6);
      expect(calculateBENGLimits('cell', 1.0).beng2).toBeCloseTo(120, 6);
      expect(calculateBENGLimits('cell', 1.0).beng3).toBeCloseTo(30, 6);
    });
  });

  describe('functions without a BENG requirement', () => {
    it.each(['industrial', 'other'] as const)('%s has no requirement', (fn) => {
      const limits = calculateBENGLimits(fn, 2.5);
      expect(limits.applicable).toBe(false);
      expect(limits.beng1).toBe(0);
      expect(limits.beng2).toBe(0);
      expect(limits.beng3).toBe(0);
      expect(limits.formFactor).toBeCloseTo(2.5, 6);
    });
  });

  it('never returns a limit below the base value for a negative form factor', () => {
    expect(calculateBENGLimits('residential_detached', 0).beng1).toBeCloseTo(55, 6);
    expect(calculateBENGLimits('office', -1).beng1).toBeCloseTo(90, 6);
  });
});

// ------------------------------------------------------------
// calculateFormFactor
// ------------------------------------------------------------

describe('calculateFormFactor', () => {
  it('divides the loss area by the total floor area', () => {
    const p = project([
      zone(100, [
        surface({ id: 'a', type: 'wall', area: 120 }),
        surface({ id: 'b', type: 'roof', area: 100 }),
        surface({ id: 'c', type: 'floor', area: 100 }),
      ]),
    ]);
    expect(calculateFormFactor(p)).toBeCloseTo(3.2, 6);
  });

  it('ignores internal surfaces', () => {
    const p = project([
      zone(100, [
        surface({ id: 'a', type: 'wall', area: 120 }),
        surface({ id: 'b', type: 'internal', area: 500 }),
      ]),
    ]);
    expect(calculateFormFactor(p)).toBeCloseTo(1.2, 6);
  });

  it('counts windows inside the gross surface area, not on top of it', () => {
    const withoutWindows = project([
      zone(100, [surface({ id: 'a', type: 'wall', area: 120 })]),
    ]);
    const withWindows = project([
      zone(100, [
        surface({
          id: 'a',
          type: 'wall',
          area: 120,
          windows: [
            normalizeWindow({ id: 'w1', name: 'W1', area: 20, uValue: 1.2, gValue: 0.6, orientation: 'S', surfaceId: 'a' }),
            normalizeWindow({ id: 'w2', name: 'W2', area: 15, uValue: 1.2, gValue: 0.6, orientation: 'S', surfaceId: 'a' }),
          ],
        }),
      ]),
    ]);
    expect(calculateFormFactor(withWindows)).toBeCloseTo(calculateFormFactor(withoutWindows), 6);
    expect(calculateFormFactor(withWindows)).toBeCloseTo(1.2, 6);
  });

  it('sums over all zones', () => {
    const p = project([
      zone(100, [surface({ id: 'a', area: 120 })], 'z1'),
      zone(50, [surface({ id: 'b', area: 60 })], 'z2'),
    ]);
    expect(calculateFormFactor(p)).toBeCloseTo(180 / 150, 6);
  });

  it('returns 0 when the total floor area is 0', () => {
    const p = project([zone(0, [surface({ id: 'a', area: 120 })])]);
    expect(calculateFormFactor(p)).toBe(0);
  });

  it('returns 0 for a project without zones', () => {
    expect(calculateFormFactor(project([]))).toBe(0);
  });

  it('falls back to the base limit when the form factor is 0', () => {
    const p = project([zone(0, [surface({ id: 'a', area: 120 })])]);
    const limits = calculateBENGLimits('residential_detached', calculateFormFactor(p));
    expect(limits.beng1).toBeCloseTo(55, 6);
  });
});
