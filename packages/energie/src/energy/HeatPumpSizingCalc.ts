// ============================================================
// Open Energy Studio – Heat Pump Sizing Calculation
// EN 12831 / NTA 8800 design heat load for heat pump dimensioning
// ============================================================

import type {
  IZone,
  IConstruction,
  BuildingFunction,
  IWindow,
  IVentilationSystem,
  VentilationType,
} from './types.js';
import { calculateTransmissionLossCoefficient } from './MonthlyTransmissionLoss.js';
import {
  infiltrationHeatTransfer,
  resolveZoneVentilation,
  ventilationHeatTransfer,
} from './MonthlyVentilationLoss.js';
import { normalizeVentilationSystem } from './ventilationSystem.js';

// ------------------------------------------------------------
// Design parameters per building function (EN 12831 / NTA 8800)
// ------------------------------------------------------------
//
// The design ventilation flow rate is NOT repeated here: it lives in
// `VENTILATION_DESIGN_FLOW_RATE` in `Constants.ts` and is applied through
// `ventilationHeatTransfer`, so the sizing calculation and the monthly
// energy balance cannot drift apart. That also means the ventilation term
// now carries the shared unit factor 1.224 W/(K·dm³/s) and, for type D, the
// x0.95 heat-recovery effectiveness correction — the design load is a few
// percent lower than a raw eta would give.

export interface BuildingFunctionParams {
  /** Design indoor temperature (°C) */
  thetaInt: number;
  /** Reheat factor (W/m²) */
  reheatFactor: number;
}

export const BUILDING_FUNCTION_PARAMS: Record<BuildingFunction, BuildingFunctionParams> = {
  residential_detached:  { thetaInt: 20, reheatFactor: 11 },
  residential_apartment: { thetaInt: 20, reheatFactor: 11 },
  office:                { thetaInt: 20, reheatFactor: 15 },
  education:             { thetaInt: 20, reheatFactor: 15 },
  assembly:              { thetaInt: 20, reheatFactor: 15 },
  retail:                { thetaInt: 20, reheatFactor: 15 },
  healthcare:            { thetaInt: 22, reheatFactor: 11 },
  healthcare_beds:       { thetaInt: 22, reheatFactor: 11 },
  sport:                 { thetaInt: 18, reheatFactor: 15 },
  lodging:               { thetaInt: 22, reheatFactor: 11 },
  cell:                  { thetaInt: 20, reheatFactor: 11 },
  industrial:            { thetaInt: 18, reheatFactor: 20 },
  other:                 { thetaInt: 20, reheatFactor: 11 },
};

/** Design outdoor temperature for the Netherlands, climate zone I (NEN-EN 12831) */
export const DESIGN_OUTDOOR_TEMP = -10; // °C

// ------------------------------------------------------------
// Detailed result types
// ------------------------------------------------------------

export interface SurfaceLossDetail {
  surfaceId: string;
  surfaceName: string;
  surfaceType: string;
  grossArea: number;       // m²
  netArea: number;         // m² (gross - windows)
  uValue: number;          // W/(m²·K)
  deltaT: number;          // K
  heatLoss: number;        // W
}

export interface WindowLossDetail {
  windowId: string;
  windowName: string;
  surfaceName: string;
  area: number;            // m²
  uValue: number;          // W/(m²·K)
  deltaT: number;          // K
  heatLoss: number;        // W
}

export interface ThermalBridgeLossDetail {
  bridgeId: string;
  bridgeName: string;
  psiValue: number;        // W/(m·K)
  length: number;          // m
  deltaT: number;          // K
  heatLoss: number;        // W
}

export interface ZoneSizingResult {
  zoneId: string;
  zoneName: string;
  floorArea: number;       // m²
  volume: number;          // m³

  // Detailed losses
  surfaceLosses: SurfaceLossDetail[];
  windowLosses: WindowLossDetail[];
  thermalBridgeLosses: ThermalBridgeLossDetail[];

