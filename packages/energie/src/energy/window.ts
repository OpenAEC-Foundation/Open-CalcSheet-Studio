// ============================================================
// Open Energy Studio – window normalization
// ============================================================
//
// One place where a window that comes from outside the current data model
// (an older saved project file, an exchange-format import, or a dialog that
// only edits a subset of the fields) is turned into a complete `IWindow`.
// Every caller uses this so the defaults for the fields added for the
// per-window solar gain calculation (NTA 8800 §7: `tilt`, `frameFraction`,
// `obstructionFactor`, `shading`) are identical everywhere.
// ------------------------------------------------------------

import { DEFAULT_FRAME_FRACTION, WINDOW_SHADING_DEFAULTS } from './Constants.js';
import type { IWindow, IWindowShading, Orientation, SurfaceType, WindowShadingType } from './types.js';

/** The full `Orientation` union, as a runtime list to validate untyped input against. */
const VALID_ORIENTATIONS: readonly Orientation[] = [
  'N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'horizontal',
];

/**
 * Tilt (degrees from horizontal) a window gets when the surface it sits in
 * says nothing else: a roof light follows a typical pitched roof, every
 * other surface holds its windows upright.
 */
const SURFACE_TYPE_TILT: Record<SurfaceType, number> = {
  wall: 90,
  roof: 45,
  floor: 90,
  internal: 90,
};

/** Vertical, the tilt of a window in a surface whose type is not known. */
const DEFAULT_TILT = 90;

/**
 * The tilt a new window starts at: 0 for a `horizontal` orientation (a
 * window that faces straight up is horizontal whatever it is mounted in, so
 * that rule wins), otherwise the tilt belonging to the parent surface type,
 * and 90 when there is no parent surface type to go on.
 *
 * Shared by `normalizeWindow` and `WindowEditorDialog`, so the value the
 * dialog shows is the value a window built without one would get.
 */
export function defaultWindowTilt(orientation: Orientation, surfaceType?: SurfaceType): number {
  if (orientation === 'horizontal') return 0;
  return surfaceType ? SURFACE_TYPE_TILT[surfaceType] : DEFAULT_TILT;
}

/**
 * Fill in a window's shading fields. `type` defaults to `'none'` when
 * `shading` is absent entirely; a `shading` object that is present but only
 * gives a `type` (or omits `fcSummer`/`fcWinter`) gets the forfait of that
 * type from `WINDOW_SHADING_DEFAULTS`. An explicit `fcSummer`/`fcWinter` of
 * `0` is preserved (`??`, not `||`).
 */
function normalizeShading(raw: Partial<IWindowShading> | undefined): IWindowShading {
  const type: WindowShadingType = raw?.type ?? 'none';
  const forfait = WINDOW_SHADING_DEFAULTS[type];
  // A type that is not in the table comes from outside the data model (an
  // older file, a hand-edited project, an exchange import). Say so, instead
  // of failing one line down with "cannot read properties of undefined".
  if (!forfait) {
    throw new Error(
      `Unknown window shading type: ${JSON.stringify(type)}. Expected one of ` +
        `${Object.keys(WINDOW_SHADING_DEFAULTS).join(', ')}.`,
    );
  }
  return {
    type,
    fcSummer: raw?.fcSummer ?? forfait.fcSummer,
    fcWinter: raw?.fcWinter ?? forfait.fcWinter,
  };
}

/**
 * Fill in the window fields introduced for the per-window solar gain
 * calculation (`tilt`, `frameFraction`, `obstructionFactor`, `shading`)
 * when a caller does not supply them, leaving any value the caller does
 * supply untouched — including an explicit `tilt: 0` or
 * `obstructionFactor: 0`, which are legitimate inputs, not missing values
 * (`??`, not `||`).
 *
 * Defaults:
 * - `tilt`: 0 for a `horizontal` window (it faces straight up, whatever it
 *   is mounted in); otherwise the tilt that belongs to `surfaceType`
 *   (`SURFACE_TYPE_TILT`: a roof light 45, everything else upright at 90),
 *   or 90 when no surface type is given.
 * - `frameFraction`: `DEFAULT_FRAME_FRACTION` (0.9, the same value as the
 *   fixed frame factor the engine used before the per-window formula, so an
 *   existing project keeps calculating identically once migrated).
 * - `obstructionFactor`: 1 (unobstructed).
 * - `shading`: `{ type: 'none', fcSummer: 1, fcWinter: 1 }` (no shading).
 *
 * `surfaceType` is optional and only steers the `tilt` default: a window in
 * a roof surface is a roof light, which lies at the pitch of the roof rather
 * than upright. A caller that omits it gets the vertical default, which is
 * what migration needs: `ProjectSerializer` deliberately passes no surface
 * type, so an existing project's windows stay bit-identical to the
 * pre-shading engine, which used the same vertical solar-radiation table for
 * every non-horizontal window regardless of the surface it was mounted on.
 *
 * Used by `ProjectSerializer` (migrating 1.0-1.2 files to 1.3),
 * `EnergyExchangeExporter` and `BuildingModelBridge` (importing from the
 * exchange formats, neither of which carries the new fields), and
 * `WindowEditorDialog` (building the object to save).
 */
export function normalizeWindow(
  raw: Partial<Omit<IWindow, 'shading'>> & {
    orientation: Orientation;
    shading?: Partial<IWindowShading>;
  },
  surfaceType?: SurfaceType,
): IWindow {
  // An orientation that is not in the union comes from outside the data
  // model (an older file, a hand-edited project, an exchange import). The
  // old (pre-§7) engine silently fell back to South for an unknown value;
  // the per-window formula instead reaches `getSolarIrradiance`, where an
  // unrecognised key throws an opaque "cannot read properties of
  // undefined". Fail here instead, with a message that names the value and
  // the valid ones, the same way `normalizeShading` does for an unknown
  // shading type.
  if (!VALID_ORIENTATIONS.includes(raw.orientation)) {
    throw new Error(
      `Unknown window orientation: ${JSON.stringify(raw.orientation)}. Expected one of ` +
        `${VALID_ORIENTATIONS.join(', ')}.`,
    );
  }
  const defaultTilt = defaultWindowTilt(raw.orientation, surfaceType);
  return {
    id: raw.id ?? crypto.randomUUID(),
    name: raw.name ?? '',
    area: raw.area ?? 0,
    uValue: raw.uValue ?? 0,
    gValue: raw.gValue ?? 0,
    orientation: raw.orientation,
    surfaceId: raw.surfaceId ?? '',
    tilt: raw.tilt ?? defaultTilt,
    frameFraction: raw.frameFraction ?? DEFAULT_FRAME_FRACTION,
    obstructionFactor: raw.obstructionFactor ?? 1,
    shading: normalizeShading(raw.shading),
  };
}
