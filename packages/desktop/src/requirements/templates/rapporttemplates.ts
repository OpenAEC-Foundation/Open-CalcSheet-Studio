/**
 * Rapporttemplates van de extensie Requirements: een begin voor één of meer bladen in één keer,
 * gekozen uit de bibliotheek van Rapport toevoegen (docs/rapporttemplates.md). De ingebouwde
 * templates maken alleen rekenbladen; de bladsoorten met een formulier komen nog uit eigen
 * templates en oude projecten.
 *
 * Een template is data, geen code: id, naam en uitleg per taal, een groep, en de bladen die het
 * aanmaakt met hun beginwaarden. Eén blad is een enkel template, meer bladen een samengesteld
 * template. De ingebouwde staan als JSON in ingebouwd/; eigen templates bewaart de app in zijn
 * instellingen (eigenTemplates.ts) en als bestand (formaat hieronder).
 *
 * Alles wat binnenkomt (een bestand, de instellingen, een assistent) gaat door leesTemplate,
 * net als de Library (store/library.ts): klopt één veld niet, dan wordt het hele template
 * geweigerd, met de reden. De documenten in een template gaan bovendien door dezelfde lezers
 * als een projectbestand (store/*Blad.ts).
 *
 * Puur: geen React of store. De app (inApp.ts) en de MCP-tools (mcp/tools/rapporttemplates.ts)
 * geven elk hun eigen doel mee; de controlescripts laden dit in Node.
 */
import { metModule } from "../../modules/modules.ts";
import { BUILDING_FUNCTIONS, type IProject } from "@openaec/energie";
import type { kernApi } from "../kern.ts";
import type { BblDocument, Context, OppervlakteDocument, OpleverDossier, PlanComponent, PlanDocument, PveDocument, QuickscanDocument, QuickscanThema } from "../typen.ts";
import { PLAN_BLAD, leesPlanDocument } from "../../store/planBlad.ts";
import { OPPERVLAKTE_BLAD, leegOppervlakte, leesOppervlakteDocument } from "../../store/oppervlakteBlad.ts";
import { PVE_BLAD, leegPve, leesPveDocument } from "../../store/pveBlad.ts";
import { BBL_BLAD, leegBbl, leesBblDocument } from "../../store/bblBlad.ts";
import { ENERGIE_BLAD, energieVoorBestand, leegEnergieModel, leesEnergieModel } from "../../store/energieBlad.ts";
import { OPLEVER_BLAD, leegDossier, leesOpleverDossier } from "../../store/opleverBlad.ts";
import { QUICKSCAN_BLAD, THEMAS, leesQuickscan } from "../../store/quickscanBlad.ts";
import { INGEBOUWDE_BESTANDEN } from "./ingebouwd.ts";

// ── Het formaat ─────────────────────────────────────────────────────────────

/** De versie van het formaat die deze app begrijpt. */
export const FORMAAT = 1;

/** Tekst per taal: Nederlands en Engels altijd, Litouws mag ontbreken (dan Engels). */
export interface Tekst {
  nl: string;
  en: string;
  lt?: string;
}

/** De groepen van de bibliotheek, in deze volgorde. Eigen templates staan onder "eigen". */
export const GROEPEN = ["rapporten", "gebouw", "regelgeving", "omgeving", "uitvoering", "energie", "oplevering"] as const;
export type TemplateGroep = (typeof GROEPEN)[number];

/**
 * De bladsoorten die een template kan aanmaken. Een `rekenblad` is een gewoon rekenblad: de
 * rekentekst staat in het template (`bron`), met invoervelden, uitwerking en afdruk zoals elk
 * ander blad. Zo is een nieuw soort rapport een stuk rekentekst, geen eigen bladsoort.
 */
export const SOORTEN = ["oppervlakte", "pve", "bbl", "plan", "energie", "oplevering", "quickscan", "rekenblad"] as const;
export type BladSoort = (typeof SOORTEN)[number];

/** De bibliotheken van een planblad (de kern kent er drie). */
export const PLANBIBLIOTHEKEN = ["blvc", "vg", "bestek"] as const;

