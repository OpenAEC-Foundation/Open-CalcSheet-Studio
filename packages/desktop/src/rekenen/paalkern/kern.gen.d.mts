/** De typen van wat CalcSheet uit de paalkern gebruikt; de volledige staan in Open Geotechniek Studio. */
export type SoilKind = "sand-dry" | "sand-wet" | "clay" | "peat";
export interface SoilLayer { kind: SoilKind; startNap: number; endNap: number; gammaK: number; gammaW: number; phi: number }
export interface Cpt {
  id: string;
  metadata: { source_file: string; ground_level_nap?: number };
  points: { depth: number; depth_nap?: number; qc?: number; rf?: number }[];
}
export interface PileInput {
  standard?: string;
  cptId: string | null;
  pileTypeId: string;
  diameterMm: number;
  wallThicknessMm: number;
  timberTaper?: { toeDiameterMm: number; lengthM: number };
  concreteExtension?: { jointNap: number; sizeMm: number; isCircular: boolean };
  strengthCheck?: { enabled: boolean; steelGrade?: string; timberClass?: string };
  axialStiffnessKn?: number;
  baseDiameterMm?: number;
  sideBMm?: number;
  projectFactors?: unknown;
  openTube?: unknown;
  capacityTable?: { cptIds?: string[]; toeNaps?: number[] };
  pileTopNap: number;
  pileToeNap: number;
  waterNap: number;
  excavationNap: number;
  nEd: number;
  nEk: number;
  gammaM: number;
  gammaFnk: number;
  negKleefBottomNap: number;
  posKleefTopNap?: number;
  soilProfile: SoilLayer[];
  ksMinFactor: number;
}
export interface PileResult {
  ok: boolean;
  error?: string;
  warnings: string[];
  negKleef: { fnkD: number };
  base: { qbMaxMpa: number; rbCalMax: number };
  shaft: { rsCalMax: number };
  summary: { rcD: number; rcNetD: number };
  strength?: { rows: { id: string; status?: string; resistance?: { v: number }; steps?: { s: string; v: number }[] }[]; outside: boolean };
}
export interface PileTypeSpec { id: string; name: string; alphaP: number; alphaS: number; material?: "steel" | "concrete" | "wood"; requiresEA?: boolean; factorsMissing?: boolean }
export const PAALKERN_COMMIT: string;
export function computePile(input: PileInput, cpt: Cpt | null): PileResult;
export const PILE_TYPE_CATALOG: PileTypeSpec[];
export function getPileType(id: string): PileTypeSpec | undefined;
export const SOIL_DEFAULTS: Record<SoilKind, { gammaK: number; gammaW: number; phi: number; label: string }>;
export const DEFAULT_SIZES: Record<string, number[]>;
export const TIMBER_TOE_MM: number;
