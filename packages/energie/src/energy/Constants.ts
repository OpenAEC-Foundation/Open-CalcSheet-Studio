// ============================================================
// Open Energy Studio – NTA 8800 Constants
// ============================================================

import type { BuildingFunction, SurfaceType, VentilationControl, VentilationType, WindowShadingType } from '../energy/types.js';
import { HOURS_PER_MONTH } from './ClimateData.js';

/** True for the two residential building functions of Bbl art. 4.149. */
export function isResidential(buildingFunction: BuildingFunction): boolean {
  return buildingFunction === 'residential_detached'
    || buildingFunction === 'residential_apartment';
}

// ------------------------------------------------------------
// Primary energy factors (NTA 8800)
// ------------------------------------------------------------

export const PRIMARY_ENERGY_FACTOR_GAS = 1.0;
export const PRIMARY_ENERGY_FACTOR_ELECTRICITY_FOSSIL = 1.45;
export const PRIMARY_ENERGY_FACTOR_ELECTRICITY_RENEWABLE = 0;
export const PRIMARY_ENERGY_FACTOR_DISTRICT_HEATING = 0.8;
export const PRIMARY_ENERGY_FACTOR_BIOMASS = 0.5;

export interface PrimaryEnergyFactors {
  fossil: number;
  renewable: number;
}

export const PRIMARY_ENERGY_FACTORS: Record<string, PrimaryEnergyFactors> = {
  gas:              { fossil: PRIMARY_ENERGY_FACTOR_GAS, renewable: 0 },
  electricity:      { fossil: PRIMARY_ENERGY_FACTOR_ELECTRICITY_FOSSIL, renewable: PRIMARY_ENERGY_FACTOR_ELECTRICITY_RENEWABLE },
  district_heating: { fossil: PRIMARY_ENERGY_FACTOR_DISTRICT_HEATING, renewable: 0 },
  biomass:          { fossil: PRIMARY_ENERGY_FACTOR_BIOMASS, renewable: 0 },
};

// ------------------------------------------------------------
// Internal gains
// ------------------------------------------------------------

/**
 * Internal heat gains per building function in W/m2.
 *
 * Simplified table. The values for the building functions that Bbl art. 4.149
 * distinguishes but this table did not (assembly, healthcare with beds, sport,
 * lodging, cell) are provisional: they carry over the value that the function
 * previously resolved to via `other`, or the closest existing category, so
 * that splitting the BuildingFunction union does not silently change results.
 * Replacing them with the NTA 8800 per-function table is separate work.
 *
 * That "no silent change" rule applies to this table only. LIGHTING_ENERGY
 * below deliberately breaks it for `assembly` (8 -> 20 kWh/(m2.year)); see
 * the note there.
 */
export const INTERNAL_GAIN_POWER: Record<BuildingFunction, number> = {
  residential_detached:  5,
  residential_apartment: 5,
  office:                8,
  education:             6,
  assembly:              5,  // provisional, was resolved via `other`
  retail:                6,
  healthcare:            8,
  healthcare_beds:       8,
  sport:                 5,  // provisional
  lodging:               6,  // provisional
  cell:                  6,  // provisional
  industrial:            4,
  other:                 5,
};

/** Usage hours per year */
export const USAGE_HOURS_PER_YEAR = 8760;

// ------------------------------------------------------------
// Hot water demand (forfaitair)
// ------------------------------------------------------------

/** Hot water demand per building function in kWh/year (non-residential) */
export const HOT_WATER_DEMAND: Record<BuildingFunction, number> = {
  residential_detached:  2100,  // Not used directly; see getHotWaterDemand()
  residential_apartment: 2100,  // Not used directly; see getHotWaterDemand()
  office:                500,
  education:             300,
  assembly:              500,
  retail:                200,
  healthcare:            3000,
  healthcare_beds:       6000,
  sport:                 3000,
  lodging:               4000,
  cell:                  3000,
  industrial:            300,
  other:                 500,
};

/**
 * Calculate hot water demand based on building function and floor area.
 *
 * For residential, NTA 8800 Ch 13 scales demand with number of tap points
 * (which correlates with Ag). Approximation:
 *   Q_W = max(1800, 25 × Ag + 200) kWh/year
 *
 * This gives ~1875 kWh for 67 m² (calibrated against an external reference
 * package: ~1750) and ~3525 kWh for 133 m² (calibrated against an external
 * reference package: ~4060).
 *
 * For non-residential: fixed values from HOT_WATER_DEMAND table.
 */
