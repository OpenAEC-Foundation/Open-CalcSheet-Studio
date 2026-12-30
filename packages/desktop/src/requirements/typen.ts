/**
 * De typen van de Requirements-kern (crates/ors-core), zoals ze als JSON uit de
 * WebAssembly-kern komen. Alleen typen: de logica staat in Rust.
 */

export type Toepassing = "ja" | "nee" | "onbekend";
export type VeldSoort = "tekst" | "langetekst" | "getal" | "keuze" | "datum";
export type ComponentStatus = "open" | "voorstel" | "concept" | "gecontroleerd" | "definitief";
export type PlanStatus = "concept" | "ter_beoordeling" | "definitief" | "ingediend";
export type Herkomst = "bibliotheek" | "regel" | "ai" | "gebruiker";

export interface VeldDef {
  id: string;
  label: string;
  soort: VeldSoort;
  eenheid?: string;
  opties?: string[];
  verplicht: boolean;
  vraag: string;
  uit?: string;
}

export interface Voorwaarde {
  feit?: string;
  gegeven?: string;
  klasse?: string;
  groter_dan?: number;
  kleiner_dan?: number;
  is?: boolean | string;
  gelijk?: string;
}

export interface RisicoDef {
  fase: string;
  categorie: string;
  gevaar: string;
  maatregel_ontwerp: string;
  restrisico: string;
}

export interface Sectie {
  id: string;
  titel: string;
  inleiding?: string;
  tabel?: string;
}

export interface Bron {
  code: string;
  titel: string;
  url: string;
}

export interface ComponentDef {
  id: string;
  sectie: string;
  titel: string;
  tekst: string;
  bron?: string;
  standaard: Toepassing;
  tags?: string[];
  bouwplaats?: string[];
  ifc?: string[];
  wanneer?: Voorwaarde[];
  velden?: VeldDef[];
  risico?: RisicoDef;
}

export interface PlanBibliotheek {
  id: string;
  naam: string;
  versie: string;
  omschrijving: string;
  bronnen: Bron[];
  secties: Sectie[];
  componenten: ComponentDef[];
}

export interface BibliotheekKop {
  id: string;
  naam: string;
  versie: string;
  omschrijving: string;
  componenten: number;
}

export interface PlanComponent {
  id: string;
  sectie: string;
  titel: string;
  tekst: string;
  toepassing: Toepassing;
  reden: string;
  handmatig: boolean;
  waarden: Record<string, string>;
  uitwerking?: string;
  verantwoordelijke: string;
  status: ComponentStatus;
  herkomst: Herkomst;
  koppelingen: string[];
  eigen: boolean;
  velden: VeldDef[];
  risico?: RisicoDef;
  bron?: string;
  tags: string[];
  bouwplaats: string[];
  ifc: string[];
  wanneer: Voorwaarde[];
  /** Aanvullende bepalingen van de bestekschrijver. */
  bepalingen?: GekozenBepaling[];
  /** Referentieproducten van de bestekschrijver. */
  producten?: Product[];
}

export interface Revisie {
  versie: string;
  datum: string;
  omschrijving: string;
}

export interface PlanDocument {
  bibliotheek: string;
  bibliotheekVersie: string;
  status: PlanStatus;
  revisies: Revisie[];
  secties: Sectie[];
  componenten: PlanComponent[];
}

export interface Bouwlaag {
  naam: string;
  peil: number;
}

/** Feiten over het bouwwerk; de namen zijn die van de bibliotheken (`feit:hoogte_m`). */
export interface Feiten {
  heeft_model: boolean;
  hoogte_m: number;
  bouwlagen: number;
  kelder: boolean;
  footprint_m2: number;
  /** Het omhullende vlak van de nieuwe delen, als het model nieuw en bestaand onderscheidt. */
  footprint_nieuw_m2?: number;
  lengte_m: number;
  breedte_m: number;
  max_element_lengte_m: number;
  dakranden: number;
  vloersparingen: number;
  klassen: Record<string, number>;
  contour: [number, number][];
  bouwlagen_lijst: Bouwlaag[];
}

export interface IfcElement {
  globalId: string;
  klasse: string;
  typeEnum?: string | null;
  naam: string;
  bouwlaag?: string | null;
  /** Omhullende doos in wereldcoördinaten: x, y horizontaal, z omhoog, meter. */
  min: [number, number, number];
  max: [number, number, number];
  host?: string | null;
  gevuld?: boolean;
  /** Maten die het model zelf meegeeft (Qto): lengte m, oppervlakte m², volume m³. */
  hoeveelheden?: { lengte?: number; oppervlakte?: number; volume?: number };
  /** Materiaalnamen, bij lagen van buiten naar binnen. */
  materialen?: string[];
  /** IsExternal, LoadBearing, FireRating, ThermalTransmittance, AcousticRating, Reference uit Pset_…Common. */
  eigenschappen?: Record<string, string>;
  typeNaam?: string;
}

export interface Context {
  gegevens: Record<string, string>;
  feiten?: Feiten | null;
}

export interface Vraag {
  id: string;
  tekst: string;
  component?: string;
  veld?: string;
  gegeven?: string;
  soort: VeldSoort;
  opties?: string[];
}

