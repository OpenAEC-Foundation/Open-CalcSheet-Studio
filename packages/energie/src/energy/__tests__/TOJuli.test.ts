// ============================================================
// TOjuli (NTA 8800 hoofdstuk 19) – summer comfort per orientation
// ============================================================
//
// TOjuli is the July cooling demand of one facade orientation, normalised
// on the heat transfer of that same part of the building:
//
//   TOjuli;or = Q_C;nd;juli;or × 1000 / (H_or × 744)
//
// The share of an orientation is its share of the gross WALL area
// (s_or = A_wall;or / A_wall;total, `type === 'wall'` surfaces only), so the
// tests build houses out of facade walls and hang the windows on them.
//
// The suite covers the spec cases (a)-(g):
//   (a) the formula on a single-facade house, both re-derived from the
//       shared building blocks and as one fully closed-form number;
//   (b) two facades: the result is the maximum, south above north;
//   (c) active cooling: not applicable, pass, value unchanged;
//   (d) a non-residential function: not applicable;
//   (e) no windows: 0 and pass;
//   (f) the 1.20 K limit boundary;
//   (g) the reference fixtures, plus the regression that a small window on
//       a large facade cannot take over the result.

import { describe, it, expect } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

import {
  calculateTOJuli,
  isTOJuliApplicable,
  splitSolarGain,
  wallAreaByOrientation,
} from '../TOJuli.js';
import { readProjectFile } from '../../io/loadProjectFile.js';
import { calculateBENGMonthly } from '../BENGCalculatorMonthly.js';
import {
  buildCoolingLossArrays,
  calculateMonthlyCoolingDemand,
} from '../MonthlyCoolingDemand.js';
import { calculateTransmissionLossCoefficient } from '../MonthlyTransmissionLoss.js';
import {
  infiltrationHeatTransfer,
  totalVentilationHeatTransfer,
} from '../MonthlyVentilationLoss.js';
import {
  calculateMonthlySolarGain,
  calculateMonthlySolarGainByOrientation,
} from '../MonthlySolarGain.js';
import { calculateMonthlyInternalGain } from '../MonthlyInternalGain.js';
import { TO_JULI_LIMIT, TO_JULI_HOURS } from '../Constants.js';
import { normalizeWindow } from '../window.js';
import type {
  BuildingFunction,
  ICoolingSystem,
  IProject,
  ISurface,
  IWindow,
  IZone,
  MonthlyValues,
  Orientation,
} from '../types.js';

const JULY = 6;

const __dirname = dirname(fileURLToPath(import.meta.url));
const TRAINING_DATA_DIR = join(__dirname, '../../../referentie');

// ------------------------------------------------------------
// Synthetic house
// ------------------------------------------------------------
// One zone of 100 m² floor area with 100 m² of facade in total, an airtight
// envelope (qv10 = 0, so H_inf = 0) and no ventilation system, so every
// coefficient can be written out by hand:
//   H_T   = 0.2 × (100 - A_win) + 1.0 × A_win
//   H_ve  = 0.34 × 3.6 × 0.9 × 100 = 110.16  (f_reg = f_time = 1, no HR)
//   H_inf = 0

interface WindowSpec {
  orientation: Orientation;
  area: number;
  gValue: number;
}

interface FacadeSpec {
  orientation: Orientation;
  /** Gross area of the surface, windows included. */
  area: number;
  windows: WindowSpec[];
  /** Defaults to 'wall'; a roof surface carries no orientation share of its own. */
  surfaceType?: 'wall' | 'roof';
}

function facade(spec: FacadeSpec, index: number): ISurface {
  const id = `s${index}`;
  const windows: IWindow[] = spec.windows.map((win, i) => normalizeWindow({
    id: `win${index}-${i}`,
    name: `Window ${index}-${i}`,
    area: win.area,
    uValue: 1.0,
    gValue: win.gValue,
    orientation: win.orientation,
    surfaceId: id,
  }));
  return {
    id,
    name: `${spec.surfaceType === 'roof' ? 'Roof' : 'Facade'} ${spec.orientation}`,
    type: spec.surfaceType ?? 'wall',
    area: spec.area,
    orientation: spec.orientation,
    constructionId: 'c1',
    zoneId: 'z1',
    windows,
  };
}

