/**
 * Contracten van de API-laag (MCP en REST): wat een tool is, wat hij
 * teruggeeft en met welke omgeving hij werkt.
 *
 * Eén registry (tools.ts): elke tool is tegelijk een MCP-tool en, via `rest`,
 * een of meer REST-routes. Beide kanalen lopen door dezelfde uitvoering
 * (uitvoeren.ts), zodat ze niet uit elkaar kunnen lopen.
 *
 * De tools werken niet rechtstreeks op de stores maar op een `McpOmgeving`.
 * In de app is dat een dunne laag over de stores en de Tauri-plugins
 * (omgeving.ts); in de controle (scripts/check-mcp.mjs, check-api.mjs) een
 * nagebouwde omgeving in het geheugen. Zo is de hele protocol- en toollaag
 * zonder webview en zonder Tauri te toetsen.
 *
 * Dit bestand en de andere kernbestanden importeren met `.ts`-extensie en
 * zonder React of stores, zodat Node ze rechtstreeks kan laden.
 */
import type { BladBeeld, IfcxVreemd } from "@ifc-calc/core";
import type { TekenVel } from "../store/tekenBlad.ts";

import type { Graaf } from "../graaf/model.ts";
import type { EisenLijst } from "../store/eisenBlad.ts";
import type { BureauProfiel } from "../rapport/model.ts";
// De extensie Requirements (docs/requirements.md).
import type { IProject } from "@openaec/energie";
import type { BouwModel } from "../store/bouwmodel.ts";
import type { BblDocument, IfcElement, NormPakket, OppervlakteDocument, OpleverDossier, PlanDocument, Punt, PveDocument, QuickscanDocument, QuickscanThema } from "../requirements/typen.ts";
import type { kernApi } from "../requirements/kern.ts";
import type { RapportTemplate } from "../requirements/templates/rapporttemplates.ts";
import type { KiesUitslag } from "../rekenen/matenKiezen.ts";

/** Het PDF-bestand van een PDF-blad (zie store/pdfBijlage.ts). */
export interface McpPdf {
  bestandsnaam: string;
  /** Base64, zonder `data:`-voorvoegsel. */
  data: string;
}

/** Eén blad zoals de tools het zien; een uittreksel van `Exemplaar`. */
export interface McpBlad {
  id: string;
  /** Het kenmerk voor een verwijzing uit een ander blad (`#1.R_paal`); zie store/bladRefs.ts. */
  ref?: string;
  /** Het kenmerk van het blad erboven; zie store/bladBoom.ts. */
  ouder?: string;
  naam: string;
  templateId: string;
  source: string;
  waarden: Record<string, string>;
  pdf?: McpPdf;
  xlsx?: McpPdf;
  md?: { bestandsnaam: string; tekst: string };
  graaf?: Graaf;
  eisen?: EisenLijst;
  tekenvel?: TekenVel;
  jupyter?: McpPdf & { metCode: boolean; automatisch?: boolean };
  marimo?: { bestandsnaam: string; code: string; metCode: boolean; uitvoer: string[] };
  /** De beelden van het blad op naam (core: bladBeeld.ts). */
  beelden?: Record<string, BladBeeld>;
  /** Requirements: het document van een plan-, oppervlakte-, PvE-, oplever-, quickscan-, Bbl- of energieblad. */
  plan?: PlanDocument;
  oppervlakte?: OppervlakteDocument;
  pve?: PveDocument;
  oplevering?: OpleverDossier;
  quickscan?: QuickscanDocument;
  bbl?: BblDocument;
  energie?: IProject;
}

/**
 * De extensie Requirements: plannen, bouwmodel en bouwplaats, normpakketten. Optioneel: een
 * omgeving zonder (de rekendienst, de controles) kent de tools wel, maar ze melden dan
 * NOT_AVAILABLE.
 */