export interface Melding {
  niveau: "fout" | "waarschuwing" | "info";
  tekst: string;
  component?: string;
}

export interface Eigenschap {
  id: string;
  label: string;
  eenheid: string;
  standaard: number;
}

export interface ObjectSoort {
  id: string;
  naam: string;
  vorm: "kraan" | "blok" | "cilinder" | "vlak" | "lijn" | "punt";
  ifc_klasse: string;
  ifc_type: string;
  kleur: string;
  omschrijving: string;
  eigenschappen: Eigenschap[];
}

export interface BouwplaatsObject {
  id: string;
  soort: string;
  naam: string;
  x: number;
  y: number;
  z: number;
  /** Graden, tegen de klok in vanaf de x-as. */
  rotatie: number;
  fase: string;
  eigenschappen: Record<string, number>;
  punten: [number, number][];
}

export interface Bouwplaats {
  objecten: BouwplaatsObject[];
  bouwhoogteM?: number;
  contour?: [number, number][];
  fasen?: string[];
}

export interface KraanAnalyse {
  id: string;
  straalM: number;
  contragiekM: number;
  hijshoogteM: number;
  hijszoneM: number;
  bvzHijsM: number | null;
  hijsgebiedM: number | null;
  omhullendeM: number | null;
  langsGevel: boolean;
}

export interface Analyse {
  bouwhoogteM: number | null;
  bvzM: number | null;
  bron: string;
  contour: [number, number][];
  bvzContour: [number, number][];
  kranen: KraanAnalyse[];
  meldingen: Melding[];
}

export interface Beantwoord {
  plan: PlanDocument | null;
  gegevens: Record<string, string>;
}

// ── Oppervlakteberekening ───────────────────────────────────────────────────

/** Soort ruimte voor de oppervlaktematen; zie crates/ors-core/src/oppervlakte.rs. */
export type RuimteCategorie =
  | "verblijf"
  | "functioneel"
  | "verkeer"
  | "technisch"
  | "gemeenschappelijk"
  | "buitenruimte"
  | "externe_berging"
  | "schacht"
  | "liftschacht"
  | "vide"
  | "onbekend";

export interface Ruimte {
  id: string;
  naam: string;
  bouwlaag: string;
  /** Gebruiksfunctie, zoals woonfunctie of kantoorfunctie. */
  functie: string;
  /** Verblijfsobject of gebruikseenheid, zoals "Woning A". */
  object: string;
  categorie: RuimteCategorie;
  /** Vloeroppervlak van de ruimte, m². */
  oppervlakteM2: number;
  /** Deel van de ruimte met een vrije hoogte onder de grens (standaard 1,5 m), m². */
  laagM2: number;
  hoogteM?: number;
  bron: "qto" | "geometrie" | "handmatig";
  globalId?: string;
  /** Vloer als driehoeken in het grondvlak, voor de oppervlaktetekening. */
  vlak?: [number, number][][];
  /** Velden die de gebruiker zelf zette; een nieuwe import laat ze staan. */
  eigen: string[];
  /** Kwam uit het model maar zat niet meer in de laatste import; telt niet mee. */
  vervallen?: boolean;
}

export interface OppervlakteBouwlaag {
  naam: string;
  peil: number | null;
  bvoM2: number | null;
  bvoBron: "vloeren" | "handmatig" | "geen";
}

export interface OppervlakteDocument {
  ruimten: Ruimte[];
  bouwlagen: OppervlakteBouwlaag[];
  status: PlanStatus;
  revisies: Revisie[];
}

export interface OppervlakteTotalen {
  bvoM2: number | null;
  goM2: number;
  nvoM2: number;
  vvoM2: number;
  verblijfM2: number;
  verkeerM2: number;
  technischM2: number;
  buitenruimteM2: number;
  externeBergingM2: number;
  uitgeslotenM2: number;
  /** GO afgerond zoals IPLO aangeeft. */
  goAfgerondM2: number;
  /** Alleen per object: BAG-oppervlakte (hele m², minimaal 1). */
  bagM2?: number;
}

export interface Meetregels {
  minHoogteM: number;
  schachtGrensM2: number;
  videGrensM2: number;
  bron: string;
}

export interface OppervlakteGroep extends OppervlakteTotalen {
  naam: string;
  ruimten: number;
}

export interface OppervlakteUitkomst {
  totaal: OppervlakteTotalen;
  perBouwlaag: OppervlakteGroep[];
  perFunctie: OppervlakteGroep[];
  perObject: OppervlakteGroep[];
  /** Per ruimte: telt mee voor GO, en waarom niet. */
  ruimten: { id: string; goM2: number; nvoM2: number; uitgesloten: string | null }[];
  meldingen: Melding[];
  bron: string;
}

export interface RuimteVoorstel {
  categorie: RuimteCategorie;
  functie: string;
}

// ── Normenbibliotheek ───────────────────────────────────────────────────────

export interface NormWaarde {
  id: string;
  label: string;
  waarde: number;
  eenheid: string;
  bron?: string;
  toelichting?: string;
}

export interface NormTabel {
  id: string;
  label: string;
  kolommen: string[];
  rijen: number[][];
  bron?: string;
}

