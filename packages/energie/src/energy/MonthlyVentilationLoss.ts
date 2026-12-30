// ============================================================
// Open Energy Studio – Monthly Ventilation & Infiltration Loss
// NTA 8800: Q_v[m] = H_v × (θ_int - θ_e[m]) × t_mi / 1000
// ============================================================
//
// Structure of the ventilation balance (NTA 8800 §11):
//
//   q_v   = q_spec × A_g,zone                       [dm³/s]
//   H_v   = 0.34 × 3.6 × q_v × f_reg × f_time × (1 - η_eff)   [W/K]
//
// with a design flow rate per building function (or a per-system override),
// a control-strategy factor f_reg, an operating-time factor f_time and an
// effective heat recovery efficiency that only exists for balanced (type D)
// ventilation. Fan energy uses its own operating-time factor f_fan (NTA 8800
// §11.5, the average fan regime) instead of f_time. The numeric values of f_reg and f_time are documented
// assumptions, see `Constants.ts`; the structure is what the norm
// prescribes, so the tables can be replaced without touching the callers.
//
// Every consumer (heating balance, cooling balance, fan energy and the heat
// pump sizing calculation) goes through the helpers below, so they cannot
// disagree about the flow rate a zone actually has.
// ------------------------------------------------------------

import type {
  IZone,
  IVentilationSystem,
  MonthlyValues,
  BuildingFunction,
} from './types.js';
import {
  VENTILATION_DESIGN_FLOW_RATE,
  VENTILATION_TIME_FRACTION,
  VENTILATION_FAN_TIME_FRACTION,
  VENTILATION_CONTROL_FACTOR,
  HEAT_RECOVERY_EFFECTIVENESS_FACTOR,
  VENTILATION_TYPE_DEFAULTS,
  INFILTRATION_FACTOR,
  USAGE_HOURS_PER_YEAR,
} from './Constants.js';
import {
  MONTHLY_AVERAGE_TEMPERATURE,
  HOURS_PER_MONTH,
  HEATING_SETPOINT,
} from './ClimateData.js';

export interface MonthlyVentilationLossResult {
  ventilationLoss: MonthlyValues;    // kWh per month
  infiltrationLoss: MonthlyValues;   // kWh per month
}

/**
 * Which balance the heat transfer coefficient is requested for.
 *
 * - `'heating'` / `'cooling'`: the yearly energy balance. The flow rate is
 *   averaged over the year with f_reg (control strategy) and f_time
 *   (operating time), because that is what the energy demand integrates.
 * - `'design'`: the peak load at design outdoor temperature (EN 12831 /
 *   heat pump sizing). At that moment the system runs at its design flow
 *   rate, so f_reg = f_time = 1; averaging factors would undersize the
 *   generator for every building that is not occupied continuously.
 *   Heat recovery does count, as at design conditions the exchanger runs.
 */
export type VentilationMode = 'heating' | 'cooling' | 'design';

/**
 * Volumetric heat capacity of air per dm³/s of flow, in W/K.
 *
 *   0.34 Wh/(m³·K) × 3.6 (1 dm³/s = 3.6 m³/h) = 1.224 W/(K·dm³/s)
 *
 * 0.34 Wh/(m³·K) is ρ·c_p = 1200 J/(m³·K) = 1200/3600 Wh/(m³·K).
 */
const HEAT_CAPACITY_PER_FLOW = 0.34 * 3.6;

/**
 * Base flow rate outside operating hours, as a fraction of the design flow
 * rate. Assumption (see `VENTILATION_TIME_FRACTION` in `Constants.ts`): a
 * building that is not in use is not ventilated at zero but at a small
 * background rate.
 */
const VENTILATION_BASE_FLOW_FRACTION = 0.1;

/**
 * Average infiltration volume flow of a zone, in dm3/s.
 *
 *   q_inf = f_inf x qv10 x A_g,zone
 *
 * Units: qv10 is dm3/(s*m2) of USABLE FLOOR AREA (A_g) at 10 Pa, so it is
 * multiplied by the zone floor area in m2 - never by the zone volume.
 * f_inf (INFILTRATION_FACTOR) is the forfaitaire time and pressure correction
 * from the 10 Pa test value to the yearly average infiltration rate
 * (NTA 8800 par. 11.2).
 *
 * Single source of truth: the monthly engine (heating and cooling mode) and the
 * heat pump sizing calculation all use this helper, so they cannot disagree.
 */
export function infiltrationFlow(zone: IZone): number {
  return INFILTRATION_FACTOR * zone.airTightness.qv10 * zone.floorArea;
}

/**
 * Infiltration heat transfer coefficient of a zone, in W/K.
 *
 *   H_inf = 0.34 x q_inf x 3.6
 *
 * Unit chain:
 *   q_inf            [dm3/s]
 *   q_inf x 3.6      [m3/h]      (1 dm3/s = 0.001 m3/s = 3.6 m3/h)
 *   x 0.34           [W/K]       (0.34 Wh/(m3*K) is the volumetric heat
 *                                 capacity of air: rho*c_p = 1200 J/(m3*K)
 *                                 = 1200/3600 Wh/(m3*K) = 0.333 ~ 0.34)
 */