export function getHotWaterDemand(
  buildingFunction: BuildingFunction,
  totalFloorArea: number
): number {
  if (isResidential(buildingFunction)) {
    return Math.max(1800, 25 * totalFloorArea + 200);
  }
  return HOT_WATER_DEMAND[buildingFunction] ?? HOT_WATER_DEMAND.other;
}

// ------------------------------------------------------------
// Lighting energy demand
// ------------------------------------------------------------

/** Lighting energy per building function in kWh/(m2·year)
 * NTA 8800 §14.3: W_L;spec = 0 for residential BENG calculations
 * Utility functions use Table 14.1/14.3/14.6 (simplified here)
 *
 * `assembly` is a deliberate change, not a carry-over: it used to resolve
 * to the `other` value of 8 and is now 20, the value the simplified table
 * gives a bijeenkomstfunctie. It moves the primary energy of an assembly
 * project, which is the intent. */
export const LIGHTING_ENERGY: Record<BuildingFunction, number> = {
  residential_detached:  0,   // NTA 8800 §14.3: 0 for BENG
  residential_apartment: 0,   // NTA 8800 §14.3: 0 for BENG
  office:                12,
  education:             10,
  assembly:              20,
  retail:                20,
  healthcare:            15,
  healthcare_beds:       15,
  sport:                 15,
  lodging:               10,
  cell:                  12,
  industrial:            8,
  other:                 8,
};

// ------------------------------------------------------------
// Surface heat transfer resistances (m2·K/W)
// ------------------------------------------------------------

export interface SurfaceResistance {
  rsi: number; // interior surface resistance
  rse: number; // exterior surface resistance
}

export const SURFACE_RESISTANCE: Record<SurfaceType, SurfaceResistance> = {
  wall:     { rsi: 0.13, rse: 0.04 },
  roof:     { rsi: 0.10, rse: 0.04 },
  floor:    { rsi: 0.17, rse: 0.04 },
  internal: { rsi: 0.13, rse: 0.13 },
};

// ------------------------------------------------------------
// Ventilation constants
// ------------------------------------------------------------

/**
 * Design flow rate per building function, dm³/(s·m²) (forfaitair, NTA 8800
 * §11 / Bbl minimum requirements). Source: Bbl-minimumeisen, the same table
 * `HeatPumpSizingCalc.ts` used to carry as `BUILDING_FUNCTION_PARAMS.ventilationRate`.
 */
export const VENTILATION_DESIGN_FLOW_RATE: Record<BuildingFunction, number> = {
  residential_detached:  0.9,
  residential_apartment: 0.9,
  office:                1.3,
  education:             1.5,
  assembly:              1.5,
  retail:                1.0,
  healthcare:            1.5,
  healthcare_beds:       1.5,
  sport:                 1.5,
  lodging:               1.0,
  cell:                  1.0,
  industrial:            1.0,
  other:                 1.0,
};

/**
 * Assumption: operating-time fraction of the design flow rate over the
 * year, per building function. Outside operating hours a base flow rate of
 * 10% is assumed, giving the effective fraction
 * `f_time = fraction + 0.1 * (1 - fraction)`. Not from the norm text itself
 * (see design doc §2, "buiten scope"); documented here as an assumption
 * that can be replaced with the NTA 8800 table later without changing the
 * calling structure.
 */
export const VENTILATION_TIME_FRACTION: Record<BuildingFunction, number> = {
  residential_detached:  1.0,
  residential_apartment: 1.0,
  office:                0.45,
  education:             0.35,
  assembly:              0.40,
  retail:                0.50,
  healthcare:            0.55,  // zorg zonder bed
  healthcare_beds:       1.0,   // zorg met bed
  sport:                 0.45,
  lodging:               1.0,
  cell:                  1.0,
  industrial:            0.45,
  other:                 0.50,
};

/**
 * Building functions that are ventilated continuously: they are occupied (or
 * kept conditioned) around the clock, so `VENTILATION_TIME_FRACTION` is 1.0
 * for them. Their fans still do not run at the design flow rate all year —
 * see `VENTILATION_FAN_TIME_FRACTION`.
 */