/** Een normpakket: waarden en tabellen voor één onderwerp; zie crates/ors-core/src/normen.rs. */
export interface NormPakket {
  id: string;
  titel: string;
  onderwerp: string;
  versie: string;
  uitgever: string;
  licentie: "openbaar" | "eigen_licentie";
  omschrijving: string;
  geldig_vanaf?: string;
  document?: { nummer: string; editie: string };
  bronnen: { code: string; titel: string; url: string }[];
  waarden: NormWaarde[];
  tabellen: NormTabel[];
  ingebouwd: boolean;
}

export interface NormOnderwerp {
  id: string;
  naam: string;
  waarden: string[];
  tabellen: string[];
}

/** Welke normpakketten een project gebruikt; eigen pakketten gaan als kopie mee. */
export interface ProjectNormen {
  /** Onderwerp → id van het pakket. Zonder keuze geldt het ingebouwde pakket. */
  keuze: Record<string, string>;
  /** Kopieën van gekozen eigen pakketten, zodat het project overal hetzelfde rekent. */
  pakketten: NormPakket[];
}

// ── Programma van eisen (crates/ors-core/src/pve.rs) ─────────────────────────

export type Oordeel = "voldoet" | "voldoet_niet" | "niet_te_bepalen" | "niet_van_toepassing";
export type Toetsmoment = "ontwerp" | "berekening" | "uitvoering" | "oplevering";

/** Een onder- en bovengrens; elk van beide mag ontbreken. */
export interface Bereik {
  min?: number | null;
  max?: number | null;
}

/** Hoe een ruimte uit de oppervlakteberekening bij een eis wordt herkend. */
export interface Herkenning {
  woorden: string[];
  categorie?: RuimteCategorie | null;
  functie: string;
}

/** Een kwaliteitseis bij een ruimtesoort, of een algemene eis van het project. */
export interface PveEis {
  id: string;
  thema: string;
  tekst: string;
  toetsing: Toetsmoment;
  oordeel: Oordeel;
  toelichting: string;
  status: ComponentStatus;
  herkomst: Herkomst;
}

export interface RuimteEis {
  id: string;
  naam: string;
  omschrijving: string;
  herkenning: Herkenning;
  /** Vaste koppeling met ruimten (id in de oppervlakteberekening). */
  ruimten: string[];
  aantal: Bereik;
  /** Gebruiksoppervlakte per ruimte, m². */
  oppervlakte: Bereik;
  /** Gebruiksoppervlakte samen, m². */
  totaal: Bereik;
  hoogteMinM?: number | null;
  kwaliteit: PveEis[];
  status: ComponentStatus;
  herkomst: Herkomst;
  opmerking: string;
}

export interface PveDocument {
  sjabloon?: string | null;
  /** Het oppervlakteblad waaraan getoetst wordt; zonder: het eerste van het project. */
  oppervlakte?: string | null;
  margePct: number;
  eisen: RuimteEis[];
  algemeen: PveEis[];
  status: PlanStatus;
  revisies: Revisie[];
}

export interface PveSjabloonKop {
  id: string;
  naam: string;
  omschrijving: string;
  functie: string;
  eisen: number;
  algemeen: number;
}

export interface PveSjabloon {
  id: string;
  naam: string;
  omschrijving: string;
  functie: string;
  eisen: RuimteEis[];
  algemeen: PveEis[];
}

export interface Deeloordeel {
  /** Bij het programma van eisen aantal, oppervlakte, totaal, hoogte of kwaliteit; bij de Bbl-toets het onderdeel (breedte, daglicht, …). */
  soort: string;
  gevraagd: string;
  gevonden: string;
  oordeel: Oordeel;
  toelichting?: string;
}

export interface RuimteToets {
  ruimte: string;
  naam: string;
  bouwlaag: string;
  oppervlakteM2: number;
  hoogteM?: number;
  globalId?: string;
  /** Gekoppeld door de gebruiker, niet herkend. */
  vast: boolean;
  oordeel: Oordeel;
  redenen: string[];
}

export interface EisToets {
  id: string;
  naam: string;
  aantal: number;
  totaalM2: number;
  ruimten: RuimteToets[];
  delen: Deeloordeel[];
  oordeel: Oordeel;
}

export interface Telling {
  voldoet: number;
  voldoetNiet: number;
  nietTeBepalen: number;
  nietVanToepassing: number;
}

/** Eén ruimte van het ontwerp met zijn oordeel, voor de 3D-weergave. Zonder `eis` hoort hij bij geen eis. */
export interface RuimteOordeel {
  ruimte: string;
  naam: string;
  bouwlaag: string;
  globalId?: string;
  eis?: string;
  eisNaam?: string;
  oordeel: Oordeel;
  redenen: string[];
}

export interface PveToets {
  /** Of er een oppervlakteberekening met ruimten is om aan te toetsen. */
  ontwerp: boolean;
  ruimten: number;
  eisen: EisToets[];
  nietIngedeeld: { ruimte: string; naam: string; bouwlaag: string; categorie: RuimteCategorie; oppervlakteM2: number; globalId?: string }[];
  perRuimte: RuimteOordeel[];
  telling: Telling;
  tellingAlgemeen: Telling;
  meldingen: Melding[];
}

// ── Bbl-toets op ruimten (crates/ors-core/src/bbl.rs) ────────────────────────

