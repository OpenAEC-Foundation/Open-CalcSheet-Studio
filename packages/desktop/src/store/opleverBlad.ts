/**
 * Een opleverdossier als blad: de stukken per bouwdeel, met per stuk de status, een
 * uitslag bij keuringen en het bewijs. Samenstellen, overzicht en vaststellen doet de
 * Rust-kern (`oplevering.rs`); hier staat alleen de invoer.
 *
 * Een dossierblad is een gewoon exemplaar (store/projectStore.ts) met `templateId`
 * OPLEVER_BLAD, een lege `source` en geen invoer; het dossier staat in `oplevering`.
 *
 * Puur: projectBestand.ts gebruikt dit bestand, en de controlescripts laden het in Node.
 */
import type { Bewijs, Bouwdeel, DossierStuk, Herkomst, OpleverDossier, Ontvanger, PlanStatus, StukSoort, StukStatus, Toepassing, Uitslag } from "../requirements/typen.ts";

export const OPLEVER_BLAD = "oplevering";

export function isOpleverBlad(ex: { templateId?: string }): boolean {
  return ex.templateId === OPLEVER_BLAD;
}

export const STUKSOORTEN: readonly StukSoort[] = ["tekening", "berekening", "productinformatie", "garantie", "keuring", "meting", "verklaring", "handleiding", "onderhoud", "foto", "overig"];
export const ONTVANGERS: readonly Ontvanger[] = ["opdrachtgever", "bevoegd_gezag", "beheerder"];
export const STUKSTATUSSEN: readonly StukStatus[] = ["ontbreekt", "aangevraagd", "ontvangen", "gecontroleerd"];
export const UITSLAGEN: readonly Uitslag[] = ["goedgekeurd", "met_voorbehoud", "afgekeurd"];
const TOEPASSINGEN: readonly Toepassing[] = ["ja", "nee", "onbekend"];
const HERKOMSTEN: readonly Herkomst[] = ["bibliotheek", "regel", "ai", "gebruiker"];
const STATUSSEN: readonly PlanStatus[] = ["concept", "ter_beoordeling", "definitief", "ingediend"];

const tekst = (x: unknown) => (typeof x === "string" ? x : "");
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const teksten = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : []);
const uit = <T extends string>(lijst: readonly T[], x: unknown, standaard: T): T => (lijst.includes(x as T) ? (x as T) : standaard);

function leesBewijs(x: unknown): Bewijs | null {
  const b = obj(x);
  if (!b || typeof b.naam !== "string") return null;
  const uitkomst: Bewijs = { naam: b.naam, verwijzing: tekst(b.verwijzing) };
  if (typeof b.blad === "string" && b.blad) uitkomst.blad = b.blad;
  return uitkomst;
}

export function leesStuk(x: unknown): DossierStuk | null {
  const s = obj(x);
  if (!s || typeof s.id !== "string" || !s.id || typeof s.titel !== "string") return null;
  const stuk: DossierStuk = {
    id: s.id,
    bouwdeel: tekst(s.bouwdeel) || "algemeen",
    titel: s.titel,
    omschrijving: tekst(s.omschrijving),
    soort: uit(STUKSOORTEN, s.soort, "overig"),
    voor: teksten(s.voor).filter((v): v is Ontvanger => ONTVANGERS.includes(v as Ontvanger)),
    verplicht: s.verplicht === true,
    toepassing: uit(TOEPASSINGEN, s.toepassing, "onbekend"),
    reden: tekst(s.reden),
    handmatig: s.handmatig === true,
    status: uit(STUKSTATUSSEN, s.status, "ontbreekt"),
    verantwoordelijke: tekst(s.verantwoordelijke),
    datum: tekst(s.datum),
    bewijs: (Array.isArray(s.bewijs) ? s.bewijs : []).map(leesBewijs).filter((b): b is Bewijs => b !== null),
    opmerking: tekst(s.opmerking),
    bestek: teksten(s.bestek),
    pve: teksten(s.pve),
    ifc: teksten(s.ifc),
    koppelingen: teksten(s.koppelingen),
    herkomst: uit(HERKOMSTEN, s.herkomst, "gebruiker"),
    eigen: s.eigen === true,
    aangepast: teksten(s.aangepast),
    wanneer: Array.isArray(s.wanneer) ? s.wanneer.filter((w) => obj(w) !== null) : [],
    standaard: uit(TOEPASSINGEN, s.standaard, "ja"),
  };
  if (UITSLAGEN.includes(s.uitslag as Uitslag)) stuk.uitslag = s.uitslag as Uitslag;
  if (typeof s.bron === "string" && s.bron) stuk.bron = s.bron;
  return stuk;
}

/** Het dossier uit een bestand of de opgeslagen staat; onleesbaar wordt een leeg concept. */
export function leesOpleverDossier(x: unknown): OpleverDossier {
  const d = obj(x);
  if (!d) return leegDossier();
  const stukken = (Array.isArray(d.stukken) ? d.stukken : []).map(leesStuk);
  const kapot = !Array.isArray(d.stukken) || stukken.some((s) => s === null);
  return {
    bibliotheekVersie: tekst(d.bibliotheekVersie),
    bouwdelen: (Array.isArray(d.bouwdelen) ? d.bouwdelen : [])
      .map(obj)
      .filter((b): b is Record<string, unknown> => !!b && typeof b.id === "string" && typeof b.titel === "string")
      .map((b): Bouwdeel => ({ id: b.id as string, titel: b.titel as string })),
    stukken: stukken.filter((s): s is DossierStuk => s !== null),
    opleverdatum: tekst(d.opleverdatum),
    status: kapot ? "concept" : uit(STATUSSEN, d.status, "concept"),
    revisies: Array.isArray(d.revisies) ? (d.revisies as OpleverDossier["revisies"]) : [],
  };
}

/** Een leeg dossier; de editor stelt het bij openen samen. */
export function leegDossier(): OpleverDossier {
  return { bibliotheekVersie: "", bouwdelen: [], stukken: [], opleverdatum: "", status: "concept", revisies: [] };
}

/** Een eigen stuk van de gebruiker. */
export function nieuwStuk(bouwdeel: string, titel = "Nieuw stuk"): DossierStuk {
  return {
    id: `eigen-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    bouwdeel, titel, omschrijving: "", soort: "overig", voor: ["opdrachtgever"], verplicht: false,
    toepassing: "ja", reden: "Zelf toegevoegd.", handmatig: true, status: "ontbreekt", verantwoordelijke: "", datum: "",
    bewijs: [], opmerking: "", bestek: [], pve: [], ifc: [], koppelingen: [], herkomst: "gebruiker", eigen: true,
    aangepast: [], wanneer: [], standaard: "ja",
  };
}