  // Aggregated per zone (W)
  transmissionLoss: number;
  ventilationLoss: number;
  infiltrationLoss: number;
  reheatAllowance: number;
  totalZoneLoss: number;
}

export interface HeatPumpSizingResult {
  // Input parameters used
  designOutdoorTemp: number;
  designIndoorTemp: number;
  deltaT: number;
  buildingFunction: BuildingFunction;
  safetyMargin: number;    // fraction (e.g. 0.10)
  includeReheat: boolean;

  // Per-zone results
  zones: ZoneSizingResult[];

  // Building totals (W)
  totalTransmissionLoss: number;
  totalVentilationLoss: number;
  totalInfiltrationLoss: number;
  totalReheatAllowance: number;
  totalDesignLoad: number;

  // With safety margin
  totalWithMargin: number;
  recommendedKW: number;

  // Cross-check
  htTransmission: number;  // W/K from reusable function
  totalFloorArea: number;
  specificLoad: number;     // W/m²
}

// ------------------------------------------------------------
// Main calculation
// ------------------------------------------------------------

export interface HeatPumpSizingInput {
  zones: IZone[];
  constructions: IConstruction[];
  buildingFunction: BuildingFunction;
  /**
   * Ventilation systems. Only `type` is required; every other field falls
   * back to the documented default through `normalizeVentilationSystem`, so
   * callers that only know the system type (dialogs, quick sizing) keep
   * working.
   */
  ventilationSystems: (Partial<IVentilationSystem> & { type: VentilationType })[];
  designOutdoorTemp?: number;    // default: -10°C
  designIndoorTemp?: number;     // default: from building function
  safetyMargin?: number;         // default: 0.10 (10%)
  includeReheat?: boolean;       // default: true
}