/** Of een ruimte een toilet- of badruimte is; `auto` leidt het af uit de naam. */
export type Sanitair = "auto" | "geen" | "toilet" | "badruimte" | "toilet_en_bad";

/** Een raam voor het equivalent daglichtoppervlak volgens NEN 2057: glas × C_b × C_u. */
export interface Raam {
  naam: string;
  /** Doorlatend glasoppervlak boven 0,6 m, m². */
  glasM2: number;
  /** Belemmeringsfactor C_b. */
  cb?: number | null;
  /** Reductiefactor C_u (overstek, balkon). */
  cu?: number | null;
}

/** De Bbl-gegevens van één ruimte uit de oppervlakteberekening. */
export interface BblRuimte {
  /** Id van de ruimte in de oppervlakteberekening. */
  ruimte: string;
  /** Zonder opgave: een ruimte met categorie verblijf. */
  verblijfsruimte?: boolean | null;
  /** Naam van het verblijfsgebied; leeg: de verblijfsruimte vormt zijn eigen gebied. */
  verblijfsgebied: string;
  sanitair: Sanitair;
  /** Opstelplaats voor een kooktoestel; zonder opgave: een keuken. */
  kooktoestel?: boolean | null;
  breedteM?: number | null;
  /** Vloerdeel lager dan de hoogte van het verblijfsgebied. */
  lagerM2: number;
  /** Equivalent daglichtoppervlak, rechtstreeks; gaat voor de ramen. */
  aeM2?: number | null;
  ramen: Raam[];
  ventilatieDm3s?: number | null;
  doorgangBreedteM?: number | null;
  doorgangHoogteM?: number | null;
  opmerking: string;
}

/** Wat de generator voor één ruimte uit het model heeft afgeleid. */
export interface BblAfgeleid {
  /** Kleinste breedte, alleen bij een rechthoekige ruimte langs de assen. */
  breedteM?: number;
  /** De ramen in de buitengevel van de ruimte, met de kozijnmaat boven 0,6 m; zonder factoren. */
  ramen?: Raam[];
}

/**
 * Waar een gegenereerde Bbl-toets vandaan komt (requirements/genereren/bblUitModel.ts): het
 * modelbestand, de ruimten zoals ze toen waren en wat eruit is afgeleid. Daarmee is te zien
 * of het model sindsdien veranderd is, en blijft bij opnieuw genereren staan wat de gebruiker
 * zelf heeft ingevuld.
 */
export interface BblModelbron {
  bestandsnaam: string;
  /** Vingerafdruk van het modelbestand bij het genereren. */
  versie: string;
  /** Datum en tijd van het genereren (ISO 8601). */
  op: string;
  /** GlobalId van elke ruimte → vingerafdruk van naam, bouwlaag, oppervlakte, hoogte en plek. */
  ruimten: Record<string, string>;
  /** Id van de ruimte in de oppervlakteberekening → wat uit het model is afgeleid. */
  afgeleid: Record<string, BblAfgeleid>;
}

export interface BblDocument {
  /** Het oppervlakteblad waaraan getoetst wordt; zonder: het eerste van het project. */
  oppervlakte?: string | null;
  /** Alleen bij een toets die uit het model is gegenereerd. */
  model?: BblModelbron;
  ruimten: BblRuimte[];
  status: PlanStatus;
  revisies: Revisie[];
}

export interface BblRuimteToets {
  ruimte: string;
  naam: string;
  bouwlaag: string;
  object: string;
  globalId?: string;
  /** verblijfsruimte, toilet, badruimte, kooktoestel of overig; met komma's als een ruimte meer is. */
  rol: string;
  verblijfsgebied?: string;
  /** Vloeroppervlakte die als verblijfsgebied telt (zonder het lage deel). */
  oppervlakteM2: number;
  daglichtM2?: number;
  ventilatieEisDm3s?: number;
  delen: Deeloordeel[];
  oordeel: Oordeel;
}

export interface BblGebiedToets {
  naam: string;
  ruimten: string[];
  oppervlakteM2: number;
  daglichtM2?: number;
  delen: Deeloordeel[];
  oordeel: Oordeel;
}

export interface BblFunctieToets {
  object: string;
  functie: string;
  /** Of het normpakket waarden voor deze gebruiksfunctie heeft. */
  getoetst: boolean;
  goM2: number;
  verblijfsgebiedM2: number;
  gebieden: BblGebiedToets[];
  delen: Deeloordeel[];
  oordeel: Oordeel;
}

export interface BblToets {
  /** Of er een oppervlakteberekening met ruimten is om aan te toetsen. */
  ontwerp: boolean;
  bron: string;
  functies: BblFunctieToets[];
  ruimten: BblRuimteToets[];
  /** Elke ruimte met zijn oordeel, voor de 3D-weergave. */
  perRuimte: RuimteOordeel[];
  telling: Telling;
  meldingen: Melding[];
}

// ── Opleverdossier (crates/ors-core/src/oplevering.rs) ───────────────────────

export type StukSoort = "tekening" | "berekening" | "productinformatie" | "garantie" | "keuring" | "meting" | "verklaring" | "handleiding" | "onderhoud" | "foto" | "overig";
export type Ontvanger = "opdrachtgever" | "bevoegd_gezag" | "beheerder";
export type StukStatus = "ontbreekt" | "aangevraagd" | "ontvangen" | "gecontroleerd";
export type Uitslag = "goedgekeurd" | "met_voorbehoud" | "afgekeurd";

