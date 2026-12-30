/**
 * Een planblad: een BLVC-plan, V&G-plan of bestek als blad in het project.
 *
 * Een planblad is een gewoon exemplaar (store/projectStore.ts) met `templateId`
 * PLAN_BLAD, een lege `source` en geen invoer. Het plan zelf staat in `plan`: de
 * secties en componenten uit de bibliotheek, met per component de toepasselijkheid,
 * de eigen uitwerking, de status en de koppelingen. De regels (samenstellen, vragen,
 * controles) staan in de Rust-kern (requirements/kern.ts).
 *
 * Puur: projectBestand.ts gebruikt dit bestand, en de controlescripts laden het in Node.
 */
import type { PlanComponent, PlanDocument, PlanStatus } from "../requirements/typen.ts";

/** `templateId` van een planblad. */
export const PLAN_BLAD = "plan";

export function isPlanBlad(ex: { templateId?: string }): boolean {
  return ex.templateId === PLAN_BLAD;
}

const STATUSSEN: readonly PlanStatus[] = ["concept", "ter_beoordeling", "definitief", "ingediend"];
const COMPONENT_STATUSSEN = ["open", "voorstel", "concept", "gecontroleerd", "definitief"] as const;
const TOEPASSING = ["ja", "nee", "onbekend"] as const;
const HERKOMST = ["bibliotheek", "regel", "ai", "gebruiker"] as const;

const tekst = (x: unknown) => (typeof x === "string" ? x : "");
const lijst = (x: unknown) => (Array.isArray(x) ? x : []);
const keuze = <T extends string>(x: unknown, opties: readonly T[], standaard: T): T =>
  opties.includes(x as T) ? (x as T) : standaard;

function leesComponent(x: unknown): PlanComponent | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const c = x as Record<string, unknown>;
  if (typeof c.id !== "string" || !c.id) return null;
  const waarden = c.waarden && typeof c.waarden === "object" && !Array.isArray(c.waarden)
    ? Object.fromEntries(Object.entries(c.waarden as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string"))
    : {};
  const uit: PlanComponent = {
    id: c.id,
    sectie: tekst(c.sectie),
    titel: tekst(c.titel) || c.id,
    tekst: tekst(c.tekst),
    toepassing: keuze(c.toepassing, TOEPASSING, "onbekend"),
    reden: tekst(c.reden),
    handmatig: c.handmatig === true,
    waarden,
    verantwoordelijke: tekst(c.verantwoordelijke),
    // Een status uit een bestand wordt nooit hoger dan wat er stond; onbekend wordt open.
    status: keuze(c.status, COMPONENT_STATUSSEN, "open"),
    herkomst: keuze(c.herkomst, HERKOMST, "bibliotheek"),
    koppelingen: lijst(c.koppelingen).filter((k): k is string => typeof k === "string"),
    eigen: c.eigen === true,
    velden: lijst(c.velden) as PlanComponent["velden"],
    tags: lijst(c.tags).filter((k): k is string => typeof k === "string"),
    bouwplaats: lijst(c.bouwplaats).filter((k): k is string => typeof k === "string"),
    ifc: lijst(c.ifc).filter((k): k is string => typeof k === "string"),
    wanneer: lijst(c.wanneer) as PlanComponent["wanneer"],
  };
  if (typeof c.uitwerking === "string") uit.uitwerking = c.uitwerking;
  if (c.risico && typeof c.risico === "object") uit.risico = c.risico as PlanComponent["risico"];
  if (typeof c.bron === "string") uit.bron = c.bron;
  // De bestekschrijver: bepalingen en producten blijven zoals ze zijn, alleen wat leesbaar is.
  const bepalingen = lijst(c.bepalingen).filter((b): b is { id: string; waarden?: unknown } => !!b && typeof (b as { id?: unknown }).id === "string").map((b) => ({ id: b.id, waarden: b.waarden && typeof b.waarden === "object" && !Array.isArray(b.waarden) ? Object.fromEntries(Object.entries(b.waarden as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string")) : {} }));
  if (bepalingen.length) uit.bepalingen = bepalingen;
  const producten = lijst(c.producten).filter((p): p is Record<string, unknown> => !!p && typeof p === "object" && typeof (p as { id?: unknown }).id === "string").map((p) => ({ id: p.id as string, onderdeel: tekst(p.onderdeel), fabrikaat: tekst(p.fabrikaat), type: tekst(p.type), eigenschappen: tekst(p.eigenschappen), gelijkwaardig: p.gelijkwaardig !== false }));
  if (producten.length) uit.producten = producten;
  return uit;
}

/**
 * Het plan uit een bestand of de opgeslagen staat. Een onleesbaar plan wordt een leeg
 * concept van dezelfde bibliotheek: nooit iets dat definitief oogt.
 */
export function leesPlanDocument(x: unknown): PlanDocument | undefined {
  if (!x || typeof x !== "object" || Array.isArray(x)) return undefined;
  const p = x as Record<string, unknown>;
  const bibliotheek = tekst(p.bibliotheek);
  if (!bibliotheek) return undefined;
  const componenten = lijst(p.componenten).map(leesComponent);
  const kapot = componenten.some((c) => c === null) || !Array.isArray(p.componenten);
  return {
    bibliotheek,
    bibliotheekVersie: tekst(p.bibliotheekVersie),
    status: kapot ? "concept" : keuze(p.status, STATUSSEN, "concept"),
    revisies: lijst(p.revisies).filter((r) => r && typeof r === "object") as PlanDocument["revisies"],
    secties: lijst(p.secties).filter((s) => s && typeof s === "object" && typeof (s as { id?: unknown }).id === "string") as PlanDocument["secties"],
    componenten: componenten.filter((c): c is PlanComponent => c !== null),
  };
}

/** Een leeg plan: het samenstellen vult het met de bibliotheek. */
export function leegPlan(bibliotheek: string): PlanDocument {
  return { bibliotheek, bibliotheekVersie: "", status: "concept", revisies: [], secties: [], componenten: [] };
}

export const PLAN_NAMEN: Record<string, string> = {
  blvc: "BLVC-plan",
  vg: "V&G-plan",
  bestek: "Bestek",
};
