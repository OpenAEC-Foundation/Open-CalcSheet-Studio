/**
 * De namespace `openaec::calcsheet::` en de schema's erbij.
 *
 * IFCX staat op het hoogste niveau alleen `header`, `imports`, `schemas` en
 * `data` toe; wat een programma verder kwijt wil, zet het als attribuut op een
 * knoop, onder een eigen namespace, en beschrijft het onder `schemas`.
 *
 * De namen volgen het gedeelde IFCX-schema van OpenAEC
 * (https://github.com/OpenAEC-Foundation/ifcx-schema): `openaec::<tool>::<begrip>`
 * voor wat alleen deze app nodig heeft. Een begrip dat daar al gedeeld is, komt daar
 * vandaan (GEDEELD): een ingesloten bestand, de projectgegevens, een begrotingspost en
 * een hoeveelheid. Het deel van deze app staat er als `parts/Open-CalcSheet-Studio.ifcx`;
 * wijzigt hier een definitie, werk dat dan bij. Zolang de release haar nog niet kent,
 * staan de eigen schema's compleet in elk bestand.
 *
 * Tot en met 2026.52 heette de naamruimte `ocss::`, en daarvoor `oscs::`. Die namen
 * leest de app nog (huidigeNaam); schrijven doet ze alleen de huidige.
 *
 * Wat in de standaard al een plek heeft, gaat daar: `bsi::ifc::class` en
 * `bsi::ifc::prop::Name` en dergelijke, met een verwijzing onder `imports`.
 */
import type { IfcxImport, IfcxSchema, IfcxWaarde } from './typen.js';

export const IFCX_VERSIE = 'ifcx_alpha';

export const ATTR = {
  klasse: 'bsi::ifc::class',
  naam: 'bsi::ifc::prop::Name',
  omschrijving: 'bsi::ifc::prop::Description',
  lengte: 'bsi::ifc::prop::Length',
  breedte: 'bsi::ifc::prop::Width',
  hoogte: 'bsi::ifc::prop::Height',
  peil: 'bsi::ifc::prop::RefElevation',
  mesh: 'usd::usdgeom::mesh',
  plaatsing: 'usd::xformop',

  project: 'openaec::calcsheet::project',
  rapport: 'openaec::calcsheet::rapport',
  belasting: 'openaec::calcsheet::belasting',
  blad: 'openaec::calcsheet::blad',
  rekentekst: 'openaec::calcsheet::blad::rekentekst',
  invoer: 'openaec::calcsheet::blad::invoer',
  elementen: 'openaec::calcsheet::blad::elementen',
  aanzichten: 'openaec::calcsheet::blad::aanzichten',
  pdf: 'openaec::calcsheet::blad::pdf',
  markdown: 'openaec::calcsheet::blad::markdown',
  graaf: 'openaec::calcsheet::blad::graaf',
  eisen: 'openaec::calcsheet::blad::eisen',
  tekenvel: 'openaec::calcsheet::blad::tekenvel',
  jupyter: 'openaec::calcsheet::blad::jupyter',
  marimo: 'openaec::calcsheet::blad::marimo',
  toetsing: 'openaec::calcsheet::blad::toetsing',
  varianten: 'openaec::calcsheet::blad::varianten',
  controle: 'openaec::calcsheet::blad::controle',
  includes: 'openaec::calcsheet::blad::includes',
  beelden: 'openaec::calcsheet::blad::beelden',
  // De bladsoorten van de extensie Requirements (docs/requirements.md).
  plan: 'openaec::calcsheet::blad::plan',
  oppervlakte: 'openaec::calcsheet::blad::oppervlakte',
  pve: 'openaec::calcsheet::blad::pve',
  oplevering: 'openaec::calcsheet::blad::oplevering',
  quickscan: 'openaec::calcsheet::blad::quickscan',
  bbl: 'openaec::calcsheet::blad::bbl',
  energie: 'openaec::calcsheet::blad::energie',
  // Het bouwmodel van Requirements (IFC-model en bouwplaats) en de gekozen normpakketten.
  bouwplaats: 'openaec::calcsheet::bouwplaats',
  bouwplaatsObject: 'openaec::calcsheet::bouwplaats::object',
  normpakketten: 'openaec::calcsheet::normpakketten',
  uitkomst: 'openaec::calcsheet::blad::uitkomst',
  figuur: 'openaec::calcsheet::figuur',
  // Een `@kosten`-blok als begroting (IfcCostSchedule) met zijn posten (IfcCostItem).
  kosten: 'openaec::calcsheet::kosten',
  kostenpost: 'openaec::calcsheet::kostenpost',
  element: 'openaec::calcsheet::element',
} as const;