/** Het bewijs van een stuk: een PDF-blad in het project, of een verwijzing. */
export interface Bewijs {
  naam: string;
  blad?: string | null;
  verwijzing: string;
}

export interface DossierStuk {
  id: string;
  bouwdeel: string;
  titel: string;
  omschrijving: string;
  soort: StukSoort;
  voor: Ontvanger[];
  verplicht: boolean;
  toepassing: Toepassing;
  reden: string;
  handmatig: boolean;
  status: StukStatus;
  uitslag?: Uitslag | null;
  verantwoordelijke: string;
  datum: string;
  bewijs: Bewijs[];
  opmerking: string;
  bestek: string[];
  pve: string[];
  ifc: string[];
  koppelingen: string[];
  herkomst: Herkomst;
  eigen: boolean;
  aangepast: string[];
  wanneer: unknown[];
  standaard: Toepassing;
  bron?: string | null;
}

export interface Bouwdeel {
  id: string;
  titel: string;
}

export interface OpleverDossier {
  bibliotheekVersie: string;
  bouwdelen: Bouwdeel[];
  stukken: DossierStuk[];
  opleverdatum: string;
  status: PlanStatus;
  revisies: Revisie[];
}

export interface DossierTelling {
  stukken: number;
  ontbreekt: number;
  aangevraagd: number;
  ontvangen: number;
  gecontroleerd: number;
  onbekend: number;
  verplichtOpen: number;
  afgekeurd: number;
}

export interface DossierOverzicht {
  telling: DossierTelling;
  perBouwdeel: { id: string; titel: string; stukken: number; gecontroleerd: number; ontbreekt: number }[];
  perOntvanger: { ontvanger: Ontvanger; stukken: number; gecontroleerd: number }[];
  voortgang: number;
  compleet: boolean;
  meldingen: Melding[];
}

export interface OpleverBibliotheek {
  id: string;
  naam: string;
  versie: string;
  omschrijving: string;
  bronnen: { code: string; titel: string; url: string }[];
  bouwdelen: Bouwdeel[];
  stukken: unknown[];
}

// ── Bestekstool (crates/ors-core/src/bestek.rs) ──────────────────────────────

export interface BestekIndeling {
  hoofdstukken: { sectie: string; nummer: string; titel: string; paragrafen: number }[];
  paragrafen: { component: string; sectie: string; nummer: string; titel: string }[];
}

/** Eén regel van de staat van hoeveelheden: één IFC-klasse binnen één paragraaf. */
export interface BestekPost {
  component: string;
  nummer: string;
  titel: string;
  klasse: string;
  aantal: number;
  lengteM?: number;
  oppervlakteM2?: number;
  volumeM3?: number;
  metMaten: number;
  bron: "gekoppeld" | "klasse";
}

export interface BestekStaat {
  heeftModel: boolean;
  posten: BestekPost[];
  meldingen: Melding[];
}

export interface BestekVoorstel {
  component: string;
  veld: string;
  waarde: string;
  uitleg: string;
}

// ── Quickscans van de omgeving (crates/ors-core/src/quickscan) ───────────────

export type Punt = [number, number];
export type QuickscanThema = "stikstof" | "archeologie" | "oo" | "bodem" | "ecologie";
export type QuickscanOordeel = "geen" | "aandacht" | "onbekend" | "onderzoek" | "vergunning";
export type GebiedSoort = "adres" | "perceel" | "eigen";

/** Waar gewerkt wordt, in RD (EPSG:28992). */
export interface Werkgebied {
  soort: GebiedSoort;
  omtrek: Punt[];
  midden?: Punt;
  straalM: number;
  omschrijving: string;
}

export interface Bevraging {
  bron: string;
  url: string;
  datum: string;
  gelukt: boolean;
  aantal: number;
  melding: string;
}

export type Stage = "V" | "IV" | "IIIB" | "IIIA" | "II" | "onbekend" | "elektrisch";
export type Euro = "gemiddeld" | "euro6";
export type Voertuig = "bestelbus" | "lichte_vrachtauto" | "middelzware_vrachtauto" | "zware_vrachtauto";

export interface Machine {
  id: string;
  naam: string;
  soort: string;
  vermogenKw: number;
  stage?: Stage;
  aantal: number;
  urenPerDag: number;
  dagen: number;
  draaiuren?: number;
  fase: string;
  herkomst: Herkomst;
  toelichting: string;
}

export interface Rit {
  id: string;
  naam: string;
  categorie: Voertuig;
  euro?: Euro;
  bewegingen: number;
  kmPerBeweging?: number;
  fase: string;
  herkomst: Herkomst;
  toelichting: string;
}

export interface EigenBron {
  id: string;
  naam: string;
  noxKg: number;
  nh3Kg: number;
  fase: string;
  toelichting: string;
}

export interface Inzet {
  sjabloon: string;
  stage: Stage;
  euro: Euro;
  rijafstandKm: number;
  jaren: number;
  materieel: Machine[];
  transport: Rit[];
  eigen: EigenBron[];
}

