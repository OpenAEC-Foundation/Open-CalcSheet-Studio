// ============================================================
// Open Energy Studio – Monthly Solar Gain Calculation
// ============================================================

import type { IZone, MonthlyValues, Orientation, SurfaceType } from './types.js';
import { SUMMER_MONTHS } from './Constants.js';
import { getSolarEnergyMonthlyRounded } from './ClimateData.js';

/** A fresh zeroed 12-month array. */
function zeroMonths(): MonthlyValues {
  return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as MonthlyValues;
}

/** The monthly solar gain of one window, with the context a caller may need to bucket it. */
export interface WindowSolarGain {
  /** The window's own orientation (not necessarily its parent surface's). */
  orientation: Orientation;
  /** The type of the surface the window sits in. */
  surfaceType: SurfaceType;
  /** Gain in kWh, 12 months. */
  monthly: MonthlyValues;
}

/**
 * Calculate the monthly solar heat gain of every window, individually
 * (NTA 8800 §7).
 *
 * For each window per month:
 *   Q_sol[m] = A_w × F_f × g_gl × F_sh;ob × F_sh[m] × I_sol(orientation, tilt)[m]
 *
 * - `A_w` (`area`) is the window area including its frame;
 * - `F_f` (`frameFraction`) is the glass fraction of that area. Assumption:
 *   this one factor stands for both the glass fraction F_f and the angle
 *   dependency factor F_w of the norm; its default (0.9) is the frame
 *   factor the engine used before, so existing projects are unaffected;
 * - `g_gl` (`gValue`) is the solar transmittance of the glazing;
 * - `F_sh;ob` (`obstructionFactor`) is the forfaitair obstruction factor
 *   for the horizon around the window;
 * - `F_sh[m]` is the shading factor of the window's solar-shading device:
 *   `fcSummer` for april..september (`SUMMER_MONTHS`), `fcWinter` for the
 *   rest of the year;
 * - `I_sol` is the monthly solar energy on the window's own plane, so a
 *   roof light (tilt 45) is no longer treated as a vertical window.
 *
 * A window without area contributes nothing and is skipped, so it cannot
 * produce a phantom orientation downstream.
 *
 * Windows are trusted as already-normalised `IWindow`s (tilt, frame
 * fraction, obstruction factor and shading all present): every caller that
 * can hand this function a window from outside the current data model — a
 * saved file, an exchange import — is responsible for running it through
 * `normalizeWindow` (directly, or via `ProjectSerializer`/
 * `loadProjectFromJson`) first. See `window.ts` for the full list of
 * normalising callers.
 *
 * This is the one formula both `calculateMonthlySolarGainByOrientation`
 * (grouped by the window's own orientation) and TOjuli's wall-share split
 * (grouped by which surfaces actually carry an orientation) build on.
 *
 * @param zones - All building zones with surfaces and windows
 * @returns One entry per window with area, in encounter order
 */
export function calculateMonthlySolarGainByWindow(zones: IZone[]): WindowSolarGain[] {
  const result: WindowSolarGain[] = [];

  for (const zone of zones) {
    for (const surface of zone.surfaces) {
      for (const window of surface.windows) {
        if (window.area <= 0) continue;

        const radiation = getSolarEnergyMonthlyRounded(window.orientation, window.tilt);

        const monthly = zeroMonths();
        for (let m = 0; m < 12; m++) {
          const shadingFactor = SUMMER_MONTHS.includes(m)
            ? window.shading.fcSummer
            : window.shading.fcWinter;
          // The multiplication order is deliberate: first the four terms
          // the pre-§7 engine multiplied, in that same order, then the two
          // factors whose behaviour-preserving default is exactly 1.
          // Multiplying by 1.0 is exact in IEEE 754, so a project without
          // shading or obstruction keeps its previous result to the last
          // bit instead of drifting by an ulp (floating-point
          // multiplication is not associative).
          monthly[m] =
            window.area * window.gValue * radiation[m] * window.frameFraction
            * window.obstructionFactor * shadingFactor;
        }

        result.push({ orientation: window.orientation, surfaceType: surface.type, monthly });
      }
    }
  }

  return result;
}

/**
 * Calculate monthly solar heat gains per window orientation.
 *
 * Only the orientations that actually carry a window appear in the result,
 * so a caller can iterate the project's own orientations without filtering.
 *
 * @param zones - All building zones with surfaces and windows
 * @returns Monthly solar gains in kWh (12 values) per orientation
 */
export function calculateMonthlySolarGainByOrientation(
  zones: IZone[]
): Partial<Record<Orientation, MonthlyValues>> {
  const byOrientation: Partial<Record<Orientation, MonthlyValues>> = {};

  for (const { orientation, monthly: gain } of calculateMonthlySolarGainByWindow(zones)) {
    let monthly = byOrientation[orientation];
    if (!monthly) {
      monthly = zeroMonths();
      byOrientation[orientation] = monthly;
    }

    for (let m = 0; m < 12; m++) {
      monthly[m] += gain[m];
    }
  }

  return byOrientation;
}

/**
 * Calculate monthly solar heat gains through all windows.
 *
 * The whole-building gain is the sum over the orientations, so the monthly
 * balance and the per-orientation TOjuli balance share one formula.
 *
 * @param zones - All building zones with surfaces and windows
 * @returns Monthly solar gains in kWh (12 values)
 */
export function calculateMonthlySolarGain(zones: IZone[]): MonthlyValues {
  const monthly = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as MonthlyValues;

  for (const perOrientation of Object.values(calculateMonthlySolarGainByOrientation(zones))) {
    for (let m = 0; m < 12; m++) {
      monthly[m] += perOrientation[m];
    }
  }

  return monthly;
}
