// ============================================================
// Open Energy Studio – TOjuli (summer comfort), NTA 8800 hoofdstuk 19
// ============================================================
//
// TOjuli is the temperature-exceedance indicator of NTA 8800 hoofdstuk 19
// (zomercomfort): per facade orientation, the July cooling demand of that
// part of the building normalised on its heat transfer coefficient.
//
//   TOjuli;or [K] = Q_C;nd;juli;or [kWh] × 1000
//                   / ((H_T;or + H_ve;or + H_inf;or) [W/K] × 744 h)
//   TOjuli        = max over the orientations
//
// The Bbl requires TOjuli <= 1.20 K for residential functions WITHOUT
// active cooling; a building with an active cooling system, or a
// non-residential function, is exempt (the alternative route, a dynamic
// simulation with GTO <= 450 h, is not modelled here). The value is still
// computed and reported for an exempt building, for information.
//
// Q_C;nd;juli;or comes from the same monthly cooling balance the BENG
// calculation uses (cooling setpoint 25 °C, summer bypass of heat
// recovery), applied to the orientation's share of the building.
//
// Assumption: the orientation split. NTA 8800 splits the dwelling into
// calculation zones per facade. This model has no room subdivision, so the
// key is the WALL AREA, not the whole envelope:
//
//   s_or = A_wall;or / A_wall;total
//
// with A_wall;or the gross area of all surfaces with `type === 'wall'`
// (so non-internal) and `orientation !== 'horizontal'` on orientation `or`,
// over all zones. Windows sit inside that gross area, so they are not
// counted separately. The internal gains and the H_T, H_ve (cooling mode)
// and H_inf of the whole dwelling are scaled by s_or; the solar gain of an
// orientation comes from its own windows in walls of that orientation.
//
// Why walls only, and not every non-internal, non-horizontal surface: a
// sloped roof plane spans the rooms behind the whole roof, not just one
// facade's rooms, so counting it as orientation-specific area overstates
// the orientations the roof happens to face — a dwelling with a large
// pitched E/W roof and a small, fully glazed south wall would get an
// artificially heavy E/W part and a tiny south part, the opposite of the
// physical risk the indicator exists to catch. Walls are the surfaces that
// are actually specific to one orientation, so only they carry a share.
//
// Why the wall area and not the glazing fraction: a wall with little glass
// would get a tiny share of the heat transfer while its own solar gain does
// not shrink with it, so the quotient Q_C/H diverges and a 0.2 m² window on
// an otherwise blind wall can become the governing orientation. The wall
// area has no such divergence — adding a small window to an existing wall
// moves TOjuli only by the gain it actually adds. The key does still load a
// small but heavily glazed wall hard (its full solar gain against a small
// share of the heat transfer), which is the physical effect the indicator
// is meant to catch rather than an artefact of the key: a fully glazed
// narrow front really does overheat first — expect the reported value to
// run high for a south facade whose windows carry no shading device
// (`IWindow.shading.type === 'none'`).
//
// Orientation parts exist only for orientations that have wall area. The
// solar gain of windows in roofs (`surface.type === 'roof'`), of windows in
// a horizontal surface or with a horizontal orientation (roof lights), and
// of windows on an orientation without any wall area (a data
// inconsistency), has no orientation part of its own and is distributed
// over the orientation parts in proportion to s_or. Windows in walls stay
// with their own orientation's part. Windows with an area of 0 are skipped
// everywhere.
//
// Assumption: the window-area fallback. A model can have windows without a
// single `type === 'wall'` surface — every facade typed as a roof, or an
// import that only carries glazing. There is then no wall area to key on,
// but there is a summer solar load, so the same code path runs with the
// WINDOW AREA per orientation as the key:
//
//   s_or = A_window;or / A_window;total
//
// over the windows with area > 0 and a non-horizontal orientation. With no
// wall to sit in, no window's gain is "own" to a part, so every part gets
// its share of the whole solar pool; the parts then differ only through
// their share, which is the best a model without walls can say. The result
// reports which key was used in `allocationKey` ('wall', 'window', or
// 'none' when there is nothing to key on at all), so the UI can name the
// weaker basis. This is a fallback for incomplete data, not a second
// method: the wall-area key wins whenever there is wall area.
//
// A future refinement is a user-entered A_g per orientation.

import type {
  IProject,
  ITOJuliOrientationResult,
  ITOJuliResult,
  MonthlyValues,
  Orientation,
} from './types.js';
import { TO_JULI_LIMIT, TO_JULI_HOURS } from './Constants.js';
import { calculateMonthlySolarGainByWindow } from './MonthlySolarGain.js';
import {
  buildCoolingLossArrays,
  calculateMonthlyCoolingDemand,
} from './MonthlyCoolingDemand.js';

