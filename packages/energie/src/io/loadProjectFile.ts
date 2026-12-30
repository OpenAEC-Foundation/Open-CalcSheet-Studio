// ============================================================
// Open Energy Studio – fixture / project-file loading for tests and tools
// ============================================================
//
// The reference fixtures under `training-data/*.oes.json` are read by
// several tests and tools (BENG validation, the reference-project suite,
// the solar-gain and TOjuli legacy-regression suites). Reading them with a
// bare `JSON.parse` skips `deserializeProject`'s migration, so a fixture's
// windows never gain `tilt`/`frameFraction`/`obstructionFactor`/`shading`
// and its `buildingFunction`/`ventilationSystems` never go through their
// own normalizers. The engine used to paper over the window gap itself
// (`calculateMonthlySolarGainByWindow` called `normalizeWindow` per
// window); now that the engine trusts its input types, every fixture
// reader must produce a fully-migrated `IProject`, which is what this file
// centralizes.
// ------------------------------------------------------------

import { readFileSync } from 'fs';
import { deserializeProject } from './ProjectSerializer.js';
import type { IProject } from '../energy/types.js';

/** File type identifier `deserializeProject` requires (see `ProjectSerializer`). */
const FILE_TYPE = 'open-energy-studio';

/**
 * The fixtures' own wrapper shape: `{ meta, project }`, where `meta`
 * carries the reference values (BENG1-3, TOjuli, ...) used to validate the
 * engine, plus the file-format `version` of the embedded `project`. This is
 * NOT the envelope `deserializeProject` expects (`{ version, type,
 * project }`, written by `serializeProject`) — `meta` is a fixture-only
 * convention, so `loadProjectFromJson` re-wraps before delegating.
 */
export interface FixtureFile {
  meta: { version?: string; [key: string]: unknown };
  project: IProject;
}

/**
 * Parse a `.oes.json` fixture's JSON text and return its `project`,
 * migrated exactly as `ProjectSerializer` would migrate a file opened by
 * the app: window defaults (`normalizeWindow`), building-function
 * normalization, and ventilation-system defaults.
 *
 * Delegates to `deserializeProject` rather than duplicating its migration
 * logic. The fixture's own `{ meta, project }` wrapper is not the envelope
 * `deserializeProject` expects (`{ version, type, project }`), so this
 * re-wraps `project` under `meta.version` (falling back to '1.0', the same
 * default `deserializeProject` uses for a file with no version at all)
 * before delegating.
 */
export function loadProjectFromJson(json: string): IProject {
  const file = JSON.parse(json) as FixtureFile;
  const envelope = {
    version: file.meta?.version ?? '1.0',
    type: FILE_TYPE,
    project: file.project,
  };
  return deserializeProject(JSON.stringify(envelope));
}

/**
 * Read a `.oes.json` fixture file from disk, returning both its `meta`
 * block untouched (callers that need `meta.referenceValues` read it from
 * here) and its migrated `project`.
 *
 * @param path - Absolute path to the fixture file
 */
export function readProjectFile(path: string): { meta: FixtureFile['meta']; project: IProject } {
  const raw = readFileSync(path, 'utf-8');
  const file = JSON.parse(raw) as FixtureFile;
  return { meta: file.meta, project: loadProjectFromJson(raw) };
}
