/**
 * Het hele project als één geldig IFCX-document, en weer terug.
 *
 * De boom:
 *
 *   Project (IfcProject)                  openaec::calcsheet::project: gegevens, verborgen, rapporten, modellen,
 *   │                                     aanzichten
 *   ├─ Site (IfcSite)
 *   │  └─ Gebouw (IfcBuilding)
 *   │     └─ Bouwlaag (IfcBuildingStorey)
 *   │        ├─ element (IfcBeam, …)      openaec::calcsheet::element: verwijst naar zijn toetsing
 *   │        └─ geometrie van een blad
 *   ├─ Rekenbladen
 *   │  └─ blad (IfcGroup)                 openaec::calcsheet::blad, ::rekentekst, ::invoer,
 *   │     │                               ::elementen, ::pdf, ::markdown,
 *   │     │                               ::toetsing, ::uitkomst
 *   │     └─ figuur                       openaec::calcsheet::figuur
 *   └─ Constructierapport                 openaec::calcsheet::rapport
 *
 * Een blad is een IfcGroup en geen element: een kruipfactor of een bout is geen
 * bouwdeel. Zo staat elk blad in het document, en hangt een herkend of gekoppeld
 * element er alleen aan.
 *
 * Teruglezen gebruikt alleen wat hieronder als bron telt: projectnaam, gegevens,
 * verborgen onderdelen, rapport en per blad naam, id, templateId, bronVersie,
 * rekentekst, invoer, elementen, PDF, werkmap, Markdown en de antwoorden van FEM Studio
 * (`openaec::calcsheet::blad::toetsing`). Die antwoorden zijn geen afleiding: de app kan ze niet zelf
 * opnieuw maken. Uitkomsten, figuren en elementen zijn wel afgeleid: de app rekent ze
 * opnieuw uit bij het openen en opslaan.
 */
import type { ControleGegevens, EisenGegevens, ElementRef, GraafGegevens, IfcCalcSheet, IfcGenerationOptions, VariantenGegevens } from '../ifc-generator.js';
import type { VastgelegdeToets } from '../types.js';
import { leesVastgelegdeToetsingen } from '../toetsBlok.js';
import { bladBeeldenVoorBestand, leesBladBeelden, type BladBeeld } from '../bladBeeld.js';
import type { IfcxBestand, IfcxKnoop, IfcxSchema } from './typen.js';
import { afgeleideProjectId, isUuid, leesProjectId, padVanElement, uuidVan } from './identiteit.js';
import { ATTR, EIGEN_NAAMRUIMTE, GEDEELD, IFCX_VERSIE, OCSS_SCHEMAS, huidigeAttributen, huidigeNaam, beschrijfWaarde, ifcKlasse, importsVoor, isGeimporteerd } from './namespace.js';
import { herken, type ElementSoort, type HerkendElement, type Herkenning } from './herkenning.js';
import { leesFiguren, leesKosten, leesUitkomst, type UitkomstStatus } from './uitkomst.js';

const APP_NAAM = 'Open CalcSheet Studio';
const PDF_SOORT = 'pdf';
const SPREADSHEET_SOORT = 'spreadsheet';
const TEKENBLAD_SOORT = 'tekenblad';
const XLSX_MEDIATYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MARKDOWN_SOORT = 'markdown';
const MARKDOWN_MEDIATYPE = 'text/markdown';
const GRAAF_SOORT = 'graaf';
const EISEN_SOORT = 'eisen';
const JUPYTER_SOORT = 'jupyter';
const MARIMO_SOORT = 'marimo';
const ZIP_MEDIATYPE = 'application/zip';

/**
 * De bladsoorten van de extensie Requirements (docs/requirements.md): `templateId` →
 * de soort in `openaec::calcsheet::blad`. Elk heeft zijn document in een eigen attribuut, met dezelfde
 * naam als het veld op het blad (`plan` → `openaec::calcsheet::blad::plan`).
 */
const REQUIREMENTS_SOORTEN = {
  plan: 'plan',
  oppervlakte: 'oppervlakte',
  pve: 'pve',
  oplevering: 'oplevering',
  quickscan: 'quickscan',
  'bbl-ruimten': 'bbl',
  energie: 'energie',
} as const;
const REQUIREMENTS_VELDEN = ['plan', 'oppervlakte', 'pve', 'oplevering', 'quickscan', 'bbl', 'energie'] as const;
type RequirementsVeld = (typeof REQUIREMENTS_VELDEN)[number];
const requirementsSoort = (templateId: string | undefined) =>
  templateId && Object.prototype.hasOwnProperty.call(REQUIREMENTS_SOORTEN, templateId)
    ? REQUIREMENTS_SOORTEN[templateId as keyof typeof REQUIREMENTS_SOORTEN]
    : undefined;

/** Het bouwmodel van Requirements: het attribuut `openaec::calcsheet::bouwplaats` en de knopen van de bouwplaatsobjecten. */
export interface IfcxProjectModel {
  attribuut: Record<string, unknown>;
  /** Kindnaam → pad van een objectknoop. */
  kinderen: Record<string, string>;
  knopen: IfcxKnoop[];
}

/** Eén belasting uit hoofdstuk 5: blijvend (G) of veranderlijk (Q), in kN/m² of kN/m. */
export interface IfcxBelasting {
  symbool: string;
  naam: string;
  soort: 'G' | 'Q';
  waarde: number;
  eenheid: 'kN/m2' | 'kN/m';
}

export interface IfcxProjectInvoer {
  /**
   * De blijvende identiteit van het project (een UUID): het pad van de wortel, waar
   * alle andere paden van afhangen. Ontbreekt hij, dan volgt hij uit nummer en naam
   * (`afgeleideProjectId`), zoals bij een bestand van vóór deze id.
   */
  id?: string;
  naam: string;
  /** De formaatversie van het projectbestand; komt in `header.dataVersion`. */
  formaatversie?: number;
  gegevens?: Record<string, string>;
  bladen: IfcCalcSheet[];
  /** Het constructierapport; komt ongewijzigd in `openaec::calcsheet::rapport`. */
  rapport?: unknown;
  /**
   * De belastingen uit hoofdstuk 5 van het rapport, elk als eigen object onder het rapport
   * (`openaec::calcsheet::belasting`): afgeleid, voor andere lezers. Bij het openen telt alleen het rapport.
   */
  belastingen?: IfcxBelasting[];
  verborgen?: { gegevens?: boolean; rapport?: boolean };
  /**
   * Requirements: het bouwmodel (IFC-model en bouwplaats), als knoop Bouwplaats onder de
   * site met de bouwplaatsobjecten als kinderen. Ontbreekt zonder bouwmodel.
   */
  bouwmodel?: IfcxProjectModel;
  /** Requirements: de normpakketten van het project; komt als `openaec::calcsheet::normpakketten` op de projectknoop. */
  normpakketten?: unknown;
  /**
   * De rapporten van een project met meer dan één rapport: welk rapport open staat (dat
   * zijn de bladen en het rapport hierboven) en de andere met hun bladen. Komt ongewijzigd
   * in `openaec::calcsheet::project`.
   */
  rapporten?: unknown;
  /** De gekoppelde 3D-modellen van het project. Komt ongewijzigd in `openaec::calcsheet::project`. */
  modellen?: unknown[];
  /** De aanzichten op die modellen. Komt ongewijzigd in `openaec::calcsheet::project`. */
  aanzichten?: unknown[];
}