export interface TemplateBlad {
  soort: BladSoort;
  /** De naam van het blad; zonder: de standaardnaam van de soort. */
  naam?: string | Tekst;
  /** Plan: blvc, vg of bestek. */
  bibliotheek?: string;
  /** Quickscan: het thema. */
  thema?: QuickscanThema;
  /** PvE: een sjabloon van de kern (woning, appartement, kantoor); quickscan stikstof: nieuwbouw, groot, verbouw. */
  sjabloon?: string;
  /** Energie: de gebouwfunctie van het model (`@openaec/energie`). */
  gebouwfunctie?: string;
  /** Een eigen template: de inhoud van het bewaarde blad, zonder wat bij één project hoort. */
  document?: Record<string, unknown>;
  /** Rekenblad: de rekentekst, als tekst of per taal. */
  bron?: string | Tekst;
  /**
   * Rekenblad, in plaats van `bron`: het id van een ingebouwd template van één rekenblad. Zo
   * staat de tekst van een rapport op één plek, en noemt een samengesteld template hem alleen.
   */
  template?: string;
}

export interface RapportTemplate {
  formaat: number;
  id: string;
  groep: TemplateGroep;
  naam: Tekst;
  uitleg: Tekst;
  bladen: TemplateBlad[];
  /** Het land waar dit rapport bij hoort (code uit de projectgegevens, zoals NL); zonder: elk land. */
  land?: string;
  /** Een concept: de opzet staat, de inhoud is nog niet nagekeken. */
  status?: "concept";
  /**
   * Het rapport wordt uit het IFC-model van het project gegenereerd en blijft eraan gekoppeld
   * (requirements/genereren). Zonder model komen de bladen er leeg, en genereert u later.
   */
  uitModel?: true;
}

const LAND = /^[A-Z]{2}$/;
/** Een rekentekst in een template mag lang zijn, maar niet onbegrensd. */
const MAX_BRON = 400_000;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_ID = 80;
const MAX_NAAM = 200;
const MAX_UITLEG = 4000;
const MAX_BLADEN = 20;
/** Een template met documenten mag groot zijn (een bestek), maar niet onbegrensd. */
export const MAX_TEKENS = 4 * 1024 * 1024;

const BLADVELDEN = new Set(["soort", "naam", "bibliotheek", "thema", "sjabloon", "gebouwfunctie", "document", "bron", "template"]);
const TEMPLATEVELDEN = new Set(["formaat", "id", "groep", "naam", "uitleg", "bladen", "land", "status", "uitModel"]);

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function leesTekst(x: unknown, max: number, leegMag: boolean): Tekst | null {
  if (!isObject(x)) return null;
  const goed = (v: unknown) => typeof v === "string" && v.length <= max && (leegMag || v.trim() !== "");
  if (!goed(x.nl) || !goed(x.en)) return null;
  if (x.lt !== undefined && !goed(x.lt)) return null;
  if (Object.keys(x).some((k) => k !== "nl" && k !== "en" && k !== "lt")) return null;
  return { nl: x.nl as string, en: x.en as string, ...(typeof x.lt === "string" ? { lt: x.lt } : {}) };
}

/** Een tekst in de taal van de app; zonder die taal Engels. */
export function inTaal(t: Tekst | string, taal: string): string {
  if (typeof t === "string") return t;
  const kort = (taal || "en").split("-")[0];
  return (kort === "nl" ? t.nl : kort === "lt" ? t.lt : undefined) || t.en;
}

