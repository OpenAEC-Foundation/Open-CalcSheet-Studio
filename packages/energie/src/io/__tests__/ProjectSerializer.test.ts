import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deserializeProject, migrateBuildingFunction, serializeProject } from '../ProjectSerializer.js';
import { normalizeBuildingFunction } from '../../energy/buildingFunction.js';
import {
  BUILDING_FUNCTIONS,
  type IProject,
  type ISurface,
  type IVentilationSystem,
  type IWindow,
  type IZone,
} from '../../energy/types.js';

function baseProject(): IProject {
  return {
    id: 'p1',
    name: 'Test',
    description: '',
    buildingFunction: 'residential_detached',
    address: '',
    city: '',
    zones: [],
    heatingSystems: [],
    ventilationSystems: [],
    coolingSystems: [],
    hotWaterSystems: [],
    solarPV: [],
    solarThermal: [],
    constructions: [],
  };
}

/** Build a saved file with an arbitrary (possibly legacy) building function. */
function fileWith(buildingFunction: string): string {
  const json = JSON.parse(serializeProject(baseProject()));
  json.project.buildingFunction = buildingFunction;
  return JSON.stringify(json);
}

describe('migrateBuildingFunction', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('keeps every current building function unchanged, without warning', () => {
    for (const fn of BUILDING_FUNCTIONS) {
      expect(migrateBuildingFunction(fn)).toBe(fn);
    }
    expect(warn).not.toHaveBeenCalled();
  });

  it('keeps the building functions added after the 1.0 file format', () => {
    expect(migrateBuildingFunction('residential_apartment')).toBe('residential_apartment');
    expect(migrateBuildingFunction('healthcare_beds')).toBe('healthcare_beds');
    expect(migrateBuildingFunction('lodging')).toBe('lodging');
    expect(warn).not.toHaveBeenCalled();
  });

  it('migrates the legacy "residential" value to a ground-based dwelling silently', () => {
    expect(migrateBuildingFunction('residential')).toBe('residential_detached');
    expect(warn).not.toHaveBeenCalled();
  });

  it('falls back to "other" for unknown or missing values', () => {
    expect(migrateBuildingFunction('warehouse')).toBe('other');
    expect(migrateBuildingFunction('')).toBe('other');
    expect(migrateBuildingFunction(undefined)).toBe('other');
    expect(migrateBuildingFunction(42)).toBe('other');
  });

  it('warns with the raw value instead of substituting silently', () => {
    migrateBuildingFunction('warehouse');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('warehouse');
    expect(String(warn.mock.calls[0][0])).toContain('other');
  });

  it('shares its fallback policy with the exchange-format importers', () => {
    expect(migrateBuildingFunction('warehouse')).toBe(normalizeBuildingFunction('warehouse'));
    expect(migrateBuildingFunction('residential')).toBe(normalizeBuildingFunction('residential'));
  });
});

describe('file version', () => {
  it('writes the current version 1.3', () => {
    expect(JSON.parse(serializeProject(baseProject())).version).toBe('1.3');
  });

  it.each(['1.0', '1.1', '1.2', '1.3'])('reads a version %s file', (version) => {
    const json = JSON.parse(serializeProject(baseProject()));
    json.version = version;
    expect(deserializeProject(JSON.stringify(json))).toEqual(baseProject());
  });

  it('reads a file without a version field as 1.0', () => {
    const json = JSON.parse(serializeProject(baseProject()));
    delete json.version;
    expect(deserializeProject(JSON.stringify(json))).toEqual(baseProject());
  });

  it('rejects a file written by a newer format version', () => {
    const json = JSON.parse(serializeProject(baseProject()));
    json.version = '2.0';
    expect(() => deserializeProject(JSON.stringify(json))).toThrow(/2\.0/);
  });

  it('rejects a file written by format version 1.4', () => {
    const json = JSON.parse(serializeProject(baseProject()));
    json.version = '1.4';
    expect(() => deserializeProject(JSON.stringify(json))).toThrow(/1\.4/);
  });
});

describe('ventilation system migration', () => {
  it('fills control/summerBypass/designFlowRateOverride defaults on a 1.1 file that lacks them', () => {
    const project = baseProject();
    const json = JSON.parse(serializeProject(project));
    json.version = '1.1';
    // Simulate a pre-1.2 file: a ventilation system with only the old fields.
    json.project.ventilationSystems = [
      { id: 'v1', name: 'WTW', type: 'type_d', heatRecoveryEfficiency: 0.85, sfp: 0.8 },
    ];

    const loaded = deserializeProject(JSON.stringify(json));

    expect(loaded.ventilationSystems).toEqual([
      {
        id: 'v1',
        name: 'WTW',
        type: 'type_d',
        heatRecoveryEfficiency: 0.85,
        sfp: 0.8,
        control: 'none',
        summerBypass: true,
        designFlowRateOverride: undefined,
      },
    ]);
  });

  it('round-trips control/summerBypass/designFlowRateOverride and ventilationSystemId unchanged on a 1.2 file', () => {
    const ventilationSystem: IVentilationSystem = {
      id: 'v1',
      name: 'WTW centraal',
      type: 'type_d',
      heatRecoveryEfficiency: 0.85,
      sfp: 0.8,
      control: 'co2',
      summerBypass: false,
      designFlowRateOverride: 1.2,
    };
    const zone: IZone = {
      id: 'z1',
      name: 'Zone 1',
      floorArea: 50,
      volume: 130,
      height: 2.6,
      surfaces: [],
      thermalBridges: [],
      airTightness: { qv10: 0.4 },
      ventilationSystemId: 'v1',
    };
    const project: IProject = {
      ...baseProject(),
      zones: [zone],
      ventilationSystems: [ventilationSystem],
    };

    expect(deserializeProject(serializeProject(project))).toEqual(project);
  });

  it('leaves IZone.ventilationSystemId undefined when the zone does not specify one', () => {
    const zone: IZone = {
      id: 'z1',
      name: 'Zone 1',
      floorArea: 50,
      volume: 130,
      height: 2.6,
      surfaces: [],
      thermalBridges: [],
      airTightness: { qv10: 0.4 },
    };
    const project: IProject = { ...baseProject(), zones: [zone] };

    expect(deserializeProject(serializeProject(project)).zones[0].ventilationSystemId).toBeUndefined();
  });
});