export interface Habitat {
  code: string;
  naam: string;
  kdwMol: number;
  klasse: string;
  afstandM: number;
  punt: Punt;
  puntWerk: Punt;
  kartering: string;
  datum: string;
  typen: string[];
  omtrek: Punt[][];
}

export interface N2000Gebied {
  nr: number;
  naam: string;
  bescherming: string;
  afstandM: number;
  puntWerk: Punt;
  puntGebied: Punt;
  gevoelig?: boolean;
  bevoegdGezag: string;
  habitat?: Habitat;
  habitatMelding: string;
  achtergrondMol?: number;
  omtrek: Punt[][];
}

/** De uitkomst van de officiële berekening, per fase. */
export interface Officieel {
  datum: string;
  versie: string;
  regels: { naam: string; noxKg: number; nh3Kg: number; depositie: number }[];
}

export interface Stikstof {
  officieel?: Officieel;
  inzet: Inzet;
  gebieden: N2000Gebied[];
  gebiedenOpgehaald: boolean;
}

export interface QuickscanDocument {
  thema: QuickscanThema;
  werkgebied: Werkgebied;
  uitvoering: string;
  stikstof?: Stikstof;
  archeologie?: Archeologie;
  oo?: Oo;
  bodem?: Bodem;
  ecologie?: Ecologie;
  bevragingen: Bevraging[];
  opgehaald: string;
  toelichting: string;
  status: PlanStatus;
  revisies: Revisie[];
}

export interface Bevinding {
  id: string;
  onderwerp: string;
  oordeel: QuickscanOordeel;
  toelichting: string;
}

export interface MachineRegel {
  id: string;
  naam: string;
  soort: string;
  vermogenKw: number;
  aantal: number;
  stage: Stage;
  draaiuren: number;
  noxGUur: number;
  nh3GUur: number;
  noxKg: number;
  nh3Kg: number;
  dieselL: number;
  bron: string;
  fase: string;
  bekend: boolean;
}

export interface RitRegel {
  id: string;
  naam: string;
  categorie: Voertuig;
  euro: Euro;
  bewegingen: number;
  km: number;
  noxGKm: number;
  nh3GKm: number;
  noxKg: number;
  nh3Kg: number;
  fase: string;
}

export interface Emissie {
  materieel: MachineRegel[];
  transport: RitRegel[];
  eigen: EigenBron[];
  perFase: { fase: string; noxKg: number; nh3Kg: number }[];
  noxKg: number;
  nh3Kg: number;
  noxKgJaar: number;
  nh3KgJaar: number;
  dieselL: number;
  jaren: number;
}

export interface GebiedUitkomst {
  nr: number;
  naam: string;
  afstandM: number;
  opHabitat: boolean;
  doelAfstandM: number;
  gevoelig?: boolean | null;
  habitat: string;
  kdwMol?: number | null;
  achtergrondMol?: number | null;
  overschrijdingMol?: number | null;
  depCentraal: number;
  depBoven: number;
  oordeel: QuickscanOordeel;
  reden: string;
}

export interface StikstofResultaat {
  emissie: Emissie;
  gebieden: GebiedUitkomst[];
  depCentraalMax: number;
  depBovenMax: number;
  grens: number;
  veiligheid: number;
  zoekstraalM: number;
}

export interface QuickscanUitkomst {
  thema: QuickscanThema;
  conclusie: QuickscanOordeel;
  kop: string;
  tekst: string;
  bevindingen: Bevinding[];
  advies: string[];
  beperkingen: { onderwerp: string; tekst: string }[];
  kader: { datum: string; tekst: string }[];
  meldingen: Melding[];
  stikstof?: StikstofResultaat;
  archeologie?: ArcheologieResultaat;
  oo?: OoResultaat;
  bodem?: BodemResultaat;
  ecologie?: EcologieResultaat;
}

/** Een gepubliceerde berekening van de aanlegfase (bibliotheek/stikstof/voorbeelden.json). */
export interface StikstofVoorbeeld {
  id: string;
  soort: string;
  naam: string;
  omvang: number | null;
  eenheid: string;
  rekenjaar: number;
  noxKg: number;
  nh3Kg: number;
  licht: number | null;
  middelzwaar: number | null;
  zwaar: number | null;
  werktuigen: { soort: string; vermogenKw: number; draaiuren: number; dieselL: number }[];
  opmerking: string;
  bron: string;
}

export interface StikstofVoorbeelden {
  opgehaald: string;
  methode: string;
  soorten: { id: string; naam: string; eenheid: string }[];
  voorbeelden: StikstofVoorbeeld[];
}

export interface StikstofVerwachting {
  soort: string;
  eenheid: string;
  omvang: number;
  laag: number;
  midden: number;
  hoog: number;
  voorbeelden: string[];
  ruw: boolean;
  past: "past" | "laag" | "hoog" | "onbekend";
  tekst: string;
}

export interface StikstofCatalogus {
  versie: string;
  machinesoorten: string[];
  voertuigen: Voertuig[];
  stages: Stage[];
  sjablonen: { id: string; naam: string; omschrijving: string }[];
  zoekstraalM: number;
  grens: number;
  veiligheid: number;
}

// ── Bestekschrijver (crates/ors-core/src/bestekschrijver.rs) ─────────────────