function leesBlad(x: unknown, nr: number): TemplateBlad | string {
  const waar = `blad ${nr}`;
  if (!isObject(x)) return `${waar}: geen object`;
  const onbekend = Object.keys(x).find((k) => !BLADVELDEN.has(k));
  if (onbekend) return `${waar}: onbekend veld "${onbekend}"`;
  if (!SOORTEN.includes(x.soort as BladSoort)) return `${waar}: onbekende soort "${String(x.soort)}"`;
  const soort = x.soort as BladSoort;
  const blad: TemplateBlad = { soort };
  if (x.naam !== undefined) {
    const naam = typeof x.naam === "string" ? (x.naam.trim() && x.naam.length <= MAX_NAAM ? x.naam : null) : leesTekst(x.naam, MAX_NAAM, false);
    if (!naam) return `${waar}: ongeldige naam`;
    blad.naam = naam;
  }
  const alleen = (veld: string, soorten: BladSoort[]) => (x[veld] !== undefined && !soorten.includes(soort) ? `${waar}: "${veld}" hoort niet bij ${soort}` : null);
  const verkeerd = alleen("bibliotheek", ["plan"]) ?? alleen("thema", ["quickscan"]) ?? alleen("sjabloon", ["pve", "quickscan"]) ?? alleen("gebouwfunctie", ["energie"]);
  if (verkeerd) return verkeerd;
  if (soort === "plan") {
    if (!PLANBIBLIOTHEKEN.includes(x.bibliotheek as (typeof PLANBIBLIOTHEKEN)[number])) return `${waar}: een plan vraagt bibliotheek ${PLANBIBLIOTHEKEN.join(", ")}`;
    blad.bibliotheek = x.bibliotheek as string;
  }
  if (soort === "quickscan") {
    if (!THEMAS.includes(x.thema as QuickscanThema)) return `${waar}: een quickscan vraagt een thema (${THEMAS.join(", ")})`;
    blad.thema = x.thema as QuickscanThema;
    if (x.sjabloon !== undefined && blad.thema !== "stikstof") return `${waar}: alleen de stikstof-quickscan kent een sjabloon`;
  }
  if (x.sjabloon !== undefined) {
    if (typeof x.sjabloon !== "string" || !ID.test(x.sjabloon) || x.sjabloon.length > MAX_ID) return `${waar}: ongeldig sjabloon`;
    blad.sjabloon = x.sjabloon;
  }
  if (x.gebouwfunctie !== undefined) {
    if (!BUILDING_FUNCTIONS.includes(x.gebouwfunctie as IProject["buildingFunction"])) return `${waar}: onbekende gebouwfunctie "${String(x.gebouwfunctie)}"`;
    blad.gebouwfunctie = x.gebouwfunctie as string;
  }
  if (x.bron !== undefined && soort !== "rekenblad") return `${waar}: "bron" hoort niet bij ${soort}`;
  if (x.template !== undefined && soort !== "rekenblad") return `${waar}: "template" hoort niet bij ${soort}`;
  if (soort === "rekenblad") {
    if (x.document !== undefined) return `${waar}: "document" hoort niet bij rekenblad`;
    if (x.template !== undefined) {
      if (x.bron !== undefined) return `${waar}: een rekenblad heeft "bron" of "template", niet allebei`;
      if (typeof x.template !== "string" || !ID.test(x.template) || x.template.length > MAX_ID) return `${waar}: ongeldig template`;
      blad.template = x.template;
      return blad;
    }
    const bron = typeof x.bron === "string" ? (x.bron.trim() && x.bron.length <= MAX_BRON ? x.bron : null) : leesTekst(x.bron, MAX_BRON, false);
    if (!bron) return `${waar}: een rekenblad vraagt de rekentekst in "bron"`;
    blad.bron = bron;
  }
  if (x.document !== undefined) {
    if (!isObject(x.document)) return `${waar}: het document is geen object`;
    if (soort === "quickscan" && x.document.thema !== undefined && x.document.thema !== blad.thema) return `${waar}: het document hoort bij een ander thema`;
    if (soort === "plan" && x.document.bibliotheek !== undefined && x.document.bibliotheek !== blad.bibliotheek) return `${waar}: het document hoort bij een andere bibliotheek`;
    blad.document = x.document;
  }
  return blad;
}

/** De uitslag van het lezen: het template, of waarom het geweigerd is. */
export type Gelezen = { template: RapportTemplate; fout: null } | { template: null; fout: string };

/**
 * Leest één template en controleert alles. Een nieuwer formaat dan deze app kent, een onbekend
 * veld, een onbekende soort of groep: geweigerd, met de reden (Nederlands, voor de melding).
 */
