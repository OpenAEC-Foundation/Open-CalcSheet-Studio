// ============================================================
// Open Energy Studio – BENG Data Model (NTA 8800)
// ============================================================

/** Orientation for surfaces / solar panels */
export type Orientation = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW' | 'horizontal';

/**
 * Building function (gebruiksfunctie) as distinguished by the BENG limit
 * table in Bbl art. 4.149. `industrial` and `other` have no BENG requirement.
 */
export type BuildingFunction =
  | 'residential_detached'
  | 'residential_apartment'
  | 'office'
  | 'education'
  | 'assembly'
  | 'retail'
  | 'healthcare'
  | 'healthcare_beds'
  | 'sport'
  | 'lodging'
  | 'cell'
  | 'industrial'
  | 'other';

/** Every building function, in the order the UI lists them. */
export const BUILDING_FUNCTIONS: readonly BuildingFunction[] = [
  'residential_detached',
  'residential_apartment',
  'office',
  'education',
  'assembly',
  'retail',
  'healthcare',
  'healthcare_beds',
  'sport',
  'lodging',
  'cell',
  'industrial',
  'other',
];

/** Surface type */
export type SurfaceType = 'wall' | 'roof' | 'floor' | 'internal';

/** Heating system type */
export type HeatingSystemType = 'hr107' | 'hr_combi' | 'heat_pump_air' | 'heat_pump_ground' | 'district_heating' | 'electric' | 'biomass';

/** Ventilation system type (A/B/C/D per NTA 8800 §11) */
export type VentilationType = 'natural' | 'type_b' | 'type_c' | 'type_d';

/** Ventilation control strategy (NTA 8800 §11 f_reg) */
export type VentilationControl = 'none' | 'time' | 'co2' | 'zone';

/** Cooling system type */
export type CoolingSystemType = 'none' | 'split_unit' | 'central_chiller' | 'heat_pump_reversible';

/** Hot water system type */
export type HotWaterSystemType = 'hr_combi' | 'heat_pump' | 'electric_boiler' | 'solar_boiler' | 'district_heating';

/** Solar thermal collector type */
export type SolarThermalType = 'flat_plate' | 'vacuum_tube';

// ------------------------------------------------------------
// Construction layer
// ------------------------------------------------------------
export interface IConstructionLayer {
  material: string;
  thickness: number;      // m
  lambda: number;         // W/(m·K)
}

// ------------------------------------------------------------
// Construction
// ------------------------------------------------------------
export interface IConstruction {
  id: string;
  name: string;
  layers: IConstructionLayer[];
  rcValue: number;        // m²·K/W  (computed or manual)
  uValue: number;         // W/(m²·K)
}

/**
 * Window shading device type (NTA 8800 §7, F_sh). `type` drives the label
 * and the forfaitaire Fc default (`WINDOW_SHADING_DEFAULTS`); the `fcSummer`
 * / `fcWinter` values on the window itself are what the calculation uses,
 * so a user can override the forfait (productverklaring) without changing
 * the label.
 */
export type WindowShadingType =
  | 'none'
  | 'interior_manual'
  | 'exterior_manual'
  | 'exterior_automatic'
  | 'fixed_overhang';

/** Shading factor F_sh of a window, per half of the year. */
export interface IWindowShading {
  type: WindowShadingType;
  fcSummer: number;   // 0-1, april t/m september
  fcWinter: number;   // 0-1, oktober t/m maart
}

// ------------------------------------------------------------
// Window
// ------------------------------------------------------------
export interface IWindow {
  id: string;
  name: string;
  area: number;           // m²
  uValue: number;         // W/(m²·K)  (Uw)
  gValue: number;         // ZTA / g-value  (-)
  orientation: Orientation;
  surfaceId: string;      // parent surface
  tilt: number;            // degrees, 0 = horizontal, 90 = vertical
  frameFraction: number;   // 0-1, glass fraction F_f
  obstructionFactor: number; // 0-1, obstruction factor F_sh;ob
  shading: IWindowShading;
}

// ------------------------------------------------------------
// Surface (wall/roof/floor)
// ------------------------------------------------------------
export interface ISurface {
  id: string;
  name: string;
  type: SurfaceType;
  area: number;           // m² gross
  orientation: Orientation;
  constructionId: string;
  zoneId: string;
  windows: IWindow[];
}

