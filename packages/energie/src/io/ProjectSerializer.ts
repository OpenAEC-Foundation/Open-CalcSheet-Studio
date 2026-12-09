import { IProject, BuildingFunction, IZone } from '../energy/types.js';
import { normalizeBuildingFunction } from '../energy/buildingFunction.js';
import { normalizeVentilationSystem } from '../energy/ventilationSystem.js';
import { normalizeWindow } from '../energy/window.js';

/**
 * Normalize a building function read from file. Legacy values are migrated,
 * unknown values fall back to `other` (no BENG requirement) rather than
 * silently producing a wrong verdict; see `normalizeBuildingFunction`,
 * which the exchange-format importers share.
 *
 * A non-string value (missing field, number, null) is passed on as its
 * string form so the warning names what was actually in the file.
 */
export function migrateBuildingFunction(value: unknown): BuildingFunction {
  return normalizeBuildingFunction(typeof value === 'string' ? value : String(value));
}

/** File format version written by this build. */
const FILE_VERSION = '1.3';

/**
 * File format versions this build can read. 1.0 files predate the split of
 * `residential` into `residential_detached` / `residential_apartment`;
 * `migrateBuildingFunction` handles the difference, so they load unchanged.
 * 1.0/1.1 files predate `IVentilationSystem.control` / `summerBypass` /
 * `designFlowRateOverride` and `IZone.ventilationSystemId`;
 * `normalizeVentilationSystem` fills the ventilation system defaults, and
 * an absent `ventilationSystemId` is a valid 1.2 value (it stays undefined).
 * 1.0-1.2 files predate `IWindow.tilt` / `frameFraction` /
 * `obstructionFactor` / `shading`; `normalizeWindow` fills those so an
 * existing project's solar gain keeps calculating identically (see the
 * window-shading design spec's "Migratie" section).
 */
const SUPPORTED_FILE_VERSIONS: readonly string[] = ['1.0', '1.1', '1.2', '1.3'];

/** File type identifier */
const FILE_TYPE = 'open-energy-studio';

/** Envelope for the serialized project file */
interface IProjectFile {
  version: string;
  type: string;
  project: IProject;
}

/**
 * Serialize an IProject to a JSON string suitable for saving to disk.
 */
export function serializeProject(project: IProject): string {
  const file: IProjectFile = {
    version: FILE_VERSION,
    type: FILE_TYPE,
    project,
  };
  return JSON.stringify(file, null, 2);
}

/**
 * Deserialize a JSON string (from a saved file) back into an IProject.
 * Throws if the file format is invalid.
 */
export function deserializeProject(json: string): IProject {
  const data: IProjectFile = JSON.parse(json);

  if (data.type !== FILE_TYPE) {
    throw new Error(`Invalid file format: expected type "${FILE_TYPE}", got "${data.type}"`);
  }

  if (!data.project) {
    throw new Error('Invalid file format: missing project data');
  }

  // A file without a version predates the version field and is read as 1.0.
  const version = data.version ?? '1.0';
  if (!SUPPORTED_FILE_VERSIONS.includes(version)) {
    throw new Error(
      `Unsupported file version "${version}": this build reads ` +
        `${SUPPORTED_FILE_VERSIONS.join(' and ')}`
    );
  }

  // Warn if the file has no ventilationSystems array at all
  if (!data.project.ventilationSystems) {
    console.warn('Ventilation systems missing from project file; defaulting to empty array');
  }

  return {
    ...data.project,
    buildingFunction: migrateBuildingFunction(data.project.buildingFunction),
    ventilationSystems: (data.project.ventilationSystems ?? []).map(normalizeVentilationSystem),
    zones: (data.project.zones ?? []).map(normalizeZoneWindows),
  };
}

/**
 * Fill in the shading/tilt/frameFraction/obstructionFactor defaults
 * (`normalizeWindow`) for every window of every surface in a zone, leaving
 * everything else about the zone (and its surfaces) untouched.
 */
function normalizeZoneWindows(zone: IZone): IZone {
  return {
    ...zone,
    surfaces: zone.surfaces.map((surface) => ({
      ...surface,
      // Deliberately without the surface type: a stored window that predates
      // the tilt field must migrate to the vertical default (0 when it faces
      // horizontally), the tilt the pre-shading engine effectively used for
      // every window. Passing `surface.type` here would tilt the roof lights
      // of every existing project to 45 on load and silently change their
      // solar gain. The per-surface default is for NEW windows only, and
      // lives in the window editor.
      windows: surface.windows.map((window) => normalizeWindow(window)),
    })),
  };
}