export function leesTemplate(x: unknown): Gelezen {
  const weg = (fout: string): Gelezen => ({ template: null, fout });
  if (!isObject(x)) return weg("geen template (geen JSON-object)");
  if (typeof x.formaat !== "number") return weg("formaat ontbreekt");
  if (x.formaat > FORMAAT) return weg(`formaat ${x.formaat} is nieuwer dan deze app (${FORMAAT})`);
  const onbekend = Object.keys(x).find((k) => !TEMPLATEVELDEN.has(k));
  if (onbekend) return weg(`onbekend veld "${onbekend}"`);
  if (typeof x.id !== "string" || !ID.test(x.id) || x.id.length > MAX_ID) return weg("ongeldig id (kleine letters, cijfers en streepjes)");
  if (!GROEPEN.includes(x.groep as TemplateGroep)) return weg(`onbekende groep "${String(x.groep)}"`);
  const naam = leesTekst(x.naam, MAX_NAAM, false);
  if (!naam) return weg("naam ontbreekt in het Nederlands of Engels");
  const uitleg = leesTekst(x.uitleg, MAX_UITLEG, true);
  if (!uitleg) return weg("uitleg ontbreekt in het Nederlands of Engels");
  if (!Array.isArray(x.bladen) || x.bladen.length === 0 || x.bladen.length > MAX_BLADEN) return weg(`een template heeft 1 tot ${MAX_BLADEN} bladen`);
  const bladen: TemplateBlad[] = [];
  for (const [i, b] of x.bladen.entries()) {
    const blad = leesBlad(b, i + 1);
    if (typeof blad === "string") return weg(blad);
    bladen.push(blad);
  }
  try {
    if (JSON.stringify(x).length > MAX_TEKENS) return weg("te groot");
  } catch {
    return weg("niet als JSON te schrijven");
  }
  if (x.land !== undefined && (typeof x.land !== "string" || !LAND.test(x.land))) return weg("ongeldig land (twee hoofdletters, zoals NL)");
  if (x.status !== undefined && x.status !== "concept") return weg(`onbekende status "${String(x.status)}"`);
  if (x.uitModel !== undefined && x.uitModel !== true) return weg("uitModel is true of ontbreekt");
  if (x.uitModel && !bladen.some((b) => b.soort === "rekenblad" || b.soort === "bbl")) return weg("uitModel vraagt een rekenblad of een Bbl-toets: alleen die worden uit het model gegenereerd");
  return {
    template: {
      formaat: FORMAAT, id: x.id, groep: x.groep as TemplateGroep, naam, uitleg, bladen,
      ...(typeof x.land === "string" ? { land: x.land } : {}),
      ...(x.status === "concept" ? { status: "concept" as const } : {}),
      ...(x.uitModel === true ? { uitModel: true as const } : {}),
    },
    fout: null,
  };
}

/** De landen waar ingebouwde of eigen templates voor zijn, op code. */
export const landenVan = (lijst: readonly RapportTemplate[]): string[] => [...new Set(lijst.map((t) => t.land).filter((l): l is string => !!l))].sort();

/** Of een template bij dit land hoort: een template zonder land hoort bij elk land, en zonder keuze past alles. */
export const pastBijLand = (t: RapportTemplate, land: string | null): boolean => !land || !t.land || t.land === land;

/** Eén blad of meer: enkel of samengesteld. */
export const isSamengesteld = (t: RapportTemplate) => t.bladen.length > 1;

// ── De ingebouwde templates ─────────────────────────────────────────────────

function leesIngebouwd(): RapportTemplate[] {
  const lijst: RapportTemplate[] = [];
  for (const [bestand, inhoud] of Object.entries(INGEBOUWDE_BESTANDEN)) {
    const g = leesTemplate(inhoud);
    // Een fout in een meegeleverd bestand vangt check-rapporttemplates.mjs; de app slaat hem over.
    if (g.fout !== null) {
      console.error(`Rapporttemplate ${bestand}: ${g.fout}`);
      continue;
    }
    if (`${g.template.id}.json` !== bestand || lijst.some((t) => t.id === g.template.id)) {
      console.error(`Rapporttemplate ${bestand}: id ${g.template.id} past niet bij de bestandsnaam of bestaat al`);
      continue;
    }
    lijst.push(g.template);
  }
  return lijst;
}

export const INGEBOUWD: readonly RapportTemplate[] = leesIngebouwd();

/**
 * De rekentekst en de naam van een rekenblad in een template, ook als het blad naar een ander
 * ingebouwd template wijst (`template`). Zonder eigen naam: null, dan heet het blad naar het
 * template waar het in staat. Gooit als het genoemde template er niet is.
 */
export function rekenbladVan(b: TemplateBlad): { bron: string | Tekst; naam: string | Tekst | null } {
  if (b.template === undefined) return { bron: b.bron as string | Tekst, naam: b.naam ?? null };
  const t = INGEBOUWD.find((x) => x.id === b.template);
  const blad = t?.bladen.length === 1 ? t.bladen[0] : undefined;
  if (!t || blad?.bron === undefined) throw new Error(`het template "${b.template}" is er niet, of is niet één rekenblad`);
  return { bron: blad.bron, naam: b.naam ?? blad.naam ?? t.naam };
}

// ── Eigen templates ────────────────────────────────────────────────────────

/** Een eigen template heeft een id met dit voorvoegsel; zo botst het nooit met een ingebouwd. */
export const EIGEN = "eigen-";

export const isEigen = (t: RapportTemplate | string) => (typeof t === "string" ? t : t.id).startsWith(EIGEN);

/** Een vrij id voor een eigen template, uit de naam. */
export function eigenId(naam: string, bezet: Iterable<string>): string {
  const basis = `${EIGEN}${naam.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "template"}`;
  const al = new Set(bezet);
  if (!al.has(basis)) return basis;
  for (let n = 2; ; n++) if (!al.has(`${basis}-${n}`)) return `${basis}-${n}`;
}

