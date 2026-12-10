/**
 * De bladen van een Bbl-rapport dat uit het model wordt gegenereerd: gewone rekenbladen, met
 * tekst, plattegronden en tabellen die uit het model komen.
 *
 * Het rapport bestaat uit:
 *   • Uitgangspunten: uit welk model, een 3D-beeld, de bouwlagen en alle ruimten;
 *   • per bouwlaag met ruimten een plattegrond, gesneden boven de vloer, met in elke ruimte haar
 *     naam, oppervlakte en maten, en eronder de tabel van die ruimten;
 *   • een doorsnede met de peilen;
 *   • de toets van de vrije hoogte: een tabel die elke ruimte toetst aan een grens die als
 *     invoerveld op het blad staat. De tabel geeft het blad zijn UC en zijn oordeel;
 * en daarna de bladen van de toets zelf (de oppervlakteberekening en de Bbl-toets op ruimten),
 * die het template al maakte.
 *
 * De plattegronden en tabellen zijn `@aanzicht` en `@tabel` (docs/rekentaal.md): ze worden bij
 * het tonen uit het model gelezen en volgen het model dus vanzelf. De tekst eromheen is van de
 * gebruiker: aanpassen, schrappen en aanvullen kan zoals in elk rekenblad.
 *
 * De rekentekst volgt de taal van de app, ook de regels zelf: bij Nederlands `@aanzicht
 * plattegrond` met `snede … boven`, anders `@view plan` met `section … above`. De rekentaal
 * leest beide; de namen uit het model (een bouwlaag, een ruimte) blijven zoals ze zijn.
 *
 * Hier staat geen grenswaarde uit de regelgeving. De grens van de vrije hoogte komt uit het
 * normpakket van het project (`hoogteEis`), met zijn bron erbij; zonder pakket staat het veld
 * op 0 en is er niet getoetst tot de gebruiker de grens invult.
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
  /** De grens voor de vrije hoogte uit het normpakket van het project, in m, met zijn bron; null zonder. */
  hoogteEis?: { waarde: number; bron: string } | null;
}

/** Hoe hoog boven de vloer een plattegrond gesneden wordt, zoals gebruikelijk op een tekening, in m. */
export const SNEDEHOOGTE_M = 1.2;

