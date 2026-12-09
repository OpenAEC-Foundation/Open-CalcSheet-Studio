// ============================================================
// Sun shading lowers cooling demand and TOjuli (regression)
// ============================================================
//
// The per-window solar-gain formula (NTA 8800 §7) multiplies with a
// shading factor F_sh per month. This test pins the DIRECTION of that
// effect on a real project: put automatic exterior shading on the south
// (S/SE/SW) windows of fixture 2467 and the annual cooling demand and
// TOjuli must both drop, while the heating demand rises. `fcWinter` is 1
// (untouched), so this is not a winter effect: `SUMMER_MONTHS` — the months
// `fcSummer` applies to — is april..september, and april, may and september
// are still heating months, so the new shading factor also dampens solar
// gain during part of the heating season — see below.
//
// The magnitudes are NOT calibration targets — only the sign of each
// difference is asserted, per the task brief ("assert de richting, niet
// een kalibratiewaarde").

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

import { calculateBENGMonthly } from '../BENGCalculatorMonthly.js';
import { loadProjectFromJson } from '../../io/loadProjectFile.js';
import type { IProject, Orientation } from '../types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TRAINING_DATA_DIR = join(__dirname, '../../../referentie');
const FIXTURE = '2467-referentiewoning-a.oes.json';

const SOUTH_ORIENTATIONS: readonly Orientation[] = ['S', 'SE', 'SW'];

function loadBaseProject(): IProject {
  const raw = readFileSync(join(TRAINING_DATA_DIR, FIXTURE), 'utf-8');
  return loadProjectFromJson(raw);
}

describe('exterior automatic shading on the south windows of a reference project', () => {
  // Active cooling would make TOjuli inapplicable (it only applies to
  // residential functions without active cooling), so both variants drop
  // the fixture's cooling systems — this isolates the effect of shading
  // on the passive summer balance and TOjuli rather than on a cooling
  // system's demand.
  const unshaded: IProject = { ...loadBaseProject(), coolingSystems: [] };

  const shaded: IProject = structuredClone(unshaded);
  for (const zone of shaded.zones) {
    for (const surface of zone.surfaces) {
      for (const window of surface.windows) {
        if (SOUTH_ORIENTATIONS.includes(window.orientation)) {
          window.shading = { type: 'exterior_automatic', fcSummer: 0.3, fcWinter: 1 };
        }
      }
    }
  }

  const unshadedResult = calculateBENGMonthly(unshaded);
  const shadedResult = calculateBENGMonthly(shaded);

  it('lowers the annual cooling demand', () => {
    expect(shadedResult.breakdown.coolingDemand).toBeLessThan(
      unshadedResult.breakdown.coolingDemand
    );
  });

  it('lowers TOjuli', () => {
    expect(shadedResult.toJuli.value).toBeLessThan(unshadedResult.toJuli.value);
  });

  it('raises the annual heating demand (less free solar gain)', () => {
    expect(shadedResult.breakdown.heatingDemand).toBeGreaterThan(
      unshadedResult.breakdown.heatingDemand
    );
  });
});
