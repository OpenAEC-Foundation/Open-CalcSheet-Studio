// De BENG-rekenkern volgens NTA 8800 (maandmethode) als pakket.
//
// Invoer is een energiemodel (`IProject`): zones, vlakken, ramen, koudebruggen,
// installaties en hernieuwbare opwekking. Uitvoer is `IBENGResultMonthly` met
// BENG 1, 2 en 3, TOjuli, het energielabel en de maandwaarden.
//
// `io/loadProjectFile` leest bestanden van schijf en is alleen voor tests en
// scripts in Node; daarom staat het hier niet bij.

export * from "./energy/types.js";
export { calculateBENGMonthly } from "./energy/BENGCalculatorMonthly.js";
export { calculateBENGLimits, calculateFormFactor } from "./energy/BENGLimits.js";
export type { BENGLimitResult } from "./energy/BENGLimits.js";
export { calculateEnergyLabel } from "./energy/EnergyLabel.js";
export type { EnergyLabelClass, EnergyLabelResult } from "./energy/EnergyLabel.js";
export { calculateRc, calculateU, calculateRcU } from "./energy/ConstructionCalculator.js";
export { calculatePsiValue, createDefaultInput as createDefaultThermalBridgeInput, DETAIL_TYPE_META } from "./energy/ThermalBridgeCalc.js";
export type { ThermalBridgeInput, ThermalBridgeResult, DetailType, InsulationPosition, FrameMaterial } from "./energy/ThermalBridgeCalc.js";
export { calculateHeatPumpSizing, BUILDING_FUNCTION_PARAMS, DESIGN_OUTDOOR_TEMP } from "./energy/HeatPumpSizingCalc.js";
export type { HeatPumpSizingInput, HeatPumpSizingResult, ZoneSizingResult } from "./energy/HeatPumpSizingCalc.js";
export { calculateTOJuli, isTOJuliApplicable, toJuliExemptionReason } from "./energy/TOJuli.js";
export { isResidential, DEFAULT_FRAME_FRACTION, OBSTRUCTION_FACTORS, VENTILATION_DESIGN_FLOW_RATE, VENTILATION_TYPE_DEFAULTS, WINDOW_SHADING_DEFAULTS } from "./energy/Constants.js";
export type { ObstructionLevel } from "./energy/Constants.js";
export { resolveZoneVentilation, ventilationHeatTransfer, ventilationOperatingTimeFactor } from "./energy/MonthlyVentilationLoss.js";
export { normalizeBuildingFunction } from "./energy/buildingFunction.js";
export { normalizeVentilationSystem } from "./energy/ventilationSystem.js";
export { normalizeWindow, defaultWindowTilt } from "./energy/window.js";
export { serializeProject, deserializeProject, migrateBuildingFunction } from "./io/ProjectSerializer.js";
export type { ImportResult, ImportWarning } from "./io/ImportResult.js";
export { exportToEnergyExchange, importFromEnergyExchange } from "./io/EnergyExchangeExporter.js";
export { exportToBuildingModel, importFromBuildingModel } from "./io/BuildingModelBridge.js";
export { exportBENGToIFC, exportBENGToIFCString } from "./ifc/IFCEnergyExporter.js";
export { exportModelToIFC } from "./ifc/IFCModelExporter.js";
export { generateReportHTML } from "./report/ReportTemplate.js";
