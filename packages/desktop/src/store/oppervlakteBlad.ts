/**
 * Een oppervlakteberekening als blad: de ruimten van het project met hun categorie,
 * functie, verblijfsobject en oppervlakte, en per bouwlaag de bruto vloeroppervlakte.
 * De totalen (BVO, GO, NVO, VVO, buitenruimte…) rekent de Rust-kern uit
 * (`oppervlakte.rs`); hier staat alleen de invoer.
 *
 * Een oppervlakteblad is een gewoon exemplaar (store/projectStore.ts) met `templateId`
 * OPPERVLAKTE_BLAD, een lege `source` en geen invoer; de berekening staat in `oppervlakte`.
 *
 * Puur: projectBestand.ts gebruikt dit bestand, en de controlescripts laden het in Node.
 */
import type { OppervlakteDocument, Ruimte, RuimteCategorie } from "../requirements/typen.ts";

export const OPPERVLAKTE_BLAD = "oppervlakte";

export function isOppervlakteBlad(ex: { templateId?: string }): boolean {
  return ex.templateId === OPPERVLAKTE_BLAD;
}

export const CATEGORIEEN: readonly RuimteCategorie[] = [
  "verblijf", "functioneel", "verkeer", "technisch", "gemeenschappelijk", "buitenruimte", "externe_berging", "schacht", "liftschacht", "vide", "onbekend",
];
const BRONNEN = ["qto", "geometrie", "handmatig"] as const;
const STATUSSEN = ["concept", "ter_beoordeling", "definitief", "ingediend"] as const;

const getal = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const tekst = (x: unknown) => (typeof x === "string" ? x : "");

function leesRuimte(x: unknown): Ruimte | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const r = x as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id) return null;
  const uit: Ruimte = {
    id: r.id,
    naam: tekst(r.naam),
    bouwlaag: tekst(r.bouwlaag),
    functie: tekst(r.functie),
    object: tekst(r.object),
    categorie: CATEGORIEEN.includes(r.categorie as RuimteCategorie) ? (r.categorie as RuimteCategorie) : "onbekend",
    oppervlakteM2: Math.max(0, getal(r.oppervlakteM2) ?? 0),
    laagM2: Math.max(0, getal(r.laagM2) ?? 0),
    bron: BRONNEN.includes(r.bron as (typeof BRONNEN)[number]) ? (r.bron as Ruimte["bron"]) : "handmatig",
    eigen: Array.isArray(r.eigen) ? r.eigen.filter((v): v is string => typeof v === "string") : [],
  };
  const h = getal(r.hoogteM);
  if (h !== null) uit.hoogteM = h;
  if (typeof r.globalId === "string" && r.globalId) uit.globalId = r.globalId;
  if (r.vervallen === true) uit.vervallen = true;
  if (Array.isArray(r.vlak)) {
    uit.vlak = (r.vlak as unknown[]).filter(
      (d): d is [number, number][] => Array.isArray(d) && d.length === 3 && d.every((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])),
    ).map((d) => d.map((p) => [p[0], p[1]] as [number, number]));
  }
  return uit;
}

/** De berekening uit een bestand of de opgeslagen staat; onleesbaar wordt een leeg concept. */
export function leesOppervlakteDocument(x: unknown): OppervlakteDocument {
  const leeg = leegOppervlakte();
  if (!x || typeof x !== "object" || Array.isArray(x)) return leeg;
  const d = x as Record<string, unknown>;
  const ruimten = (Array.isArray(d.ruimten) ? d.ruimten : []).map(leesRuimte);
  const kapot = !Array.isArray(d.ruimten) || ruimten.some((r) => r === null);
  return {
    ruimten: ruimten.filter((r): r is Ruimte => r !== null),
    bouwlagen: (Array.isArray(d.bouwlagen) ? d.bouwlagen : [])
      .filter((b): b is Record<string, unknown> => !!b && typeof b === "object" && typeof (b as { naam?: unknown }).naam === "string")
      .map((b) => ({
        naam: b.naam as string,
        peil: getal(b.peil),
        bvoM2: getal(b.bvoM2),
        bvoBron: b.bvoBron === "handmatig" ? "handmatig" : b.bvoBron === "vloeren" ? "vloeren" : "geen",
      })),
    status: kapot ? "concept" : STATUSSEN.includes(d.status as (typeof STATUSSEN)[number]) ? (d.status as OppervlakteDocument["status"]) : "concept",
    revisies: Array.isArray(d.revisies) ? (d.revisies as OppervlakteDocument["revisies"]) : [],
  };
}

export function leegOppervlakte(): OppervlakteDocument {
  return { ruimten: [], bouwlagen: [], status: "concept", revisies: [] };
}