function testZone(facades: FacadeSpec[]): IZone {
  return {
    id: 'z1',
    name: 'Zone 1',
    floorArea: 100,
    volume: 250,
    height: 2.5,
    surfaces: facades.map(facade),
    thermalBridges: [],
    airTightness: { qv10: 0 },
  };
}

function testProject(
  facades: FacadeSpec[],
  options: {
    buildingFunction?: BuildingFunction;
    coolingSystems?: ICoolingSystem[];
  } = {},
): IProject {
  return {
    id: 'p1',
    name: 'TOjuli test house',
    description: '',
    buildingFunction: options.buildingFunction ?? 'residential_detached',
    address: '',
    city: '',
    zones: [testZone(facades)],
    heatingSystems: [
      { id: 'h1', name: 'Heating', type: 'hr107', cop: 0.95, coverageFraction: 1 },
    ],
    ventilationSystems: [],
    coolingSystems: options.coolingSystems ?? [],
    hotWaterSystems: [],
    solarPV: [],
    solarThermal: [],
    constructions: [
      { id: 'c1', name: 'Construction', layers: [], rcValue: 5, uValue: 0.2 },
    ],
  };
}

/** A house with one 100 m² south facade carrying the given windows. */
function southFacadeHouse(
  windows: WindowSpec[],
  options: Parameters<typeof testProject>[1] = {},
): IProject {
  return testProject([{ orientation: 'S', area: 100, windows }], options);
}

/**
 * The coefficients the engine feeds into `calculateTOJuli`, built from the
 * same shared helpers the monthly BENG calculator uses.
 */
function contextFor(project: IProject) {
  const totalFloorArea = project.zones.reduce((sum, z) => sum + z.floorArea, 0);
  let hi = 0;
  for (const zone of project.zones) {
    hi += infiltrationHeatTransfer(zone);
  }
  return {
    ht: calculateTransmissionLossCoefficient(project.zones, project.constructions),
    hvCooling: totalVentilationHeatTransfer(
      project.zones,
      project.ventilationSystems,
      project.buildingFunction,
      'cooling',
    ),
    hi,
    monthlyInternalGain: calculateMonthlyInternalGain(
      totalFloorArea,
      project.buildingFunction,
    ),
  };
}

/** The July cooling demand of one orientation share, from the shared balance. */
function julyCoolingDemandFor(
  project: IProject,
  orientation: Orientation,
  share: number,
): number {
  const ctx = contextFor(project);
  const solarByOrientation = calculateMonthlySolarGainByOrientation(project.zones);
  const solar = solarByOrientation[orientation] as MonthlyValues;

  const { transmission, ventilation, infiltration } = buildCoolingLossArrays(
    ctx.ht,
    ctx.hvCooling,
    ctx.hi,
    share,
  );
  const internal = new Array(12).fill(0) as MonthlyValues;
  for (let m = 0; m < 12; m++) {
    internal[m] = share * ctx.monthlyInternalGain[m];
  }

  const { coolingDemand } = calculateMonthlyCoolingDemand(
    transmission,
    ventilation,
    infiltration,
    solar,
    internal,
  );
  return coolingDemand[JULY];
}

