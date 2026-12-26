import { leesCelVerwijzing, leesVerwijzing } from "@ifc-calc/core";

/** Wat bronVeld van een blad nodig heeft. */
export interface MetInvoer {
  id: string;
  ref?: string;
  naam: string;
  source: string;
  waarden: Record<string, string>;
}

/** Een naam in de rekentaal: letters, cijfers, `_` en `,`. */
const NAAM = "[\\p{L}_][\\p{L}\\p{N}_,]*";
const veilig = (naam: string) => naam.replace(/[^\p{L}\p{N}_]/gu, "\\$&");

/**
 * Het invoerveld waar de waarde van een gekoppeld veld vandaan komt: volgt `#2.L` naar blad 2,
 * en daar een gewone doorgifte (`L = B`) naar het veld B, dat zelf weer gekoppeld mag zijn. Zo
 * wijzigt een maat in de tekening van een onderdeel het blad waar die maat is ingevuld, en
 * volgen alle andere onderdelen mee.
 *
 * Null als de waarde onderweg wordt uitgerekend (`x_a = x_v + D`), uit een cel komt of nergens
 * is ingevuld: dan valt er in de tekening niets te wijzigen.
 */
export function bronVeld<T extends MetInvoer>(bladen: readonly T[], blad: T, naam: string): { blad: T; naam: string } | null {
  const gezien = new Set<string>();
  for (;;) {
    const sleutel = `${blad.id}.${naam}`;
    if (gezien.has(sleutel)) return null;
    gezien.add(sleutel);
    const waarde = blad.waarden[naam] ?? "";
    if (leesCelVerwijzing(waarde)) return null;
    const verwijzing = leesVerwijzing(waarde);
    if (verwijzing) {
      const volgend = bladen.find((b) => b.ref === verwijzing.ref);
      if (!volgend) return null;
      blad = volgend;
      naam = verwijzing.naam;
      continue;
    }
    // Een keuzelijst is ook ingevuld: `#1.betonklasse`.
    if (new RegExp(`^[ \\t]*@select[ \\t]+${veilig(naam)}(?=[ \\t"]|$)`, "mu").test(blad.source)) return { blad, naam };
    const zetten = [...blad.source.matchAll(new RegExp(`^[ \\t]*${veilig(naam)}[ \\t]*=[ \\t]*(.*)$`, "gmu"))].map((m) => m[1]);
    if (zetten.some((r) => r.startsWith("?"))) return { blad, naam };
    // Meer dan één toekenning hangt van een voorwaarde af: dan is niet te zeggen welke geldt.
    const door = zetten.length === 1 ? zetten[0].match(new RegExp(`^(${NAAM})[ \\t]*(?:'.*)?$`, "u")) : null;
    if (!door) return null;
    naam = door[1];
  }
}