/** Eén blad zoals het uit een document terugkomt: de velden van een exemplaar. */
export interface IfcxGelezenBlad {
  id: string;
  naam: string;
  templateId: string;
  source: string;
  waarden: Record<string, string>;
  elementen: ElementRef[];
  /** De aanzichten op het model die het blad op papier toont (ids). */
  aanzichten?: string[];
  bronVersie?: string;
  /** Het kenmerk voor verwijzingen uit andere bladen (#1.R_paal, verwijzing.ts). */
  ref?: string;
  /** Het kenmerk van het blad waar dit blad onder hangt. */
  ouder?: string;
  /** `aantekeningen` en `opPapier` beheert de app (store/pdfAantekeningen.ts); hier gaan ze ongezien door. */
  pdf?: { bestandsnaam: string; data: string; aantekeningen?: unknown[]; opPapier?: boolean };
  xlsx?: { bestandsnaam: string; data: string };
  /** `koppeling` beheert de app (store/koppeling.ts); hier gaat hij ongezien door. */
  md?: { bestandsnaam: string; tekst: string; beelden?: Record<string, string>; koppenUit?: boolean; koppeling?: unknown };
  graaf?: GraafGegevens;
  /** Zoals ze in het bestand staat; de app leest haar na (store/eisenBlad.ts). */
  eisen?: EisenGegevens;
  tekenvel?: Record<string, unknown>;
  jupyter?: { bestandsnaam: string; data: string; metCode: boolean; automatisch?: boolean };
  marimo?: { bestandsnaam: string; code: string; metCode: boolean; uitvoer: string[] };
  toetsingen?: Record<string, VastgelegdeToets>;
  /** Zoals ze in het bestand staan; de app leest ze na (store/varianten.ts). */
  varianten?: VariantenGegevens;
  /** Zoals ze in het bestand staat; de app leest haar na (store/controle.ts). */
  controle?: ControleGegevens;
  /** `#include`-bestanden met hun bewaarde kopie; de app leest ze na (store/includes.ts). */
  includes?: unknown[];
  /** De beelden van het blad, nagelezen (bladBeeld.ts). */
  beelden?: Record<string, BladBeeld>;
  /** Requirements: het document van een plan-, oppervlakte-, PvE-, oplever-, quickscan-, Bbl- of energieblad. */
  plan?: Record<string, unknown>;
  oppervlakte?: Record<string, unknown>;
  pve?: Record<string, unknown>;
  oplevering?: Record<string, unknown>;
  quickscan?: Record<string, unknown>;
  bbl?: Record<string, unknown>;
  energie?: Record<string, unknown>;
}

export interface IfcxGelezenProject {
  /** Het pad van de wortel als dat een UUID is; anders afgeleid uit nummer en naam. */
  id: string;
  formaatversie: number;
  naam: string;
  gegevens: Record<string, string>;
  exemplaren: IfcxGelezenBlad[];
  rapport?: unknown;
  verborgen?: { gegevens?: boolean; rapport?: boolean };
  /** Requirements: het attribuut `openaec::calcsheet::bouwplaats` en de bouwplaatsobjecten op volgorde; afwezig zonder bouwmodel. */
  bouwmodel?: { attribuut: Record<string, unknown>; objecten: Record<string, unknown>[] };
  /** Requirements: de normpakketten (`openaec::calcsheet::normpakketten`); afwezig als het project de ingebouwde gebruikt. */
  normpakketten?: unknown;
  /** De rapporten van een project met meer dan één rapport, zoals ze in `openaec::calcsheet::project` staan. */
  rapporten?: unknown;
  /** De gekoppelde 3D-modellen, zoals ze in `openaec::calcsheet::project` staan. */
  modellen?: unknown[];
  /** De aanzichten op die modellen, zoals ze in `openaec::calcsheet::project` staan. */
  aanzichten?: unknown[];
}

const KLASSE_VAN: Record<ElementSoort, string> = { paal: 'IfcPile', fundering: 'IfcFooting', balk: 'IfcBeam' };

/** Een naam voor onder `children`: geen `/`, geen getal alleen (dat husselt de volgorde), en uniek. */
function kindNaam(naam: string, gebruikt: Set<string>): string {
  let basis = naam.normalize('NFKD').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!basis) basis = 'Knoop';
  if (/^[0-9]/.test(basis)) basis = `_${basis}`;
  let kandidaat = basis;
  for (let n = 2; gebruikt.has(kandidaat); n++) kandidaat = `${basis}_${n}`;
  gebruikt.add(kandidaat);
  return kandidaat;
}

function metInhoud(obj: Record<string, string>): Record<string, string> | undefined {
  return Object.keys(obj).length > 0 ? obj : undefined;
}

function pdfBytes(data: string): number {
  const opvulling = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((data.length * 3) / 4) - opvulling);
}

const paren = (r: Record<string, string> | undefined) =>
  Object.entries(r ?? {}).map(([naam, waarde]) => ({ naam, waarde: String(waarde) }));

/** De varianten als attribuut: de eigen waarden van een variant als paren, zoals de invoer. */
function variantenAttribuut(v: VariantenGegevens) {
  return {
    velden: v.velden,
    uitkomsten: v.uitkomsten,
    ...(v.opPapier ? { opPapier: true } : {}),
    ...(v.samenvatting ? { samenvatting: true } : {}),
    ...(v.zoek !== undefined ? { zoek: v.zoek } : {}),
    ...(v.optimalisatie ? { optimalisatie: v.optimalisatie } : {}),
    lijst: v.lijst.map(({ waarden, gezocht, ...r }) => ({ ...r, invoer: paren(waarden), ...(gezocht?.length ? { gezocht } : {}) })),
  };
}