describe('TOjuli per orientation', () => {
  // ----------------------------------------------------------
  // (a) the formula itself
  // ----------------------------------------------------------
  describe('(a) a house with one south facade and one south window', () => {
    const project = southFacadeHouse([{ orientation: 'S', area: 10, gValue: 0.5 }]);

    it('reports one orientation, carrying its July demand and heat transfer', () => {
      const result = calculateTOJuli(project, contextFor(project));
      const ctx = contextFor(project);

      expect(result.allocationKey).toBe('wall');
      expect(result.perOrientation).toHaveLength(1);
      const south = result.perOrientation[0];
      expect(south.orientation).toBe('S');
      // All facade area is south: the share is 1, so the whole house transfers.
      expect(south.heatTransfer).toBeCloseTo(ctx.ht + ctx.hvCooling + ctx.hi, 9);
      expect(south.coolingDemandJuly).toBeCloseTo(
        julyCoolingDemandFor(project, 'S', 1),
        9,
      );
    });

    it('is the July cooling demand normalised on H × 744, rebuilt from the shared blocks', () => {
      const result = calculateTOJuli(project, contextFor(project));
      const ctx = contextFor(project);

      const h = ctx.ht + ctx.hvCooling + ctx.hi;
      const expected =
        (julyCoolingDemandFor(project, 'S', 1) * 1000) / (h * TO_JULI_HOURS);

      expect(result.perOrientation[0].value).toBeCloseTo(expected, 9);
      expect(result.value).toBeCloseTo(Math.round(expected * 100) / 100, 9);
    });

    it('matches the closed-form number computed by hand', () => {
      // One 100 m² south wall, one 10 m² south window, so s_S = 100/100 = 1.
      // H_T   = 0.2 × 90 + 1.0 × 10                 =  28.00 W/K
      // H_ve  = 0.34 × 3.6 × (0.9 × 100)            = 110.16 W/K
      // H     = 138.16 W/K,  H_inf = 0
      // Q_sol = 10 × 0.5 × 81.62 × 0.9              = 367.29 kWh (July, south)
      // Q_int = 5 × 100 × 744 / 1000                = 372.00 kWh
      // Q_los = 138.16 × (25 - 18.05) × 744 / 1000  = 714.3977 kWh
      // gamma = 0.9663295,  eta = (1-g^5)/(1-g^6)   =   0.8472718
      // Q_C   = 739.29 - eta × 714.3977             = 134.0009 kWh
      // TOjuli = 134.0009 × 1000 / (138.16 × 744)   =   1.30362 K
      const result = calculateTOJuli(project, contextFor(project));
      expect(result.perOrientation[0].value).toBeCloseTo(1.3036245628, 8);
      expect(result.value).toBe(1.3);
      expect(result.limit).toBe(TO_JULI_LIMIT);
      expect(result.applicable).toBe(true);
      expect(result.pass).toBe(false);
    });
  });

  // ----------------------------------------------------------
  // (b) two orientations
  // ----------------------------------------------------------
  describe('(b) a house with a south and a north facade', () => {
    // 50 m² of facade each, one 10 m² window per facade: equal shares of 0.5.
    const project = testProject([
      { orientation: 'S', area: 50, windows: [{ orientation: 'S', area: 10, gValue: 0.5 }] },
      { orientation: 'N', area: 50, windows: [{ orientation: 'N', area: 10, gValue: 0.5 }] },
    ]);

    it('scores south above north', () => {
      const result = calculateTOJuli(project, contextFor(project));
      const byOrientation = new Map(
        result.perOrientation.map(o => [o.orientation, o.value]),
      );
      expect(result.perOrientation).toHaveLength(2);
      expect(byOrientation.get('S')!).toBeGreaterThan(byOrientation.get('N')!);
    });

    it('reports the maximum over the orientations', () => {
      const result = calculateTOJuli(project, contextFor(project));
      const max = Math.max(...result.perOrientation.map(o => o.value));
      expect(result.value).toBeCloseTo(Math.round(max * 100) / 100, 9);
    });

    it('splits the heat transfer over the facade-area shares', () => {
      const result = calculateTOJuli(project, contextFor(project));
      const ctx = contextFor(project);
      const h = ctx.ht + ctx.hvCooling + ctx.hi;
      // Equal facade areas: each orientation carries half the house.
      for (const entry of result.perOrientation) {
        expect(entry.heatTransfer).toBeCloseTo(0.5 * h, 9);
        expect(entry.coolingDemandJuly).toBeCloseTo(
          julyCoolingDemandFor(project, entry.orientation, 0.5),
          9,
        );
        expect(entry.value).toBeCloseTo(
          (entry.coolingDemandJuly * 1000) / (entry.heatTransfer * TO_JULI_HOURS),
          9,
        );
      }
    });

    it('follows the facade area, not the glazing: a bigger south facade takes a bigger share', () => {
      // Same windows, but 75 m² of south facade against 25 m² of north.
      const skewed = testProject([
        { orientation: 'S', area: 75, windows: [{ orientation: 'S', area: 10, gValue: 0.5 }] },
        { orientation: 'N', area: 25, windows: [{ orientation: 'N', area: 10, gValue: 0.5 }] },
      ]);
      const ctx = contextFor(skewed);
      const h = ctx.ht + ctx.hvCooling + ctx.hi;
      const result = calculateTOJuli(skewed, ctx);
      const byOrientation = new Map(
        result.perOrientation.map(o => [o.orientation, o.heatTransfer]),
      );
      expect(byOrientation.get('S')!).toBeCloseTo(0.75 * h, 9);
      expect(byOrientation.get('N')!).toBeCloseTo(0.25 * h, 9);
    });
  });

  // ----------------------------------------------------------
  // (c) active cooling
  // ----------------------------------------------------------
  describe('(c) a house with active cooling', () => {
    const windows: WindowSpec[] = [{ orientation: 'S', area: 10, gValue: 0.5 }];
    const bare = southFacadeHouse(windows);
    const cooled = southFacadeHouse(windows, {
      coolingSystems: [
        { id: 'cool-1', name: 'Split unit', type: 'split_unit', eer: 3.0 },
      ],
    });

    it('is not applicable and passes', () => {
      const result = calculateTOJuli(cooled, contextFor(cooled));
      expect(isTOJuliApplicable(cooled)).toBe(false);
      expect(result.applicable).toBe(false);
      expect(result.pass).toBe(true);
    });

    it('still reports the same value for information', () => {
      const cooledResult = calculateTOJuli(cooled, contextFor(cooled));
      const bareResult = calculateTOJuli(bare, contextFor(bare));
      expect(cooledResult.value).toBe(bareResult.value);
      expect(cooledResult.perOrientation[0].value).toBeCloseTo(
        bareResult.perOrientation[0].value,
        12,
      );
      // The bare house fails: the exemption is what flips the verdict.
      expect(bareResult.pass).toBe(false);
    });

    it('treats a cooling system of type none as no active cooling', () => {
      const uncooled = southFacadeHouse(windows, {
        coolingSystems: [
          { id: 'cool-1', name: 'No cooling', type: 'none', eer: 0 },
        ],
      });
      expect(isTOJuliApplicable(uncooled)).toBe(true);
      expect(calculateTOJuli(uncooled, contextFor(uncooled)).applicable).toBe(true);
    });
  });

  // ----------------------------------------------------------
  // (d) non-residential function
  // ----------------------------------------------------------
  describe('(d) an assembly building', () => {
    const project = southFacadeHouse([{ orientation: 'S', area: 10, gValue: 0.5 }], {
      buildingFunction: 'assembly',
    });

    it('is not applicable and passes, but still reports a value', () => {
      const result = calculateTOJuli(project, contextFor(project));
      expect(isTOJuliApplicable(project)).toBe(false);
      expect(result.applicable).toBe(false);
      expect(result.pass).toBe(true);
      expect(result.perOrientation).toHaveLength(1);
    });

    it('is applicable for an apartment', () => {
      const apartment = southFacadeHouse([{ orientation: 'S', area: 10, gValue: 0.5 }], {
        buildingFunction: 'residential_apartment',
      });
      expect(isTOJuliApplicable(apartment)).toBe(true);
    });
  });

  // ----------------------------------------------------------
  // (e) no windows
  // ----------------------------------------------------------
  describe('(e) a house without windows', () => {
    const project = southFacadeHouse([]);

    it('reports 0 and passes, with no orientations', () => {
      // Spec edge case: no windows means no summer solar load to report on,
      // so no orientation parts are built even though the facade exists.
      const result = calculateTOJuli(project, contextFor(project));
      expect(result.value).toBe(0);
      expect(result.pass).toBe(true);
      expect(result.applicable).toBe(true);
      expect(result.allocationKey).toBe('none');
      expect(result.perOrientation).toEqual([]);
    });

    it('ignores a window with zero area', () => {
      const withEmptyWindow = southFacadeHouse([
        { orientation: 'S', area: 0, gValue: 0.6 },
      ]);
      const result = calculateTOJuli(withEmptyWindow, contextFor(withEmptyWindow));
      expect(result.value).toBe(0);
      expect(result.allocationKey).toBe('none');
      expect(result.perOrientation).toEqual([]);
    });
  });

  // ----------------------------------------------------------
  // (f) the limit
  // ----------------------------------------------------------
  describe('(f) the 1.20 K limit', () => {
    it('passes just below the limit and fails just above it', () => {
      // Same house as (a) with a lower g-value: 0.47 lands on 1.17 K,
      // 0.48 on 1.22 K.
      const below = southFacadeHouse([{ orientation: 'S', area: 10, gValue: 0.47 }]);
      const above = southFacadeHouse([{ orientation: 'S', area: 10, gValue: 0.48 }]);

      const belowResult = calculateTOJuli(below, contextFor(below));
      const aboveResult = calculateTOJuli(above, contextFor(above));

      expect(belowResult.value).toBeLessThanOrEqual(TO_JULI_LIMIT);
      expect(belowResult.pass).toBe(true);
      expect(aboveResult.value).toBeGreaterThan(TO_JULI_LIMIT);
      expect(aboveResult.pass).toBe(false);
    });

    it('compares the reported (rounded) value, so 1.20 K still passes', () => {
      // g = 0.477 gives 1.2041 K unrounded, reported as 1.20 K: the verdict
      // follows the number the report shows, never contradicting it.
      const project = southFacadeHouse([{ orientation: 'S', area: 10, gValue: 0.477 }]);
      const result = calculateTOJuli(project, contextFor(project));
      expect(result.perOrientation[0].value).toBeGreaterThan(TO_JULI_LIMIT);
      expect(result.value).toBe(1.2);
      expect(result.pass).toBe(true);
    });
  });

  // ----------------------------------------------------------
  // Roof lights have no orientation of their own
  // ----------------------------------------------------------
  describe('a horizontal window (roof light)', () => {
    it('is spread over the facade orientations instead of forming its own part', () => {
      const project = testProject([
        { orientation: 'S', area: 75, windows: [] },
        {
          orientation: 'N',
          area: 25,
          windows: [{ orientation: 'horizontal', area: 4, gValue: 0.6 }],
        },
      ]);
      const result = calculateTOJuli(project, contextFor(project));

      expect(result.perOrientation.map(o => o.orientation).sort()).toEqual(['N', 'S']);
      // The roof light sits on the north wall but loads the south part most,
      // because south owns three quarters of the facade area.
      const bySize = new Map(
        result.perOrientation.map(o => [o.orientation, o.coolingDemandJuly]),
      );
      expect(bySize.get('S')!).toBeGreaterThan(bySize.get('N')!);
    });
  });

  // ----------------------------------------------------------
  // A window in a roof has no orientation of its own either,
  // even when its own orientation matches an existing wall
  // ----------------------------------------------------------
  describe('a window in a sloped roof', () => {
    it('is spread over the wall orientations by their share, not kept on its own matching orientation', () => {
      // 75/25 m² of S/N wall, no wall windows, and a south-facing roof plane
      // carrying the only window. Because none of the gain is "own" to
      // either wall part, the cooling balance is exactly linear in the
      // wall share (loss and gain both scale by the same share, so the
      // gamma/eta ratio is share-independent): S gets 0.75 of the shared
      // gain and 0.75 of H, N gets 0.25 of both, so their July cooling
      // demand is in the same 3:1 ratio as their wall share, and the
      // normalised TOjuli value comes out identical for both orientations.
      const project = testProject([
        { orientation: 'S', area: 75, windows: [] },
        { orientation: 'N', area: 25, windows: [] },
      ]);
      project.zones[0].surfaces.push(
        facade(
          {
            orientation: 'S',
            area: 50,
            surfaceType: 'roof',
            windows: [{ orientation: 'S', area: 4, gValue: 0.6 }],
          },
          99,
        ),
      );

      const result = calculateTOJuli(project, contextFor(project));
      expect(result.perOrientation.map(o => o.orientation).sort()).toEqual(['N', 'S']);

      const byOrientation = new Map(
        result.perOrientation.map(o => [o.orientation, o]),
      );
      const south = byOrientation.get('S')!;
      const north = byOrientation.get('N')!;

      expect(south.coolingDemandJuly).toBeCloseTo(3 * north.coolingDemandJuly, 9);
      expect(south.value).toBeCloseTo(north.value, 9);
    });
  });
});