export interface McpRequirements {
  /** Laadt de Rust-kern (WebAssembly) als dat nog niet gebeurd is. */
  laad(): Promise<void>;
  kern: typeof kernApi;
  model(): BouwModel;
  zetBouwmodel(model: BouwModel): void;
  zetGegevens(gegevens: Record<string, string>): void;
  voegPlanToe(bibliotheek: string, naam?: string): string;
  zetPlan(id: string, plan: PlanDocument): void;
  /** De elementen van het gelezen IFC-model (leeg als er geen model is). */
  elementen(): IfcElement[];
  voegOppervlakteToe(naam?: string): string;
  zetOppervlakte(id: string, oppervlakte: OppervlakteDocument): void;
  voegPveToe(naam?: string, pve?: PveDocument): string;
  zetPve(id: string, pve: PveDocument): void;
  voegBblToe(naam?: string, bbl?: BblDocument): string;
  zetBbl(id: string, bbl: BblDocument): void;
  voegEnergieToe(naam?: string, model?: IProject): string;
  zetEnergie(id: string, model: IProject): void;
  voegOpleveringToe(naam?: string, dossier?: OpleverDossier): string;
  zetOplevering(id: string, dossier: OpleverDossier): void;
  voegQuickscanToe(thema: QuickscanThema, naam?: string, doc?: QuickscanDocument): string;
  zetQuickscan(id: string, doc: QuickscanDocument): void;
  /** Een gewoon rekenblad met deze rekentekst, voor een rapporttemplate dat een rekenblad is. */
  voegRekenbladToe(naam: string, bron: string): string;
  /** De open kaartdiensten van het thema bevragen (requirements/quickscan/bronnen.ts); geeft het bijgewerkte document. */
  quickscanOphalen(doc: QuickscanDocument): Promise<QuickscanDocument>;
  /** Het kadastrale perceel op een punt in RD; null als er geen is. */
  perceel(punt: Punt): Promise<{ omtrek: Punt[]; aanduiding: string } | null>;
  /** Een Markdown-blad met deze tekst; geeft het id terug. */
  voegMarkdownToe(naam: string, tekst: string): string;
  /** De ruimten (IfcSpace) en vloeroppervlakten per bouwlaag uit het gelezen model. */
  ruimten(): unknown[];
  vloeren(): { bouwlaag: string; oppervlakte: number }[];
  /** Het pakket dat in het project voor een onderwerp geldt; undefined: het ingebouwde. */
  normpakket(onderwerp: string): NormPakket | undefined;
  /** Alle beschikbare pakketten: ingebouwd, eigen en de kopieën in het project. */
  normpakketten(): NormPakket[];
  normkeuze(): Record<string, string>;
  kiesNormpakket(onderwerp: string, pakket: NormPakket | null): void;
  bewaarNormpakket(pakket: NormPakket): Promise<void>;
  /** De eigen rapporttemplates van de gebruiker (requirements/templates/); zonder: alleen de ingebouwde. */
  eigenRapporttemplates?(): RapportTemplate[];
  /** Voert `doe` uit als één stap in de geschiedenis; zonder: elke wijziging een eigen stap. */
  inEenStap?<T>(doe: () => T): T;
  /** Opent een blad in de app. */
  selecteer?(id: string): void;
}

/** De stand van het project op één moment. */
export interface McpProjectStand {
  /** De blijvende identiteit van het project (de wortel van de IFCX); zonder volgt hij uit nummer en naam. */
  projectId?: string;
  projectNaam: string;
  bestandspad: string | null;
  gegevens: Record<string, string>;
  exemplaren: McpBlad[];
  /** Een blad-id, of de id van het projectgegevensformulier of het rapport. */
  activeId: string;
  /** Niet opgeslagen wijzigingen. */
  dirty: boolean;
  /** Uit de projectboom gehaald. */
  verborgen: { gegevens?: boolean; rapport?: boolean };
  /** Gegevens van een ander programma uit het geopende bestand; ze gaan mee in de IFCX. */
  vreemd?: IfcxVreemd;
  /** Het constructierapport (rapport/model.ts). */
  rapport: unknown;
  /** Aantal stappen voor ongedaan maken en opnieuw. */
  stappenTerug: number;
  stappenVooruit: number;
}

/** De weergave van een geopend blad. */
export type McpWeergave = "code" | "visual" | "output" | "code-visual-output" | "code-visual" | "code-output" | "visual-output" | "print-preview" | "ifc";

export interface McpEenheden {
  angleMode: "deg" | "rad" | "gra";
  defaultLength: "mm" | "cm" | "m";
  defaultForce: "N" | "kN" | "MN";
  defaultStress: "Pa" | "kPa" | "MPa" | "GPa" | "N/mm^2";
  returnAngleUnits: boolean;
  /**
   * Het eenhedenstelsel voor een nieuw project (Instellingen, tab Units). Het stelsel van een
   * open project is het projectgegeven `eenheden` (project_data_set).
   */
  stelsel?: "blad" | "si-mm" | "si-m" | "us" | "eigen";
}