// ------------------------------------------------------------
// Thermal bridge
// ------------------------------------------------------------
export interface IThermalBridge {
  id: string;
  name: string;
  psiValue: number;       // W/(m·K)
  length: number;         // m
  zoneId: string;
}

// ------------------------------------------------------------
// Air tightness
// ------------------------------------------------------------
export interface IAirTightness {
  qv10: number;           // dm³/(s·m²)  at 10 Pa
}

// ------------------------------------------------------------
// Zone
// ------------------------------------------------------------
export interface IZone {
  id: string;
  name: string;
  floorArea: number;      // m²  (Ag)
  volume: number;         // m³
  height: number;         // m
  surfaces: ISurface[];
  thermalBridges: IThermalBridge[];
  airTightness: IAirTightness;
  /** Which IVentilationSystem serves this zone. Undefined: the first
   *  project ventilation system serves the zone; if there are none,
   *  the zone has natural ventilation without a fan. */
  ventilationSystemId?: string;
}

// ------------------------------------------------------------
// Heating system
// ------------------------------------------------------------
export interface IHeatingSystem {
  id: string;
  name: string;
  type: HeatingSystemType;
  cop: number;            // COP or efficiency (-)
  coverageFraction: number; // 0-1
}

// ------------------------------------------------------------
// Ventilation system
// ------------------------------------------------------------
export interface IVentilationSystem {
  id: string;
  name: string;
  type: VentilationType;
  heatRecoveryEfficiency: number;  // 0-1  (WTW rendement)
  sfp: number;                      // W/(dm³/s)  specific fan power
  control: VentilationControl;      // f_reg regeling
  /** Summer bypass around the heat recovery unit (only relevant for type D). */
  summerBypass: boolean;
  /** Design flow rate override in dm³/(s·m²). Undefined: use the
   *  forfaitair value for the project's building function
   *  (VENTILATION_DESIGN_FLOW_RATE). */
  designFlowRateOverride?: number;
}

// ------------------------------------------------------------
// Cooling system
// ------------------------------------------------------------
export interface ICoolingSystem {
  id: string;
  name: string;
  type: CoolingSystemType;
  eer: number;            // Energy Efficiency Ratio
}

// ------------------------------------------------------------
// Hot water system
// ------------------------------------------------------------
export interface IHotWaterSystem {
  id: string;
  name: string;
  type: HotWaterSystemType;
  efficiency: number;     // (-)
  hasSolarBoiler: boolean;
  solarBoilerFraction: number; // 0-1
}

// ------------------------------------------------------------
// Solar PV
// ------------------------------------------------------------
export interface ISolarPV {
  id: string;
  name: string;
  peakPower: number;      // kWp
  orientation: Orientation;
  tilt: number;           // degrees
  area: number;           // m²
}

// ------------------------------------------------------------
// Solar thermal
// ------------------------------------------------------------
export interface ISolarThermal {
  id: string;
  name: string;
  collectorArea: number;  // m²
  type: SolarThermalType;
  orientation: Orientation;
  tilt: number;           // degrees
}

// ------------------------------------------------------------
// Project
// ------------------------------------------------------------
export interface IProject {
  id: string;
  name: string;
  description: string;
  buildingFunction: BuildingFunction;
  address: string;
  city: string;
  zones: IZone[];
  heatingSystems: IHeatingSystem[];
  ventilationSystems: IVentilationSystem[];
  coolingSystems: ICoolingSystem[];
  hotWaterSystems: IHotWaterSystem[];
  solarPV: ISolarPV[];
  solarThermal: ISolarThermal[];
  constructions: IConstruction[];
}

// ------------------------------------------------------------
// BENG Results
// ------------------------------------------------------------
export interface IEnergyBreakdown {
  transmissionLoss: number;       // kWh/year
  ventilationLoss: number;        // kWh/year
  infiltrationLoss: number;       // kWh/year
  solarGain: number;              // kWh/year
  internalGain: number;           // kWh/year
  heatingDemand: number;          // kWh/year
  coolingDemand: number;          // kWh/year
  heatingEnergy: number;          // kWh/year  (delivered)
  coolingEnergy: number;          // kWh/year  (delivered)
  ventilationEnergy: number;      // kWh/year  (fan energy)
  hotWaterEnergy: number;         // kWh/year  (delivered)
  lightingEnergy: number;         // kWh/year
  auxiliaryEnergy: number;        // kWh/year  (pumps, standby, controls)
  totalPrimaryEnergy: number;     // kWh/year  (gross fossil, incl. auxiliary)
  renewableEnergy: number;        // kWh/year
  pvProduction: number;           // kWh/year
  solarThermalProduction: number; // kWh/year
  /**
   * Total ventilation heat transfer coefficient of the building in the
   * heating balance, W/K. Sum over the zones of
   * `0.34 x 3.6 x q_v x f_reg x f_time x (1 - eta_eff)`; reported so the
   * ventilation balance can be shown and checked without recomputing it.
   */
  ventilationHeatTransfer: number; // W/K
}

