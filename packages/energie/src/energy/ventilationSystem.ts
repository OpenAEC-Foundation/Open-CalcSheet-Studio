// ============================================================
// Open Energy Studio – ventilation system normalization
// ============================================================
//
// One place where a ventilation system that comes from outside the current
// data model (an older saved project file, an exchange-format import, or a
// dialog that only edits a subset of the fields) is turned into a complete
// `IVentilationSystem`. Every caller uses this so the defaults for the
// fields added for the NTA 8800 ventilation balance (control, summer
// bypass, design flow rate override) are identical everywhere.
// ------------------------------------------------------------

import { VENTILATION_TYPE_DEFAULTS } from './Constants.js';
import type { IVentilationSystem, VentilationType } from './types.js';

/**
 * Fill in the ventilation fields introduced after file format 1.1
 * (`control`, `summerBypass`, `designFlowRateOverride`) and the two
 * type-dependent fields (`heatRecoveryEfficiency`, `sfp`) when a caller does
 * not supply them, leaving any value the caller does supply untouched
 * (including an explicit `heatRecoveryEfficiency: 0` on a type D system,
 * which is a legitimate user input, not a missing value).
 *
 * Defaults:
 * - `control`: 'none'
 * - `summerBypass`: true (only meaningful for type D)
 * - `designFlowRateOverride`: undefined (use the forfaitair table value)
 * - `heatRecoveryEfficiency`: the type's default (0, except 0.85 for type D)
 * - `sfp`: the type's default specific fan power
 *
 * Used by `ProjectSerializer` (migrating 1.0/1.1 files to 1.2),
 * `EnergyExchangeExporter` and `BuildingModelBridge` (importing from the
 * exchange formats, neither of which carries the new fields), and
 * `VentilationSystemDialog` (building the object to save).
 */
export function normalizeVentilationSystem(
  raw: Partial<IVentilationSystem> & { type: VentilationType }
): IVentilationSystem {
  const defaults = VENTILATION_TYPE_DEFAULTS[raw.type];
  // A type that is not in the table comes from outside the data model (an
  // older file, a hand-edited project, an exchange import). Say so, instead
  // of failing one line down with "cannot read properties of undefined".
  if (!defaults) {
    throw new Error(
      `Unknown ventilation type: ${JSON.stringify(raw.type)}. Expected one of ` +
        `${Object.keys(VENTILATION_TYPE_DEFAULTS).join(', ')}.`,
    );
  }
  return {
    id: raw.id ?? crypto.randomUUID(),
    name: raw.name ?? '',
    type: raw.type,
    heatRecoveryEfficiency: raw.heatRecoveryEfficiency ?? defaults.defaultHeatRecovery,
    sfp: raw.sfp ?? defaults.defaultSfp,
    control: raw.control ?? 'none',
    summerBypass: raw.summerBypass ?? true,
    designFlowRateOverride: raw.designFlowRateOverride,
  };
}