/** July, the month the requirement is defined on. */
const JULY = 6;

/** A fresh zeroed 12-month array. */
function zeroMonths(): MonthlyValues {
  return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as MonthlyValues;
}

/**
 * Coefficients of the whole building, as the monthly BENG calculation
 * already derives them for its cooling balance.
 */
export interface TOJuliContext {
  /** H_T in W/K */
  ht: number;
  /** H_ve in W/K, cooling mode (summer bypass applied) */
  hvCooling: number;
  /** H_inf in W/K */
  hi: number;
  /** Internal gains of the whole building in kWh per month */
  monthlyInternalGain: MonthlyValues;
}

/** Why a project is exempt from the TOjuli requirement. */
export type TOJuliExemption = 'nonResidential' | 'cooling';

/**
 * Why the TOjuli requirement does not apply to this project, or `null` when
 * it does apply.
 *
 * Bbl: a residential function without active cooling. Any cooling system
 * other than `none` is active cooling and exempts the building. A
 * non-residential function is checked first: it is the more fundamental
 * reason even when a cooling system also happens to be present.
 */
export function toJuliExemptionReason(project: IProject): TOJuliExemption | null {
  if (!project.buildingFunction.startsWith('residential')) return 'nonResidential';
  if (project.coolingSystems.some(system => system.type !== 'none')) return 'cooling';
  return null;
}

/**
 * Whether the TOjuli requirement applies to this project.
 *
 * Bbl: a residential function without active cooling.
 */
export function isTOJuliApplicable(project: IProject): boolean {
  return toJuliExemptionReason(project) === null;
}

/**
 * Gross wall area per orientation, over all zones.
 *
 * Only `type === 'wall'` surfaces carry an orientation part: roofs, even
 * sloped ones, span more than one orientation's rooms and are excluded, as
 * are internal surfaces (not facade) and horizontal orientations (no
 * orientation to carry). Window area is part of the gross surface area, so
 * it is not added.
 *
 * Exported for the tests that check the allocation key and the conservation
 * of the solar gain over the orientation parts.
 */
export function wallAreaByOrientation(project: IProject): Map<Orientation, number> {
  const areas = new Map<Orientation, number>();
  for (const zone of project.zones) {
    for (const surface of zone.surfaces) {
      if (surface.type !== 'wall') continue;
      if (surface.orientation === 'horizontal') continue;
      if (surface.area <= 0) continue;
      areas.set(surface.orientation, (areas.get(surface.orientation) ?? 0) + surface.area);
    }
  }
  return areas;
}

/** Total of an area-per-orientation map. */
function sumAreas(areas: Map<Orientation, number>): number {
  let total = 0;
  for (const area of areas.values()) {
    total += area;
  }
  return total;
}

/** The solar gain each orientation part gets, split into its own and the shared pool. */
interface SolarSplit {
  /** Gain of the windows that sit in a wall of an existing orientation part. */
  own: Partial<Record<Orientation, MonthlyValues>>;
  /** Gain that has no orientation part of its own, to spread by s_or. */
  shared: MonthlyValues;
}

/**
 * Split the monthly solar gain over the orientations that have a part.
 *
 * A window's gain stays with its own orientation's part only when it sits
 * in a wall (`surface.type === 'wall'`) of an orientation that has a part.
 * Everything else — windows in roofs, windows with a horizontal
 * orientation, and windows on an orientation without a part — has no
 * part of its own and lands in the shared pool; the caller spreads that
 * pool over the orientation parts proportionally to their share. Under the
 * window-area fallback there are no walls at all, so the whole gain is
 * shared.
 *
 * Exported for the test that checks the split conserves the whole-building
 * solar gain.
 */
export function splitSolarGain(
  project: IProject,
  keyAreas: Map<Orientation, number>,
): SolarSplit {
  const own: Partial<Record<Orientation, MonthlyValues>> = {};
  const shared = zeroMonths();

  for (const window of calculateMonthlySolarGainByWindow(project.zones)) {
    const staysOnWall = window.surfaceType === 'wall' && keyAreas.has(window.orientation);

    if (staysOnWall) {
      let monthly = own[window.orientation];
      if (!monthly) {
        monthly = zeroMonths();
        own[window.orientation] = monthly;
      }
      for (let m = 0; m < 12; m++) {
        monthly[m] += window.monthly[m];
      }
      continue;
    }

    for (let m = 0; m < 12; m++) {
      shared[m] += window.monthly[m];
    }
  }

  return { own, shared };
}

/**
 * July cooling demand of one orientation share, from the shared monthly
 * cooling balance.
 *
 * The loss arrays come from the one construction the BENG calculation also
 * uses (`buildCoolingLossArrays`), with every whole-building coefficient
 * scaled by the orientation's share.
 */
