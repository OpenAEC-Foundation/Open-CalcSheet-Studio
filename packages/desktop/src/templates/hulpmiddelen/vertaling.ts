import type { BladVertaling } from "../../components/calc/uitvoerTaal.ts";

/**
 * De hulpmiddelen in het Engels en het Litouws: de teksten voor de uitvoer
 * (components/calc/uitvoerTaal.ts). De rekentekst in de `.cpd`-bestanden blijft de bron en
 * is Nederlands. Per blad staat elke tekst hier één keer, met zijn twee vertalingen naast
 * elkaar: [Nederlands, Engels, Litouws]. Wijzig je een tekst in een blad, dan hoort hij hier
 * ook; scripts/check-hulpmiddelen.mjs somt op wat ontbreekt.
 *
 * Geen rechte apostrof in een vertaling: die scheidt tekst en expressie. De Litouwse
 * vaktermen volgen docs/woordenlijst-lt.md.
 *
 * Geen imports buiten het type: de controlescripts laden dit bestand rechtstreeks in Node.
 */

type Rij = readonly [nl: string, en: string, lt: string];

interface Blad {
  /** Het `templateId` van het hulpmiddel. */
  id: string;
  /** De kop van het blad, zonder het aanhalingsteken ervoor. */
  titel: Rij;
  tekst: readonly Rij[];
  /** Naam in de code → naam in beeld. */
  namen?: readonly Rij[];
}

/** Woorden die in meer dan één hulpmiddel staan. */
const GEDEELD: readonly Rij[] = [
  ["hoogte", "depth", "aukštis"],
  ["breedte", "width", "plotis"],
  ["oppervlak", "area", "plotas"],
];

const BLADEN: readonly Blad[] = [
  {
    id: "hm-staalprofielen",
    titel: ["Staalprofielen — doorsnedegrootheden", "Steel sections — section properties", "Plieno profiliai — skerspjūvio rodikliai"],
    tekst: [
      [
        "Bron: de profielcatalogus van Open FEM Studio. IPE, HEA, HEB en HEM: tabelwaarden volgens EN 10365, behalve I_w: die is berekend en ligt iets lager dan in de tabellen. De andere reeksen: berekend uit de genormeerde maten",
        "Source: the section catalogue of Open FEM Studio. IPE, HEA, HEB and HEM: table values to EN 10365, except I_w: that is calculated and slightly lower than in the tables. The other series: calculated from the standardised dimensions",
        "Šaltinis: „Open FEM Studio“ profilių katalogas. IPE, HEA, HEB ir HEM: lentelių reikšmės pagal EN 10365, išskyrus I_w: jis apskaičiuotas ir šiek tiek mažesnis nei lentelėse. Kitos serijos: apskaičiuota iš standartinių matmenų",
      ],
      [
        "Kies een profiel in de tabel boven de invoer, of typ de naam tussen dubbele aanhalingstekens. In een eigen blad geeft de functie profiel dezelfde waarden, en in een @fem-blok werkt doorsnede met dezelfde naam",
        "Pick a section in the table above the input, or type the name between double quotes. In your own sheet the function profiel gives the same values, and in an @fem block doorsnede works with the same name",
        "Pasirinkite profilį lentelėje virš įvesties arba įrašykite pavadinimą dvigubose kabutėse. Savo lape funkcija profiel pateikia tas pačias reikšmes, o @fem bloke doorsnede veikia su tuo pačiu pavadinimu",
      ],
      ["1. Profiel", "1. Section", "1. Profilis"],
      ["naam uit de catalogus", "name from the catalogue", "pavadinimas iš katalogo"],
      ["Dit profiel staat niet in de catalogus", "This section is not in the catalogue", "Šio profilio kataloge nėra"],
      [
        "Kies een profiel in de tabel, of schrijf de naam zoals hij in de tabel staat",
        "Pick a section in the table, or write the name as it appears in the table",
        "Pasirinkite profilį lentelėje arba įrašykite pavadinimą taip, kaip jis nurodytas lentelėje",
      ],
      ["2. Maten", "2. Dimensions", "2. Matmenys"],
      ["lijfdikte", "web thickness", "sienelės storis"],
      ["flensdikte", "flange thickness", "lentynos storis"],
      ["afrondingsstraal", "root radius", "užapvalinimo spindulys"],
      ["wanddikte", "wall thickness", "sienelės storis"],
      ["buitenstraal van de hoek", "outer corner radius", "išorinis kampo spindulys"],
      ["dikte", "thickness", "storis"],
      ["3. Doorsnedegrootheden", "3. Section properties", "3. Skerspjūvio rodikliai"],
      ["massa per meter", "mass per metre", "vieno metro masė"],
      ["torsie", "torsion", "sukimas"],
      ["om de y-as", "about the y axis", "apie y ašį"],
      ["om de z-as", "about the z axis", "apie z ašį"],
      ["afschuiving langs z", "shear along z", "šlytis išilgai z"],
      ["afschuiving langs y", "shear along y", "šlytis išilgai y"],
      ["welving", "warping", "deplanacija"],
      ["om de sterke hoofdas", "about the major principal axis", "apie stipriąją svarbiausiąją ašį"],
      ["om de zwakke hoofdas", "about the minor principal axis", "apie silpnąją svarbiausiąją ašį"],
      ["Knikkromme volgens EN 1993-1-1 tabel 6.2: om de y-as", "Buckling curve to EN 1993-1-1 table 6.2: about the y axis", "Klupumo kreivė pagal EN 1993-1-1 6.2 lentelę: apie y ašį"],
      [
        "De knikkromme geldt voor S235 tot en met S420; kokers en buizen als warmgewalst. De toetsing van een staaf loopt via Open FEM Studio (@toets)",
        "The buckling curve applies to S235 up to S420; hollow sections as hot finished. The check of a member runs through Open FEM Studio (@toets)",
        "Klupumo kreivė galioja S235–S420 plienui; tuščiaviduriai profiliai laikomi karštai valcuotais. Strypo patikrinimas atliekamas per „Open FEM Studio“ (@toets)",
      ],
    ],
    namen: [["profielnaam", "section", "profilis"]],
  },
];

function tabel(blad: Blad, taal: 1 | 2): BladVertaling {
  const tekst: Record<string, string> = {};
  for (const rij of [...GEDEELD, blad.titel, ...blad.tekst]) tekst[rij[0]] = rij[taal];
  const namen: Record<string, string> = {};
  for (const rij of blad.namen ?? []) namen[rij[0]] = rij[taal];
  return { marker: `"${blad.titel[0]}`, markerVertaald: `"${blad.titel[taal]}`, tekst, namen };
}

/** De koppen van de hulpmiddelen in de bron, per `templateId`: zo vindt de controle het blad bij zijn tabel. */
export const HULPMIDDEL_KOPPEN: Readonly<Record<string, string>> = Object.fromEntries(BLADEN.map((b) => [b.id, b.titel[0]]));

export const hulpmiddelenEn: readonly BladVertaling[] = BLADEN.map((b) => tabel(b, 1));
export const hulpmiddelenLt: readonly BladVertaling[] = BLADEN.map((b) => tabel(b, 2));