/** Een naam in een tekstregel of tussen aanhalingstekens: zonder de tekens die de regel breken. */
const schoon = (s: string) => s.replace(/["']/g, "’").replace(/[\r\n]+/g, " ").trim();

/** De woorden van één taal: de tekst op het blad en de regels van de rekentaal. */
interface Woorden {
  /** Een getal met het decimaalteken van de taal. */
  getal: (n: number) => string;
  uitgangspunten: string;
  herkomst: (bestand: string, datum: string) => string;
  toets: string;
  bouwlagen: string;
  ruimten: string;
  ruimte: string;
  hoogte: string;
  plattegrond: (laag: string) => string;
  plattegrondTekst: (laag: string, hoogte: string) => string;
  ruimtenVan: (laag: string) => string;
  doorsnede: string;
  doorsnedeTekst: string;
  toetsHoogte: string;
  toetsHoogteTekst: string;
  grensUitPakket: (bron: string) => string;
  grensInvullen: string;
  hoogtePerRuimte: string;
  maatgevend: string;
  /** De regels van de rekentaal (core: aanzichtBlok.ts en modelTabelBlok.ts). */
  code: {
    aanzicht3d: string;
    aanzichtPlattegrond: string;
    aanzichtDoorsnede: string;
    snedeBoven: (hoogte: string, laag: string) => string;
    snedeY: (y: string) => string;
    verborgenLijnen: string;
    labelRuimten: string;
    maatRuimten: string;
    maatTotaal: string;
    maatPeilen: string;
    tabelBouwlagen: (titel: string) => string;
    tabelRuimten: (titel: string) => string;
    waarBouwlaag: (laag: string) => string;
    kolom: (veld: "naam" | "bouwlaag" | "oppervlakte" | "hoogte" | "breedte" | "lengte", kop?: string) => string;
    totaalOppervlakte: string;
    toetsHoogte: string;
    kleinsteHoogte: string;
  };
}

const VELD_EN = { naam: "name", bouwlaag: "storey", oppervlakte: "area", hoogte: "height", breedte: "width", lengte: "length" } as const;

const NL: Woorden = {
  getal: (n) => (Math.round(n * 100) / 100).toString().replace(".", ","),
  uitgangspunten: "Uitgangspunten",
  herkomst: (bestand, datum) => `Dit rapport is op ${datum} gegenereerd uit het model ${bestand}. De ruimten met hun oppervlakte en hoogte komen uit dat model. De plattegronden en de tabellen worden bij het openen opnieuw uit het model gelezen en volgen het dus als het verandert.`,
  toets: "De toetsing aan het Bbl staat in het blad Bbl-toets op ruimten, met de grenswaarden uit het normpakket van het project. De maten in de tabellen komen uit de vorm van de ruimten in het model.",
  bouwlagen: "Bouwlagen",
  ruimten: "Ruimten",
  ruimte: "Ruimte",
  hoogte: "Vrije hoogte",
  plattegrond: (laag) => `Plattegrond ${laag}`,
  plattegrondTekst: (laag, hoogte) => `De ruimten van ${laag}, gesneden op ${hoogte} boven de vloer. In elke ruimte staan haar naam, haar vloeroppervlak en haar maten.`,
  ruimtenVan: (laag) => `Ruimten ${laag}`,
  doorsnede: "Doorsnede",
  doorsnedeTekst: "Een doorsnede door het gebouw, met de peilen van de bouwlagen.",
  toetsHoogte: "Toets vrije hoogte",
  toetsHoogteTekst: "De vrije hoogte van elke ruimte uit het model, getoetst aan de grens hieronder. De grens geldt voor het verblijfsgebied: een ruimte die geen verblijfsgebied is, zoals een berging, hoeft er niet aan te voldoen. Welke ruimten verblijfsgebied zijn, staat in het blad Bbl-toets op ruimten.",
  grensUitPakket: (bron) => `De grens komt uit het normpakket van het project (${bron}).`,
  grensInvullen: "Het project heeft geen normpakket met deze grens: vul hem in. Met 0 is er niet getoetst.",
  hoogtePerRuimte: "Vrije hoogte per ruimte",
  maatgevend: "De laagste ruimte is maatgevend:",
  code: {
    aanzicht3d: "@aanzicht 3d breedte=120",
    aanzichtPlattegrond: "@aanzicht plattegrond breedte=170",
    aanzichtDoorsnede: "@aanzicht doorsnede breedte=170",
    snedeBoven: (hoogte, laag) => `  snede ${hoogte} boven "${laag}"`,
    snedeY: (y) => `  snede y = ${y} m`,
    verborgenLijnen: "  weergave verborgen lijnen",
    labelRuimten: "  label ruimten",
    maatRuimten: "  maat ruimten",
    maatTotaal: "  maat totaal",
    maatPeilen: "  maat peilen",
    tabelBouwlagen: (titel) => `@tabel bouwlagen "${titel}"`,
    tabelRuimten: (titel) => `@tabel ruimten "${titel}"`,
    waarBouwlaag: (laag) => `  waar bouwlaag = "${laag}"`,
    kolom: (veld, kop) => (kop ? `  kolom "${kop}" = ${veld}` : `  kolom ${veld}`),
    totaalOppervlakte: "  totaal oppervlakte",
    toetsHoogte: "  toets hoogte >= h_eis",
    kleinsteHoogte: "  kleinste h_min = hoogte",
  },
};

const EN: Woorden = {
  getal: (n) => (Math.round(n * 100) / 100).toString(),
  uitgangspunten: "Basis",
  herkomst: (bestand, datum) => `This report was generated on ${datum} from the model ${bestand}. The spaces with their area and height come from that model. The floor plans and the tables are read from the model again each time the sheet opens, so they follow the model when it changes.`,
  toets: "The check against the Dutch building regulations (Bbl) is in the sheet Bbl-toets op ruimten, with the limit values from the norm package of the project. The dimensions in the tables come from the shape of the spaces in the model.",
  bouwlagen: "Storeys",
  ruimten: "Spaces",
  ruimte: "Space",
  hoogte: "Clear height",
  plattegrond: (laag) => `Floor plan ${laag}`,
  plattegrondTekst: (laag, hoogte) => `The spaces of ${laag}, cut at ${hoogte} above the floor. Each space shows its name, its floor area and its dimensions.`,
  ruimtenVan: (laag) => `Spaces ${laag}`,
  doorsnede: "Section",
  doorsnedeTekst: "A section through the building, with the levels of the storeys.",
  toetsHoogte: "Check clear height",
  toetsHoogteTekst: "The clear height of each space in the model, checked against the limit below. The limit applies to the habitable area: a space that is not habitable area, such as a storage room, does not have to meet it. Which spaces are habitable area is in the sheet Bbl-toets op ruimten.",
  grensUitPakket: (bron) => `The limit comes from the norm package of the project (${bron}).`,
  grensInvullen: "The project has no norm package with this limit: enter it. With 0 nothing is checked.",
  hoogtePerRuimte: "Clear height per space",
  maatgevend: "The lowest space governs:",
  code: {
    aanzicht3d: "@view 3d width=120",
    aanzichtPlattegrond: "@view plan width=170",
    aanzichtDoorsnede: "@view section width=170",
    snedeBoven: (hoogte, laag) => `  section ${hoogte} above "${laag}"`,
    snedeY: (y) => `  section at y = ${y} m`,
    verborgenLijnen: "  style hidden line",
    labelRuimten: "  label spaces",
    maatRuimten: "  dimension spaces",
    maatTotaal: "  dimension overall",
    maatPeilen: "  dimension levels",
    tabelBouwlagen: (titel) => `@table storeys "${titel}"`,
    tabelRuimten: (titel) => `@table spaces "${titel}"`,
    waarBouwlaag: (laag) => `  where storey = "${laag}"`,
    kolom: (veld, kop) => (kop ? `  column "${kop}" = ${VELD_EN[veld]}` : `  column ${VELD_EN[veld]}`),
    totaalOppervlakte: "  total area",
    toetsHoogte: "  check height >= h_eis",
    kleinsteHoogte: "  smallest h_min = height",
  },
};

/** De woorden bij de taal van de app: Nederlands, anders Engels. */
export const woordenVoor = (taal: string): Woorden => (taal.toLowerCase().startsWith("nl") ? NL : EN);

export function bblRapportBladen(inv: BblRapportInvoer): RapportBlad[] {
  const w = woordenVoor(inv.taal);
  const c = w.code;
  const hoogte = `${w.getal(SNEDEHOOGTE_M)} m`;
  const bladen: RapportBlad[] = [];
  bladen.push({
    naam: w.uitgangspunten,
    bron: [
      `# ${w.uitgangspunten}`,
      `'${w.herkomst(schoon(inv.bestandsnaam), inv.datum)}`,
      `'${w.toets}`,
      "",
      c.aanzicht3d,
      "",
      c.tabelBouwlagen(w.bouwlagen),
      "",
      c.tabelRuimten(w.ruimten),
      c.kolom("naam", w.ruimte),
      c.kolom("bouwlaag"),
      c.kolom("oppervlakte"),
      c.kolom("hoogte", w.hoogte),
      c.totaalOppervlakte,
    ].join("\n"),
  });
  for (const laag of inv.bouwlagen) {
    const naam = schoon(laag);
    bladen.push({
      naam: w.plattegrond(naam),
      bron: [
        `# ${w.plattegrond(naam)}`,
        `'${w.plattegrondTekst(naam, hoogte)}`,
        "",
        c.aanzichtPlattegrond,
        c.snedeBoven(hoogte, naam),
        c.verborgenLijnen,
        c.labelRuimten,
        c.maatRuimten,
        c.maatTotaal,
        "",
        c.tabelRuimten(w.ruimtenVan(naam)),
        c.waarBouwlaag(naam),
        c.kolom("naam", w.ruimte),
        c.kolom("oppervlakte"),
        c.kolom("hoogte", w.hoogte),
        c.kolom("breedte"),
        c.kolom("lengte"),
        c.totaalOppervlakte,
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
        c.aanzichtDoorsnede,
        c.snedeY(w.getal(inv.snedeY)),
        c.verborgenLijnen,
        c.labelRuimten,
        c.maatPeilen,
      ].join("\n"),
    });
  }
  // De toets van de vrije hoogte: de grens is een invoerveld, de tabel toetst elke ruimte en
  // geeft het blad zijn UC en zijn oordeel; de laagste hoogte staat er als formule onder.
  const eis = inv.hoogteEis && Number.isFinite(inv.hoogteEis.waarde) && inv.hoogteEis.waarde > 0 ? inv.hoogteEis : null;
  bladen.push({
    naam: w.toetsHoogte,
    bron: [
      `# ${w.toetsHoogte}`,
      `'${w.toetsHoogteTekst}`,
      `'${eis ? w.grensUitPakket(schoon(eis.bron)) : w.grensInvullen}`,
      "",
      `h_eis = ?{${w.getal(eis?.waarde ?? 0)}} m`,
      "",
      c.tabelRuimten(w.hoogtePerRuimte),
      c.kolom("naam", w.ruimte),
      c.kolom("bouwlaag"),
      c.kolom("hoogte", w.hoogte),
      c.toetsHoogte,
      c.kleinsteHoogte,
      "",
      `'${w.maatgevend}`,
      "UC_max = h_eis/h_min",
    ].join("\n"),
  });
  return bladen;
}
