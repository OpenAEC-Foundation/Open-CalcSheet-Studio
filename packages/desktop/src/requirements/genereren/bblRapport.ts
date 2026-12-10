/**
 * De bladen van een Bbl-rapport dat uit het model wordt gegenereerd: gewone rekenbladen, met
 * tekst, plattegronden en tabellen die uit het model komen.
 *
 * Het rapport bestaat uit:
 *   • Uitgangspunten: uit welk model, een 3D-beeld, de bouwlagen en alle ruimten;
 *   • per bouwlaag met ruimten een plattegrond, gesneden boven de vloer, met in elke ruimte haar
 *     naam, oppervlakte en maten, en eronder de tabel van die ruimten;
 *   • een doorsnede met de peilen;
 * en daarna de bladen van de toets zelf (de oppervlakteberekening en de Bbl-toets op ruimten),
 * die het template al maakte.
 *
 * De plattegronden en tabellen zijn `@aanzicht` en `@tabel` (docs/rekentaal.md): ze worden bij
 * het tonen uit het model gelezen en volgen het model dus vanzelf. De tekst eromheen is van de
 * gebruiker: aanpassen, schrappen en aanvullen kan zoals in elk rekenblad.
 *
 * Hier staat geen grenswaarde uit de regelgeving: de toets rekent met het normpakket van het
 * project (de Bbl-toets op ruimten). Wie in een tabel zelf wil toetsen, zet er een regel
 * `toets` bij.
 *
 * Puur: de controlescripts laden dit bestand in Node.
 */

export interface RapportBlad {
  naam: string;
  bron: string;
}

export interface BblRapportInvoer {
  bestandsnaam: string;
  /** De datum van genereren, al in de schrijfwijze van de taal. */
  datum: string;
  /** De bouwlagen met ruimten, van onder naar boven. */
  bouwlagen: readonly string[];
  /** Waar de doorsnede het model snijdt, in m langs y; null: geen doorsnede. */
  snedeY: number | null;
  /** De taal van de app; alles behalve Nederlands krijgt Engels. */
  taal: string;
}

/** Hoe hoog boven de vloer een plattegrond gesneden wordt, zoals gebruikelijk op een tekening. */
export const SNEDEHOOGTE = "1,2 m";

/** Een naam in een tekstregel of tussen aanhalingstekens: zonder de tekens die de regel breken. */
const schoon = (s: string) => s.replace(/["']/g, "’").replace(/[\r\n]+/g, " ").trim();
const komma = (n: number) => (Math.round(n * 100) / 100).toString().replace(".", ",");

const NL = {
  uitgangspunten: "Uitgangspunten",
  herkomst: (bestand: string, datum: string) => `Dit rapport is op ${datum} gegenereerd uit het model ${bestand}. De ruimten met hun oppervlakte en hoogte komen uit dat model. De plattegronden en de tabellen worden bij het openen opnieuw uit het model gelezen en volgen het dus als het verandert.`,
  toets: "De toetsing aan het Bbl staat in het blad Bbl-toets op ruimten, met de grenswaarden uit het normpakket van het project. De maten in de tabellen komen uit de vorm van de ruimten in het model.",
  bouwlagen: "Bouwlagen",
  ruimten: "Ruimten",
  ruimte: "Ruimte",
  hoogte: "Vrije hoogte",
  plattegrond: (laag: string) => `Plattegrond ${laag}`,
  plattegrondTekst: (laag: string) => `De ruimten van ${laag}, gesneden op ${SNEDEHOOGTE} boven de vloer. In elke ruimte staan haar naam, haar vloeroppervlak en haar maten.`,
  ruimtenVan: (laag: string) => `Ruimten ${laag}`,
  doorsnede: "Doorsnede",
  doorsnedeTekst: "Een doorsnede door het gebouw, met de peilen van de bouwlagen.",
};
const EN: typeof NL = {
  uitgangspunten: "Basis",
  herkomst: (bestand, datum) => `This report was generated on ${datum} from the model ${bestand}. The spaces with their area and height come from that model. The floor plans and the tables are read from the model again each time the sheet opens, so they follow the model when it changes.`,
  toets: "The check against the Dutch building regulations (Bbl) is in the sheet Bbl-toets op ruimten, with the limit values from the norm package of the project. The dimensions in the tables come from the shape of the spaces in the model.",
  bouwlagen: "Storeys",
  ruimten: "Spaces",
  ruimte: "Space",
  hoogte: "Clear height",
  plattegrond: (laag) => `Floor plan ${laag}`,
  plattegrondTekst: (laag) => `The spaces of ${laag}, cut at ${SNEDEHOOGTE} above the floor. Each space shows its name, its floor area and its dimensions.`,
  ruimtenVan: (laag) => `Spaces ${laag}`,
  doorsnede: "Section",
  doorsnedeTekst: "A section through the building, with the levels of the storeys.",
};

export function bblRapportBladen(inv: BblRapportInvoer): RapportBlad[] {
  const w = inv.taal.toLowerCase().startsWith("nl") ? NL : EN;
  const bladen: RapportBlad[] = [];
  bladen.push({
    naam: w.uitgangspunten,
    bron: [
      `# ${w.uitgangspunten}`,
      `'${w.herkomst(schoon(inv.bestandsnaam), inv.datum)}`,
      `'${w.toets}`,
      "",
      "@aanzicht 3d breedte=120",
      "",
      `@tabel bouwlagen "${w.bouwlagen}"`,
      "",
      `@tabel ruimten "${w.ruimten}"`,
      `  kolom "${w.ruimte}" = naam`,
      "  kolom bouwlaag",
      "  kolom oppervlakte",
      `  kolom "${w.hoogte}" = hoogte`,
      "  totaal oppervlakte",
    ].join("\n"),
  });
  for (const laag of inv.bouwlagen) {
    const naam = schoon(laag);
    bladen.push({
      naam: w.plattegrond(naam),
      bron: [
        `# ${w.plattegrond(naam)}`,
        `'${w.plattegrondTekst(naam)}`,
        "",
        "@aanzicht plattegrond breedte=170",
        `  snede ${SNEDEHOOGTE} boven "${naam}"`,
        "  weergave verborgen lijnen",
        "  label ruimten",
        "  maat ruimten",
        "  maat totaal",
        "",
        `@tabel ruimten "${w.ruimtenVan(naam)}"`,
        `  waar bouwlaag = "${naam}"`,
        `  kolom "${w.ruimte}" = naam`,
        "  kolom oppervlakte",
        `  kolom "${w.hoogte}" = hoogte`,
        "  kolom breedte",
        "  kolom lengte",
        "  totaal oppervlakte",
      ].join("\n"),
    });
  }
  if (inv.snedeY !== null && Number.isFinite(inv.snedeY)) {
    bladen.push({
      naam: w.doorsnede,
      bron: [
        `# ${w.doorsnede}`,
        `'${w.doorsnedeTekst}`,
        "",
        "@aanzicht doorsnede breedte=170",
        `  snede y = ${komma(inv.snedeY)} m`,
        "  weergave verborgen lijnen",
        "  label ruimten",
        "  maat peilen",
      ].join("\n"),
    });
  }
  return bladen;
}