/** De varianten uit een attribuut, met de paren weer als waarden; de app leest ze daarna na. */
function variantenUitAttribuut(x: unknown): VariantenGegevens | undefined {
  const v = x as { lijst?: unknown } | undefined;
  if (!v || typeof v !== 'object' || !Array.isArray(v.lijst)) return undefined;
  return {
    ...(v as VariantenGegevens),
    lijst: v.lijst.map((r) => {
      if (!r || typeof r !== 'object') return r;
      const { invoer, ...rest } = r as { invoer?: unknown };
      return { ...rest, waarden: uitParen(invoer) };
    }) as VariantenGegevens['lijst'],
  };
}

/** De graaf als attribuut: de velden van een node als paren, zoals de invoer van een rekenblad. */
function graafAttribuut(g: GraafGegevens) {
  return {
    versie: g.versie,
    nodes: g.nodes.map(({ invoer, ...n }) => ({ ...n, ...(invoer ? { invoer: paren(invoer) } : {}) })),
    verbindingen: g.verbindingen,
    ...(g.groepen?.length ? { groepen: g.groepen } : {}),
    ...(g.teksten?.length ? { teksten: g.teksten } : {}),
  };
}

/** De graaf uit een attribuut; het model leest hem daarna nog na (leesGraaf). */
function graafUitAttribuut(x: unknown): GraafGegevens | undefined {
  const g = x as { versie?: unknown; nodes?: unknown; verbindingen?: unknown; groepen?: unknown; teksten?: unknown } | undefined;
  if (!g || !Array.isArray(g.nodes)) return undefined;
  return {
    versie: typeof g.versie === 'number' ? g.versie : 1,
    nodes: g.nodes.map((n) => {
      const { invoer, ...rest } = n as Omit<GraafGegevens['nodes'][number], 'invoer'> & { invoer?: unknown };
      return { ...rest, ...(invoer ? { invoer: uitParen(invoer) } : {}) };
    }),
    verbindingen: Array.isArray(g.verbindingen) ? (g.verbindingen as GraafGegevens['verbindingen']) : [],
    ...(Array.isArray(g.groepen) ? { groepen: g.groepen as NonNullable<GraafGegevens['groepen']> } : {}),
    ...(Array.isArray(g.teksten) ? { teksten: g.teksten as NonNullable<GraafGegevens['teksten']> } : {}),
  };
}

/** De antwoorden van FEM Studio als attribuut: op volgorde van de hash, zodat twee keer opslaan gelijk is. */
function toetsingAttribuut(t: Record<string, VastgelegdeToets>) {
  return Object.keys(t).sort().map((hash) => {
    const v = t[hash];
    return {
      hash,
      tool: v.tool,
      datum: v.datum,
      ...(v.herkomst.versie ? { versie: v.herkomst.versie } : {}),
      ...(v.herkomst.sha256 ? { sha256: v.herkomst.sha256 } : {}),
      ...(v.herkomst.schema ? { schema: v.herkomst.schema } : {}),
      verzoek: JSON.stringify(v.verzoek),
      uitkomst: JSON.stringify(v.uitkomst),
    };
  });
}

/** Terug uit het attribuut; een regel met onleesbare JSON valt weg. */
function toetsingUitAttribuut(x: unknown): Record<string, VastgelegdeToets> | undefined {
  if (!Array.isArray(x)) return undefined;
  const ruw: Record<string, unknown> = {};
  for (const r of x) {
    if (!r || typeof r !== 'object' || typeof r.hash !== 'string') continue;
    try {
      ruw[r.hash] = {
        tool: r.tool,
        datum: r.datum,
        herkomst: { versie: r.versie, sha256: r.sha256, schema: r.schema },
        verzoek: JSON.parse(String(r.verzoek)),
        uitkomst: JSON.parse(String(r.uitkomst)),
      };
    } catch {
      // Onleesbaar: dat blok wordt opnieuw getoetst.
    }
  }
  return leesVastgelegdeToetsingen(ruw);
}

/** Maten van een herkend element, in meter: de eenheid van de voorbeelden van buildingSMART. */
function maten(e: HerkendElement): Record<string, number> {
  const uit: Record<string, number> = {};
  if (e.lengte !== undefined) uit[ATTR.lengte] = e.lengte / 1000;
  if (e.breedte !== undefined) uit[ATTR.breedte] = e.breedte / 1000;
  if (e.hoogte !== undefined) uit[ATTR.hoogte] = e.hoogte / 1000;
  return uit;
}

interface ElementInBouw {
  knoop: IfcxKnoop;
  toetsingen: Array<{ ref: string; blad: string; status: UitkomstStatus; uc?: number }>;
}

/** De identiteit waar het document van uitgaat: de eigen id, of afgeleid bij een project zonder. */
export function projectIdVan(invoer: Pick<IfcxProjectInvoer, 'id' | 'naam' | 'gegevens'>): string {
  return leesProjectId(invoer.id) ?? afgeleideProjectId(invoer.naam, invoer.gegevens?.project_nummer);
}

/**
 * Het project als IFCX-document. Twee keer bouwen geeft dezelfde paden, en met
 * dezelfde `id` ook na een andere projectnaam of een ander nummer.
 */