/** De gedeelde begrippen van OpenAEC die deze app schrijft. */
export const GEDEELD = {
  bestand: 'openaec::source::embeddedFile',
  project: 'openaec::project::metadata',
  post: 'openaec::cost::estimateItem',
  hoeveelheid: 'openaec::quantity',
} as const;

/** De release van het gedeelde schema waar dit programma mee schrijft. */
export const SCHEMA_VERSIE = '2026.52.1';
const RELEASE_RE = /^https:\/\/github\.com\/OpenAEC-Foundation\/ifcx-schema\/releases\/download\/v(\d+)\.(\d+)\.(\d+)\/openaec\.ifcx$/;
const OPENAEC_URI = `https://github.com/OpenAEC-Foundation/ifcx-schema/releases/download/v${SCHEMA_VERSIE}/openaec.ifcx`;

/**
 * De versie van het gedeelde schema waarmee een IFCX-bestand is opgeslagen: uit de import, en
 * anders uit `header.openaecSchema` (oudere bestanden); null als het bestand er geen noemt.
 * Leest alleen wat vóór `data` staat: daar horen de kop en de imports.
 */
export function schemaVersieVan(raw: string): string | null {
  const eind = raw.search(/"data"\s*:\s*\[/);
  const kop = eind < 0 ? raw.slice(0, 100_000) : raw.slice(0, eind);
  const m = /ifcx-schema\/releases\/download\/v(\d+\.\d+\.\d+)\/openaec\.ifcx/.exec(kop) ?? /"openaecSchema"\s*:\s*"v?(\d+\.\d+\.\d+)"/.exec(kop);
  return m ? m[1] : null;
}

/** De eigen naamruimte, en hoe die in oudere bestanden heet. */
export const EIGEN_NAAMRUIMTE = 'openaec::calcsheet::';
const OUDE_NAAMRUIMTEN = ['ocss::', 'oscs::'];
/** Namen die meer dan hun naamruimte veranderden: de eenheid staat nu in de naam. */
const HERNOEMD: Readonly<Record<string, string>> = {
  'poer::N_Ed': 'poer::N_EdKn',
  'poer::N_fr': 'poer::N_frKn',
  'poer::M_Edx': 'poer::M_EdxKnm',
  'poer::M_Edy': 'poer::M_EdyKnm',
};

/** De huidige naam van een attribuut uit een bestand van een oudere versie. */
export function huidigeNaam(attribuut: string): string {
  const oud = OUDE_NAAMRUIMTEN.find((n) => attribuut.startsWith(n));
  if (!oud) return attribuut;
  const rest = attribuut.slice(oud.length);
  return EIGEN_NAAMRUIMTE + (HERNOEMD[rest] ?? rest);
}

/** Dezelfde attributen onder hun huidige naam. Staat een naam er al, dan wint die. */
export function huidigeAttributen(attributen: Record<string, unknown>): Record<string, unknown> {
  if (!Object.keys(attributen).some((a) => huidigeNaam(a) !== a)) return attributen;
  const uit: Record<string, unknown> = {};
  for (const [a, w] of Object.entries(attributen)) {
    const naam = huidigeNaam(a);
    if (naam === a || !Object.prototype.hasOwnProperty.call(attributen, naam)) uit[naam] = w;
  }
  return uit;
}

/** Is dit attribuut van deze app, ook onder een oude naam? */
export const isEigenNaam = (attribuut: string): boolean => huidigeNaam(attribuut).startsWith(EIGEN_NAAMRUIMTE);

const IFC_URI = 'https://ifcx.dev/@standards.buildingsmart.org/ifc/core/ifc@v5a.ifcx';
const PROP_URI = 'https://ifcx.dev/@standards.buildingsmart.org/ifc/core/prop@v5a.ifcx';
const USD_URI = 'https://ifcx.dev/@openusd.org/usd@v1.ifcx';
const MAT_URI = 'https://ifcx.dev/@standards.buildingsmart.org/ifc/ifc-mat/ifc-mat@v1.0.0.ifcx';

/**
 * Wat de bestanden onder `imports` beschrijven (ifc@v5a, prop@v5a en usd@v1).
 * Een attribuut dat hier niet bij staat en ook niet in OCSS_SCHEMAS, krijgt een
 * eigen beschrijving in het bestand, want anders keurt de lezer het af.
 */
const UIT_IFC = new Set([
  'bsi::ifc::presentation::diffuseColor', 'bsi::ifc::presentation::opacity', 'bsi::ifc::class',
  'bsi::ifc::spaceBoundary', 'bsi::ifc::material', 'bsi::ifc::alignment',
  'bsi::ifc::alignmenthorizontalsegment', 'bsi::ifc::alignmentverticalsegment',
  'bsi::ifc::alignmentcantsegment', 'bsi::ifc::system::connectsto', 'bsi::ifc::system::flowdirection',
  'bsi::ifc::system::partofsystem', 'bsi::ifc::system::servicesfacility',
]);
const UIT_PROP = new Set([
  'Name', 'Description', 'UsageType', 'RefElevation', 'ElevationOfRefHeight', 'ElevationOfTerrain',
  'NumberOfStoreys', 'IsExternal', 'Volume', 'NetVolume', 'Height', 'Width', 'Length', 'Depth',
  'NetArea', 'NetSideArea', 'CrossSectionArea', 'Station', 'TypeName',
].map((n) => `bsi::ifc::prop::${n}`));
const UIT_USD = new Set([
  'usd::usdgeom::mesh', 'usd::usdgeom::visibility', 'usd::xformop', 'usd::usdgeom::basiscurves',
]);
const UIT_MAT = new Set(
  ['StrengthClass', 'MoistureContent', 'MassDensity', 'GWP'].map((n) => `bsi::ifc-mat::prop::${n}`),
);

const UIT_OPENAEC = new Set<string>(Object.values(GEDEELD));

/** Staat de beschrijving van dit attribuut in een van de geïmporteerde bestanden? */
export function isGeimporteerd(attribuut: string): boolean {
  return UIT_OPENAEC.has(attribuut) || UIT_IFC.has(attribuut) || UIT_PROP.has(attribuut) || UIT_USD.has(attribuut) || UIT_MAT.has(attribuut);
}

/** Alle imports die de app zelf kan schrijven; de rest van de lijst komt van een ander (vreemd.ts). */
const EIGEN_IMPORTS: ReadonlySet<string> = new Set([IFC_URI, PROP_URI, USD_URI, MAT_URI]);

/**
 * Schrijft de app deze import zelf? Een release van het gedeelde schema telt mee tot en
 * met de eigen versie; een nieuwere kan namen van een ander programma beschrijven en blijft.
 */
export function isEigenImport(uri: string): boolean {
  if (EIGEN_IMPORTS.has(uri)) return true;
  const m = RELEASE_RE.exec(uri);
  if (!m) return false;
  const eigen = SCHEMA_VERSIE.split('.').map(Number);
  const i = eigen.findIndex((n, k) => n !== Number(m[k + 1]));
  return i < 0 || Number(m[i + 1]) < eigen[i];
}

/** De imports bij deze attributen: het gedeelde schema, ifc en prop altijd, usd en ifc-mat alleen als ze gebruikt worden. */
export function importsVoor(attributen: Iterable<string>): IfcxImport[] {
  const lijst = [...attributen];
  const uit: IfcxImport[] = [{ uri: OPENAEC_URI }, { uri: IFC_URI }, { uri: PROP_URI }];
  if (lijst.some((a) => UIT_MAT.has(a))) uit.push({ uri: MAT_URI });
  if (lijst.some((a) => UIT_USD.has(a))) uit.push({ uri: USD_URI });
  return uit;
}

/** De verwijzing naar een IFC-klasse, in de vorm van de voorbeelden van buildingSMART. */
export function ifcKlasse(code: string): { code: string; uri: string } {
  return { code, uri: `https://identifier.buildingsmart.org/uri/buildingsmart/ifc/4.3/class/${code}` };
}

// ── Bouwstenen ──────────────────────────────────────────────────────────────

const TEKST: IfcxWaarde = { dataType: 'String' };
const GEHEEL: IfcxWaarde = { dataType: 'Integer' };
const GETAL: IfcxWaarde = { dataType: 'Real' };
const LENGTE: IfcxWaarde = { dataType: 'Real', quantityKind: 'Length' };
const JANEE: IfcxWaarde = { dataType: 'Boolean' };
const opt = (w: IfcxWaarde): IfcxWaarde => ({ ...w, optional: true });
const object = (values: Record<string, IfcxWaarde>): IfcxWaarde => ({ dataType: 'Object', objectRestrictions: { values } });
const lijst = (value: IfcxWaarde): IfcxWaarde => ({ dataType: 'Array', arrayRestrictions: { value } });
const keuze = (...options: string[]): IfcxWaarde => ({ dataType: 'Enum', enumRestrictions: { options } });
/** Een map met vrije sleutels: de ids van teksten of bladen zijn niet op te sommen. */
const VRIJ: IfcxWaarde = { dataType: 'Object' };

const PAAR = object({ naam: TEKST, waarde: TEKST });

/** Alles optioneel: `waarden` in het bestand blijft zo geldig als het rapportmodel groeit. */
function velden(namen: string[], type: IfcxWaarde = TEKST): Record<string, IfcxWaarde> {
  return Object.fromEntries(namen.map((n) => [n, opt(type)]));
}

export const UITKOMST_STATUS = ['voldoet', 'voldoet_niet', 'geen_oordeel', 'niet_doorgerekend'] as const;

/** Het constructierapport (rapport/model.ts in de app), veld voor veld. */
/** Een opbouw uit 5.5: een blok met een symbool voor de rekenbladen en een plek op het canvas. */
const OPBOUW = object({
  soort: opt(keuze('vlak', 'gevel')),
  naam: opt(TEKST),
  symbool: opt(TEKST),
  x: opt(GETAL),
  y: opt(GETAL),
  lagen: opt(lijst(object(velden(['naam', 'd', 'rho', 'p', 'h', 'vulling'])))),
});

const RAPPORT = object({
  versie: opt(GEHEEL),
  taal: opt(TEKST),
  tekstTaal: opt(VRIJ),
  ...velden(['titel', 'kenmerk', 'normen', 'opdrachtgeverAdres', 'verantwoordelijk', 'uitvoerend']),
  fase: opt(keuze('', 'SO', 'VO', 'DO', 'TO', 'UO')),
  revisies: opt(lijst(object({
    ...velden(['code', 'datum', 'omschrijving']),
    status: opt(keuze('concept', 'ter goedkeuring', 'definitief')),
  }))),
  teksten: opt(VRIJ),
  rol: opt(object(velden(['rol', 'architect', 'datumOnderlegger']))),
  uitgangspunten: opt(object({
    soortBouwwerk: opt(TEKST),
    brand: opt(object(velden(['hoofddraagconstructie', 'brandscheiding', 'vluchtroute', 'verwijzing']))),
    materialen: opt(lijst(object(velden(['type', 'soort', 'opmerking'])))),
    materialenNoot: opt(TEKST),
    bevestiging: opt(lijst(object(velden(['type', 'kwaliteit'])))),
    conservering: opt(lijst(object(velden(['onderdeel', 'systeem'])))),
    conserveringSlot: opt(TEKST),
    bestaand: opt(object({
      opnemen: opt(JANEE),
      ...velden(['bouwjaar', 'bron', 'berekeningBeschikbaar', 'materiaalgegevensBeschikbaar']),
    })),
    vervormingen: opt(lijst(object(velden(['onderdeel', 'ueind', 'ubij', 'uhor'])))),
  })),
  belastingen: opt(object({
    wind: opt(object({
      ...velden(['gebouwhoogte', 'cscd']),
      coefficienten: opt(lijst(object(velden(['omschrijving', 'c'])))),
    })),
    klassen: opt(lijst(object(velden(['categorie', 'lichteScheidingswanden', 'dakhelling', 'qlast', 'symbool'])))),
    vloerenDaken: opt(lijst(OPBOUW)),
    wanden: opt(lijst(OPBOUW)),
  })),
  beelden: opt(VRIJ),
  toelichting: opt(VRIJ),
  inHoofdstuk: opt(VRIJ),
  bladVoor: opt(VRIJ),
  uitBladen: opt(VRIJ),
  bladRol: opt(VRIJ),
  huisstijlBron: opt(VRIJ),
  bijlagen: opt(lijst(TEKST)),
  nieuwePagina: opt(VRIJ),
  opmaak: opt(object(velden(['constructieprincipe', 'subkoppen', 'bladenInInhoud', 'bijlageParagrafen'], JANEE))),
  bureau: opt(object({
    ...velden(['naam', 'adres', 'postcode', 'plaats', 'telefoon', 'email', 'logo', 'voetafbeelding', 'kopTekst', 'voetTekst']),
    logoInKop: opt(JANEE),
    huisstijl: opt(object(velden(['hoofdkleur', 'accentkleur', 'tabeltekst', 'invoerkleur', 'lettertype']))),
    constructeurs: opt(lijst(object(velden(['naam', 'telefoon', 'email'])))),
  })),
  // Het eigen rapporttemplate (rapport/template.ts in de app). De opzet is een boom met vrije
  // ids en titels per taal: de app controleert hem bij het lezen, veld voor veld.
  opzet: opt(lijst(VRIJ)),
  varianten: opt(VRIJ),
  weggehaald: opt(lijst(VRIJ)),
  template: opt(VRIJ),
  huisstijl: opt(object(velden(['hoofdkleur', 'accentkleur', 'tabeltekst', 'invoerkleur', 'lettertype']))),
});

/** De schema's van alles onder `openaec::calcsheet::`. Elk bestand draagt ze zelf mee. */
export const OCSS_SCHEMAS: Record<string, IfcxSchema> = {
  [ATTR.project]: {
    value: object({
      formaatversie: GEHEEL,
      gegevens: lijst(PAAR),
      verborgen: opt(object({ gegevens: opt(JANEE), rapport: opt(JANEE) })),
      // De andere rapporten van een project met meer dan één rapport; het open rapport staat
      // als knopen in het document. De app controleert de lijst bij het lezen.
      rapporten: opt(object({ actief: TEKST, lijst: lijst(VRIJ) })),
      // De gekoppelde 3D-modellen van het project: waar het bestand staat, en de peilen en
      // het stramien eruit. De app controleert de lijst bij het lezen.
      modellen: opt(lijst(VRIJ)),
      // De aanzichten op die modellen: de soort, de camerastand en de doos. De app
      // controleert de lijst bij het lezen.
      aanzichten: opt(lijst(VRIJ)),
    }),
  },
  [ATTR.rapport]: { value: RAPPORT },
  // Afgeleid uit hoofdstuk 5 van het rapport: één belasting als eigen object, voor andere lezers.
  [ATTR.belasting]: {
    value: object({
      symbool: TEKST,
      soort: keuze('G', 'Q'),
      waarde: GETAL,
      eenheid: keuze('kN/m2', 'kN/m'),
    }),
  },
  [ATTR.blad]: {
    value: object({
      id: TEKST,
      volgorde: GEHEEL,
      templateId: TEKST,
      soort: keuze('rekenblad', 'pdf', 'spreadsheet', 'markdown', 'graaf', 'tekenblad', 'jupyter', 'marimo', 'eisen', 'plan', 'oppervlakte', 'pve', 'oplevering', 'quickscan', 'bbl', 'energie'),
      module: opt(TEKST),
      bronVersie: opt(TEKST),
      ref: opt(TEKST),
      // Het kenmerk van het blad waar dit blad onder hangt.
      ouder: opt(TEKST),
    }),
  },
  [ATTR.rekentekst]: { value: TEKST },
  [ATTR.invoer]: { value: lijst(PAAR) },
  [ATTR.elementen]: {
    value: lijst(object({ id: TEKST, naam: opt(TEKST) })),
  },
  // De aanzichten op het model die het blad op papier toont: hun ids uit `openaec::calcsheet::project`.
  [ATTR.aanzichten]: { value: lijst(TEKST) },
  // Bij een PDF, een werkmap en een Jupyter-werkmap staat de inhoud in het gedeelde begrip
  // `openaec::source::embeddedFile`; hier staat alleen wat de app er zelf bij bewaart.
  [ATTR.pdf]: {
    value: object({
      // Aantekeningen op de pagina's, in punten van de pagina. De PDF in `data` verandert niet.
      aantekeningen: opt(lijst(object({
        id: TEKST,
        pagina: GEHEEL,
        soort: TEKST,
        kleur: TEKST,
        dikte: GETAL,
        punten: opt(lijst(lijst(GETAL))),
        van: opt(lijst(GETAL)),
        naar: opt(lijst(GETAL)),
        x: opt(GETAL),
        y: opt(GETAL),
        b: opt(GETAL),
        h: opt(GETAL),
        tekst: opt(TEKST),
        grootte: opt(GETAL),
      }))),
      // Alleen `false` staat in het bestand: de aantekeningen blijven dan op het scherm.
      opPapier: opt({ dataType: 'Boolean' }),
    }),
  },
  [ATTR.jupyter]: {
    value: object({
      metCode: JANEE,
      // Alle cellen opnieuw uitvoeren na een wijziging; zonder: alleen op verzoek.
      automatisch: opt(JANEE),
    }),
  },
  [ATTR.marimo]: {
    value: object({
      bestandsnaam: TEKST,
      // Het notebook als tekst, zoals in het .py-bestand.
      code: TEKST,
      metCode: JANEE,
      // De laatste uitvoer per cel als html, in JSON: een notebook bewaart die zelf niet.
      uitvoer: TEKST,
    }),
  },
  // De antwoorden van Open FEM Studio op de @toets-blokken, per hash van de invoer op het
  // blad. Het verzoek en het antwoord staan als JSON-tekst: hun vorm is die van de tool.
  [ATTR.toetsing]: {
    value: lijst(object({
      hash: TEKST,
      tool: TEKST,
      datum: TEKST,
      versie: opt(TEKST),
      sha256: opt(TEKST),
      schema: opt(TEKST),
      verzoek: TEKST,
      uitkomst: TEKST,
    })),
  },
  // Varianten van het blad: andere invoer naast die van het blad. Per variant alleen de
  // eigen waarden, in paren zoals de invoer; de uitkomsten rekent de app opnieuw uit.
  [ATTR.varianten]: {
    value: object({
      velden: lijst(TEKST),
      uitkomsten: lijst(TEKST),
      opPapier: opt(JANEE),
      samenvatting: opt(JANEE),
      zoek: opt(VRIJ),
      // Het optimalisatiemodel in zijn tekstvorm: doelen, variabelen, randvoorwaarden, strategieën.
      optimalisatie: opt(TEKST),
      lijst: lijst(object({
        id: TEKST,
        naam: TEKST,
        invoer: lijst(PAAR),
        gezocht: opt(lijst(TEKST)),
        // Hoe optimaliseren de variant vond: de doorgerekende combinaties, voor de grafiek op papier.
        zoektocht: opt(VRIJ),
      })),
    }),
  },
  // De toetsregistratie (vier ogen): per controle wie, wanneer, de uitkomst, de opmerkingen
  // en de sha256 van de gecontroleerde stand (rekentekst, invoer, uitkomst, geheel).
  [ATTR.controle]: {
    value: object({
      registraties: lijst(object({
        id: TEKST,
        controleur: TEKST,
        datum: TEKST,
        uitkomst: TEKST,
        opmerkingen: TEKST,
        vrijgegeven: JANEE,
        tijd: TEKST,
        rekenversie: opt(TEKST),
        hash: object({ rekentekst: TEKST, invoer: TEKST, uitkomst: TEKST, totaal: TEKST }),
      })),
    }),
  },
  // De bestanden op schijf die het blad met `#include` invoegt (include.ts): de sleutel
  // zoals in de rekentekst (relatief tot het projectbestand, of absoluut), het pad waar
  // het bestand laatst gelezen is, en een kopie van de tekst van die lezing.
  [ATTR.includes]: {
    value: lijst(object({
      sleutel: TEKST,
      pad: TEKST,
      tekst: TEKST,
      gelezenOp: TEKST,
      hash: TEKST,
    })),
  },
  // De beelden van het blad (bladBeeld.ts): per naam een PNG, JPEG of SVG als data-URL met
  // base64, waar het vandaan kwam, en bij een beeld uit Open FEM Studio de sleutel van het
  // model en de view (femBeeldBlok.ts) en de versie van FEM Studio.
  [ATTR.beelden]: {
    value: lijst(object({
      naam: TEKST,
      data: TEKST,
      bron: keuze('fem-studio', 'api', 'gebruiker'),
      datum: TEKST,
      titel: opt(TEKST),
      sleutel: opt(TEKST),
      versie: opt(TEKST),
      breedtePx: opt(GEHEEL),
      hoogtePx: opt(GEHEEL),
    })),
  },
  // ── Extensie Requirements (docs/requirements.md) ─────────────────────────────
  // Een plan: bibliotheek, status, revisies, secties en componenten met hun eigen uitwerking.
  [ATTR.plan]: {
    value: object({
      bibliotheek: TEKST,
      bibliotheekVersie: TEKST,
      status: keuze('concept', 'ter_beoordeling', 'definitief', 'ingediend'),
      revisies: lijst(VRIJ),
      secties: lijst(VRIJ),
      componenten: lijst(VRIJ),
    }),
  },
  // Een oppervlakteberekening: ruimten met categorie, functie, object en oppervlakte, en de bouwlagen.
  [ATTR.oppervlakte]: {
    value: object({
      ruimten: lijst(VRIJ),
      bouwlagen: lijst(VRIJ),
      status: keuze('concept', 'ter_beoordeling', 'definitief', 'ingediend'),
      revisies: lijst(VRIJ),
    }),
  },
  // Een programma van eisen: eisen per ruimtesoort en algemene eisen, met de toetsing in de kern.
  [ATTR.pve]: {
    value: object({
      sjabloon: opt(TEKST),
      oppervlakte: opt(TEKST),
      margePct: GETAL,
      eisen: lijst(VRIJ),
      algemeen: lijst(VRIJ),
      status: keuze('concept', 'ter_beoordeling', 'definitief', 'ingediend'),
      revisies: lijst(VRIJ),
    }),
  },
  // Een opleverdossier: de stukken per bouwdeel met hun status, uitslag en bewijs.
  [ATTR.oplevering]: {
    value: object({
      bibliotheekVersie: TEKST,
      bouwdelen: lijst(VRIJ),
      stukken: lijst(VRIJ),
      opleverdatum: TEKST,
      status: keuze('concept', 'ter_beoordeling', 'definitief', 'ingediend'),
      revisies: lijst(VRIJ),
    }),
  },
  // Een quickscan van de omgeving: het werkgebied in RD, de invoer per thema, wat uit de
  // kaartdiensten is opgehaald en de eigen toelichting.
  [ATTR.quickscan]: {
    value: object({
      thema: keuze('stikstof', 'archeologie', 'oo', 'bodem', 'ecologie'),
      werkgebied: VRIJ,
      uitvoering: TEKST,
      stikstof: opt(VRIJ),
      archeologie: opt(VRIJ),
      oo: opt(VRIJ),
      bodem: opt(VRIJ),
      ecologie: opt(VRIJ),
      bevragingen: lijst(VRIJ),
      opgehaald: TEKST,
      toelichting: TEKST,
      status: keuze('concept', 'ter_beoordeling', 'definitief', 'ingediend'),
      revisies: lijst(VRIJ),
    }),
  },
  // Een Bbl-toets op ruimten: per ruimte van de oppervlakteberekening wat het Bbl extra vraagt.
  [ATTR.bbl]: {
    value: object({
      oppervlakte: opt(TEKST),
      ruimten: lijst(VRIJ),
      status: keuze('concept', 'ter_beoordeling', 'definitief', 'ingediend'),
      revisies: lijst(VRIJ),
    }),
  },
  // Een energieblad (BENG volgens NTA 8800): het energiemodel zoals de energiekern het opslaat,
  // met de bestandsversie, zodat een oud model bij het lezen wordt bijgewerkt.
  [ATTR.energie]: {
    value: object({
      version: TEKST,
      type: TEKST,
      project: VRIJ,
    }),
  },
  // De normpakketten van het project: per onderwerp de keuze, en kopieën van eigen pakketten.
  [ATTR.normpakketten]: {
    value: object({
      keuze: VRIJ,
      pakketten: lijst(VRIJ),
    }),
  },
  // Het IFC-model van het bouwwerk en de feiten die eruit zijn afgeleid, met de algemene
  // gegevens van de bouwplaats. Staat op de knoop Bouwplaats onder de site.
  [ATTR.bouwplaats]: {
    value: object({
      ifc: opt(object({ bestandsnaam: TEKST, mediaType: TEKST, grootte: GEHEEL, data: TEKST, oorsprong: opt(lijst(GETAL)) })),
      feiten: opt(VRIJ),
      bouwhoogteM: opt(GETAL),
      contour: opt(lijst(lijst(GETAL))),
      fasen: opt(lijst(TEKST)),
    }),
  },
  // Een object op de bouwplaats: soort, plaats in meter en graden, fase en eigenschappen.
  [ATTR.bouwplaatsObject]: {
    value: object({
      id: TEKST,
      soort: TEKST,
      x: LENGTE,
      y: LENGTE,
      z: LENGTE,
      rotatie: GETAL,
      fase: TEKST,
      eigenschappen: lijst(object({ naam: TEKST, waarde: GETAL })),
      punten: lijst(lijst(GETAL)),
    }),
  },
  [ATTR.markdown]: {
    value: object({
      bestandsnaam: TEKST,
      mediaType: TEKST,
      grootte: GEHEEL,
      // Gewone tekst, geen base64: het projectbestand blijft zo leesbaar en vergelijkbaar.
      tekst: TEKST,
      // Afbeeldingen die naast het bestand stonden: per adres in de tekst een data-URL.
      beelden: opt(VRIJ),
      // De koppen uit de tekst blijven uit de inhoudsopgave van het rapport.
      koppenUit: opt(JANEE),
      // Gekoppeld aan een bestand buiten het project (een RTF-bestand of een werkmapbereik):
      // de tekst is de kopie van de laatste lezing; de app leest de bron opnieuw.
      koppeling: opt(object({
        soort: keuze('rtf', 'werkmapbereik'),
        pad: TEKST,
        relatief: opt(TEKST),
        verwijzing: opt(TEKST),
        gelezenOp: TEKST,
        hash: TEKST,
      })),
    }),
  },
  [ATTR.eisen]: {
    value: object({
      eisen: lijst(object({
        id: TEKST,
        code: TEKST,
        tekst: TEKST,
        bron: TEKST,
        blad: TEKST,
        grootheid: TEKST,
        vergelijking: keuze('<=', '>=', '=', 'voldoet'),
        grens: TEKST,
        eenheid: TEKST,
      })),
    }),
  },
  [ATTR.graaf]: {
    value: object({
      versie: GEHEEL,
      nodes: lijst(object({
        id: TEKST,
        soort: TEKST,
        x: GETAL,
        y: GETAL,
        naam: opt(TEKST),
        invoer: opt(lijst(PAAR)),
        geheel: opt(lijst(TEKST)),
        verborgen: opt(JANEE),
        uit: opt(JANEE),
        schuif: opt(JANEE),
      })),
      verbindingen: lijst(object({
        vanNode: TEKST,
        vanPoort: TEKST,
        naarNode: TEKST,
        naarPoort: TEKST,
        label: opt(JANEE),
      })),
      groepen: opt(lijst(object({
        id: TEKST,
        naam: TEKST,
        leden: lijst(TEKST),
        ingeklapt: opt(JANEE),
      }))),
      teksten: opt(lijst(object({
        id: TEKST,
        x: GETAL,
        y: GETAL,
        breedte: GETAL,
        titel: opt(TEKST),
        tekst: TEKST,
      }))),
    }),
  },
  [ATTR.tekenvel]: {
    value: object({
      formaat: keuze('A4', 'A3', 'A2'),
      ligging: keuze('staand', 'liggend'),
      views: lijst(object({
        id: TEKST,
        titel: TEKST,
        x: GETAL,
        y: GETAL,
        breedte: GETAL,
        hoogte: GETAL,
        schaal: GETAL,
        x0: GETAL,
        y0: GETAL,
        elementen: lijst(VRIJ),
      })),
    }),
  },
  [ATTR.uitkomst]: {
    value: object({
      status: keuze(...UITKOMST_STATUS),
      titel: TEKST,
      norm: opt(TEKST),
      uc: opt(GETAL),
      ucTekst: opt(TEKST),
      fout: opt(TEKST),
      invoervelden: lijst(object({
        naam: TEKST,
        label: opt(TEKST),
        soort: keuze('veld', 'keuze'),
        waarde: TEKST,
        getal: opt(GETAL),
        eenheid: opt(TEKST),
        keuzeTekst: opt(TEKST),
      })),
      variabelen: lijst(object({
        naam: TEKST,
        tekst: TEKST,
        waarde: opt(GETAL),
        eenheid: opt(TEKST),
        formule: opt(TEKST),
        invulling: opt(TEKST),
        kop: opt(TEKST),
        verborgen: opt(JANEE),
      })),
      unityChecks: lijst(object({
        naam: TEKST,
        tekst: TEKST,
        waarde: opt(GETAL),
        voldoet: opt(JANEE),
      })),
    }),
  },
  [ATTR.kosten]: {
    value: object({
      symbool: TEKST,
      totaal: GETAL,
      valuta: TEKST,
      materiaal: GETAL,
      arbeid: GETAL,
      materieel: GETAL,
      onderaannemer: GETAL,
      stelpost: GETAL,
    }),
  },
  // De hoeveelheid, de prijs en het bedrag staan in de gedeelde begrippen op dezelfde knoop.
  [ATTR.kostenpost]: {
    value: object({
      volgnummer: GEHEEL,
      naam: TEKST,
      soort: keuze('materiaal', 'arbeid', 'materieel', 'onderaannemer', 'stelpost'),
      artikel: opt(TEKST),
    }),
  },
  [ATTR.figuur]: {
    value: object({
      soort: keuze('svg', 'plot', '3d', 'afbeelding', 'iframe', 'ifcx'),
      volgnummer: GEHEEL,
      kop: opt(TEKST),
      svg: opt(TEKST),
      scene: opt(VRIJ),
      bron: opt(TEKST),
      meldingen: opt(lijst(TEKST)),
    }),
  },
  [ATTR.element]: {
    value: object({
      bron: keuze('herkend', 'gekoppeld', 'geometrie'),
      soort: opt(keuze('paal', 'fundering', 'balk')),
      bronId: opt(TEKST),
      bronNaam: opt(TEKST),
      toetsingen: lijst(object({
        ref: TEKST,
        blad: TEKST,
        status: keuze(...UITKOMST_STATUS),
        uc: opt(GETAL),
      })),
    }),
  },
};

/** Een beschrijving bij een waarde die van buiten komt: het type dat erbij past. */
export function beschrijfWaarde(w: unknown): IfcxWaarde {
  if (typeof w === 'string') return TEKST;
  if (typeof w === 'boolean') return JANEE;
  if (typeof w === 'number') return Number.isInteger(w) ? GEHEEL : GETAL;
  if (Array.isArray(w)) {
    const eerste = w.find((x) => x !== null && x !== undefined);
    return lijst(eerste === undefined ? TEKST : beschrijfWaarde(eerste));
  }
  return VRIJ;
}
