/**
 * Wat CalcSheet uit de rekenkern van Open Geotechniek Studio gebruikt: het paaldraagvermogen
 * uit een sondering (NEN 9997-1), de paaltypes met hun factoren en de gangbare maten.
 * `scripts/bouw-paalkern.mjs` bundelt dit tot één bestand; de rekenregels zelf blijven daar.
 */
export { computePile } from "@geo/calc/modules/pile-bearing-capacity/compute";
export { PILE_TYPE_CATALOG, SOIL_DEFAULTS, getPileType } from "@geo/calc/modules/pile-bearing-capacity/catalog";
export { DEFAULT_SIZES, TIMBER_TOE_MM } from "@geo/calc/modules/pile-bearing-capacity/standard-sizes";
