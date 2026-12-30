// ============================================================
// Building functions without a BENG requirement — end to end
// ============================================================
//
// Bbl art. 4.149 sets no BENG requirement for the industrial and other
// building functions. BENGLimits.test.ts covers that at the limit-table
// level; this suite runs a complete project through the engine to make
// sure the "no requirement" state survives the whole calculation: the
// limits stay 0, `bengApplicable` stays false, and every pass flag stays
// true so no consumer can render a failing verdict against a requirement
// that does not exist.

import { describe, it, expect } from 'vitest';
import { calculateBENGMonthly } from '../BENGCalculatorMonthly.js';
import type { BuildingFunction, IProject, ISurface, IZone } from '../types.js';

function surface(id: string, type: ISurface['type'], area: number): ISurface {
  return {
    id,
    name: `Surface ${id}`,
    type,
    area,
    orientation: type === 'roof' || type === 'floor' ? 'horizontal' : 'S',
    constructionId: 'c1',
    zoneId: 'z1',
    windows: [],
  };
}

function zone(): IZone {
  return {
    id: 'z1',
    name: 'Zone 1',
    floorArea: 200,
    volume: 520,
    height: 2.6,
    surfaces: [
      surface('w1', 'wall', 180),
      surface('r1', 'roof', 200),
      surface('f1', 'floor', 200),
    ],
    thermalBridges: [],
    airTightness: { qv10: 0.6 },
  };
}

/** A fully specified project, so a 0 limit cannot be an artefact of empty input. */
function project(buildingFunction: BuildingFunction): IProject {
  return {
    id: 'p1',
    name: `Test ${buildingFunction}`,
    description: '',
    buildingFunction,
    address: '',
    city: '',
    zones: [zone()],
    heatingSystems: [
      { id: 'h1', name: 'Heating', type: 'hr107', cop: 0.95, coverageFraction: 1 },
    ],
    ventilationSystems: [
      { id: 'v1', name: 'Ventilation', type: 'type_d', heatRecoveryEfficiency: 0.8, sfp: 1.0, control: 'none', summerBypass: true },
    ],
    coolingSystems: [],
    hotWaterSystems: [
      {
        id: 'hw1', name: 'Hot water', type: 'hr_combi', efficiency: 0.7,
        hasSolarBoiler: false, solarBoilerFraction: 0,
      },
    ],
    solarPV: [],
    solarThermal: [],
    constructions: [
      { id: 'c1', name: 'Construction', layers: [], rcValue: 4.5, uValue: 0.21 },
    ],
  };
}

describe.each(['industrial', 'other'] as const)(
  'a %s project has no BENG requirement',
  (buildingFunction) => {
    const result = () => calculateBENGMonthly(project(buildingFunction));

    it('reports the requirement as not applicable', () => {
      expect(result().bengApplicable).toBe(false);
    });

    it('reports all three limits as 0', () => {
      const r = result();
      expect(r.beng1Limit).toBe(0);
      expect(r.beng2Limit).toBe(0);
      expect(r.beng3Limit).toBe(0);
    });

    it('keeps every pass flag true so no consumer renders a failing verdict', () => {
      const r = result();
      expect(r.beng1Pass).toBe(true);
      expect(r.beng2Pass).toBe(true);
      expect(r.beng3Pass).toBe(true);
    });

    it('still calculates the energy values and the form factor', () => {
      const r = result();
      // Not a requirement, but the numbers must still be real: a pass flag
      // that is true because nothing was calculated would be the bug this
      // suite exists to catch.
      expect(r.beng1).toBeGreaterThan(0);
      expect(r.beng2).toBeGreaterThan(0);
      expect(r.formFactor).toBeCloseTo(580 / 200, 6);
      expect(r.totalFloorArea).toBeCloseTo(200, 6);
    });
  }
);