// ------------------------------------------------------------
// (g) the reference fixtures
// ------------------------------------------------------------

function loadFixture(filename: string): IProject {
  return readProjectFile(join(TRAINING_DATA_DIR, filename)).project;
}

function clone(project: IProject): IProject {
  return JSON.parse(JSON.stringify(project)) as IProject;
}

/** The wall orientations of a project, the ones TOjuli reports on. */
function wallOrientations(project: IProject): Set<Orientation> {
  const orientations = new Set<Orientation>();
  for (const zone of project.zones) {
    for (const surface of zone.surfaces) {
      if (surface.type !== 'wall') continue;
      if (surface.orientation === 'horizontal') continue;
      if (surface.area <= 0) continue;
      orientations.add(surface.orientation);
    }
  }
  return orientations;
}

const FIXTURES: { id: string; file: string; residential: boolean }[] = [
  { id: '2786', file: '2786-referentiegebouw-c.oes.json', residential: false },
  { id: '2467', file: '2467-referentiewoning-a.oes.json', residential: true },
  { id: '2522', file: '2522-referentiewoning-b.oes.json', residential: true },
];

describe('(g) the reference fixtures', () => {
  for (const fixture of FIXTURES) {
    describe(fixture.id, () => {
      const project = loadFixture(fixture.file);

      it('is exempt from the requirement, matching the reference verdict', () => {
        // The two houses have a split unit, the assembly building is not a
        // residential function: all three are exempt, which is why the
        // reference reports the requirement as met / not applicable.
        const result = calculateBENGMonthly(project);
        expect(result.toJuli.applicable).toBe(false);
        expect(result.toJuli.pass).toBe(true);
      });

      it('lands in a plausible range once its cooling system is removed', () => {
        if (!fixture.residential) return;
        // Plausibility, not calibration: the model is not tied to an
        // external reference calculation. With the wall-share key (sloped
        // roofs no longer count as facade), both houses' south wall carries
        // all the south glass on about a fifth of the wall's heat transfer:
        // 2467's south wall is 51.6 W/K of 234.6 W/K total (22%), giving
        // 2.40 K; 2522's south wall is 29.7 W/K of 133.6 W/K (22%), giving
        // 3.38 K. Neither is a verdict on the real fixtures — both have a
        // cooling system and are exempt.
        const uncooled: IProject = { ...project, coolingSystems: [] };
        const result = calculateBENGMonthly(uncooled);
        expect(result.toJuli.applicable).toBe(true);
        expect(result.toJuli.value).toBeGreaterThan(0);
        expect(result.toJuli.value).toBeLessThan(4);
      });

      it('covers every wall orientation of the fixture', () => {
        const result = calculateBENGMonthly(project);
        expect(new Set(result.toJuli.perOrientation.map(o => o.orientation))).toEqual(
          wallOrientations(project),
        );
      });
    });
  }
});