function julyCoolingDemand(
  ctx: TOJuliContext,
  share: number,
  solarGain: MonthlyValues,
): number {
  const { transmission, ventilation, infiltration } = buildCoolingLossArrays(
    ctx.ht,
    ctx.hvCooling,
    ctx.hi,
    share,
  );

  const internalGain = zeroMonths();
  for (let m = 0; m < 12; m++) {
    internalGain[m] = share * ctx.monthlyInternalGain[m];
  }

  const { coolingDemand } = calculateMonthlyCoolingDemand(
    transmission,
    ventilation,
    infiltration,
    solarGain,
    internalGain,
  );

  return coolingDemand[JULY];
}

/** Total area of the windows that actually have area. */
function totalWindowArea(project: IProject): number {
  let total = 0;
  for (const zone of project.zones) {
    for (const surface of zone.surfaces) {
      for (const window of surface.windows) {
        if (window.area > 0) total += window.area;
      }
    }
  }
  return total;
}

/**
 * Window area per orientation, the fallback key when there is no wall area.
 *
 * Roof lights (a horizontal orientation) carry no orientation, so they get
 * no part of their own here either; their gain still reaches the parts
 * through the shared pool.
 */
function windowAreaByOrientation(project: IProject): Map<Orientation, number> {
  const areas = new Map<Orientation, number>();
  for (const zone of project.zones) {
    for (const surface of zone.surfaces) {
      for (const window of surface.windows) {
        if (window.area <= 0) continue;
        if (window.orientation === 'horizontal') continue;
        areas.set(window.orientation, (areas.get(window.orientation) ?? 0) + window.area);
      }
    }
  }
  return areas;
}

/**
 * Calculate TOjuli per orientation and the overall value.
 *
 * @param project - Project data (surfaces, windows, building function, cooling systems)
 * @param ctx - Whole-building coefficients of the cooling balance
 * @returns TOjuli per orientation, the maximum, the limit and the verdict
 */
export function calculateTOJuli(project: IProject, ctx: TOJuliContext): ITOJuliResult {
  const applicable = isTOJuliApplicable(project);

  const totalHeatTransfer = ctx.ht + ctx.hvCooling + ctx.hi;
  const perOrientation: ITOJuliOrientationResult[] = [];

  // Spec edge case: a building without windows has no summer solar load to
  // report on, so TOjuli is 0 and no orientation parts are built.
  const hasWindows = totalWindowArea(project) > 0;

  // The allocation key: the wall area per orientation, or — when the model
  // has windows but not a single wall — the window area per orientation.
  let allocationKey: 'wall' | 'window' | 'none' = 'none';
  let keyAreas = new Map<Orientation, number>();
  let totalKeyArea = 0;

  if (hasWindows) {
    const wallAreas = wallAreaByOrientation(project);
    const totalWallArea = sumAreas(wallAreas);

    if (totalWallArea > 0) {
      allocationKey = 'wall';
      keyAreas = wallAreas;
      totalKeyArea = totalWallArea;
    } else {
      const windowAreas = windowAreaByOrientation(project);
      const totalOrientedWindowArea = sumAreas(windowAreas);
      // Only roof lights: no orientation to key on, so no parts at all.
      if (totalOrientedWindowArea > 0) {
        allocationKey = 'window';
        keyAreas = windowAreas;
        totalKeyArea = totalOrientedWindowArea;
      }
    }
  }

  if (allocationKey !== 'none') {
    const { own, shared } = splitSolarGain(project, keyAreas);

    for (const [orientation, area] of keyAreas) {
      const share = area / totalKeyArea;
      const heatTransfer = share * totalHeatTransfer;

      const ownGain = own[orientation];
      const solarGain = zeroMonths();
      for (let m = 0; m < 12; m++) {
        solarGain[m] = (ownGain ? ownGain[m] : 0) + share * shared[m];
      }

      const coolingDemandJuly = julyCoolingDemand(ctx, share, solarGain);
      // A building without any heat transfer has no temperature rise to
      // report; the division would otherwise be infinite.
      const value =
        heatTransfer > 0
          ? (coolingDemandJuly * 1000) / (heatTransfer * TO_JULI_HOURS)
          : 0;

      perOrientation.push({ orientation, value, coolingDemandJuly, heatTransfer });
    }
  }

  const maxValue = perOrientation.reduce((max, entry) => Math.max(max, entry.value), 0);
  // The reported value is rounded to 2 decimals and the verdict follows
  // that same number, so a report can never show 1.20 K next to a fail.
  const value = Math.round(maxValue * 100) / 100;

  return {
    value,
    limit: TO_JULI_LIMIT,
    pass: applicable ? value <= TO_JULI_LIMIT : true,
    applicable,
    allocationKey,
    perOrientation,
  };
}