export function infiltrationHeatTransfer(zone: IZone): number {
  return HEAT_CAPACITY_PER_FLOW * infiltrationFlow(zone);
}

/**
 * The ventilation system that serves a zone.
 *
 * - `zone.ventilationSystemId` names the system explicitly;
 * - without it (or when the named system no longer exists) the first system
 *   in the project serves the zone;
 * - without any system the zone is naturally ventilated: `null`, which the
 *   helpers below read as "full design flow, no heat recovery, no fan".
 */
export function resolveZoneVentilation(
  zone: IZone,
  systems: IVentilationSystem[],
): IVentilationSystem | null {
  if (systems.length === 0) return null;
  if (zone.ventilationSystemId) {
    const assigned = systems.find(s => s.id === zone.ventilationSystemId);
    if (assigned) return assigned;
  }
  return systems[0];
}

/**
 * Design ventilation flow rate of a zone, in dm³/s.
 *
 *   q_v = q_spec × A_g,zone
 *
 * `q_spec` is the system's `designFlowRateOverride` when set (an explicit 0
 * is a valid override, so `??` rather than `||`), otherwise the forfaitair
 * value for the building function.
 */
export function ventilationDesignFlow(
  zone: IZone,
  buildingFunction: BuildingFunction,
  system: IVentilationSystem | null,
): number {
  const specific =
    system?.designFlowRateOverride ??
    VENTILATION_DESIGN_FLOW_RATE[buildingFunction] ??
    VENTILATION_DESIGN_FLOW_RATE.other;
  return specific * zone.floorArea;
}

/**
 * Effective operating-time factor f_time of the design flow rate over the
 * year:
 *
 *   f_time = fraction + 0.1 × (1 - fraction)
 *
 * i.e. the design flow rate during operating hours and a 10% base flow rate
 * outside them. Assumption, see `VENTILATION_TIME_FRACTION`.
 */
export function ventilationOperatingTimeFactor(buildingFunction: BuildingFunction): number {
  const fraction =
    VENTILATION_TIME_FRACTION[buildingFunction] ?? VENTILATION_TIME_FRACTION.other;
  return fraction + VENTILATION_BASE_FLOW_FRACTION * (1 - fraction);
}

/**
 * Fan operating-time factor f_fan: the average fan regime over the year as a
 * fraction of the design flow rate (NTA 8800 §11.5).
 *
 * Deliberately not f_time. The heat balance integrates the air actually
 * exchanged, so outside operating hours it still carries the 10% base flow.
 * The fan energy follows the average operating regime instead, which for a
 * continuously ventilated dwelling is well below the design (boost) flow
 * rate. See `VENTILATION_FAN_TIME_FRACTION` in `Constants.ts` for the table
 * and the measured evidence.
 */
export function ventilationFanTimeFactor(buildingFunction: BuildingFunction): number {
  return (
    VENTILATION_FAN_TIME_FRACTION[buildingFunction] ?? VENTILATION_FAN_TIME_FRACTION.other
  );
}

/**
 * Control-strategy factor f_reg. Only mechanically driven systems (type B, C
 * and D) can be regulated; natural ventilation has no controllable fan, so
 * it always uses 1.0 regardless of what `control` says.
 */
export function ventilationControlFactor(system: IVentilationSystem | null): number {
  if (!system || system.type === 'natural') return 1.0;
  // Projects saved before the `control` field existed have no value; the
  // documented default is 'none' (f_reg = 1.0), i.e. no reduction.
  return VENTILATION_CONTROL_FACTOR[system.control] ?? VENTILATION_CONTROL_FACTOR.none;
}

/**
 * Effective heat recovery efficiency η_eff of a system, per balance mode.
 *
 * - Only balanced ventilation (type D) has a heat exchanger; a heat recovery
 *   efficiency entered on any other type is physically impossible and is
 *   ignored rather than silently credited.
 * - η_eff = η × HEAT_RECOVERY_EFFECTIVENESS_FACTOR corrects the nominal
 *   efficiency for defrost cycles and supply/extract imbalance (assumption).
 * - In cooling mode a summer bypass short-circuits the heat exchanger, so
 *   η_cool = 0. `summerBypass` defaults to true for data that predates the
 *   field, which is the behaviour the engine had before it existed.
 */
export function effectiveHeatRecovery(
  system: IVentilationSystem | null,
  mode: VentilationMode,
): number {
  if (!system || system.type !== 'type_d') return 0;
  if (mode === 'cooling' && (system.summerBypass ?? true)) return 0;
  return (system.heatRecoveryEfficiency ?? 0) * HEAT_RECOVERY_EFFECTIVENESS_FACTOR;
}