export type BepalingRegel = "omschrijving" | "materialen" | "uitvoering" | "oplevering";

export interface Bepaling {
  id: string;
  titel: string;
  regel: BepalingRegel;
  tekst: string;
  velden: VeldDef[];
  voor: string[];
}

export interface GekozenBepaling {
  id: string;
  waarden: Record<string, string>;
}

export interface Product {
  id: string;
  onderdeel: string;
  fabrikaat: string;
  type: string;
  eigenschappen: string;
  gelijkwaardig: boolean;
}

export type VoorstelBron = "aantal" | "model" | "regelgeving";

export interface Suggestie {
  component: string;
  veld: string;
  waarde: string;
  uitleg: string;
  bron: VoorstelBron;
}

export type SchrijfStand = "leeg" | "deels" | "ingevuld" | "gecontroleerd";

export interface OpenPlek {
  soort: "veld" | "gegeven" | "feit" | "bepaling" | "product";
  naam: string;
  label: string;
  bepaling?: string;
  vraag?: string;
}

export interface ParagraafStand {
  component: string;
  nummer: string;
  titel: string;
  sectie: string;
  toepassing: Toepassing;
  status: ComponentStatus;
  stand: SchrijfStand;
  open: OpenPlek[];
  ingevuld: number;
  velden: number;
  bepalingen: number;
  producten: number;
  voorstellen: number;
  eigenTekst: boolean;
}

export interface Schrijfstand {
  paragrafen: ParagraafStand[];
  telling: { paragrafen: number; leeg: number; deels: number; ingevuld: number; gecontroleerd: number; teBeslissen: number; openPlekken: number; voorstellen: number };
  voortgang: number;
  volgende?: string;
  meldingen: Melding[];
  voorstellen: Suggestie[];
}

// ── Archeologische toets (crates/ors-core/src/quickscan/archeologie.rs) ──────

/** De bodemverstoring door het werk. */
export interface Verstoring {
  /** m²; zonder waarde het hele werkgebied. */
  oppervlakteM2?: number;
  diepteCm: number;
  heien?: boolean;
  omschrijving: string;
}

/** De grenzen zoals ze machinaal uit het artikel zijn gelezen. */
export interface ArcheoRegel {
  titel: string;
  oppM2?: number;
  oppInclusief: boolean;
  diepteCm?: number;
  heienGenoemd: boolean;
  verstoordeGrond: boolean;
  oppervlakten: number[];
  diepten: number[];
  citaten: string[];
  zeker: boolean;
  opmerking: string;
}

/** Een regel die de gebruiker zelf heeft nagelezen; gaat voor de machinale lezing. */
export interface EigenRegel {
  oppM2?: number;
  oppInclusief: boolean;
  diepteCm?: number;
  logica: "en" | "of";
  altijd: boolean;
  toelichting: string;
}

export interface ArcheoZone {
  id: string;
  naam: string;
  soort: string;
  planId: string;
  planNaam: string;
  planStatus: string;
  regelUrl: string;
  overlapM2: number;
  regel?: ArcheoRegel;
  regelFout: string;
  eigen?: EigenRegel;
  omtrek: Punt[][];
}

export interface AmkTerrein {
  nummer: string;
  naam: string;
  waarde: string;
  omschrijving: string;
  afstandM: number;
  omtrek: Punt[][];
}

export interface ArcheoMonument {
  nummer: string;
  url: string;
  afstandM: number;
  omtrek: Punt[][];
}

export interface ArcheoOnderzoek {
  nummer: string;
  soort: string;
  jaar: string;
  afstandM: number;
}

export interface ArcheoBeleid {
  gemeente: string;
  beleidUrl: string;
  kaartUrl: string;
  kaarten: string[];
  opmerking: string;
}

export interface Archeologie {
  verstoring: Verstoring;
  zones: ArcheoZone[];
  zonesOpgehaald: boolean;
  plannen: string[];
  terreinen: AmkTerrein[];
  monumenten: ArcheoMonument[];
  onderzoeken: ArcheoOnderzoek[];
  verwachting: string;
  beleid?: ArcheoBeleid;
}

export interface ZoneUitkomst {
  id: string;
  naam: string;
  plan: string;
  oppM2: number;
  diepteCm: number;
  uitkomst: "monument" | "onderzoek" | "nalezen" | "vrijgesteld";
  oordeel: QuickscanOordeel;
  uitleg: string;
  grens: string;
  eigenRegel: boolean;
}

export interface ArcheologieResultaat {
  zones: ZoneUitkomst[];
  verstoringM2: number;
  werkgebiedM2: number;
}

// ── Quickscan ontplofbare oorlogsresten (crates/ors-core/src/quickscan/oo.rs) ─

export type OoStatus = "verdacht" | "vrijgegeven" | "onverdacht" | "niet_aangemerkt" | "geen_data";
export type OoKaartStand = "open" | "gesloten" | "geen";

export interface OoWerk {
  diepteCm: number;
  boring: boolean;
  boordiepteCm: number;
  bestaandeKl: boolean;
  fundering: boolean;
}

export interface OoGemeente {
  naam: string;
  kaart: OoKaartStand;
  toelichting: string;
  url: string;
  fout: string;
  aandeelPct: number;
}

