/**
 * Wat er nieuw is in een IFC-model en wat er al stond. Puur: ook te testen in Node.
 *
 * De lezer zet de bouwfase bij de eigenschappen van een element (`Fase`, `Sloop`), uit
 * Pset_…Common.Status of uit de fasering die tekenpakketten meegeven. Een model zonder
 * fasering heeft alleen gewone onderdelen: dan is er niets uit te lichten.
 */
import type { IfcElement } from "../typen";

export type Fase = "nieuw" | "bestaand" | "gesloopt" | "onbekend";

export function faseVan(e: { eigenschappen?: Record<string, string> } | undefined): Fase {
  const p = e?.eigenschappen;
  if (!p) return "onbekend";
  if (p.Sloop || /demolish|sloop|tempor/i.test(p.Fase ?? "")) return "gesloopt";
  if (!p.Fase) return "onbekend";
  return /bestaand|exist/i.test(p.Fase) ? "bestaand" : "nieuw";
}

/** Alleen als het model zowel nieuwe als bestaande onderdelen heeft, is er een uitbreiding. */
export function heeftUitbreiding(elementen: IfcElement[]): boolean {
  const fasen = new Set(elementen.map(faseVan));
  return fasen.has("nieuw") && fasen.has("bestaand");
}

/** Heipalen en andere palen: ver onder de grond, en in een buitenbeeld alleen maar storend. */
export function isPaal(e: Pick<IfcElement, "naam" | "klasse">): boolean {
  return /^IfcPile$/i.test(e.klasse) || /paal|palen|\bpile/i.test(e.naam);
}