/**
 * Ventilation heat transfer coefficient of a zone, in W/K.
 *
 *   H_v = 0.34 × 3.6 × q_v × f_reg × f_time × (1 - η_eff)
 *
 * `mode` selects the heating balance (heat recovery counts) or the cooling
 * balance (heat recovery counts only without a summer bypass).
 */
export function ventilationHeatTransfer(
  zone: IZone,
  buildingFunction: BuildingFunction,
  system: IVentilationSystem | null,
  mode: VentilationMode,
): number {
  const qv = ventilationDesignFlow(zone, buildingFunction, system);
  // Peak design conditions: the system runs at its design flow rate, so the
  // yearly averaging factors do not apply (see `VentilationMode`).
  const fReg = mode === 'design' ? 1 : ventilationControlFactor(system);
  const fTime = mode === 'design' ? 1 : ventilationOperatingTimeFactor(buildingFunction);
  const eta = effectiveHeatRecovery(system, mode);
  return HEAT_CAPACITY_PER_FLOW * qv * fReg * fTime * (1 - eta);
}

/**
 * Annual fan energy of all ventilation systems, in kWh.
 *
 *   E_fan = Σ_systems SFP × (Σ_zones q_v) × f_reg × f_fan × 8760 / 1000
 *
 * Summed per system rather than over an averaged SFP, so a project with one
 * small high-SFP unit and one large low-SFP unit is not mis-weighted.
 * Systems without a fan (natural ventilation) contribute nothing.
 *
 * Note f_fan, not the heat balance's f_time: the fan follows the average
 * operating regime (see `ventilationFanTimeFactor`).
 */
export function ventilationFanEnergy(
  zones: IZone[],
  systems: IVentilationSystem[],
  buildingFunction: BuildingFunction,
): number {
  if (systems.length === 0) return 0;

  const fFan = ventilationFanTimeFactor(buildingFunction);

  // Accumulate the design flow per system, so each system is charged only
  // for the zones it actually serves.
  const flowPerSystem = new Map<IVentilationSystem, number>();
  for (const zone of zones) {
    const system = resolveZoneVentilation(zone, systems);
    if (!system) continue;
    const qv = ventilationDesignFlow(zone, buildingFunction, system);
    flowPerSystem.set(system, (flowPerSystem.get(system) ?? 0) + qv);
  }

  let energy = 0;
  for (const system of systems) {
    if (!VENTILATION_TYPE_DEFAULTS[system.type]?.hasFan) continue;
    const qv = flowPerSystem.get(system) ?? 0;
    const fReg = ventilationControlFactor(system);
    energy += system.sfp * qv * fReg * fFan * USAGE_HOURS_PER_YEAR / 1000;
  }
  return energy;
}

/**
 * Total ventilation heat transfer coefficient of a project, in W/K.
 * Reported in `IBENGResult.breakdown.ventilationHeatTransfer` (heating mode)
 * and reused by the cooling balance with `mode: 'cooling'`.
 */
export function totalVentilationHeatTransfer(
  zones: IZone[],
  systems: IVentilationSystem[],
  buildingFunction: BuildingFunction,
  mode: VentilationMode,
): number {
  let total = 0;
  for (const zone of zones) {
    total += ventilationHeatTransfer(
      zone,
      buildingFunction,
      resolveZoneVentilation(zone, systems),
      mode,
    );
  }
  return total;
}

/**
 * Calculate monthly ventilation and infiltration heat losses (heating mode).
 *
 * NTA 8800 monthly method:
 *   Qv[m] = Hv × (θ_int - θ_e[m]) × t_mi / 1000
 *   Qi[m] = Hi × (θ_int - θ_e[m]) × t_mi / 1000
 *
 * where Hv comes from `ventilationHeatTransfer` (per zone, per system, heat
 * recovery already applied) and Hi from `infiltrationHeatTransfer`.
 *
 * @param zones - All building zones
 * @param ventilationSystems - Ventilation systems
 * @param buildingFunction - Determines the design flow rate and operating time
 * @returns Monthly ventilation and infiltration losses
 */
export function calculateMonthlyVentilationLoss(
  zones: IZone[],
  ventilationSystems: IVentilationSystem[],
  buildingFunction: BuildingFunction,
): MonthlyVentilationLossResult {
  const ventLoss = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as MonthlyValues;
  const infLoss = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as MonthlyValues;

  for (const zone of zones) {
    const system = resolveZoneVentilation(zone, ventilationSystems);

    // Heat transfer coefficients (W/K)
    const hv = ventilationHeatTransfer(zone, buildingFunction, system, 'heating');
    const hi = infiltrationHeatTransfer(zone);

    for (let m = 0; m < 12; m++) {
      const deltaT = Math.max(0, HEATING_SETPOINT - MONTHLY_AVERAGE_TEMPERATURE[m]);
      const factor = deltaT * HOURS_PER_MONTH[m] / 1000;

      ventLoss[m] += hv * factor;
      infLoss[m] += hi * factor;
    }
  }

  return {
    ventilationLoss: ventLoss,
    infiltrationLoss: infLoss,
  };
}