export interface OoVlak {
  id: string;
  bron: string;
  status: OoStatus;
  laag: string;
  bovenM?: number;
  onderM?: number;
  omschrijving: string;
  overlapM2: number;
  omtrek: Punt[][];
}

export interface OoEerder {
  bron: string;
  titel: string;
  kenmerk: string;
  jaar: string;
  dekkingPct: number;
}

export interface OoOmgeving {
  komPct?: number;
  kernen: string[];
  verhardPct?: number;
  pandPct?: number;
}

export interface Oo {
  werk: OoWerk;
  opgehaald: boolean;
  gemeenten: OoGemeente[];
  vlakken: OoVlak[];
  eerder: OoEerder[];
  omgeving: OoOmgeving;
  delen: { status: OoStatus; m2: number }[];
}

export interface OoVraag {
  sleutel: string;
  bron: string;
  url: string;
  /** POST met deze JSON-body; zonder: GET. */
  body?: string;
  /** Het antwoord is tekst (XML), geen JSON. */
  tekst?: boolean;
}

// ── Bodem-quickscan (crates/ors-core/src/quickscan/bodem.rs) ─────────────────

export interface BodemWerk {
  oppervlakteM2?: number;
  diepteCm: number;
  afvoeren: boolean;
}

export interface BodemAanwijzing {
  id: string;
  bron: string;
  soort: string;
  code: string;
  tekst: string;
  /** 3 verdacht, 2 licht verontreinigd, 1 schoon. */
  score: number;
  afstandM: number;
  omtrek: Punt[][];
}

export interface BodemLaag {
  vanM: number;
  totM: number;
  antropogeen: boolean;
  grond: string;
  bijmenging: string[];
}

export interface BodemBoring {
  id: string;
  afstandM: number;
  datum: string;
  lagen: BodemLaag[];
  grondwaterM?: number;
  verontreinigd: string;
}

export interface Bodem {
  werk: BodemWerk;
  opgehaald: boolean;
  bodemloket?: { bevoegdGezag: string; dekking: "in_bodemloket" | "eigen_website" | "geen_gegevens"; website: string };
  provinciaal: boolean;
  aanwijzingen: BodemAanwijzing[];
  kwaliteitskaart?: { klasse: string; score: number; gemeente: string };
  beleid?: { gemeente: string; bodembeleid: string; pfas: string; nota: string };
  bodemkaart?: { naam: string; grondsoort: string; afstandM: number };
  grondwater?: { ghgCm: number; afstandM: number };
  boringen: BodemBoring[];
  omgeving: { spoorM?: number; drukkeWegM?: number; panden: number; mediaanBouwjaar?: number; pandenAsbestperiode: number; geslotenVerhardingM2: number };
}

// ── Ecologische quickscan (crates/ors-core/src/quickscan/ecologie.rs) ───────

export interface EcologieWerk {
  diepteCm: number;
  invloedM: number;
  /** ja, nee of onbekend; bij bomen ook kappen of snoeien. */
  vragen: { water: string; bomen: string; verlichting: string; bemaling: string; ruigte: string; gebouwen: string };
}

export interface Ecologie {
  werk: EcologieWerk;
  opgehaald: boolean;
  natura2000: { naam: string; afstandM: number; omtrek: Punt[][] }[];
  nnn: { raakt: boolean; afstandM?: number; natuurM2: number; omtrek: Punt[][] };
  ganzen: boolean;
  /** De kaarten die geen antwoord gaven: het oordeel daarover is onbekend. */
  nietBevraagd?: string[];
  terrein: {
    groenM2: number; bosM2: number; ruigteM2: number; schraalM2: number; graslandAgrarischM2: number; braakM2: number; bosNabij: boolean;
    waterM2: number; oeverM2: number; waterNabij: boolean; bruggen: number; bomen: Punt[]; panden: number; pandenOud: number;
  };
  provinciaal?: { geraakt: string[]; stedelijk: boolean; agrarisch: string[]; beheertypen: string[] };
  waarnemingen: { soort: string; groep: string; regime: string; nabij: number; gridvak: number }[];
  gridvakken: number;
}

export interface EcologieResultaat {
  themas: { categorie: "gebied" | "soort" | "overig"; thema: string; oordeel: QuickscanOordeel; bevinding: string; maatregel: string; groep?: string }[];
  planning: { groep: string; naam: string; oordeel: QuickscanOordeel; kwetsbaar: number[]; waarom: string; onderzoekMaanden: number[]; bezoeken: string; doorloopWeken: [number, number]; conflict: number[] }[];
  vroegst?: string;
  maanden: number[];
  antwoorden: { vraag: string; tekst: string; antwoord: string; bron: string }[];
}

export interface BodemResultaat {
  klasse: number;
  klasseTekst: string;
  crow: string;
  asbest: string;
  teer: string;
  grondwater: string;
  verstoringM2: number;
  volumeM3: number;
  werkgebiedM2: number;
}

export interface OoResultaat {
  delen: { status: OoStatus; label: string; m2: number; pct: number; oordeel: QuickscanOordeel }[];
  vlakken: { id: string; bron: string; status: OoStatus; diepte: string; uitleg: string; oordeel: QuickscanOordeel; overlapM2: number }[];
  werkgebiedM2: number;
}