/** De eigen templates uit de instellingen: alleen wat klopt, de rest valt weg. */
export function leesEigenLijst(x: unknown): RapportTemplate[] {
  if (!Array.isArray(x)) return [];
  const uit: RapportTemplate[] = [];
  for (const t of x) {
    const g = leesTemplate(t);
    if (g.fout === null && isEigen(g.template) && !uit.some((u) => u.id === g.template.id)) uit.push(g.template);
  }
  return uit;
}

/** Een eigen template erbij; hetzelfde id vervangt. */
export const metEigen = (lijst: readonly RapportTemplate[], t: RapportTemplate): RapportTemplate[] =>
  lijst.some((u) => u.id === t.id) ? lijst.map((u) => (u.id === t.id ? t : u)) : [...lijst, t];

export const zonderEigen = (lijst: readonly RapportTemplate[], id: string): RapportTemplate[] => lijst.filter((t) => t.id !== id);

/** Een nieuwe naam in de taal van de app; zijn de talen gelijk, dan alle talen. */
export function hernoemd(t: RapportTemplate, naam: string, taal: string): RapportTemplate {
  const schoon = naam.trim().slice(0, MAX_NAAM);
  if (!schoon) return t;
  const kort = (taal || "en").split("-")[0];
  const gelijk = t.naam.nl === t.naam.en && (t.naam.lt === undefined || t.naam.lt === t.naam.en);
  if (gelijk) return { ...t, naam: { nl: schoon, en: schoon, ...(t.naam.lt !== undefined ? { lt: schoon } : {}) } };
  const veld = kort === "nl" ? "nl" : kort === "lt" ? "lt" : "en";
  return { ...t, naam: { ...t.naam, [veld]: schoon } };
}

/** Een Requirements-blad zoals de store het kent; alleen de velden die een template gebruikt. */
export interface BronBlad {
  naam: string;
  templateId?: string;
  plan?: PlanDocument;
  oppervlakte?: OppervlakteDocument;
  pve?: PveDocument;
  bbl?: BblDocument;
  energie?: IProject;
  oplevering?: OpleverDossier;
  quickscan?: QuickscanDocument;
}

/** Wat bij een project hoort en niet in een template: vaststellen, revisies, de koppeling met een oppervlakteblad. */
const alsConcept = <T extends { status: string; revisies: unknown[] }>(d: T): T => ({ ...d, status: "concept", revisies: [] });
const COMPONENT_TERUG = new Set(["gecontroleerd", "definitief"]);
const componentConcept = (c: PlanComponent): PlanComponent => (COMPONENT_TERUG.has(c.status) ? { ...c, status: "concept" } : c);

/**
 * Een blad als blad van een template: de inhoud zonder wat bij dit ene project hoort. Een
 * quickscan houdt alleen de invoer over het werk (sjabloon en materieel, verstoring, werkdiepte),
 * niet het werkgebied of wat er bij de diensten is opgehaald. Geen Requirements-blad: null.
 */
export function bladAlsTemplate(ex: BronBlad): TemplateBlad | null {
  const naam = ex.naam;
  const kaal = <T extends object>(d: T) => JSON.parse(JSON.stringify(d)) as Record<string, unknown>;
  switch (ex.templateId) {
    case PLAN_BLAD:
      return ex.plan ? { soort: "plan", naam, bibliotheek: ex.plan.bibliotheek, document: kaal({ ...alsConcept(ex.plan), componenten: ex.plan.componenten.map(componentConcept) }) } : null;
    case OPPERVLAKTE_BLAD:
      return ex.oppervlakte ? { soort: "oppervlakte", naam, document: kaal(alsConcept(ex.oppervlakte)) } : null;
    case PVE_BLAD: {
      if (!ex.pve) return null;
      const { oppervlakte: _koppeling, ...pve } = alsConcept(ex.pve);
      return { soort: "pve", naam, document: kaal(pve) };
    }
    case BBL_BLAD: {
      if (!ex.bbl) return null;
      // De koppeling met de oppervlakteberekening en de herkomst uit het model horen bij dit project.
      const { oppervlakte: _koppeling, model: _model, ...bbl } = alsConcept(ex.bbl);
      return { soort: "bbl", naam, document: kaal(bbl) };
    }
    case ENERGIE_BLAD:
      return ex.energie ? { soort: "energie", naam, document: energieVoorBestand({ ...ex.energie, address: "", city: "" }) } : null;
    case OPLEVER_BLAD:
      return ex.oplevering ? { soort: "oplevering", naam, document: kaal({ ...alsConcept(ex.oplevering), opleverdatum: "" }) } : null;
    case QUICKSCAN_BLAD: {
      const q = ex.quickscan;
      if (!q) return null;
      const invoer: Record<string, unknown> = { thema: q.thema, uitvoering: q.uitvoering, toelichting: q.toelichting };
      if (q.stikstof) invoer.stikstof = { inzet: q.stikstof.inzet };
      if (q.archeologie) invoer.archeologie = { verstoring: q.archeologie.verstoring };
      if (q.oo) invoer.oo = { werk: q.oo.werk };
      if (q.bodem) invoer.bodem = { werk: q.bodem.werk };
      if (q.ecologie) invoer.ecologie = { werk: q.ecologie.werk };
      return { soort: "quickscan", naam, thema: q.thema, document: kaal(invoer) };
    }
    default:
      return null;
  }
}

