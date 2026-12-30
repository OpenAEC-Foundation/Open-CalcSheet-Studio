/**
 * Een programma van eisen als blad: eisen per ruimtesoort (aantal, oppervlakte per ruimte
 * en samen, vrije hoogte, kwaliteit) en algemene eisen per thema. De toetsing aan de
 * ruimten van een oppervlakteberekening doet de Rust-kern (`pve.rs`); hier staat alleen
 * de invoer.
 *
 * Een PvE-blad is een gewoon exemplaar (store/projectStore.ts) met `templateId` PVE_BLAD,
 * een lege `source` en geen invoer; het programma staat in `pve`.
 *
 * Puur: projectBestand.ts gebruikt dit bestand, en de controlescripts laden het in Node.
 */
import type { Bereik, ComponentStatus, Herkenning, Herkomst, Oordeel, PlanStatus, PveDocument, PveEis, RuimteCategorie, RuimteEis, Toetsmoment } from "../requirements/typen.ts";
import { CATEGORIEEN } from "./oppervlakteBlad.ts";

export const PVE_BLAD = "pve";

export function isPveBlad(ex: { templateId?: string }): boolean {
  return ex.templateId === PVE_BLAD;
}

export const OORDELEN: readonly Oordeel[] = ["voldoet", "voldoet_niet", "niet_te_bepalen", "niet_van_toepassing"];
export const TOETSMOMENTEN: readonly Toetsmoment[] = ["ontwerp", "berekening", "uitvoering", "oplevering"];
const COMPONENTSTATUSSEN: readonly ComponentStatus[] = ["open", "voorstel", "concept", "gecontroleerd", "definitief"];
const HERKOMSTEN: readonly Herkomst[] = ["bibliotheek", "regel", "ai", "gebruiker"];
const STATUSSEN: readonly PlanStatus[] = ["concept", "ter_beoordeling", "definitief", "ingediend"];

const getal = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const tekst = (x: unknown) => (typeof x === "string" ? x : "");
const uit = <T extends string>(lijst: readonly T[], x: unknown, standaard: T): T => (lijst.includes(x as T) ? (x as T) : standaard);
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const teksten = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : []);

function leesBereik(x: unknown): Bereik {
  const b = obj(x);
  const uitkomst: Bereik = {};
  const min = getal(b?.min);
  const max = getal(b?.max);
  if (min !== null) uitkomst.min = min;
  if (max !== null) uitkomst.max = max;
  return uitkomst;
}

function leesHerkenning(x: unknown): Herkenning {
  const h = obj(x);
  const uitkomst: Herkenning = { woorden: teksten(h?.woorden), functie: tekst(h?.functie) };
  if (CATEGORIEEN.includes(h?.categorie as RuimteCategorie)) uitkomst.categorie = h!.categorie as RuimteCategorie;
  return uitkomst;
}

export function leesEis(x: unknown): PveEis | null {
  const e = obj(x);
  if (!e || typeof e.id !== "string" || !e.id) return null;
  return {
    id: e.id,
    thema: tekst(e.thema),
    tekst: tekst(e.tekst),
    toetsing: uit(TOETSMOMENTEN, e.toetsing, "ontwerp"),
    oordeel: uit(OORDELEN, e.oordeel, "niet_te_bepalen"),
    toelichting: tekst(e.toelichting),
    status: uit(COMPONENTSTATUSSEN, e.status, "open"),
    herkomst: uit(HERKOMSTEN, e.herkomst, "gebruiker"),
  };
}

export function leesRuimteEis(x: unknown): RuimteEis | null {
  const e = obj(x);
  if (!e || typeof e.id !== "string" || !e.id) return null;
  const uitkomst: RuimteEis = {
    id: e.id,
    naam: tekst(e.naam),
    omschrijving: tekst(e.omschrijving),
    herkenning: leesHerkenning(e.herkenning),
    ruimten: teksten(e.ruimten),
    aantal: leesBereik(e.aantal),
    oppervlakte: leesBereik(e.oppervlakte),
    totaal: leesBereik(e.totaal),
    kwaliteit: (Array.isArray(e.kwaliteit) ? e.kwaliteit : []).map(leesEis).filter((k): k is PveEis => k !== null),
    status: uit(COMPONENTSTATUSSEN, e.status, "open"),
    herkomst: uit(HERKOMSTEN, e.herkomst, "gebruiker"),
    opmerking: tekst(e.opmerking),
  };
  const h = getal(e.hoogteMinM);
  if (h !== null) uitkomst.hoogteMinM = h;
  return uitkomst;
}

/** Het programma uit een bestand of de opgeslagen staat; onleesbaar wordt een leeg concept. */
export function leesPveDocument(x: unknown): PveDocument {
  const d = obj(x);
  if (!d) return leegPve();
  const eisen = (Array.isArray(d.eisen) ? d.eisen : []).map(leesRuimteEis);
  const algemeen = (Array.isArray(d.algemeen) ? d.algemeen : []).map(leesEis);
  const kapot = eisen.some((e) => e === null) || algemeen.some((e) => e === null);
  const uitkomst: PveDocument = {
    margePct: Math.max(0, getal(d.margePct) ?? 0),
    eisen: eisen.filter((e): e is RuimteEis => e !== null),
    algemeen: algemeen.filter((e): e is PveEis => e !== null),
    status: kapot ? "concept" : uit(STATUSSEN, d.status, "concept"),
    revisies: Array.isArray(d.revisies) ? (d.revisies as PveDocument["revisies"]) : [],
  };
  if (typeof d.sjabloon === "string" && d.sjabloon) uitkomst.sjabloon = d.sjabloon;
  if (typeof d.oppervlakte === "string" && d.oppervlakte) uitkomst.oppervlakte = d.oppervlakte;
  return uitkomst;
}

export function leegPve(): PveDocument {
  return { margePct: 0, eisen: [], algemeen: [], status: "concept", revisies: [] };
}

/** Een nieuwe, lege ruimte-eis van de gebruiker. */
export function nieuweRuimteEis(naam = "Nieuwe ruimtesoort"): RuimteEis {
  return {
    id: `eis-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    naam, omschrijving: "", herkenning: { woorden: [], functie: "" }, ruimten: [],
    aantal: {}, oppervlakte: {}, totaal: {}, kwaliteit: [], status: "concept", herkomst: "gebruiker", opmerking: "",
  };
}

/** Een nieuwe kwaliteitseis of algemene eis van de gebruiker. */
export function nieuweEis(thema = ""): PveEis {
  return {
    id: `k-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    thema, tekst: "", toetsing: "ontwerp", oordeel: "niet_te_bepalen", toelichting: "", status: "concept", herkomst: "gebruiker",
  };
}