export function bouwProjectIfcx(invoer: IfcxProjectInvoer, opties: IfcGenerationOptions = {}): IfcxBestand {
  const gegevens = invoer.gegevens ?? {};
  const wortel = projectIdVan(invoer);
  const onder = (deel: string) => uuidVan(`${wortel}/${deel}`);

  const bladen = invoer.bladen;
  const formaatversie = invoer.formaatversie ?? 2;

  const data: IfcxKnoop[] = [];
  const herkend = bladen.map((b): Herkenning => (b.templateId === PDF_SOORT ? { elementen: [] } : herken(b.nodes)));

  // ── Ruimtelijke boom ──────────────────────────────────────────────────────
  const siteP = onder('site');
  const gebouwP = onder('gebouw');
  const aantalLagen = Math.max(1, ...herkend.map((h) => h.bouwlagen ?? 1));
  const gebouwhoogte = herkend.map((h) => h.gebouwhoogte).find((x) => x);
  const lagen: Array<{ pad: string; naam: string; peilMm: number; kinderen: Record<string, string>; namen: Set<string> }> = [];
  for (let i = 0; i < aantalLagen; i++) {
    lagen.push({
      pad: onder(`bouwlaag/${i}`),
      naam: i === 0 ? 'Begane grond' : `${i + 1}e bouwlaag`,
      peilMm: gebouwhoogte ? (i * gebouwhoogte) / aantalLagen : i * 3000,
      kinderen: {},
      namen: new Set(),
    });
  }
  const eersteLaag = lagen[0];

  // ── Rekenbladen en elementen ──────────────────────────────────────────────
  const bladenP = onder('rekenbladen');
  const bladKinderen: Record<string, string> = {};
  const bladNamen = new Set<string>();
  const bladKnopen: IfcxKnoop[] = [];
  const elementen = new Map<string, ElementInBouw>();
  const geometrieKnopen: IfcxKnoop[] = [];

  bladen.forEach((blad, i) => {
    const sleutel = blad.id || `blad-${i + 1}`;
    const pad = onder(`blad/${sleutel}`);
    const isPdf = blad.templateId === PDF_SOORT;
    const isSpreadsheet = blad.templateId === SPREADSHEET_SOORT;
    const isMarkdown = blad.templateId === MARKDOWN_SOORT;
    const isGraaf = blad.templateId === GRAAF_SOORT;
    const isTekenblad = blad.templateId === TEKENBLAD_SOORT;
    const isJupyter = blad.templateId === JUPYTER_SOORT;
    const isMarimo = blad.templateId === MARIMO_SOORT;
    const isEisen = blad.templateId === EISEN_SOORT;
    // Een PDF, werkmap, Markdown-tekst, graaf, tekening Jupyter-werkmap of eisenlijst heeft geen rekentekst, geen invoer en geen oordeel.
    // De bladen van de extensie Requirements hebben dat evenmin.
    const reqSoort = requirementsSoort(blad.templateId);
    const isLos = isPdf || isSpreadsheet || isMarkdown || isGraaf || isTekenblad || isJupyter || isMarimo || isEisen || reqSoort !== undefined;
    bladKinderen[kindNaam(`B${String(i + 1).padStart(3, '0')}_${blad.naam}`, bladNamen)] = pad;

    const uitkomst = leesUitkomst(blad.nodes, blad.naam, isLos ? { voldoet: null, uc: null } : blad.resultaat, blad.fout);
    const toetsing = {
      ref: pad,
      blad: blad.naam,
      status: uitkomst.status,
      ...(uitkomst.uc !== undefined ? { uc: uitkomst.uc } : {}),
    };

    const attributes: Record<string, unknown> = {
      [ATTR.klasse]: ifcKlasse('IfcGroup'),
      [ATTR.naam]: blad.naam,
      [ATTR.blad]: {
        id: sleutel,
        volgorde: i,
        templateId: blad.templateId ?? '',
        soort: isPdf ? 'pdf' : isSpreadsheet ? 'spreadsheet' : isMarkdown ? 'markdown' : isGraaf ? 'graaf' : isTekenblad ? 'tekenblad' : isJupyter ? 'jupyter' : isMarimo ? 'marimo' : isEisen ? 'eisen' : reqSoort ?? 'rekenblad',
        ...(blad.module ? { module: blad.module } : {}),
        ...(blad.bronVersie ? { bronVersie: blad.bronVersie } : {}),
        ...(blad.ref ? { ref: blad.ref } : {}),
        ...(blad.ouder ? { ouder: blad.ouder } : {}),
      },
    };
    if (uitkomst.norm) attributes[ATTR.omschrijving] = uitkomst.norm;
    if (!isLos || blad.source) attributes[ATTR.rekentekst] = blad.source ?? '';
    if (!isLos || Object.keys(blad.waarden ?? {}).length > 0) attributes[ATTR.invoer] = paren(blad.waarden);
    if (blad.elementen && blad.elementen.length > 0) attributes[ATTR.elementen] = blad.elementen;
    if (blad.aanzichten && blad.aanzichten.length > 0) attributes[ATTR.aanzichten] = blad.aanzichten;
    if (blad.pdf) {
      attributes[GEDEELD.bestand] = ingeslotenBestand(blad.pdf, 'application/pdf');
      const eigen = {
        ...(blad.pdf.aantekeningen?.length ? { aantekeningen: blad.pdf.aantekeningen } : {}),
        ...(blad.pdf.opPapier === false ? { opPapier: false } : {}),
      };
      if (Object.keys(eigen).length > 0) attributes[ATTR.pdf] = eigen;
    }
    if (blad.xlsx) attributes[GEDEELD.bestand] = ingeslotenBestand(blad.xlsx, XLSX_MEDIATYPE);
    if (blad.md) {
      attributes[ATTR.markdown] = {
        bestandsnaam: blad.md.bestandsnaam,
        mediaType: MARKDOWN_MEDIATYPE,
        grootte: new TextEncoder().encode(blad.md.tekst).length,
        tekst: blad.md.tekst,
        ...(blad.md.beelden ? { beelden: blad.md.beelden } : {}),
        ...(blad.md.koppenUit ? { koppenUit: true } : {}),
        ...(blad.md.koppeling ? { koppeling: blad.md.koppeling } : {}),
      };
    }
    if (blad.graaf) attributes[ATTR.graaf] = graafAttribuut(blad.graaf);
    if (blad.eisen) attributes[ATTR.eisen] = { eisen: blad.eisen.eisen };
    if (blad.tekenvel) attributes[ATTR.tekenvel] = blad.tekenvel;
    if (blad.jupyter) {
      attributes[GEDEELD.bestand] = ingeslotenBestand(blad.jupyter, ZIP_MEDIATYPE);
      attributes[ATTR.jupyter] = {
        metCode: blad.jupyter.metCode,
        ...(blad.jupyter.automatisch ? { automatisch: true } : {}),
      };
    }
    if (blad.marimo) {
      attributes[ATTR.marimo] = {
        bestandsnaam: blad.marimo.bestandsnaam,
        code: blad.marimo.code,
        metCode: blad.marimo.metCode,
        uitvoer: JSON.stringify(blad.marimo.uitvoer),
      };
    }
    if (blad.toetsingen && Object.keys(blad.toetsingen).length > 0) attributes[ATTR.toetsing] = toetsingAttribuut(blad.toetsingen);
    if (blad.varianten) attributes[ATTR.varianten] = variantenAttribuut(blad.varianten);
    if (blad.controle && blad.controle.registraties.length > 0) attributes[ATTR.controle] = blad.controle;
    if (blad.includes && blad.includes.length > 0) attributes[ATTR.includes] = blad.includes;
    const beelden = bladBeeldenVoorBestand(blad.beelden);
    if (beelden) attributes[ATTR.beelden] = beelden;
    for (const veld of REQUIREMENTS_VELDEN) {
      const document = blad[veld];
      if (document) attributes[ATTR[veld]] = document;
    }
    attributes[ATTR.uitkomst] = uitkomst;

    // Figuren: de tekeningen en 3D-beelden staan ook in de rekentekst; hier zijn ze als zodanig te vinden.
    const figuurKinderen: Record<string, string> = {};
    const figuurNamen = new Set<string>();
    for (const figuur of leesFiguren(blad.nodes)) {
      const figuurPad = uuidVan(`${pad}/figuur/${figuur.volgnummer}`);
      figuurKinderen[kindNaam(`Figuur_${figuur.volgnummer}`, figuurNamen)] = figuurPad;
      bladKnopen.push({
        path: figuurPad,
        attributes: {
          [ATTR.naam]: figuur.kop ?? `Figuur ${figuur.volgnummer}`,
          [ATTR.figuur]: figuur,
        },
      });
    }

    // Kosten: elk `@kosten`-blok als begroting (IfcCostSchedule) met een post per regel (IfcCostItem).
    // Afgeleid, zoals de uitkomst: de app rekent bij het openen opnieuw uit de rekentekst.
    for (const kosten of leesKosten(blad.nodes)) {
      const kostenPad = uuidVan(`${pad}/kosten/${kosten.symbool}`);
      const postKinderen: Record<string, string> = {};
      const postNamen = new Set<string>();
      for (const post of kosten.posten) {
        const postPad = uuidVan(`${pad}/kosten/${kosten.symbool}/${post.volgnummer}`);
        postKinderen[kindNaam(`Post_${post.volgnummer}`, postNamen)] = postPad;
        const { omschrijving, hoeveelheid, eenheid, prijs, bedrag, ...waarde } = post;
        const hoeveelheidPad = uuidVan(`${postPad}/hoeveelheid`);
        bladKnopen.push({
          path: postPad,
          children: { Hoeveelheid: hoeveelheidPad },
          attributes: {
            [ATTR.klasse]: ifcKlasse('IfcCostItem'),
            [ATTR.naam]: omschrijving,
            [GEDEELD.post]: {
              quantity: hoeveelheidPad, rate: prijs, unit: `EUR/${eenheid}`, total: bedrag, currency: 'EUR',
              status: 'berekend', assumption: `Prijs uit het rekenblad ${blad.naam}`,
            },
            [ATTR.kostenpost]: waarde,
          },
        }, {
          path: hoeveelheidPad,
          attributes: {
            [ATTR.naam]: omschrijving,
            [GEDEELD.hoeveelheid]: { name: omschrijving, value: hoeveelheid, unit: eenheid, formula: post.naam, status: 'berekend' },
          },
        });
      }
      figuurKinderen[kindNaam(`Kosten_${kosten.symbool}`, figuurNamen)] = kostenPad;
      const begroting: IfcxKnoop = {
        path: kostenPad,
        attributes: {
          [ATTR.klasse]: ifcKlasse('IfcCostSchedule'),
          [ATTR.naam]: kosten.naam,
          [ATTR.kosten]: { symbool: kosten.symbool, totaal: kosten.totaal, valuta: 'EUR', ...kosten.perSoort },
        },
      };
      if (Object.keys(postKinderen).length > 0) begroting.children = postKinderen;
      bladKnopen.push(begroting);
    }

    const knoop: IfcxKnoop = { path: pad, attributes };
    if (Object.keys(figuurKinderen).length > 0) knoop.children = figuurKinderen;
    bladKnopen.push(knoop);

    // Elementen: aangewezen door de constructeur, anders herkend aan de variabelenamen.
    const soorten = herkend[i].elementen;
    const gekoppeld = blad.elementen ?? [];
    if (gekoppeld.length > 0) {
      const soort = soorten[0];
      for (const ref of gekoppeld) {
        const elementPad = padVanElement(ref.id);
        voegElementToe(elementPad, ref.naam || blad.naam, soort, {
          bron: 'gekoppeld',
          ...(soort ? { soort: soort.soort } : {}),
          bronId: ref.id,
          ...(ref.naam ? { bronNaam: ref.naam } : {}),
        }, toetsing);
      }
    } else {
      soorten.forEach((soort) => {
        const elementNaam = soorten.length > 1 ? `${blad.naam} (${soort.soort})` : blad.naam;
        voegElementToe(uuidVan(`${pad}/element/${soort.soort}`), elementNaam, soort, {
          bron: 'herkend',
          soort: soort.soort,
        }, toetsing);
      });
    }

    // Geometrie van het blad: onder de bouwlaag, en elk element erin verwijst naar zijn toetsing.
    const geometrie = (blad.geometrie ?? []).map((k) => (k.attributes ? { ...k, attributes: huidigeAttributen(k.attributes) } : k));
    // Wortels: waar binnen dit blad niets naar wijst, ook niet met `inherits`.
    const kinderen = new Set(
      geometrie.flatMap((k) => [...Object.values(k.children ?? {}), ...Object.values(k.inherits ?? {})]).filter((x): x is string => typeof x === 'string'),
    );
    for (const k of geometrie) {
      const klasse = k.attributes?.[ATTR.klasse] as { code?: unknown; uri?: unknown } | undefined;
      const kopie: IfcxKnoop = klasse
        ? {
            ...k,
            attributes: {
              ...k.attributes,
              // Het schema van `bsi::ifc::class` eist ook de uri.
              ...(typeof klasse.code === 'string' && typeof klasse.uri !== 'string' ? { [ATTR.klasse]: ifcKlasse(klasse.code) } : {}),
              [ATTR.element]: mengToetsing(k.attributes?.[ATTR.element], toetsing),
            },
          }
        : k;
      geometrieKnopen.push(kopie);
      if (!kinderen.has(k.path)) {
        const naam = k.attributes?.[ATTR.naam];
        eersteLaag.kinderen[kindNaam(typeof naam === 'string' ? naam : blad.naam, eersteLaag.namen)] = k.path;
      }
    }
  });

  function voegElementToe(
    pad: string,
    naam: string,
    soort: HerkendElement | undefined,
    herkomst: Record<string, unknown>,
    toetsing: ElementInBouw['toetsingen'][number],
  ) {
    let e = elementen.get(pad);
    if (!e) {
      e = {
        knoop: {
          path: pad,
          attributes: {
            [ATTR.klasse]: ifcKlasse(soort ? KLASSE_VAN[soort.soort] : 'IfcBuildingElementProxy'),
            [ATTR.naam]: naam,
            ...(soort ? maten(soort) : {}),
            [ATTR.element]: herkomst,
          },
        },
        toetsingen: [],
      };
      elementen.set(pad, e);
      eersteLaag.kinderen[kindNaam(naam, eersteLaag.namen)] = pad;
    }
    e.toetsingen.push(toetsing);
  }

  // ── Knopen op een rij ─────────────────────────────────────────────────────
  const projectKinderen: Record<string, string> = { Site: siteP, Rekenbladen: bladenP };
  const rapportP = onder('rapport');
  const heeftRapport = invoer.rapport !== undefined && invoer.rapport !== null;
  if (heeftRapport) projectKinderen.Constructierapport = rapportP;

  data.push({
    path: wortel,
    children: projectKinderen,
    attributes: {
      [ATTR.klasse]: ifcKlasse('IfcProject'),
      [ATTR.naam]: invoer.naam,
      [ATTR.project]: {
        formaatversie,
        gegevens: paren(gegevens),
        ...(invoer.verborgen && Object.values(invoer.verborgen).some(Boolean) ? { verborgen: schoonVerborgen(invoer.verborgen) } : {}),
        ...(invoer.rapporten ? { rapporten: invoer.rapporten } : {}),
        ...(invoer.modellen?.length ? { modellen: invoer.modellen } : {}),
        ...(invoer.aanzichten?.length ? { aanzichten: invoer.aanzichten } : {}),
      },
      [GEDEELD.project]: projectMetadata(invoer.naam, gegevens),
      ...(invoer.normpakketten !== undefined && invoer.normpakketten !== null ? { [ATTR.normpakketten]: invoer.normpakketten } : {}),
    },
  });
  // Requirements: het bouwmodel als knoop Bouwplaats onder de site, met de bouwplaatsobjecten als kinderen.
  const siteKinderen: Record<string, string> = { Gebouw: gebouwP };
  if (invoer.bouwmodel) {
    const bouwplaatsP = onder('bouwplaats');
    siteKinderen.Bouwplaats = bouwplaatsP;
    data.push({
      path: bouwplaatsP,
      ...(Object.keys(invoer.bouwmodel.kinderen).length > 0 ? { children: invoer.bouwmodel.kinderen } : {}),
      attributes: { [ATTR.naam]: 'Bouwplaats', [ATTR.bouwplaats]: invoer.bouwmodel.attribuut },
    });
    data.push(...invoer.bouwmodel.knopen);
  }
  data.push({
    path: siteP,
    children: siteKinderen,
    attributes: { [ATTR.klasse]: ifcKlasse('IfcSite'), [ATTR.naam]: 'Site' },
  });
  const laagKinderen: Record<string, string> = {};
  const laagNamen = new Set<string>();
  for (const l of lagen) laagKinderen[kindNaam(l.naam, laagNamen)] = l.pad;
  data.push({
    path: gebouwP,
    children: laagKinderen,
    attributes: { [ATTR.klasse]: ifcKlasse('IfcBuilding'), [ATTR.naam]: 'Hoofdgebouw' },
  });
  for (const l of lagen) {
    const knoop: IfcxKnoop = {
      path: l.pad,
      attributes: { [ATTR.klasse]: ifcKlasse('IfcBuildingStorey'), [ATTR.naam]: l.naam, [ATTR.peil]: l.peilMm / 1000 },
    };
    const kinderen = metInhoud(l.kinderen);
    if (kinderen) knoop.children = kinderen;
    data.push(knoop);
  }
  for (const { knoop, toetsingen } of elementen.values()) {
    data.push({
      ...knoop,
      attributes: {
        ...knoop.attributes,
        [ATTR.element]: { ...(knoop.attributes?.[ATTR.element] as object), toetsingen },
      },
    });
  }
  data.push(...geometrieKnopen);

  const bladenKnoop: IfcxKnoop = { path: bladenP, attributes: { [ATTR.naam]: 'Rekenbladen' } };
  const bk = metInhoud(bladKinderen);
  if (bk) bladenKnoop.children = bk;
  data.push(bladenKnoop);
  data.push(...bladKnopen);

  if (heeftRapport) {
    const titel = (invoer.rapport as { titel?: unknown }).titel;
    // De belastingen uit hoofdstuk 5 als eigen objecten onder het rapport.
    const lasten = (invoer.belastingen ?? []).filter((b) => b.symbool && Number.isFinite(b.waarde));
    const lastNamen = new Set<string>();
    const lastKinderen: Record<string, string> = {};
    const lastKnopen: IfcxKnoop[] = lasten.map((b) => {
      const path = uuidVan(`${rapportP}/belasting/${b.symbool}`);
      lastKinderen[kindNaam(b.symbool, lastNamen)] = path;
      return {
        path,
        attributes: {
          [ATTR.naam]: b.naam || b.symbool,
          [ATTR.belasting]: { symbool: b.symbool, soort: b.soort, waarde: b.waarde, eenheid: b.eenheid },
        },
      };
    });
    const rapportKnoop: IfcxKnoop = {
      path: rapportP,
      attributes: {
        [ATTR.naam]: typeof titel === 'string' && titel ? titel : 'Constructierapport',
        [ATTR.rapport]: invoer.rapport,
      },
    };
    const lk = metInhoud(lastKinderen);
    if (lk) rapportKnoop.children = lk;
    data.push(rapportKnoop, ...lastKnopen);
  }

  // ── Schema's: de eigen, plus een beschrijving voor wat van buiten komt ────
  const schemas: Record<string, IfcxSchema> = {};
  const gebruikt = new Set<string>();
  for (const k of data) for (const a of Object.keys(k.attributes ?? {})) gebruikt.add(a);
  for (const a of Object.keys(OCSS_SCHEMAS)) if (gebruikt.has(a)) schemas[a] = OCSS_SCHEMAS[a];
  for (const k of data) {
    for (const [a, w] of Object.entries(k.attributes ?? {})) {
      if (!schemas[a] && !isGeimporteerd(a)) schemas[a] = { value: beschrijfWaarde(w) };
    }
  }

  return {
    header: {
      id: `ocss:project:${wortel}`,
      ifcxVersion: IFCX_VERSIE,
      dataVersion: `${formaatversie}.0.0`,
      author: opties.author ?? (gegevens.constructeur || APP_NAAM),
      timestamp: opties.timestamp ?? new Date().toISOString(),
    },
    imports: importsVoor(gebruikt),
    schemas,
    data,
  };
}

