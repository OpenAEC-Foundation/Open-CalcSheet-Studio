// ============================================================
// Ventilation balance – legacy regression
// ============================================================
//
// Global constraint for the NTA 8800 ventilation balance: a project that
// carries the old placeholder input — 0% heat recovery, no control
// strategy, residential function — must keep producing exactly the BENG1
// it produced before the ventilation balance landed. Existing user
// projects with that shape may not shift silently.
//
// The fixtures originally spelled this as "type D, 0% heat recovery",
// which is physically type C (mechanical exhaust, no heat exchanger); with
// eta = 0 the two types produce the same H_v (see `ventilation.test.ts`),
// so re-labelling the fixtures as type C in Task 3 does not change the
// snapshot below.
//
// The snapshot values below were recorded by running the engine on the two
// residential reference fixtures at the commit before this change
// (48d9cf4), via `training-data/validate-beng.ts` / a direct
// `calculateBENGMonthly` run. They are deliberately hard-coded rather than
// recomputed: a recomputed "expectation" could not detect a regression.
//
// BENG1 only. BENG2 and BENG3 may still shift slightly, because the fan
// energy is now summed per system over the zones it serves (SFP x q_v x
// f_reg x f_fan x 8760) instead of applying one factor to an averaged SFP —
// an intended correction, not a regression. For these two single-system
// residential fixtures the per-system sum equals the averaged one and
// f_fan is 0.67, the same value the retired flat factor had, so BENG2 and
// BENG3 are back at the figures the engine produced before this work.

import { describe, it, expect } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { calculateBENGMonthly } from '../BENGCalculatorMonthly.js';
import {
  resolveZoneVentilation,
  ventilationHeatTransfer,
} from '../MonthlyVentilationLoss.js';
import { normalizeVentilationSystem } from '../ventilationSystem.js';
import { readProjectFile } from '../../io/loadProjectFile.js';
import type { IProject, IZone } from '../types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TRAINING_DATA_DIR = join(__dirname, '../../../referentie');

interface LegacySnapshot {
  id: string;
  file: string;
  /** BENG1 as produced by the engine at commit 48d9cf4, kWh/(m2*year). */
  beng1: number;
}

const LEGACY_SNAPSHOTS: LegacySnapshot[] = [
  { id: '2467', file: '2467-referentiewoning-a.oes.json', beng1: 86.301547 },
  { id: '2522', file: '2522-referentiewoning-b.oes.json', beng1: 97.253926 },
];

function loadProject(file: string): IProject {
  return readProjectFile(join(TRAINING_DATA_DIR, file)).project;
}

describe('legacy ventilation input (type D, 0% heat recovery, no control)', () => {
  for (const snapshot of LEGACY_SNAPSHOTS) {
    describe(`${snapshot.id} – ${snapshot.file}`, () => {
      const project = loadProject(snapshot.file);

      it('still has the legacy ventilation shape the snapshot was taken with', () => {
        // If this guard fails the fixture was changed and the snapshot below
        // no longer describes a legacy project — update both together.
        // The fixtures now declare type C (mechanical exhaust only), which
        // is the physically correct reading of the original "type D, 0%
        // heat recovery" placeholder input: with eta = 0, type D and type C
        // produce the same H_v (see the closed-form test below), so this
        // guard change does not itself change the snapshot.
        expect(project.buildingFunction).toMatch(/^residential_/);
        expect(project.ventilationSystems).toHaveLength(1);
        expect(project.ventilationSystems[0].type).toBe('type_c');
        expect(project.ventilationSystems[0].heatRecoveryEfficiency).toBe(0);
        expect(project.ventilationSystems[0].control ?? 'none').toBe('none');
      });

      it('produces the same BENG1 as before the ventilation balance', () => {
        const result = calculateBENGMonthly(project);
        expect(result.beng1).toBeCloseTo(snapshot.beng1, 6);
      });

      it('reports the unchanged ventilation heat transfer coefficient', () => {
        const result = calculateBENGMonthly(project);
        // Legacy behaviour: 0.34 x 3.6 x 0.9 dm3/(s*m2) x A_g, no reduction
        // for heat recovery (eta = 0), control (f_reg = 1) or operating time
        // (f_time = 1 for a residential function).
        const expected = 0.34 * 3.6 * 0.9 * result.totalFloorArea;
        expect(result.breakdown.ventilationHeatTransfer).toBeCloseTo(expected, 6);
      });
    });
  }
});

describe('legacy ventilation input – closed form', () => {
  it('type D with 0% heat recovery gives the pre-change H_v for a residential zone', () => {
    const zone: IZone = {
      id: 'z',
      name: 'Zone',
      floorArea: 100,
      volume: 260,
      height: 2.6,
      surfaces: [],
      thermalBridges: [],
      airTightness: { qv10: 0.6 },
    };
    const legacy = normalizeVentilationSystem({
      id: 'vent-1',
      name: 'Type D centraal',
      type: 'type_d',
      heatRecoveryEfficiency: 0,
      sfp: 0.8,
    });

    // Pre-change engine: H_v = 0.34 x (0.9 x A_g) x 3.6 x (1 - 0).
    const before = 0.34 * (0.9 * zone.floorArea) * 3.6;
    const after = ventilationHeatTransfer(
      zone,
      'residential_detached',
      resolveZoneVentilation(zone, [legacy]),
      'heating',
    );
    expect(after).toBeCloseTo(before, 10);
  });
});