export interface McpInstellingen {
  theme: string;
  language: string;
  textSize: string;
  units: McpEenheden;
}

/** Een module in de online modulebibliotheek (store/moduleBibliotheek.ts). */
export interface McpBibliotheekModule {
  id: string;
  versie: string;
  naam: { nl: string; en: string };
  omschrijving?: { nl: string; en: string };
  categorie?: string;
  status?: string;
  gepubliceerd?: boolean;
  normen?: string[];
  minimaleAppVersie?: string;
}

/**
 * Wat de tools van de app nodig hebben. Elke mutatie van het project loopt
 * via een bestaande store-actie, zodat ongedaan maken en "niet opgeslagen"
 * vanzelf kloppen.
 */
export interface McpOmgeving {
  stand(): McpProjectStand;
  /** De moduletekst bij een templateId, of niets. */
  sjabloon(templateId: string): string | undefined;
  /** De naam van een module in de taal van de app, of null. */
  moduleNaam(templateId: string): string | null;
  /** De naam van een groep in de catalogus, in de taal van de app. */
  groepNaam(id: string, label: string): string;
  /** De vaste ids van de niet-bladen in de projectboom. */
  speciaal: { project: string; rapport: string };
  /** Het bureauprofiel uit Instellingen → Bureau; ontbreekt waar geen profiel is (de rekendienst). */
  bureauProfiel?(): BureauProfiel;
  acties: {
    /** Voegt een blad toe en selecteert het; geeft de nieuwe id. */
    voegToe(templateId: string, basisNaam: string, source: string): string;
    voegPdfToe(naam: string, pdf: McpPdf): string;
    zetPdf(id: string, pdf: McpPdf): void;
    /** Eén beeld van een blad zetten, of met `null` weghalen (core: bladBeeld.ts). Eén stap ongedaan maken. */
    zetBeeld(id: string, naam: string, beeld: BladBeeld | null): void;
    /** Voegt een eisenblad toe en selecteert het; geeft de nieuwe id. */
    voegEisenToe(naam: string, eisen: EisenLijst): string;
    zetEisen(id: string, eisen: EisenLijst): void;
    dupliceer(id: string): string | null;
    verplaats(id: string, richting: -1 | 1): void;
    hernoem(id: string, naam: string): void;
    verwijder(id: string): void;
    selecteer(id: string): void;
    zetBron(id: string, source: string): void;
    zetWaarde(id: string, naam: string, waarde: string): void;
    zetGegeven(naam: string, waarde: string): void;
    zetProjectNaam(naam: string): void;
    zetVerborgen(onderdeel: "gegevens" | "rapport", verborgen: boolean): void;
    /** Eén tekst- of vinkveld van het rapport (zetRapportVeld). */
    zetRapportVeld(pad: string, waarde: string | boolean): void;
    /** Een heel stuk rapport (lijst, object); de app maakt het daarna weer geldig. */
    zetRapportDeel(pad: string, waarde: unknown): void;
    ongedaan(): void;
    opnieuw(): void;
  };
  /** Bestanden op schijf; alleen in de desktop-app. */
  bestanden: {
    beschikbaar(): boolean;
    nieuwProject(): void;
    /** Leest een projectbestand, laadt het en zet het bij de recente bestanden. */
    openProject(pad: string): Promise<void>;
    /** Schrijft het project naar `pad` (zelfde inhoud als Opslaan in de app) en markeert het als opgeslagen. */
    bewaarProject(pad: string): Promise<void>;
    recent(): Promise<{ path: string; name: string; timestamp: number }[]>;
    /** De inhoud van een bestand als base64. */
    leesBase64(pad: string): Promise<string>;
    schrijfTekst(pad: string, tekst: string): Promise<void>;
  };
  /** De extensie Requirements; ontbreekt buiten de desktop-app en de browserversie. */
  requirements?: McpRequirements;
  /** Maten kiezen (rekenen/matenApp.ts); alleen in de app, waar de workers en Open FEM Studio zijn. */
  maten?: {
    /** De bladen onder en in dit blad die een maat kunnen kiezen. */
    kiesbaar(id: string): { id: string; naam: string }[];
    /** Start een zoektocht; false als er al een loopt. Wacht niet op de uitslag. */
    start(id: string, opties: { grens: number; vast: ReadonlySet<string> }): boolean;
    stand(): { topId: string | null; bezig: boolean; stap: { naam: string; nr: number; totaal: number } | null; uitslag: KiesUitslag | null; fout: string | null; overgenomen: boolean };
    neemOver(): void;
  };
  bibliotheek: {
    catalogus(vernieuw: boolean): Promise<{ modules: McpBibliotheekModule[]; fout: string | null }>;
    geinstalleerd(): Record<string, McpBibliotheekModule>;
    /** De versie van de app, voor `minimaleAppVersie`; leeg als die onbekend is. */
    appVersie(): string;
    /** Installeert een module uit de catalogus; geeft een foutmelding of null. */
    installeer(id: string): Promise<string | null>;
    verwijder(id: string): void;
  };
  instellingen: {
    lees(): Promise<McpInstellingen>;
    zet(wijziging: Partial<McpInstellingen>): Promise<McpInstellingen>;
  };
  weergave: {
    /** De weergave van de werkruimte, of null als de app (nog) niet getekend is. */
    huidige(): { weergave: McpWeergave; voorbeeld: "sheets" | "report" | null } | null;
    /** Kiest een weergave; geeft een foutmelding of null. */
    kies(weergave: McpWeergave): string | null;
  };
  afdruk: {
    /** Start het afdrukken in de app: de printdialoog van het systeem gaat open. */
    start(soort: "bladen" | "rapport", selectie: string[] | null): void;
    /**
     * Een PDF via de rapportengine (alleen in een build met die engine; zonder
     * tekeningen). Werpt `McpFout("NOT_AVAILABLE")` als de build hem niet heeft.
     */
    pdfViaEngine(ids: string[], pad: string): Promise<number>;
    /**
     * Het hele rapport (voorblad, hoofdstukken, bladen) als PDF naar `pad`, zonder
     * dialoog: dezelfde weg als de knop Rapport (PDF). Geeft het aantal bytes. Werpt
     * `McpFout("NOT_AVAILABLE")` als deze app dat niet kan (browser, of een platform
     * zonder die opdracht), en `McpFout("INTERNAL")` als het schrijven mislukt.
     */
    rapportPdf(pad: string): Promise<number>;
  };
}

