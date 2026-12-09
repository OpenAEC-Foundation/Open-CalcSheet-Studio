// ============================================================
// Solar gain – migration regression for the three reference projects
// ============================================================
//
// The per-window solar gain formula gained tilt, glass fraction, shading
// and obstruction (NTA 8800 §7). The defaults for those fields are chosen
// so that a project that does not carry them keeps calculating exactly as
// before: frameFraction 0.9 (the old fixed frame factor), obstructionFactor
// 1, shading none (Fc 1/1) and tilt 90 (0 for a horizontal window), which
// is the same radiation row the old β = 90° table held.
//
// The numbers below are a PRE-CHANGE SNAPSHOT: they were produced by
// running `calculateMonthlySolarGain` on the three training-data fixtures
// on commit 56762d2, before the formula was rewritten. They are hard-coded
// on purpose — recomputing them with the new code would prove nothing.
//
// The fixtures are file version 1.2, without tilt/frameFraction/
// obstructionFactor/shading on their windows. They are read here exactly
// as `training-data/validate-beng.ts` and `referenceProjects.test.ts` read
// them: through `loadProjectFromJson`, which runs the same migration
// `ProjectSerializer` runs on a file opened by the app (including
// `normalizeWindow` filling those window defaults). So this test also
// pins that a legacy fixture keeps producing its pre-§7 numbers once
// migrated, now that the engine itself no longer normalises windows.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

import { calculateMonthlySolarGain } from '../MonthlySolarGain.js';
import { loadProjectFromJson } from '../../io/loadProjectFile.js';
import type { IProject } from '../types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TRAINING_DATA_DIR = join(__dirname, '../../../referentie');

/** Whole-building monthly solar gain (kWh), engine output on 56762d2. */
const PRE_CHANGE_SNAPSHOT: Record<string, number[]> = {
  '2467-referentiewoning-a.oes.json': [
    175.50864, 204.80544, 377.99496, 531.52056, 553.67496, 539.1072,
    519.9278400000001, 532.38312, 438.066, 321.1012799999999, 175.00824,
    133.04016000000001,
  ],
  '2522-referentiewoning-b.oes.json': [
    129.72888, 145.00512, 261.54, 358.91496000000006, 365.86872000000005,
    346.82832, 337.72896000000003, 355.51008, 302.00112, 228.41352,
    128.01744000000002, 98.96616000000002,
  ],
  '2786-referentiegebouw-c.oes.json': [
    236.33388000000002, 270.47520000000003, 494.07120000000003,
    691.4502000000001, 718.5092400000001, 699.76584, 675.8114400000001,
    703.7942400000001, 579.4056000000002, 425.24172000000004,
    233.67528000000001, 178.533,
  ],
};

function loadProject(filename: string): IProject {
  const raw = readFileSync(join(TRAINING_DATA_DIR, filename), 'utf-8');
  return loadProjectFromJson(raw);
}

describe('solar gain of the reference projects is unchanged by the §7 rewrite', () => {
  for (const [filename, expected] of Object.entries(PRE_CHANGE_SNAPSHOT)) {
    it(`${filename} keeps its 12 monthly values`, () => {
      const monthly = calculateMonthlySolarGain(loadProject(filename).zones);

      for (let m = 0; m < 12; m++) {
        // Bit-identical is the goal; 10 decimals guards against a change
        // that is real but small (a different radiation table, a dropped
        // rounding step) without being brittle about the last fp bit.
        expect(monthly[m]).toBeCloseTo(expected[m], 10);
      }
    });
  }
});