/** Een eigen template uit bladen van het project; null als er geen Requirements-blad bij is. */
export function eigenTemplateUit(bladen: readonly BronBlad[], naam: string, bezet: Iterable<string>): RapportTemplate | null {
  const lijst = bladen.map(bladAlsTemplate).filter((b): b is TemplateBlad => b !== null).slice(0, MAX_BLADEN);
  if (lijst.length === 0) return null;
  const schoon = naam.trim().slice(0, MAX_NAAM) || "Template";
  const groep = lijst.length > 1 ? "rapporten" : groepVanSoort(lijst[0].soort);
  return { formaat: FORMAAT, id: eigenId(schoon, bezet), groep, naam: { nl: schoon, en: schoon }, uitleg: { nl: "", en: "" }, bladen: lijst };
}

/** De groep die past bij één blad, voor een eigen template van één blad. */
export function groepVanSoort(soort: BladSoort): TemplateGroep {
  return soort === "bbl" ? "regelgeving" : soort === "quickscan" ? "omgeving" : soort === "plan" ? "uitvoering" : soort === "energie" ? "energie" : soort === "oplevering" ? "oplevering" : "gebouw";
}

// ── Bestanden ───────────────────────────────────────────────────────────────

/** De soort in een bestand met templates, zodat een ander JSON-bestand herkend wordt. */
export const BESTANDSSOORT = "openaec-rapporttemplates";

/** Templates als bestand, om te delen met een collega of een ander bureau. */
export function naarBestand(lijst: readonly RapportTemplate[]): string {
  return `${JSON.stringify({ soort: BESTANDSSOORT, formaat: FORMAAT, templates: lijst }, null, 2)}\n`;
}

export type Ingelezen = { templates: RapportTemplate[]; fout: null } | { templates: null; fout: string };

/**
 * De templates uit een bestand: een bestand met `templates`, of één los template. Elk template
 * moet kloppen; één fout weigert het hele bestand. Ids worden eigen ids (ook van een ingebouwd
 * template dat iemand heeft aangepast), en vrij ten opzichte van `bezet`.
 */
export function uitBestand(tekst: string, bezet: Iterable<string>): Ingelezen {
  if (tekst.length > MAX_TEKENS * 2) return { templates: null, fout: "te groot" };
  let data: unknown;
  try {
    data = JSON.parse(tekst);
  } catch {
    return { templates: null, fout: "geen JSON" };
  }
  const los = isObject(data) && data.templates === undefined;
  if (!los && (!isObject(data) || data.soort !== BESTANDSSOORT || !Array.isArray(data.templates))) return { templates: null, fout: "geen bestand met rapporttemplates" };
  if (!los && typeof (data as Record<string, unknown>).formaat === "number" && ((data as Record<string, unknown>).formaat as number) > FORMAAT) return { templates: null, fout: "formaat is nieuwer dan deze app" };
  const ruw = los ? [data] : ((data as Record<string, unknown>).templates as unknown[]);
  if (ruw.length === 0) return { templates: null, fout: "geen templates in het bestand" };
  const al = new Set(bezet);
  const uit: RapportTemplate[] = [];
  for (const [i, r] of ruw.entries()) {
    const g = leesTemplate(r);
    if (g.fout !== null) return { templates: null, fout: `template ${i + 1}: ${g.fout}` };
    const basis = g.template.id.startsWith(EIGEN) ? g.template.id.slice(EIGEN.length) : g.template.id;
    const id = eigenId(basis, al);
    al.add(id);
    uit.push({ ...g.template, id });
  }
  return { templates: uit, fout: null };
}