const CONTINUOUSLY_VENTILATED_FUNCTIONS: readonly BuildingFunction[] = [
  'residential_detached',
  'residential_apartment',
  'healthcare_beds',
  'lodging',
  'cell',
];

/**
 * Average fan operating regime of a continuously ventilated building, as a
 * fraction of the design flow rate. NTA 8800 §11.5 computes the fan energy
 * from the average regime rather than from the design flow: a dwelling
 * ventilates continuously, but at the low or medium setting for most of the
 * year, not at the design (boost) flow rate.
 */
const CONTINUOUS_FAN_TIME_FRACTION = 0.67;

/**
 * Assumption: operating-time fraction used for FAN ENERGY only (NTA 8800
 * §11.5). The heat balance keeps using `VENTILATION_TIME_FRACTION`; the two
 * differ only for the continuously ventilated functions, where the design
 * flow rate is the boost setting rather than the year-round regime.
 *
 * Evidence (fan energy, kWh/year, residential reference projects):
 *   2467: 1217 with f_time = 1.0, 815 with 0.67, reference 822
 *   2522:  613 with f_time = 1.0, 411 with 0.67, reference 443
 * i.e. driving the fans with the heat-balance fraction overstates residential
 * fan energy by ~40-50%, while 0.67 lands within a few percent.
 *
 * Every other function keeps its `VENTILATION_TIME_FRACTION` value, derived
 * from that table here so the two cannot drift apart.
 */
export const VENTILATION_FAN_TIME_FRACTION: Record<BuildingFunction, number> =
  Object.fromEntries(
    (Object.keys(VENTILATION_TIME_FRACTION) as BuildingFunction[]).map(fn => [
      fn,
      CONTINUOUSLY_VENTILATED_FUNCTIONS.includes(fn)
        ? CONTINUOUS_FAN_TIME_FRACTION
        : VENTILATION_TIME_FRACTION[fn],
    ]),
  ) as Record<BuildingFunction, number>;

/**
 * Assumption: control-strategy correction factor f_reg on the design flow
 * rate. Applies to mechanically regulated ventilation (type B, C and D);
 * natural ventilation always uses 1.0 regardless of `control`. Not from the
 * norm text itself; documented here as an assumption (see
 * `VENTILATION_TIME_FRACTION` above).
 */
export const VENTILATION_CONTROL_FACTOR: Record<VentilationControl, number> = {
  none: 1.0,
  time: 0.9,
  co2:  0.6,
  zone: 0.8,
};

/**
 * Assumption: correction on the specified heat recovery efficiency for
 * defrost cycles and imbalance between supply and extract flow. Only
 * applies to type D (balanced) ventilation: η_eff = η × 0.95.
 */
export const HEAT_RECOVERY_EFFECTIVENESS_FACTOR = 0.95;

/** Default time and pressure correction from qv10 (the air flow rate at
 *  10 Pa, in dm3/(s*m2) of usable floor area) to the year-average
 *  infiltration flow rate, NTA 8800 par. 11.2.
 *
 *  Assumption: the exact f_inf formula of NTA 8800 (with building height,
 *  location and shielding) is not implemented; a single default factor is
 *  used instead. Infiltration flow per zone:
 *  q_inf = INFILTRATION_FACTOR * qv10 * A_g.
 */
export const INFILTRATION_FACTOR = 0.067;

/** Distribution loss factors (NTA 8800 §10/§13 simplified)
 *  Accounts for pipe/duct losses not captured in net demand */
export const DISTRIBUTION_LOSS_FACTOR_HEATING = 0.10;
export const DISTRIBUTION_LOSS_FACTOR_HOT_WATER = 0.15;

// ------------------------------------------------------------
// Glass fraction of windows (glass area vs total window area)
// ------------------------------------------------------------

/**
 * Default glass fraction F_f (NTA 8800 §7) for a window that does not
 * specify its own `frameFraction`: the share of the window's total area
 * (`area`, frame/kozijn included) that is glass. Equal to the fixed frame
 * factor the engine used before the per-window formula, so an existing
 * project keeps calculating identically once migrated (see
 * `normalizeWindow`).
 */
export const DEFAULT_FRAME_FRACTION = 0.9;

// ------------------------------------------------------------
// Window shading (NTA 8800 §7, F_sh)
// ------------------------------------------------------------