/** Een bestand in het project: het gedeelde begrip, met de inhoud als base64. */
function ingeslotenBestand(b: { bestandsnaam: string; data: string }, mediaType: string) {
  return { encoding: 'base64', fileName: b.bestandsnaam, mediaType, byteLength: pdfBytes(b.data), data: b.data };
}

/** De projectgegevens die andere programma's ook kennen, voor zover ingevuld. */
function projectMetadata(naam: string, gegevens: Readonly<Record<string, string>>): Record<string, string> {
  const velden = { name: naam, number: gegevens.project_nummer, client: gegevens.opdrachtgever, author: gegevens.constructeur };
  return Object.fromEntries(Object.entries(velden).filter((v): v is [string, string] => !!v[1]));
}

function schoonVerborgen(v: { gegevens?: boolean; rapport?: boolean }) {
  return { ...(v.gegevens ? { gegevens: true } : {}), ...(v.rapport ? { rapport: true } : {}) };
}

function mengToetsing(bestaand: unknown, toetsing: ElementInBouw['toetsingen'][number]) {
  const e = (bestaand && typeof bestaand === 'object' ? bestaand : {}) as { bron?: string; toetsingen?: unknown[] };
  return { ...e, bron: e.bron ?? 'geometrie', toetsingen: [...(e.toetsingen ?? []), toetsing] };
}

