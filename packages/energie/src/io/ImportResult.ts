// ============================================================
// Open Energy Studio - import result envelope
// ============================================================
//
// Importing from an exchange format is lossy: those formats carry fewer
// building-function categories than Bbl art. 4.149, so several of our
// building functions share one external code. The import keeps a
// canonical mapping, but records what it could not determine exactly so
// the UI can tell the user to check it rather than leaving them with a
// silently wrong BENG verdict.
// ------------------------------------------------------------

import type { BuildingFunction, IProject } from '../energy/types.js';

/** A detail of the imported model that could not be reconstructed exactly. */
export interface ImportWarning {
  /** The building function could not be determined exactly from the file. */
  kind: 'ambiguousBuildingFunction';
  /** The building function the import settled on. */
  buildingFunction: BuildingFunction;
  /** The code or label in the source file that was ambiguous. */
  sourceValue: string;
}

/** What an importer returns: the project plus anything it had to guess. */
export interface ImportResult {
  project: IProject;
  warnings: ImportWarning[];
}
