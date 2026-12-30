// ============================================================
// Open Energy Studio – Monthly BENG Calculator (Orchestrator)
// ============================================================

import type {
  IProject,
  IBENGResultMonthly,
  IEnergyBreakdown,
  IMonthlyBreakdown,
  MonthlyValues,
} from './types.js';
import {
  getHotWaterDemand,
  LIGHTING_ENERGY,
} from './Constants.js';
import { calculateBENGLimits, calculateFormFactor } from './BENGLimits.js';
import {
  calculateMonthlyTransmissionLoss,
  calculateTransmissionLossCoefficient,
} from './MonthlyTransmissionLoss.js';
import {
  calculateMonthlyVentilationLoss,
  infiltrationHeatTransfer,
  totalVentilationHeatTransfer,
  ventilationFanEnergy,
} from './MonthlyVentilationLoss.js';
import { calculateMonthlySolarGain } from './MonthlySolarGain.js';
import { calculateMonthlyInternalGain } from './MonthlyInternalGain.js';
import { calculateMonthlyHeatingDemand } from './MonthlyHeatingDemand.js';
import {
  buildCoolingLossArrays,
  calculateMonthlyCoolingDemand,
} from './MonthlyCoolingDemand.js';
import { calculateMonthlyPVProduction } from './MonthlyPVProduction.js';
import { calculateMonthlySolarThermalProduction } from './MonthlySolarThermalProduction.js';
import { calculateTOJuli } from './TOJuli.js';
import { calculatePrimaryEnergy } from './PrimaryEnergy.js';
import { calculateRenewableShare } from './RenewableShare.js';

/**
 * Sum 12 monthly values to get an annual total.
 */
function sumMonthly(values: MonthlyValues): number {
  let total = 0;
  for (let m = 0; m < 12; m++) {
    total += values[m];
  }
  return total;
}

/**
 * Calculate heat pump renewable energy (energy extracted from environment).
 */
function calculateHeatPumpRenewable(project: IProject, heatingDemand: number): number {
  let hpRenewable = 0;
  for (const hs of project.heatingSystems) {
    if (
      (hs.type === 'heat_pump_air' || hs.type === 'heat_pump_ground') &&
      hs.cop > 1
    ) {
      hpRenewable += heatingDemand * hs.coverageFraction * (1 - 1 / hs.cop);
    }
  }
  return hpRenewable;
}

/**
 * Main monthly BENG calculation function.
 *
 * Orchestrates all monthly sub-calculations, sums to annual values,
 * and produces complete BENG 1/2/3 + TO-juli results with monthly breakdown.
 *
 * @param project - Complete project definition
 * @returns Full monthly BENG result with pass/fail, monthly breakdown, and TO-juli
 */
