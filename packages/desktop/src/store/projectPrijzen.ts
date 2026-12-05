import { leesPrijslijst, type PrijsArtikel } from "@ifc-calc/core";
import type { ProjectGegevens } from "./projectGegevens";

/**
 * De prijslijst van een project: de artikelen waar een regel `artikel code; hoeveelheid`
 * in een `@kosten`-blok naar verwijst (core: prijslijst.ts).
 *
 * Net als de eigen eenheden staat hij in de projectgegevens, als JSON in het veld
 * `prijslijst`: zo werken opslaan, het herstelbestand, IFCX en ongedaan maken vanzelf, en
 * rekent een project op een andere computer met dezelfde prijzen. De rekenkern krijgt de
 * lijst mee via `evalOptiesVan` (projectEenheden.ts).
 *
 * Puur en zonder React: de controlescripts laden dit bestand in Node.
 */

export const PRIJSLIJST_VELD = "prijslijst";

/** Alleen de laatste lezing: de lijst wordt bij elke doorrekening gevraagd. */
let vorige: { tekst: string; lijst: PrijsArtikel[] } | null = null;

/** De lijst zoals hij in de gegevens staat, ook met regels die nog niet af zijn. */
export function prijslijstVan(g: ProjectGegevens): PrijsArtikel[] {
  const tekst = g[PRIJSLIJST_VELD];
  if (!tekst) return [];
  if (vorige?.tekst === tekst) return vorige.lijst;
  let lijst: PrijsArtikel[] = [];
  try {
    lijst = leesPrijslijst(JSON.parse(tekst));
  } catch {
    /* een kapotte lijst is een lege lijst */
  }
  vorige = { tekst, lijst };
  return lijst;
}

/** De lijst als waarde van het veld; een lege lijst is een leeg veld. */
export function prijslijstTekst(lijst: readonly PrijsArtikel[]): string {
  return lijst.length ? JSON.stringify(lijst) : "";
}

/** Wat de rekenkern meekrijgt: de artikelen met een code en een eenheid. */
export function prijzenVoorRekenen(g: ProjectGegevens): PrijsArtikel[] {
  return prijslijstVan(g).filter((a) => a.code !== "" && a.eenheid !== "");
}