/** De vlaggen die de gebruiker in Instellingen zet, per request vers gelezen, en wat de server van zichzelf weet. */
export interface McpContext {
  omgeving: McpOmgeving;
  alleenLezen: boolean;
  gepauzeerd: boolean;
  server: { naam: string; versie: string; poort: number };
}

export type McpFoutCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "CONFLICT"
  | "READ_ONLY"
  | "PAUSED"
  | "CALC_ERROR"
  | "NOT_AVAILABLE"
  | "INTERNAL";

/** Een fout die een tool of de omgeving gooit, met de code die de client krijgt. */
export class McpFout extends Error {
  code: McpFoutCode;
  constructor(code: McpFoutCode, message: string) {
    super(message);
    this.code = code;
  }
}

export type McpToolResultaat =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; code: McpFoutCode; error: string; data?: Record<string, unknown> };

export interface McpToolAnnotaties {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
}

/** Een eenvoudig JSON-schema: precies wat de schemacontrole zelf afdwingt. */
export interface JsonSchema {
  type?: string | string[];
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean | JsonSchema;
  items?: JsonSchema;
  enum?: unknown[];
  minLength?: number;
  minimum?: number;
  maximum?: number;
  default?: unknown;
}

export type HttpMethode = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Een REST-route van een tool. `{naam}` in het pad is een argument van de tool. */
export interface McpRestRoute {
  method: HttpMethode;
  path: string;
  /** Status bij succes; standaard 200 (201 bij iets nieuws). */
  status?: number;
}

export interface McpToolDef {
  name: string;
  /** Engels: de AI-client kiest zijn tool op deze tekst en vertaalt zelf. */
  description: string;
  /**
   * `read` leest alleen; `mutate` wijzigt het project of de app; `file`
   * schrijft een bestand (beide geblokkeerd in de alleen-lezenstand); `ui`
   * verandert alleen wat er in beeld staat.
   */
  kind: "read" | "mutate" | "file" | "ui";
  inputSchema: JsonSchema;
  annotations: McpToolAnnotaties;
  /** De REST-routes van deze tool, onder /api/v1. */
  rest?: McpRestRoute[];
  handler: (args: Record<string, unknown>, ctx: McpContext) => McpToolResultaat | Promise<McpToolResultaat>;
}