// ── Lezen ───────────────────────────────────────────────────────────────────

/**
 * Knopen met hetzelfde pad samengevoegd, de laatste wint per attribuut: zoals
 * IFCX ze samenstelt. Zelf schrijven we elk pad één keer, maar een bestand kan
 * met een ander gereedschap zijn aangevuld.
 */
export function platteKnopen(data: readonly IfcxKnoop[]): Map<string, IfcxKnoop> {
  const uit = new Map<string, IfcxKnoop>();
  for (const k of data) {
    const hier = uit.get(k.path);
    if (!hier) {
      uit.set(k.path, { ...k, children: { ...k.children }, inherits: { ...k.inherits }, attributes: { ...k.attributes } });
      continue;
    }
    Object.assign(hier.children!, k.children);
    Object.assign(hier.inherits!, k.inherits);
    Object.assign(hier.attributes!, k.attributes);
  }
  return uit;
}

/** Is dit een projectbestand van dit programma in het IFCX-formaat? */
export function isProjectIfcx(x: unknown): x is IfcxBestand {
  if (!x || typeof x !== 'object') return false;
  const d = x as Partial<IfcxBestand>;
  return typeof d.header?.ifcxVersion === 'string' && Array.isArray(d.data) &&
    d.data.some((k) => k && typeof k === 'object' &&
      (Object.keys(k.attributes ?? {}).some((a) => huidigeNaam(a) === ATTR.project)));
}

