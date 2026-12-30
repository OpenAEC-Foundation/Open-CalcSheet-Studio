/**
 * De normpakketten van een project: per onderwerp welk pakket geldt, en een kopie van de
 * gekozen eigen pakketten. Zo rekent een project op elke computer met dezelfde waarden,
 * ook waar het eigen pakket niet in de lokale bibliotheek staat.
 *
 * Puur: projectBestand.ts gebruikt dit bestand, en de controlescripts laden het in Node.
 */
import type { NormPakket, ProjectNormen } from "../requirements/typen.ts";

export function legeNormen(): ProjectNormen {
  return { keuze: {}, pakketten: [] };
}

function isPakket(x: unknown): x is NormPakket {
  if (!x || typeof x !== "object" || Array.isArray(x)) return false;
  const p = x as Record<string, unknown>;
  return typeof p.id === "string" && typeof p.onderwerp === "string" && typeof p.versie === "string" && Array.isArray(p.waarden);
}

export function leesProjectNormen(x: unknown): ProjectNormen {
  if (!x || typeof x !== "object" || Array.isArray(x)) return legeNormen();
  const r = x as Record<string, unknown>;
  const keuze = r.keuze && typeof r.keuze === "object" && !Array.isArray(r.keuze)
    ? Object.fromEntries(Object.entries(r.keuze as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string"))
    : {};
  const pakketten = Array.isArray(r.pakketten) ? r.pakketten.filter(isPakket).map((p) => ({ ...p, ingebouwd: false })) : [];
  return { keuze, pakketten };
}

export function heeftNormen(n: ProjectNormen | undefined): boolean {
  return !!n && (Object.keys(n.keuze).length > 0 || n.pakketten.length > 0);
}

/**
 * Het pakket dat voor een onderwerp geldt: de keuze van het project, gezocht in de kopieën
 * van het project, de lokale eigen pakketten en de ingebouwde. Geen keuze of niet gevonden:
 * `undefined`, en de kern rekent met het ingebouwde pakket.
 */
export function pakketVoor(
  normen: ProjectNormen,
  onderwerp: string,
  eigen: readonly NormPakket[],
  ingebouwd: readonly NormPakket[],
): NormPakket | undefined {
  const id = normen.keuze[onderwerp];
  if (!id) return undefined;
  const past = (p: NormPakket) => p.id === id && p.onderwerp === onderwerp;
  return normen.pakketten.find(past) ?? eigen.find(past) ?? ingebouwd.find(past);
}

/** Een keuze zetten; een eigen pakket gaat als kopie het project in, een oude kopie eruit. */
export function kiesPakket(normen: ProjectNormen, onderwerp: string, pakket: NormPakket | null): ProjectNormen {
  const keuze = { ...normen.keuze };
  if (pakket) keuze[onderwerp] = pakket.id;
  else delete keuze[onderwerp];
  const nodig = new Set(Object.values(keuze));
  const pakketten = normen.pakketten.filter((p) => p.onderwerp !== onderwerp && nodig.has(p.id));
  if (pakket && !pakket.ingebouwd) pakketten.push({ ...pakket, ingebouwd: false });
  return { keuze, pakketten };
}