export interface IBENGResult {
  beng1: number;                  // kWh/(m²·year) - Energy demand
  beng2: number;                  // kWh/(m²·year) - Primary fossil energy
  beng3: number;                  // % - Renewable energy share
  beng1Limit: number;
  beng2Limit: number;
  beng3Limit: number;
  beng1Pass: boolean;
  beng2Pass: boolean;
  beng3Pass: boolean;
  /**
   * False when the building function has no BENG requirement (Bbl art. 4.149:
   * industrial and other). Limits are then 0 and the pass flags are true;
   * consumers must show "no requirement" instead of a pass/fail verdict.
   */
  bengApplicable: boolean;
  /** Form factor A_ls/A_g the BENG 1 limit was derived from. */
  formFactor: number;
  breakdown: IEnergyBreakdown;
  totalFloorArea: number;         // m²
}

// ------------------------------------------------------------
// UI State
// ------------------------------------------------------------
export type ViewMode = 'project' | 'envelope' | 'installations' | 'renewables' | 'results' | 'report' | 'model3d' | 'uvalue-calc' | 'thermal-bridge-calc' | 'heat-pump-sizing';

export type RibbonTab = 'start' | 'envelope' | 'installations' | 'renewables' | 'results' | 'report' | 'model3d' | 'tools';

export type DialogType =
  | 'project-info'
  | 'zone-editor'
  | 'construction-editor'
  | 'surface-editor'
  | 'window-editor'
  | 'thermal-bridge'
  | 'air-tightness'
  | 'heating-system'
  | 'ventilation-system'
  | 'cooling-system'
  | 'hot-water-system'
  | 'solar-pv'
  | 'solar-thermal'
  | null;

export interface IDialogState {
  type: DialogType;
  editId: string | null;       // null = new, string = editing existing
}

// ------------------------------------------------------------
// Monthly calculation types
// ------------------------------------------------------------

/** Tuple of 12 monthly values (Jan..Dec) */
export type MonthlyValues = [number, number, number, number, number, number,
                              number, number, number, number, number, number];

/** Monthly energy breakdown for a single month */
export interface IMonthlyBreakdown {
  month: number;                    // 0-11
  transmissionLoss: number;         // kWh
  ventilationLoss: number;          // kWh
  infiltrationLoss: number;         // kWh
  solarGain: number;                // kWh
  internalGain: number;             // kWh
  heatingDemand: number;            // kWh
  coolingDemand: number;            // kWh
  utilizationFactorHeating: number; // 0..1
  utilizationFactorCooling: number; // 0..1
}

/** TOjuli of one facade orientation (NTA 8800 hoofdstuk 19) */
export interface ITOJuliOrientationResult {
  orientation: Orientation;
  /** TOjuli of this orientation in K, unrounded */
  value: number;
  /** Q_C;nd;juli;or in kWh */
  coolingDemandJuly: number;
  /** H_T;or + H_ve;or + H_inf;or in W/K */
  heatTransfer: number;
}

export interface ITOJuliResult {
  /** K, the maximum over the orientations, rounded to 2 decimals */
  value: number;
  /** 1.20 K */
  limit: number;
  /** value <= limit, or true when the requirement does not apply */
  pass: boolean;
  /** residential function without active cooling */
  applicable: boolean;
  /**
   * Which key split the building over the orientations: the wall area per
   * orientation ('wall'), the window area per orientation when the model has
   * no wall surfaces at all ('window'), or nothing to key on ('none' — no
   * windows, or only roof lights), in which case there are no orientation
   * parts and the value is 0.
   */
  allocationKey: 'wall' | 'window' | 'none';
  perOrientation: ITOJuliOrientationResult[];
}

/** Extended BENG result with monthly breakdown */
export interface IBENGResultMonthly extends IBENGResult {
  monthly: IMonthlyBreakdown[];
  toJuli: ITOJuliResult;
  monthlyPVProduction: MonthlyValues;
  monthlySolarThermalProduction: MonthlyValues;
}
