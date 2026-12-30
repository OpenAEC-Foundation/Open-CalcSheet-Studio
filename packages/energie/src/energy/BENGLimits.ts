// ============================================================
// Open Energy Studio - BENG limit values (Bbl art. 4.149)
// ============================================================
//
// Source: the definitive BENG requirements as announced in the letter of
// the Ministry of the Interior and Kingdom Relations (BZK) of 7 June 2019,
// reference 2019-0000310705, annex 3 "de definitieve BENG-eisen"; codified
// in Besluit bouwwerken leefomgeving (Bbl), artikel 4.149, as in force per
// 1 January 2021. The limits for BENG 1 (energy demand,
// kWh/(m2 usable floor area . year)) depend on the form factor
// A_ls / A_g, where
//
//   A_ls = the total heat loss area of the building envelope
//          (gross, windows included in the gross surface area)
//   A_g  = the total usable floor area (gebruiksoppervlakte)
//
// BENG 2 (primary fossil energy use, kWh/(m2.year)) and BENG 3
// (renewable energy share, %) are flat values per building function.
//
// Building functions "industrie" (industrial) and "overige
// gebruiksfunctie" (other) have no BENG requirement in the Bbl;
// calculateBENGLimits returns applicable = false with zero limits
// for those, and callers must present "no requirement" rather than
// a pass/fail verdict.
//
// Assumptions that are not literally in the source text are marked
// with "Assumption:" below.
// ------------------------------------------------------------

import type { BuildingFunction, IProject } from './types.js';

/** Resolved BENG limits for one building function and form factor. */
export interface BENGLimitResult {
  /** BENG 1 limit: maximum energy demand in kWh/(m2.year). 0 when not applicable. */
  beng1: number;
  /** BENG 2 limit: maximum primary fossil energy in kWh/(m2.year). 0 when not applicable. */
  beng2: number;
  /** BENG 3 limit: minimum renewable energy share in %. 0 when not applicable. */
  beng3: number;
  /** False for building functions without a BENG requirement (industrial, other). */
  applicable: boolean;
  /** The form factor A_ls/A_g the limits were derived from. */
  formFactor: number;
}

/**
 * One row of the source table.
 *
 * BENG 1 is piecewise linear in the form factor f:
 *   f <= threshold           -> base
 *   threshold < f <= knee    -> slopeBase + slope * (f - slopeAnchor)
 *   f > knee                 -> upperBase + upperSlope * (f - knee)
 *
 * `slopeBase` / `slopeAnchor` default to `base` / `threshold`, i.e. the
 * sloped branch starts exactly where the flat branch ends. They are only
 * set for `residential_apartment`, whose sloped branch is anchored at a
 * different point than its flat limit (see the note on that row).
 *
 * Rows without a second branch leave `knee` undefined, which means the
 * first slope keeps running for every form factor above the threshold.
 */
interface BENGLimitRow {
  base: number;
  threshold: number;
  slope: number;
  slopeBase?: number;
  slopeAnchor?: number;
  knee?: number;
  upperBase?: number;
  upperSlope?: number;
  beng2: number;
  beng3: number;
}

/**
 * BENG limits per building function.
 *
 * Building functions in the source table that this application does not
 * model separately:
 *   - "bijeenkomstfunctie voor kinderopvang" (day care), which has its own
 *     row (160 + 30 * (f - 1.8), BENG 2 = 70, BENG 3 = 40 %) and here falls
 *     under the generic `assembly` row;
 *   - "andere logiesfunctie" (a lodging function that is not part of a
 *     logiesgebouw), which follows the residential row; `lodging` here is
 *     the "logiesfunctie in een logiesgebouw" row.
 */