export function calculateHeatPumpSizing(input: HeatPumpSizingInput): HeatPumpSizingResult {
  const {
    zones,
    constructions,
    buildingFunction,
    ventilationSystems,
    designOutdoorTemp = DESIGN_OUTDOOR_TEMP,
    safetyMargin = 0.10,
    includeReheat = true,
  } = input;

  const params = BUILDING_FUNCTION_PARAMS[buildingFunction];
  const designIndoorTemp = input.designIndoorTemp ?? params.thetaInt;
  const deltaT = designIndoorTemp - designOutdoorTemp;

  // Build construction lookup
  const constructionMap = new Map<string, IConstruction>();
  for (const c of constructions) {
    constructionMap.set(c.id, c);
  }

  // Complete the ventilation systems with their defaults so the shared
  // ventilation helpers see the same object shape as the energy engine.
  const normalizedVentilation = ventilationSystems.map(normalizeVentilationSystem);

  const zoneResults: ZoneSizingResult[] = [];

  for (const zone of zones) {
    const surfaceLosses: SurfaceLossDetail[] = [];
    const windowLosses: WindowLossDetail[] = [];
    const thermalBridgeLosses: ThermalBridgeLossDetail[] = [];

    // --- Surfaces and windows ---
    for (const surface of zone.surfaces) {
      const construction = constructionMap.get(surface.constructionId);
      if (!construction) continue;

      const windowArea = surface.windows.reduce((sum: number, w: IWindow) => sum + w.area, 0);
      const netArea = Math.max(0, surface.area - windowArea);

      // Opaque surface loss
      const surfaceLoss = construction.uValue * netArea * deltaT;
      surfaceLosses.push({
        surfaceId: surface.id,
        surfaceName: surface.name,
        surfaceType: surface.type,
        grossArea: surface.area,
        netArea,
        uValue: construction.uValue,
        deltaT,
        heatLoss: surfaceLoss,
      });

      // Window losses
      for (const win of surface.windows) {
        const winLoss = win.uValue * win.area * deltaT;
        windowLosses.push({
          windowId: win.id,
          windowName: win.name,
          surfaceName: surface.name,
          area: win.area,
          uValue: win.uValue,
          deltaT,
          heatLoss: winLoss,
        });
      }
    }

    // --- Thermal bridges ---
    for (const tb of zone.thermalBridges) {
      const tbLoss = tb.psiValue * tb.length * deltaT;
      thermalBridgeLosses.push({
        bridgeId: tb.id,
        bridgeName: tb.name,
        psiValue: tb.psiValue,
        length: tb.length,
        deltaT,
        heatLoss: tbLoss,
      });
    }

    // --- Ventilation loss ---
    // Φ_v = H_v × ΔT, with H_v from the shared ventilation balance in
    // 'design' mode: 0.34 × 3.6 × q_v × (1 - η_eff). Same design flow rate
    // table and the same heat recovery treatment (type D only, corrected
    // with the effectiveness factor) as the monthly energy balance, so the
    // two cannot drift apart. 'design' rather than 'heating' because at the
    // design outdoor temperature the system runs at its design flow rate:
    // the yearly control and operating-time factors belong to the energy
    // balance, not to a peak load.
    const zoneSystem = resolveZoneVentilation(zone, normalizedVentilation);
    const ventilationLoss =
      ventilationHeatTransfer(zone, buildingFunction, zoneSystem, 'design') * deltaT; // W

    // --- Infiltration loss ---
    // Φ_i = H_inf × ΔT, with H_inf = 0.34 × (INFILTRATION_FACTOR × qv10 × A_g) × 3.6
    // Shared helper, so sizing and the monthly engine cannot drift apart.
    const infiltrationLoss = infiltrationHeatTransfer(zone) * deltaT; // W

    // --- Reheat allowance ---
    const reheatAllowance = includeReheat ? params.reheatFactor * zone.floorArea : 0;

    // --- Zone totals ---
    const transmissionLoss =
      surfaceLosses.reduce((sum, s) => sum + s.heatLoss, 0) +
      windowLosses.reduce((sum, w) => sum + w.heatLoss, 0) +
      thermalBridgeLosses.reduce((sum, t) => sum + t.heatLoss, 0);

    const totalZoneLoss = transmissionLoss + ventilationLoss + infiltrationLoss + reheatAllowance;

    zoneResults.push({
      zoneId: zone.id,
      zoneName: zone.name,
      floorArea: zone.floorArea,
      volume: zone.volume,
      surfaceLosses,
      windowLosses,
      thermalBridgeLosses,
      transmissionLoss,
      ventilationLoss,
      infiltrationLoss,
      reheatAllowance,
      totalZoneLoss,
    });
  }

  // --- Building totals ---
  const totalTransmissionLoss = zoneResults.reduce((sum, z) => sum + z.transmissionLoss, 0);
  const totalVentilationLoss = zoneResults.reduce((sum, z) => sum + z.ventilationLoss, 0);
  const totalInfiltrationLoss = zoneResults.reduce((sum, z) => sum + z.infiltrationLoss, 0);
  const totalReheatAllowance = zoneResults.reduce((sum, z) => sum + z.reheatAllowance, 0);
  const totalDesignLoad = totalTransmissionLoss + totalVentilationLoss + totalInfiltrationLoss + totalReheatAllowance;

  const totalWithMargin = totalDesignLoad * (1 + safetyMargin);
  const recommendedKW = Math.ceil(totalWithMargin / 100) / 10; // round up to 0.1 kW

  // Cross-check: Ht from reusable function
  const htTransmission = calculateTransmissionLossCoefficient(zones, constructions);
  const totalFloorArea = zones.reduce((sum, z) => sum + z.floorArea, 0);
  const specificLoad = totalFloorArea > 0 ? totalDesignLoad / totalFloorArea : 0;

  return {
    designOutdoorTemp,
    designIndoorTemp,
    deltaT,
    buildingFunction,
    safetyMargin,
    includeReheat,
    zones: zoneResults,
    totalTransmissionLoss,
    totalVentilationLoss,
    totalInfiltrationLoss,
    totalReheatAllowance,
    totalDesignLoad,
    totalWithMargin,
    recommendedKW,
    htTransmission,
    totalFloorArea,
    specificLoad,
  };
}