// ------------------------------------------------------------
// Regression: a small window may not take over the result
// ------------------------------------------------------------
// With the glazing fraction as the key, a sliver of glass on an otherwise
// blind facade got a sliver of the heat transfer while carrying its full
// solar gain, so TOjuli exploded. The wall-share key must be insensitive
// to it.

describe('a 0.2 m² window on a large facade (fixture 2522, no cooling)', () => {
  const NE_WALL_ID = 'test-ne-wall';

  /** Fixture 2522 without cooling, guaranteed to have a north-east facade. */
  function baseProject(): IProject {
    const project = clone(loadFixture('2522-referentiewoning-b.oes.json'));
    project.coolingSystems = [];

    const hasNE = project.zones.some(zone =>
      zone.surfaces.some(
        surface => surface.type !== 'internal' && surface.orientation === 'NE',
      ),
    );
    if (!hasNE) {
      // The fixture has only N/E/S/W walls, so the regression needs a NE
      // facade to hang the window on. It is added to both variants, so the
      // comparison isolates the window.
      const zone = project.zones[0];
      const wall = zone.surfaces.find(surface => surface.type === 'wall');
      zone.surfaces.push({
        id: NE_WALL_ID,
        name: 'NE wall (test)',
        type: 'wall',
        area: 20,
        orientation: 'NE',
        constructionId: wall!.constructionId,
        zoneId: zone.id,
        windows: [],
      });
    }
    return project;
  }

  it('moves TOjuli by less than 0.1 K and does not flip the verdict', () => {
    const base = baseProject();
    const withWindow = clone(base);
    const neWall = withWindow.zones
      .flatMap(zone => zone.surfaces)
      .find(surface => surface.type !== 'internal' && surface.orientation === 'NE')!;
    neWall.windows.push(normalizeWindow({
      id: 'test-ne-window',
      name: 'NE window (test)',
      area: 0.2,
      uValue: 1.4,
      gValue: 0.6,
      orientation: 'NE',
      surfaceId: neWall.id,
    }));

    const before = calculateBENGMonthly(base).toJuli;
    const after = calculateBENGMonthly(withWindow).toJuli;

    expect(before.applicable).toBe(true);
    expect(after.applicable).toBe(true);
    expect(Math.abs(after.value - before.value)).toBeLessThan(0.1);
    expect(after.pass).toBe(before.pass);
  });
});