const BENG_LIMIT_TABLE: Partial<Record<BuildingFunction, BENGLimitRow>> = {
  // Grondgebonden woning (single-family / ground-based dwelling)
  residential_detached: {
    base: 55, threshold: 1.5, slope: 30,
    knee: 3.0, upperBase: 100, upperSlope: 50,
    beng2: 30, beng3: 50,
  },
  // Woongebouw (apartment building).
  //   f <= 1.83        -> 65
  //   1.83 < f <= 3.0  -> 55 + 30 * (f - 1.5)
  //   f > 3.0          -> 100 + 50 * (f - 3.0)
  // The sloped branch is the grondgebonden-woning line; the woongebouw row
  // only replaces its flat part by a higher floor of 65 up to f = 1.83.
  // The result is continuous at f = 3.0 (55 + 30 * 1.5 = 100). At f = 1.83 a
  // step of 0.1 remains (65 vs 55 + 30 * 0.33 = 64.9), inherent to the
  // rounding in the source table; the table is reproduced as published.
  residential_apartment: {
    base: 65, threshold: 1.83, slope: 30, slopeBase: 55, slopeAnchor: 1.5,
    knee: 3.0, upperBase: 100, upperSlope: 50,
    beng2: 50, beng3: 40,
  },
  // Kantoorfunctie
  office: {
    base: 90, threshold: 1.8, slope: 30,
    beng2: 40, beng3: 30,
  },
  // Onderwijsfunctie
  education: {
    base: 190, threshold: 1.8, slope: 30,
    beng2: 70, beng3: 40,
  },
  // Bijeenkomstfunctie. "Bijeenkomstfunctie voor kinderopvang" has a
  // separate row in the source (160 + 30 * (f - 1.8), BENG 2 = 70,
  // BENG 3 = 40 %) and is not modelled separately here.
  assembly: {
    base: 90, threshold: 1.8, slope: 30,
    beng2: 60, beng3: 30,
  },
  // Winkelfunctie
  retail: {
    base: 70, threshold: 1.8, slope: 30,
    beng2: 60, beng3: 30,
  },
  // Gezondheidszorgfunctie zonder bedgebied
  healthcare: {
    base: 90, threshold: 1.8, slope: 35,
    beng2: 50, beng3: 40,
  },
  // Gezondheidszorgfunctie met bedgebied: a flat limit, no form factor term.
  healthcare_beds: {
    base: 350, threshold: Infinity, slope: 0,
    beng2: 130, beng3: 30,
  },
  // Sportfunctie
  sport: {
    base: 40, threshold: 1.8, slope: 15,
    beng2: 90, beng3: 30,
  },
  // Logiesfunctie in een logiesgebouw. "Andere logiesfunctie" (a lodging
  // function that is not part of a logiesgebouw) follows the residential
  // row in the source and is not modelled separately here.
  lodging: {
    base: 100, threshold: 1.8, slope: 35,
    beng2: 130, beng3: 40,
  },
  // Celfunctie
  cell: {
    base: 160, threshold: 1.8, slope: 35,
    beng2: 120, beng3: 30,
  },
  // industrial and other: intentionally absent -> no BENG requirement.
};

const NO_REQUIREMENT: Omit<BENGLimitResult, 'formFactor'> = {
  beng1: 0,
  beng2: 0,
  beng3: 0,
  applicable: false,
};

/**
 * Resolve the BENG limits for a building function at a given form factor.
 *
 * @param buildingFunction - Bbl building function of the project
 * @param formFactor - A_ls / A_g (see calculateFormFactor)
 */
export function calculateBENGLimits(
  buildingFunction: BuildingFunction,
  formFactor: number
): BENGLimitResult {
  const row = BENG_LIMIT_TABLE[buildingFunction];
  if (!row) {
    return { ...NO_REQUIREMENT, formFactor };
  }

  // Assumption: a non-finite or negative form factor (empty or incomplete
  // model) falls back to the base limit rather than producing NaN.
  const f = Number.isFinite(formFactor) ? Math.max(0, formFactor) : 0;

  let beng1: number;
  if (f <= row.threshold) {
    beng1 = row.base;
  } else if (row.knee !== undefined && f > row.knee) {
    beng1 = (row.upperBase ?? row.base) + (row.upperSlope ?? row.slope) * (f - row.knee);
  } else {
    beng1 = (row.slopeBase ?? row.base) + row.slope * (f - (row.slopeAnchor ?? row.threshold));
  }

  return {
    beng1,
    beng2: row.beng2,
    beng3: row.beng3,
    applicable: true,
    formFactor,
  };
}

/**
 * Form factor A_ls / A_g of a project.
 *
 * A_ls is the sum of the gross area of every surface that is not an
 * internal partition (`type !== 'internal'`). Windows sit inside the
 * gross area of their parent surface and are therefore not added again.
 * A_g is the sum of the zone floor areas.
 *
 * Returns 0 when there is no usable floor area, so that the caller falls
 * back to the base limit of the building function.
 */
export function calculateFormFactor(project: IProject): number {
  let lossArea = 0;
  let floorArea = 0;

  for (const zone of project.zones) {
    floorArea += zone.floorArea;
    for (const surface of zone.surfaces) {
      if (surface.type !== 'internal') {
        lossArea += surface.area;
      }
    }
  }

  if (floorArea <= 0) return 0;
  return lossArea / floorArea;
}