/**
 * Forfaitaire shading-reduction factors Fc per shading type: `fcSummer`
 * applies april through september (`SUMMER_MONTHS`), `fcWinter` the rest of
 * the year. `type` is the label a user picks; these are the values the
 * calculation uses, and a user may override them (productverklaring).
 *
 * Assumption: based on the published Fc bandwidths for solar-shading
 * devices (exterior shading Fc ≈ 0.1-0.3, interior shading Fc ≈ 0.5-0.9)
 * and NTA 8800:2024's distinction between manually and automatically
 * operated shading; not calibrated to a specific project.
 */
export const WINDOW_SHADING_DEFAULTS: Record<WindowShadingType, { fcSummer: number; fcWinter: number }> = {
  none:               { fcSummer: 1.00, fcWinter: 1.00 },
  interior_manual:    { fcSummer: 0.75, fcWinter: 1.00 },
  exterior_manual:    { fcSummer: 0.45, fcWinter: 1.00 },
  exterior_automatic: { fcSummer: 0.30, fcWinter: 1.00 },
  fixed_overhang:     { fcSummer: 0.60, fcWinter: 0.90 },
};

/**
 * Forfaitaire obstruction factors F_sh;ob per obstruction level (nearby
 * buildings, terrain or vegetation blocking part of the sky dome). A
 * window's `obstructionFactor` may also be set to any manual value instead
 * of one of these.
 *
 * Assumption: NTA 8800 derives this from the horizon angle per orientation;
 * here a forfaitaire staffel of four levels stands in for that geometry.
 */
export const OBSTRUCTION_FACTORS = {
  free: 1.00,
  light: 0.95,
  moderate: 0.85,
  heavy: 0.75,
} as const;

/** A choice from `OBSTRUCTION_FACTORS`, for a picklist UI. */
export type ObstructionLevel = keyof typeof OBSTRUCTION_FACTORS;

/**
 * Month indices (0 = January) that count as "summer" for the window
 * shading factor F_sh: april through september (NTA 8800 §7).
 * `F_sh[m] = SUMMER_MONTHS.includes(m) ? fcSummer : fcWinter`.
 */
export const SUMMER_MONTHS: readonly number[] = [3, 4, 5, 6, 7, 8];

// ------------------------------------------------------------
// PV performance ratio
// ------------------------------------------------------------

/** Standard performance ratio for PV panels */
export const PV_PERFORMANCE_RATIO = 0.85;

// ------------------------------------------------------------
// Ventilation type defaults
// ------------------------------------------------------------

export interface VentilationTypeDefaults {
  hasFan: boolean;
  hasHeatRecovery: boolean;
  defaultSfp: number;         // W/(dm³/s)
  defaultHeatRecovery: number; // 0-1
}

export const VENTILATION_TYPE_DEFAULTS: Record<VentilationType, VentilationTypeDefaults> = {
  natural: { hasFan: false, hasHeatRecovery: false, defaultSfp: 0, defaultHeatRecovery: 0 },
  type_b:  { hasFan: true,  hasHeatRecovery: false, defaultSfp: 0.4, defaultHeatRecovery: 0 },
  type_c:  { hasFan: true,  hasHeatRecovery: false, defaultSfp: 0.5, defaultHeatRecovery: 0 },
  type_d:  { hasFan: true,  hasHeatRecovery: true,  defaultSfp: 0.8, defaultHeatRecovery: 0.85 },
};

// ------------------------------------------------------------
// Cooling balance
// ------------------------------------------------------------

/**
 * Cooling setpoint θ_int;cool of the summer balance, in °C (NTA 8800 §8.3).
 * The cooling balance uses the losses at this setpoint, not at the heating
 * setpoint. One constant, so the BENG balance and the TOjuli balance cannot
 * drift apart.
 */
export const COOLING_SETPOINT = 25;

// ------------------------------------------------------------
// TOjuli (summer comfort) constants – NTA 8800 hoofdstuk 19
// ------------------------------------------------------------

/** TOjuli limit in K for residential buildings without active cooling */
export const TO_JULI_LIMIT = 1.20;

/**
 * Hours in July, the averaging period of the TOjuli balance.
 *
 * The same t_mi the monthly balance uses (NTA 8800 Table 17.1), so the
 * averaging period can never drift from the month it normalises.
 */
export const TO_JULI_HOURS = HOURS_PER_MONTH[6];
