/**
 * De categorie van een IFC-klasse: varianten van dezelfde soort vallen samen
 * (IfcWallStandardCase is een wand, IfcStairFlight hoort bij de trap).
 *
 * Los van het scherm Model, zodat ook het beeld op papier (model/plekbeeld.ts) weet welke
 * categorie in een aanzicht uit staat.
 */
export function categorie(klasse: string): string {
  const k = klasse.replace(/(StandardCase|ElementedCase|Type)$/, "");
  if (k === "IfcStairFlight") return "IfcStair";
  if (k === "IfcRampFlight") return "IfcRamp";
  if (k === "IfcReinforcingMesh" || k === "IfcTendon") return "IfcReinforcingBar";
  return k;
}