// ── Toepassen ───────────────────────────────────────────────────────────────

/**
 * Waar een template zijn bladen neerzet. De projectstore in de app (inApp.ts) en de omgeving
 * van de MCP-tools (McpRequirements) hebben deze vorm al.
 */
export interface TemplateDoel {
  kern: Pick<typeof kernApi, "samenstellen" | "pveSamenstellen" | "quickscanNieuw" | "stikstofSjabloon" | "ooWerk" | "bodemWerk" | "ecologieWerk">;
  voegPlanToe(bibliotheek: string, naam?: string): string;
  zetPlan(id: string, plan: PlanDocument): void;
  voegOppervlakteToe(naam?: string): string;
  zetOppervlakte(id: string, oppervlakte: OppervlakteDocument): void;
  voegPveToe(naam?: string, pve?: PveDocument): string;
  zetPve(id: string, pve: PveDocument): void;
  voegBblToe(naam?: string, bbl?: BblDocument): string;
  zetBbl(id: string, bbl: BblDocument): void;
  voegEnergieToe(naam?: string, model?: IProject): string;
  voegOpleveringToe(naam?: string, dossier?: OpleverDossier): string;
  voegQuickscanToe(thema: QuickscanThema, naam?: string, doc?: QuickscanDocument): string;
  /** Een gewoon rekenblad met deze rekentekst. */
  voegRekenbladToe(naam: string, bron: string): string;
}

/** Een blad dat klaarstaat om in het project te komen. */
type Klaar =
  | { soort: "rekenblad"; naam?: string; bron: string }
  | { soort: "plan"; naam?: string; bibliotheek: string; doc: PlanDocument }
  | { soort: "oppervlakte"; naam?: string; doc: OppervlakteDocument }
  | { soort: "pve"; naam?: string; doc: PveDocument }
  | { soort: "bbl"; naam?: string; doc: BblDocument }
  | { soort: "energie"; naam?: string; doc: IProject }
  | { soort: "oplevering"; naam?: string; doc: OpleverDossier }
  | { soort: "quickscan"; naam?: string; thema: QuickscanThema; doc: QuickscanDocument };

function nieuwEnergieId(): string {
  return leegEnergieModel().id;
}

/** De quickscan: nieuw uit de kern (werkgebied uit het adres, standaardinvoer), met de invoer uit het template. */
function quickscanVoor(b: TemplateBlad, kern: TemplateDoel["kern"], ctx: Context): QuickscanDocument {
  const thema = b.thema as QuickscanThema;
  let doc = kern.quickscanNieuw(thema, ctx);
  if (b.sjabloon) doc = kern.stikstofSjabloon(doc, b.sjabloon, ctx);
  if (!b.document) return doc;
  const g = leesQuickscan({ ...b.document, thema });
  doc = { ...doc, uitvoering: g.uitvoering, toelichting: g.toelichting };
  const bewaard = b.document.stikstof;
  if (g.stikstof && doc.stikstof && isObject(bewaard) && isObject(bewaard.inzet)) doc = { ...doc, stikstof: { ...doc.stikstof, inzet: g.stikstof.inzet } };
  if (g.archeologie && doc.archeologie) doc = { ...doc, archeologie: { ...doc.archeologie, verstoring: g.archeologie.verstoring } };
  if (g.oo) doc = kern.ooWerk(doc, g.oo.werk);
  if (g.bodem) doc = kern.bodemWerk(doc, g.bodem.werk);
  if (g.ecologie) doc = kern.ecologieWerk(doc, g.ecologie.werk);
  return doc;
}

/**
 * Bereidt elk blad voor. Gooit bij de eerste fout (een onbekend sjabloon in de kern, een
 * document dat de kern niet aanneemt): dan komt er niets in het project, ook geen half rapport.
 */