describe('window shading/tilt/frameFraction/obstruction migration', () => {
  function zoneWithWindow(window: Partial<IWindow> & Pick<IWindow, 'orientation'>): IZone {
    const surface: ISurface = {
      id: 's1',
      name: 'Surface 1',
      type: 'wall',
      area: 20,
      orientation: 'S',
      constructionId: 'c1',
      zoneId: 'z1',
      windows: [{
        id: 'w1',
        name: 'Window 1',
        area: 2,
        uValue: 1.2,
        gValue: 0.5,
        surfaceId: 's1',
        ...window,
      } as IWindow],
    };
    return {
      id: 'z1',
      name: 'Zone 1',
      floorArea: 50,
      volume: 130,
      height: 2.6,
      surfaces: [surface],
      thermalBridges: [],
      airTightness: { qv10: 0.4 },
    };
  }

  it('fills tilt/frameFraction/obstructionFactor/shading defaults on a 1.2 file that lacks them', () => {
    const json = JSON.parse(serializeProject({ ...baseProject(), zones: [zoneWithWindow({ orientation: 'S' })] }));
    json.version = '1.2';
    // Simulate a pre-1.3 file: a window without the new fields at all.
    delete json.project.zones[0].surfaces[0].windows[0].tilt;
    delete json.project.zones[0].surfaces[0].windows[0].frameFraction;
    delete json.project.zones[0].surfaces[0].windows[0].obstructionFactor;
    delete json.project.zones[0].surfaces[0].windows[0].shading;

    const loaded = deserializeProject(JSON.stringify(json));

    expect(loaded.zones[0].surfaces[0].windows[0]).toEqual({
      id: 'w1',
      name: 'Window 1',
      area: 2,
      uValue: 1.2,
      gValue: 0.5,
      orientation: 'S',
      surfaceId: 's1',
      tilt: 90,
      frameFraction: 0.9,
      obstructionFactor: 1,
      shading: { type: 'none', fcSummer: 1, fcWinter: 1 },
    });
  });

  it('defaults tilt to 0 for a horizontal window on a 1.2 file', () => {
    const json = JSON.parse(serializeProject({ ...baseProject(), zones: [zoneWithWindow({ orientation: 'horizontal' })] }));
    json.version = '1.2';
    delete json.project.zones[0].surfaces[0].windows[0].tilt;

    const loaded = deserializeProject(JSON.stringify(json));

    expect(loaded.zones[0].surfaces[0].windows[0].tilt).toBe(0);
  });

  it('round-trips tilt/frameFraction/obstructionFactor/shading unchanged on a 1.3 file', () => {
    const window: IWindow = {
      id: 'w1',
      name: 'South window',
      area: 3,
      uValue: 1.1,
      gValue: 0.55,
      orientation: 'S',
      surfaceId: 's1',
      tilt: 60,
      frameFraction: 0.82,
      obstructionFactor: 0.85,
      shading: { type: 'exterior_automatic', fcSummer: 0.3, fcWinter: 1 },
    };
    const surface: ISurface = {
      id: 's1',
      name: 'Surface 1',
      type: 'wall',
      area: 20,
      orientation: 'S',
      constructionId: 'c1',
      zoneId: 'z1',
      windows: [window],
    };
    const zone: IZone = {
      id: 'z1',
      name: 'Zone 1',
      floorArea: 50,
      volume: 130,
      height: 2.6,
      surfaces: [surface],
      thermalBridges: [],
      airTightness: { qv10: 0.4 },
    };
    const project: IProject = { ...baseProject(), zones: [zone] };

    expect(deserializeProject(serializeProject(project))).toEqual(project);
  });
});

describe('deserializeProject', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('applies the building function migration when reading a file', () => {
    expect(deserializeProject(fileWith('residential')).buildingFunction)
      .toBe('residential_detached');
    expect(deserializeProject(fileWith('healthcare_beds')).buildingFunction)
      .toBe('healthcare_beds');
    expect(deserializeProject(fileWith('nonsense')).buildingFunction).toBe('other');
  });

  it('round-trips a project unchanged', () => {
    const project = baseProject();
    expect(deserializeProject(serializeProject(project))).toEqual(project);
  });

  it('rejects a file of the wrong type', () => {
    expect(() => deserializeProject(JSON.stringify({ type: 'something-else', project: {} })))
      .toThrow();
  });
});