// ------------------------------------------------------------
// The per-orientation solar gain must add up to the whole-house gain
// ------------------------------------------------------------

describe('per-orientation solar gain', () => {
  it('sums to the whole-house monthly solar gain', () => {
    const project = southFacadeHouse([
      { orientation: 'S', area: 10, gValue: 0.5 },
      { orientation: 'N', area: 4, gValue: 0.6 },
      { orientation: 'W', area: 6, gValue: 0.55 },
    ]);
    const total = calculateMonthlySolarGain(project.zones);
    const byOrientation = calculateMonthlySolarGainByOrientation(project.zones);

    for (let m = 0; m < 12; m++) {
      const summed = Object.values(byOrientation).reduce(
        (sum, monthly) => sum + (monthly as MonthlyValues)[m],
        0,
      );
      expect(summed).toBeCloseTo(total[m], 9);
    }
  });
});

// ------------------------------------------------------------
// The window-area fallback: windows, but no wall to key on
// ------------------------------------------------------------
// A model can carry windows without a single `type === 'wall'` surface (an
// import that types every facade as a roof, for instance). The wall-area key
// is then 0, but the summer solar load is real, so the same code path runs
// on the window area per orientation and the result says so.

describe('a model with windows but no wall surfaces (fixture 2522, no cooling)', () => {
  /** Fixture 2522 without cooling, with every wall retyped as a roof. */
  function wallessProject(): IProject {
    const project = clone(loadFixture('2522-referentiewoning-b.oes.json'));
    project.coolingSystems = [];
    for (const zone of project.zones) {
      for (const surface of zone.surfaces) {
        if (surface.type === 'wall') surface.type = 'roof';
      }
    }
    return project;
  }

  it('keys the orientation split on the window area and still produces a value', () => {
    const project = wallessProject();
    expect(wallAreaByOrientation(project).size).toBe(0);

    const result = calculateBENGMonthly(project).toJuli;
    expect(result.allocationKey).toBe('window');
    expect(result.perOrientation.length).toBeGreaterThan(0);
    expect(result.value).toBeGreaterThan(0);
    // The verdict is a real one, not the free pass a 0 K value would give.
    expect(result.applicable).toBe(true);
  });

  it('has no key at all once the windows are gone', () => {
    const project = wallessProject();
    for (const zone of project.zones) {
      for (const surface of zone.surfaces) {
        surface.windows = [];
      }
    }

    const result = calculateBENGMonthly(project).toJuli;
    expect(result.allocationKey).toBe('none');
    expect(result.perOrientation).toEqual([]);
    expect(result.value).toBe(0);
    expect(result.pass).toBe(true);
  });

  it('prefers the wall area whenever there is any', () => {
    // The untouched fixture has walls, so the fallback must not kick in.
    const project = clone(loadFixture('2522-referentiewoning-b.oes.json'));
    project.coolingSystems = [];
    expect(calculateBENGMonthly(project).toJuli.allocationKey).toBe('wall');
  });
});

