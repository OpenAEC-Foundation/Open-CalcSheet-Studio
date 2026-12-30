// ============================================================
// Open Energy Studio – Energy Label Classification
// Based on NTA 8800 / BENG primary fossil energy indicator
// ============================================================
//
// Source: Regeling energieprestatie gebouwen (Stcrt. 2020, 57490).
// Residential dwellings are classified with tabel 1 (11 classes,
// A++++ through G). Utility building functions are classified with
// tabel 2a/2b (12 classes, A+++++ through G) and the class boundaries
// differ per building function.
//
// Building functions "industrie" (industrial) and "overige
// gebruiksfunctie" (other) have no energy label requirement;
// calculateEnergyLabel returns null for those.
//
// Assumptions that are not literally in the source text are marked
// with "Assumption:" below.
// ------------------------------------------------------------

import type { BuildingFunction } from './types.js';

export type EnergyLabelClass =
  | 'A+++++' | 'A++++' | 'A+++' | 'A++' | 'A+' | 'A'
  | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

export interface EnergyLabelResult {
  label: EnergyLabelClass;
}

/**
 * One label table: an ascending list of (upperBound, class) rows. The
 * first row whose upperBound the BENG2 value does not exceed determines
 * the class; a value above every upperBound gets the last class (`G`).
 */
type LabelRow = readonly [upperBound: number, label: EnergyLabelClass];

/**
 * Residential classification, tabel 1 (Stcrt. 2020-57490). Used for both
 * `residential_detached` and `residential_apartment` — the source table
 * does not distinguish between the two.
 */
const RESIDENTIAL_TABLE: readonly LabelRow[] = [
  [0, 'A++++'],
  [50, 'A+++'],
  [75, 'A++'],
  [105, 'A+'],
  [160, 'A'],
  [190, 'B'],
  [250, 'C'],
  [290, 'D'],
  [335, 'E'],
  [380, 'F'],
];

/** Kantoorfunctie (tabel 2a/2b). */
const OFFICE_TABLE: readonly LabelRow[] = [
  [0, 'A+++++'],
  [40, 'A++++'],
  [80, 'A+++'],
  [120, 'A++'],
  [160, 'A+'],
  [180, 'A'],
  [200, 'B'],
  [225, 'C'],
  [250, 'D'],
  [275, 'E'],
  [300, 'F'],
];

/** Onderwijsfunctie (tabel 2a/2b). */
const EDUCATION_TABLE: readonly LabelRow[] = [
  [0, 'A+++++'],
  [50, 'A++++'],
  [100, 'A+++'],
  [150, 'A++'],
  [200, 'A+'],
  [235, 'A'],
  [260, 'B'],
  [295, 'C'],
  [330, 'D'],
  [360, 'E'],
  [395, 'F'],
];

/** Bijeenkomstfunctie (tabel 2a/2b). */
const ASSEMBLY_TABLE: readonly LabelRow[] = [
  [0, 'A+++++'],
  [50, 'A++++'],
  [100, 'A+++'],
  [150, 'A++'],
  [200, 'A+'],
  [230, 'A'],
  [255, 'B'],
  [285, 'C'],
  [320, 'D'],
  [355, 'E'],
  [385, 'F'],
];

/** Winkelfunctie (tabel 2a/2b). */
const RETAIL_TABLE: readonly LabelRow[] = [
  [0, 'A+++++'],
  [60, 'A++++'],
  [120, 'A+++'],
  [180, 'A++'],
  [240, 'A+'],
  [285, 'A'],
  [315, 'B'],
  [355, 'C'],
  [395, 'D'],
  [435, 'E'],
  [475, 'F'],
];

/** Gezondheidszorgfunctie zonder bedgebied (tabel 2a/2b). */
const HEALTHCARE_TABLE: readonly LabelRow[] = [
  [0, 'A+++++'],
  [45, 'A++++'],
  [90, 'A+++'],
  [135, 'A++'],
  [180, 'A+'],
  [210, 'A'],
  [230, 'B'],
  [260, 'C'],
  [295, 'D'],
  [325, 'E'],
  [355, 'F'],
];

/**
 * Label table per building function. Residential functions share
 * RESIDENTIAL_TABLE; industrial/other are intentionally absent (no label).
 *
 * Assumption: `healthcare_beds`, `sport`, `lodging` and `cell` have no
 * published utility label table (Stcrt. 2020-57490 tabel 2a/2b only lists
 * kantoor, onderwijs, bijeenkomst, winkel and zorg zonder bedgebied), so
 * they are classified with the bijeenkomst (assembly) table as the
 * closest published reference.
 */
const LABEL_TABLE: Partial<Record<BuildingFunction, readonly LabelRow[]>> = {
  residential_detached: RESIDENTIAL_TABLE,
  residential_apartment: RESIDENTIAL_TABLE,
  office: OFFICE_TABLE,
  education: EDUCATION_TABLE,
  assembly: ASSEMBLY_TABLE,
  retail: RETAIL_TABLE,
  healthcare: HEALTHCARE_TABLE,
  // Assumption: no published table for these functions — use bijeenkomst.
  healthcare_beds: ASSEMBLY_TABLE,
  sport: ASSEMBLY_TABLE,
  lodging: ASSEMBLY_TABLE,
  cell: ASSEMBLY_TABLE,
  // industrial and other: intentionally absent -> no energy label.
};

/**
 * Determine the energy label for a building function based on BENG2
 * (primary fossil energy per m² usable floor area per year).
 *
 * Returns `null` for building functions without a label requirement
 * (industrial, other) — callers must hide the label badge in that case.
 *
 * This is a pure classification — no presentation colours. For the
 * label's display colour see `labelColor()` in
 * `src/components/BENGIndicator/labelColor.ts`.
 */
export function calculateEnergyLabel(
  beng2: number,
  buildingFunction: BuildingFunction
): EnergyLabelResult | null {
  const table = LABEL_TABLE[buildingFunction];
  if (!table) return null;

  for (const [upperBound, label] of table) {
    if (beng2 <= upperBound) return { label };
  }
  return { label: 'G' };
}
