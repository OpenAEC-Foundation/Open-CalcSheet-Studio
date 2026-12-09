// ============================================================
// Open Energy Studio - building function normalization
// ============================================================
//
// One place where a building function that comes from outside the
// application (a saved project file, an exchange file, a building model
// file) is turned into a `BuildingFunction`. Every reader uses this so
// that the fallback policy is identical everywhere: known value kept,
// legacy value migrated, anything else `other` with a visible warning.
// ------------------------------------------------------------

import { BUILDING_FUNCTIONS, type BuildingFunction } from './types.js';

/**
 * Building function values written by older versions of the file format.
 * The 2021 BENG limit table (Bbl art. 4.149) splits dwellings into
 * ground-based dwellings and apartment buildings; a legacy `residential`
 * project is read back as a ground-based dwelling.
 */
const LEGACY_BUILDING_FUNCTIONS: Record<string, BuildingFunction> = {
  residential: 'residential_detached',
};

/**
 * Normalize a building function read from a file.
 *
 * Unknown values fall back to `other` — the one function without a BENG
 * requirement — rather than to a dwelling, so an unreadable value can
 * never silently produce a pass/fail verdict against the wrong limits.
 * The substitution is reported through `console.warn` including the raw
 * value, so it is visible instead of silent.
 */
export function normalizeBuildingFunction(raw: string): BuildingFunction {
  if ((BUILDING_FUNCTIONS as readonly string[]).includes(raw)) {
    return raw as BuildingFunction;
  }
  const legacy = LEGACY_BUILDING_FUNCTIONS[raw];
  if (legacy) {
    return legacy;
  }
  console.warn(
    `Unknown building function ${JSON.stringify(raw)}; falling back to ` +
      '"other" (no BENG requirement). Check it under Project info.'
  );
  return 'other';
}