// ------------------------------------------------------------
// The split may not create or lose solar gain
// ------------------------------------------------------------

describe('splitSolarGain', () => {
  it('conserves the whole-building solar gain over the orientation parts', () => {
    // Windows in walls (own gain), a window in a roof and a roof light (both
    // shared), so every branch of the split is exercised at once.
    const project = testProject([
      { orientation: 'S', area: 60, windows: [{ orientation: 'S', area: 10, gValue: 0.5 }] },
      {
        orientation: 'N',
        area: 40,
        windows: [
          { orientation: 'N', area: 4, gValue: 0.6 },
          { orientation: 'horizontal', area: 2, gValue: 0.6 },
        ],
      },
      {
        orientation: 'E',
        area: 30,
        surfaceType: 'roof',
        windows: [{ orientation: 'E', area: 5, gValue: 0.55 }],
      },
    ]);

    const wallAreas = wallAreaByOrientation(project);
    const totalWallArea = [...wallAreas.values()].reduce((sum, area) => sum + area, 0);
    const { own, shared } = splitSolarGain(project, wallAreas);
    const total = calculateMonthlySolarGain(project.zones);

    for (let m = 0; m < 12; m++) {
      let summed = 0;
      for (const [orientation, area] of wallAreas) {
        const share = area / totalWallArea;
        summed += (own[orientation]?.[m] ?? 0) + share * shared[m];
      }
      expect(summed).toBeCloseTo(total[m], 9);
    }
  });
});