function bereidVoor(t: RapportTemplate, doel: TemplateDoel, ctx: Context, taal: string): Klaar[] {
  return t.bladen.map((b, i): Klaar => {
    const naam = b.naam === undefined ? undefined : inTaal(b.naam, taal);
    try {
      switch (b.soort) {
        case "plan": {
          const bib = b.bibliotheek as string;
          const bestaand = b.document ? leesPlanDocument({ ...b.document, bibliotheek: bib }) : undefined;
          return { soort: "plan", naam, bibliotheek: bib, doc: doel.kern.samenstellen(bib, ctx, bestaand) };
        }
        case "oppervlakte":
          return { soort: "oppervlakte", naam, doc: b.document ? alsConcept(leesOppervlakteDocument(b.document)) : leegOppervlakte() };
        case "pve": {
          const doc = b.document ? alsConcept(leesPveDocument(b.document)) : b.sjabloon ? doel.kern.pveSamenstellen(b.sjabloon) : leegPve();
          return { soort: "pve", naam, doc: { ...doc, oppervlakte: null } };
        }
        case "bbl":
          return { soort: "bbl", naam, doc: { ...(b.document ? alsConcept(leesBblDocument(b.document)) : leegBbl()), oppervlakte: null } };
        case "energie": {
          const model = b.document ? { ...leesEnergieModel(b.document), id: nieuwEnergieId() } : leegEnergieModel(naam ?? "");
          if (b.gebouwfunctie) model.buildingFunction = b.gebouwfunctie as IProject["buildingFunction"];
          return { soort: "energie", naam, doc: model };
        }
        case "oplevering":
          return { soort: "oplevering", naam, doc: b.document ? alsConcept(leesOpleverDossier(b.document)) : leegDossier() };
        case "quickscan":
          return { soort: "quickscan", naam, thema: b.thema as QuickscanThema, doc: quickscanVoor(b, doel.kern, ctx) };
        case "rekenblad": {
          const r = rekenbladVan(b);
          return { soort: "rekenblad", naam: r.naam === null ? undefined : inTaal(r.naam, taal), bron: metModule(inTaal(r.bron, taal), b.template ?? t.id) };
        }
      }
    } catch (err) {
      throw new Error(`blad ${i + 1} (${b.soort}): ${(err as Error)?.message ?? String(err)}`);
    }
  });
}

export interface AangemaaktBlad {
  id: string;
  soort: BladSoort;
}

/**
 * Zet de bladen van een template achteraan in het project, in de volgorde van het template.
 * Een programma van eisen en een Bbl-toets uit hetzelfde template toetsen aan de eerste
 * oppervlakteberekening van dat template. Geeft de nieuwe bladen; gooit als het template niet
 * kan, en dan is er niets veranderd.
 */
export function pasTemplateToe(t: RapportTemplate, doel: TemplateDoel, ctx: Context, taal: string): AangemaaktBlad[] {
  const klaar = bereidVoor(t, doel, ctx, taal);
  const uit: AangemaaktBlad[] = [];
  // Het oppervlakteblad heeft pas een id als het er is. Staat het vóór de toets, dan krijgt die
  // de koppeling meteen; staat het erna, dan achteraf (hieronder).
  let oppervlakteId: string | null = null;
  const nogKoppelen: { id: string; k: Extract<Klaar, { soort: "pve" | "bbl" }> }[] = [];
  for (const k of klaar) {
    let id: string;
    switch (k.soort) {
      case "plan":
        id = doel.voegPlanToe(k.bibliotheek, k.naam);
        doel.zetPlan(id, k.doc);
        break;
      case "oppervlakte":
        id = doel.voegOppervlakteToe(k.naam);
        if (k.doc.ruimten.length || k.doc.bouwlagen.length) doel.zetOppervlakte(id, k.doc);
        oppervlakteId ??= id;
        break;
      case "pve":
        id = doel.voegPveToe(k.naam, { ...k.doc, oppervlakte: oppervlakteId });
        if (!oppervlakteId) nogKoppelen.push({ id, k });
        break;
      case "bbl":
        id = doel.voegBblToe(k.naam, { ...k.doc, oppervlakte: oppervlakteId });
        if (!oppervlakteId) nogKoppelen.push({ id, k });
        break;
      case "energie":
        id = doel.voegEnergieToe(k.naam, k.doc);
        break;
      case "oplevering":
        id = doel.voegOpleveringToe(k.naam, k.doc);
        break;
      case "quickscan":
        id = doel.voegQuickscanToe(k.thema, k.naam, k.doc);
        break;
      case "rekenblad":
        // Zonder naam in het template heet het blad naar het template zelf.
        id = doel.voegRekenbladToe(k.naam ?? inTaal(t.naam, taal), k.bron);
        break;
    }
    uit.push({ id, soort: k.soort });
  }
  if (oppervlakteId) {
    for (const { id, k } of nogKoppelen) {
      if (k.soort === "pve") doel.zetPve(id, { ...k.doc, oppervlakte: oppervlakteId });
      else doel.zetBbl(id, { ...k.doc, oppervlakte: oppervlakteId });
    }
  }
  return uit;
}