/** Een bestand van een oudere versie draagt oude namen; opnieuw opslaan schrijft de huidige. */
function metHuidigeNaamruimte(doc: IfcxBestand): IfcxBestand {
  return { ...doc, data: doc.data.map((k) => (k.attributes ? { ...k, attributes: huidigeAttributen(k.attributes) } : k)) };
}

/** Is dit een IFCX-document, ongeacht van wie? */
export function isIfcxBestand(x: unknown): boolean {
  if (!x || typeof x !== 'object') return false;
  const d = x as Partial<IfcxBestand>;
  return typeof d.header?.ifcxVersion === 'string' && Array.isArray(d.data);
}

function tekstVan(x: unknown): string {
  return typeof x === 'string' ? x : '';
}

function uitParen(x: unknown): Record<string, string> {
  if (!Array.isArray(x)) return {};
  return Object.fromEntries(
    x.filter((p) => p && typeof p === 'object' && typeof p.naam === 'string')
      .map((p) => [p.naam as string, typeof p.waarde === 'string' ? p.waarde : String(p.waarde ?? '')]),
  );
}

/**
 * Het bestand van een PDF-, werkmap- of Jupyterblad. Tot en met 2026.52 stond de inhoud in
 * het eigen attribuut (`oud`), met Nederlandse veldnamen.
 */
function leesBestand(attributen: Record<string, unknown>, isSoort: boolean, oud: string): { bestandsnaam: string; data: string } | undefined {
  const eigen = attributen[oud] as { bestandsnaam?: unknown; data?: unknown } | undefined;
  if (typeof eigen?.data === 'string') return { bestandsnaam: tekstVan(eigen.bestandsnaam), data: eigen.data };
  const gedeeld = attributen[GEDEELD.bestand] as { fileName?: unknown; data?: unknown } | undefined;
  return isSoort && typeof gedeeld?.data === 'string' ? { bestandsnaam: tekstVan(gedeeld.fileName), data: gedeeld.data } : undefined;
}