export function calculateBENGMonthly(project: IProject): IBENGResultMonthly {
  // --- Total floor area ---
  const totalFloorArea = project.zones.reduce((sum, z) => sum + z.floorArea, 0);
  const safeFloorArea = Math.max(totalFloorArea, 1);

  // --- Monthly calculations ---
  const monthlyTransmissionLoss = calculateMonthlyTransmissionLoss(
    project.zones,
    project.constructions
  );

  const { ventilationLoss: monthlyVentilationLoss, infiltrationLoss: monthlyInfiltrationLoss } =
    calculateMonthlyVentilationLoss(
      project.zones,
      project.ventilationSystems,
      project.buildingFunction
    );

  const monthlySolarGain = calculateMonthlySolarGain(project.zones);

  const monthlyInternalGain = calculateMonthlyInternalGain(
    totalFloorArea,
    project.buildingFunction
  );

  // --- Monthly heating demand ---
  const { heatingDemand: monthlyHeatingDemand, utilizationFactor: monthlyUtilHeating } =
    calculateMonthlyHeatingDemand(
      monthlyTransmissionLoss,
      monthlyVentilationLoss,
      monthlyInfiltrationLoss,
      monthlySolarGain,
      monthlyInternalGain
    );

  // --- Cooling-mode losses at the cooling setpoint ---
  // NTA 8800 §8.3: Cooling uses losses at cooling setpoint, NOT heating setpoint.
  // Transmission uses the same Ht coefficient, at the other setpoint.
  const ht = calculateTransmissionLossCoefficient(project.zones, project.constructions);

  // Ventilation + infiltration losses at the cooling setpoint. Heat recovery
  // is bypassed in cooling mode per system (summer bypass), which the shared
  // helper applies.
  const hvHeating = totalVentilationHeatTransfer(
    project.zones,
    project.ventilationSystems,
    project.buildingFunction,
    'heating'
  );
  const hvCooling = totalVentilationHeatTransfer(
    project.zones,
    project.ventilationSystems,
    project.buildingFunction,
    'cooling'
  );
  let totalHi = 0;
  for (const zone of project.zones) {
    totalHi += infiltrationHeatTransfer(zone); // W/K
  }

  const {
    transmission: monthlyCoolingTransLoss,
    ventilation: monthlyCoolingVentLoss,
    infiltration: monthlyCoolingInfLoss,
  } = buildCoolingLossArrays(ht, hvCooling, totalHi);

  // --- Monthly cooling demand (summer balance at the cooling setpoint) ---
  const { coolingDemand: monthlyCoolingDemand, utilizationFactor: monthlyUtilCooling } =
    calculateMonthlyCoolingDemand(
      monthlyCoolingTransLoss,
      monthlyCoolingVentLoss,
      monthlyCoolingInfLoss,
      monthlySolarGain,
      monthlyInternalGain
    );

  // --- Monthly PV production ---
  const monthlyPVProduction = calculateMonthlyPVProduction(project);

  // --- Monthly solar thermal production ---
  const monthlySolarThermalProduction = calculateMonthlySolarThermalProduction(project);

  // --- TOjuli (summer comfort, NTA 8800 hoofdstuk 19) ---
  // Runs the July balance per facade orientation on the same cooling-mode
  // coefficients this function already derived above.
  const toJuli = calculateTOJuli(project, {
    ht,
    hvCooling,
    hi: totalHi,
    monthlyInternalGain,
  });

  // --- Annual sums ---
  const transmissionLoss = sumMonthly(monthlyTransmissionLoss);
  const ventilationLoss = sumMonthly(monthlyVentilationLoss);
  const infiltrationLoss = sumMonthly(monthlyInfiltrationLoss);
  const solarGain = sumMonthly(monthlySolarGain);
  const internalGain = sumMonthly(monthlyInternalGain);
  const heatingDemand = sumMonthly(monthlyHeatingDemand);
  const coolingDemand = sumMonthly(monthlyCoolingDemand);
  const pvProduction = sumMonthly(monthlyPVProduction);
  const solarThermalProduction = sumMonthly(monthlySolarThermalProduction);

  // --- Hot water demand (NTA 8800: scaled with Ag for residential) ---
  const hotWaterDemand = getHotWaterDemand(project.buildingFunction, totalFloorArea);

  // --- Ventilation fan energy (per system, NTA 8800 §11) ---
  const ventilationEnergy = ventilationFanEnergy(
    project.zones,
    project.ventilationSystems,
    project.buildingFunction
  );

  // --- Lighting energy ---
  const lightingSpecific = LIGHTING_ENERGY[project.buildingFunction]
    ?? LIGHTING_ENERGY.residential_detached;
  const lightingEnergy = lightingSpecific * totalFloorArea;

  // --- Primary energy ---
  const primaryResult = calculatePrimaryEnergy(
    heatingDemand,
    coolingDemand,
    hotWaterDemand,
    ventilationEnergy,
    lightingEnergy,
    project.heatingSystems,
    project.coolingSystems,
    project.hotWaterSystems,
    project.ventilationSystems
  );

  // --- Auxiliary energy (NTA 8800 §12) ---
  // Includes source-side pump/fan, defrost, circulation pump, controls/standby.
  // Scales with heating delivered energy (system operation) and floor area (distribution).
  const auxiliaryEnergy = 0.08 * primaryResult.heatingEnergy + 0.5 * totalFloorArea;
  const auxiliaryPrimary = auxiliaryEnergy * 1.45; // PRIMARY_ENERGY_FACTOR_ELECTRICITY_FOSSIL

  // Gross fossil primary including auxiliary
  const grossPrimaryEnergy = primaryResult.totalPrimaryEnergy + auxiliaryPrimary;

  // --- Renewable energy ---
  const heatPumpRenewable = calculateHeatPumpRenewable(project, heatingDemand);
  const totalRenewableEnergy = pvProduction + solarThermalProduction + heatPumpRenewable;

  // --- BENG indicators ---
  const beng1 = (heatingDemand + coolingDemand) / safeFloorArea;

  // BENG2: net fossil primary = gross primary - PV credit (in primary energy terms)
  // NTA 8800 §16.3: Full PV production is credited (no self-consumption cap).
  const pvPrimaryCredit = pvProduction * 1.45; // PRIMARY_ENERGY_FACTOR_ELECTRICITY_FOSSIL
  const netPrimaryEnergy = grossPrimaryEnergy - pvPrimaryCredit;
  const beng2 = Math.max(0, netPrimaryEnergy) / safeFloorArea;

  // BENG3: renewable share uses NET fossil primary (after PV credit)
  // NTA 8800: E_P;ren;tot / (E_P;ren;tot + E_P;nren;tot)
  // where E_P;nren;tot = net fossil primary (= BENG2 × Ag)
  const renewableShare = calculateRenewableShare(
    pvProduction,
    solarThermalProduction,
    heatPumpRenewable,
    Math.max(0, netPrimaryEnergy)
  );
  const beng3 = renewableShare;

  // --- Limits (Bbl art. 4.149, form-factor dependent) ---
  const formFactor = calculateFormFactor(project);
  const limits = calculateBENGLimits(project.buildingFunction, formFactor);

  // --- Energy breakdown ---
  const breakdown: IEnergyBreakdown = {
    transmissionLoss,
    ventilationLoss,
    infiltrationLoss,
    solarGain,
    internalGain,
    heatingDemand,
    coolingDemand,
    heatingEnergy: primaryResult.heatingEnergy,
    coolingEnergy: primaryResult.coolingEnergy,
    ventilationEnergy: primaryResult.ventilationEnergy,
    hotWaterEnergy: primaryResult.hotWaterEnergy,
    lightingEnergy: primaryResult.lightingEnergy,
    auxiliaryEnergy,
    totalPrimaryEnergy: grossPrimaryEnergy,
    renewableEnergy: totalRenewableEnergy,
    pvProduction,
    solarThermalProduction,
    ventilationHeatTransfer: hvHeating,
  };

  // --- Monthly breakdown ---
  const monthly: IMonthlyBreakdown[] = [];
  for (let m = 0; m < 12; m++) {
    monthly.push({
      month: m,
      transmissionLoss: monthlyTransmissionLoss[m],
      ventilationLoss: monthlyVentilationLoss[m],
      infiltrationLoss: monthlyInfiltrationLoss[m],
      solarGain: monthlySolarGain[m],
      internalGain: monthlyInternalGain[m],
      heatingDemand: monthlyHeatingDemand[m],
      coolingDemand: monthlyCoolingDemand[m],
      utilizationFactorHeating: monthlyUtilHeating[m],
      utilizationFactorCooling: monthlyUtilCooling[m],
    });
  }

  return {
    beng1,
    beng2,
    beng3,
    beng1Limit: limits.beng1,
    beng2Limit: limits.beng2,
    beng3Limit: limits.beng3,
    // Without a BENG requirement there is nothing to fail, so the pass flags
    // stay true; consumers switch on bengApplicable to show "no requirement".
    beng1Pass: !limits.applicable || beng1 <= limits.beng1,
    beng2Pass: !limits.applicable || beng2 <= limits.beng2,
    beng3Pass: !limits.applicable || beng3 >= limits.beng3,
    bengApplicable: limits.applicable,
    formFactor,
    breakdown,
    totalFloorArea,
    monthly,
    toJuli,
    monthlyPVProduction,
    monthlySolarThermalProduction,
  };
}