/** Leest de inhoud van een project terug. Afgeleide gegevens blijven liggen: die rekent de app zelf. */
export function leesProjectIfcx(doc: IfcxBestand): IfcxGelezenProject {
  const knopen = [...platteKnopen(metHuidigeNaamruimte(doc).data).values()];
  const wortel = knopen.find((k) => k.attributes?.[ATTR.project]);
  if (!wortel) throw new Error('Dit IFCX-bestand bevat geen project van deze app.');
  const project = wortel.attributes![ATTR.project] as { formaatversie?: unknown; gegevens?: unknown; verborgen?: unknown; rapporten?: unknown; modellen?: unknown; aanzichten?: unknown };

  const bladKnopen = knopen.filter((k) => k.attributes?.[ATTR.blad]);
  bladKnopen.sort((a, b) => {
    const va = (a.attributes![ATTR.blad] as { volgorde?: number }).volgorde ?? 0;
    const vb = (b.attributes![ATTR.blad] as { volgorde?: number }).volgorde ?? 0;
    return va - vb;
  });

  const exemplaren = bladKnopen.map((k): IfcxGelezenBlad => {
    const a = k.attributes!;
    const b = a[ATTR.blad] as { id?: unknown; templateId?: unknown; bronVersie?: unknown; ref?: unknown; ouder?: unknown };
    const pdf = leesBestand(a, b.templateId === PDF_SOORT, ATTR.pdf);
    const pdfEigen = a[ATTR.pdf] as { aantekeningen?: unknown; opPapier?: unknown } | undefined;
    const xlsx = leesBestand(a, b.templateId === SPREADSHEET_SOORT, `${EIGEN_NAAMRUIMTE}blad::xlsx`);
    const md = a[ATTR.markdown] as { bestandsnaam?: unknown; tekst?: unknown; beelden?: unknown; koppenUit?: unknown; koppeling?: unknown } | undefined;
    const graaf = graafUitAttribuut(a[ATTR.graaf]);
    const eisen = a[ATTR.eisen] as { eisen?: unknown } | undefined;
    const tekenvel = a[ATTR.tekenvel];
    const jupyter = leesBestand(a, b.templateId === JUPYTER_SOORT, ATTR.jupyter);
    const jupyterEigen = a[ATTR.jupyter] as { metCode?: unknown; automatisch?: unknown } | undefined;
    const marimo = a[ATTR.marimo] as { bestandsnaam?: unknown; code?: unknown; metCode?: unknown; uitvoer?: unknown } | undefined;
    const blad: IfcxGelezenBlad = {
      id: tekstVan(b.id),
      naam: tekstVan(a[ATTR.naam]),
      templateId: tekstVan(b.templateId),
      source: tekstVan(a[ATTR.rekentekst]),
      waarden: uitParen(a[ATTR.invoer]),
      elementen: Array.isArray(a[ATTR.elementen]) ? (a[ATTR.elementen] as ElementRef[]) : [],
    };
    if (typeof b.bronVersie === 'string') blad.bronVersie = b.bronVersie;
    if (Array.isArray(a[ATTR.aanzichten])) blad.aanzichten = (a[ATTR.aanzichten] as unknown[]).filter((x): x is string => typeof x === 'string');
    if (typeof b.ref === 'string' && /^[A-Za-z0-9_]+$/.test(b.ref)) blad.ref = b.ref;
    if (typeof b.ouder === 'string' && /^[A-Za-z0-9_]+$/.test(b.ouder)) blad.ouder = b.ouder;
    if (pdf) {
      blad.pdf = {
        ...pdf,
        ...(Array.isArray(pdfEigen?.aantekeningen) ? { aantekeningen: pdfEigen.aantekeningen } : {}),
        ...(pdfEigen?.opPapier === false ? { opPapier: false } : {}),
      };
    }
    if (xlsx) blad.xlsx = xlsx;
    if (md && typeof md.tekst === 'string') {
      blad.md = {
        bestandsnaam: tekstVan(md.bestandsnaam),
        tekst: md.tekst,
        ...(md.beelden && typeof md.beelden === 'object' ? { beelden: md.beelden as Record<string, string> } : {}),
        ...(md.koppenUit === true ? { koppenUit: true } : {}),
        ...(md.koppeling && typeof md.koppeling === 'object' && !Array.isArray(md.koppeling) ? { koppeling: md.koppeling } : {}),
      };
    }
    if (graaf) blad.graaf = graaf;
    if (eisen && Array.isArray(eisen.eisen)) blad.eisen = { eisen: eisen.eisen as EisenGegevens['eisen'] };
    if (tekenvel && typeof tekenvel === 'object' && !Array.isArray(tekenvel)) blad.tekenvel = tekenvel as Record<string, unknown>;
    if (jupyter) {
      blad.jupyter = {
        ...jupyter,
        metCode: jupyterEigen?.metCode !== false,
        ...(jupyterEigen?.automatisch === true ? { automatisch: true } : {}),
      };
    }
    if (marimo && typeof marimo.code === 'string') {
      let uitvoer: string[] = [];
      try {
        const lijst: unknown = JSON.parse(tekstVan(marimo.uitvoer) || '[]');
        if (Array.isArray(lijst)) uitvoer = lijst.filter((u): u is string => typeof u === 'string');
      } catch {
        // Onleesbare uitvoer: het notebook zelf is er nog, en rekent hem opnieuw uit.
      }
      blad.marimo = { bestandsnaam: tekstVan(marimo.bestandsnaam), code: marimo.code, metCode: marimo.metCode !== false, uitvoer };
    }
    const toetsingen = toetsingUitAttribuut(a[ATTR.toetsing]);
    if (toetsingen) blad.toetsingen = toetsingen;
    const varianten = variantenUitAttribuut(a[ATTR.varianten]);
    if (varianten) blad.varianten = varianten;
    const controle = a[ATTR.controle] as { registraties?: unknown } | undefined;
    if (controle && typeof controle === 'object' && Array.isArray(controle.registraties)) blad.controle = controle as ControleGegevens;
    if (Array.isArray(a[ATTR.includes])) blad.includes = a[ATTR.includes] as unknown[];
    const beelden = leesBladBeelden(a[ATTR.beelden]);
    if (beelden) blad.beelden = beelden;
    for (const veld of REQUIREMENTS_VELDEN) {
      const document = a[ATTR[veld]];
      if (document && typeof document === 'object' && !Array.isArray(document)) blad[veld] = document as Record<string, unknown>;
    }
    return blad;
  });

  const rapportKnoop = knopen.find((k) => k.attributes?.[ATTR.rapport]);
  const naam = tekstVan(wortel.attributes![ATTR.naam]);
  const gegevens = uitParen(project.gegevens);
  const uit: IfcxGelezenProject = {
    // Het pad van de wortel is de identiteit. Een bestand van vóór de eigen id heeft
    // daar de afgeleide wortel staan: die wordt zo zijn id, met dezelfde paden.
    id: isUuid(wortel.path) ? wortel.path : afgeleideProjectId(naam, gegevens.project_nummer),
    formaatversie: typeof project.formaatversie === 'number' ? project.formaatversie : 2,
    naam,
    gegevens,
    exemplaren,
  };
  if (rapportKnoop) uit.rapport = rapportKnoop.attributes![ATTR.rapport];
  if (project.verborgen && typeof project.verborgen === 'object') uit.verborgen = project.verborgen as IfcxGelezenProject['verborgen'];
  // Requirements. Bestanden uit de losse Requirements-app gebruiken `openaec::calcsheet::normen` en `openaec::calcsheet::model`.
  const normpakketten = wortel.attributes![ATTR.normpakketten] ?? wortel.attributes![REQUIREMENTS_OUD.normen];
  if (normpakketten !== undefined && normpakketten !== null) uit.normpakketten = normpakketten;
  const bouwplaatsKnoop = knopen.find((k) => k.attributes?.[ATTR.bouwplaats] ?? k.attributes?.[REQUIREMENTS_OUD.model]);
  if (bouwplaatsKnoop) {
    const ba = bouwplaatsKnoop.attributes!;
    const attribuut = (ba[ATTR.bouwplaats] ?? ba[REQUIREMENTS_OUD.model]) as Record<string, unknown>;
    const objecten: Record<string, unknown>[] = [];
    for (const kindPad of Object.values(bouwplaatsKnoop.children ?? {})) {
      const kind = knopen.find((k) => k.path === kindPad);
      const o = kind?.attributes?.[ATTR.bouwplaatsObject];
      if (!o || typeof o !== 'object' || Array.isArray(o)) continue;
      const obj = { ...(o as Record<string, unknown>) };
      // Eigenschappen staan als paren in het bestand; de app werkt met een object.
      if (Array.isArray(obj.eigenschappen)) {
        obj.eigenschappen = Object.fromEntries(
          (obj.eigenschappen as Array<{ naam?: unknown; waarde?: unknown }>)
            .filter((p) => p && typeof p.naam === 'string')
            .map((p) => [p.naam as string, p.waarde]),
        );
      }
      const objNaam = kind?.attributes?.[ATTR.naam];
      if (typeof objNaam === 'string') obj.naam = objNaam;
      objecten.push(obj);
    }
    uit.bouwmodel = { attribuut: attribuut && typeof attribuut === 'object' ? attribuut : {}, objecten };
  }
  if (project.rapporten && typeof project.rapporten === 'object') uit.rapporten = project.rapporten;
  if (Array.isArray(project.modellen)) uit.modellen = project.modellen;
  if (Array.isArray(project.aanzichten)) uit.aanzichten = project.aanzichten;
  return uit;
}

/** De attribuutnamen van Requirements-bestanden uit de losse app, alleen nog om te lezen. */
const REQUIREMENTS_OUD = {
  normen: 'openaec::calcsheet::normen',
  model: 'openaec::calcsheet::model',
} as const;
