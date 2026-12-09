/**
 * Een Bbl-toets genereren uit het IFC-model, en bijhouden of het model daarna veranderd is.
 *
 * De ruimten zelf (naam, bouwlaag, oppervlakte, hoogte, verblijfsobject) neemt de
 * oppervlakteberekening over uit het model; dat doet de kern (`oppervlakteImporteer`). Dit
 * bestand leidt af wat de Bbl-toets daarbovenop uit het model kan halen, en legt bij het blad
 * vast waar het vandaan komt (`BblDocument.model`):
 *
 *   • de breedte van een ruimte, alleen als de ruimte een rechthoek langs de assen is (de vloer
 *     vult zijn omhullende rechthoek). Bij een andere vorm blijft het veld leeg: onbekend;
 *   • de ramen in de buitengevel van een ruimte, met de kozijnmaat boven 0,6 m. De factoren
 *     C_b en C_u blijven leeg, zodat het daglicht "niet te bepalen" is tot de gebruiker ze
 *     volgens NEN 2057 heeft ingevuld en het glasoppervlak heeft nagekeken.
 *
 * Wat de gebruiker daarna zelf wijzigt, blijft staan als de toets opnieuw wordt gegenereerd:
 * een veld wordt alleen overschreven als het nog de waarde heeft die er de vorige keer uit het
 * model kwam.
 *
 * Puur: de controlescripts laden dit bestand in Node.
 */
import type { BblAfgeleid, BblDocument, BblModelbron, IfcElement, OppervlakteDocument, Raam } from "../typen.ts";
import type { IfcRuimte } from "../model/ifcLezen.ts";
import { bblRuimte, leegBbl, zetBblRuimte } from "../../store/bblBlad.ts";

/** Wat de generator van het model nodig heeft. */
export interface ModelInvoer {
  bestandsnaam: string;
  versie: string;
  ruimten: readonly IfcRuimte[];
  elementen: readonly IfcElement[];
}

/** Onder deze hoogte boven de vloer telt glas niet mee voor het daglicht. */
const ONDERGRENS_GLAS_M = 0.6;
/** Zo ver mag een raam (in de wand) van de ruimte af liggen om erbij te horen. */
const WANDDIKTE_M = 0.6;
/** Een dikker "raam" staat schuin op de assen, of is geen vlak raam: de omhullende doos zegt dan niets. */
const MAX_DIKTE_M = 0.6;
/** Aandeel van de omhullende rechthoek dat de vloer moet vullen om als rechthoek te tellen. */
const RECHTHOEK = 0.98;
export const RAAM_UIT_MODEL = "kozijnmaat uit model";

const rond = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

let laatste: { data: string; grootte: number; versie: string } | null = null;

/** Een vingerafdruk van het modelbestand in het project: verandert als het bestand verandert. */
export function modelversie(ifc: { data: string; grootte: number }): string {
  if (laatste && laatste.data === ifc.data && laatste.grootte === ifc.grootte) return laatste.versie;
  // FNV-1a, 32 bits: genoeg om een gewijzigd bestand te herkennen; geen beveiliging.
  let h = 0x811c9dc5;
  for (let i = 0; i < ifc.data.length; i++) {
    h ^= ifc.data.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const versie = `${ifc.grootte}-${(h >>> 0).toString(16).padStart(8, "0")}`;
  laatste = { data: ifc.data, grootte: ifc.grootte, versie };
  return versie;
}

/** Wat van een ruimte uit het model in de toets terechtkomt; de naam staat vooraan. */
export function ruimteVingerafdruk(r: IfcRuimte): string {
  const m2 = r.nettoQto ?? r.oppervlakteGeometrie;
  const plek = [...r.min, ...r.max].map((x) => x.toFixed(2)).join(",");
  return [r.naam, r.omschrijving, r.bouwlaag ?? "", r.zone ?? "", m2.toFixed(2), r.hoogte.toFixed(2), plek].join("|");
}

/** De kleinste breedte van een ruimte, of undefined als hij geen rechthoek langs de assen is. */
export function breedteVan(r: IfcRuimte): number | undefined {
  const dx = r.max[0] - r.min[0];
  const dy = r.max[1] - r.min[1];
  if (!(dx > 0) || !(dy > 0) || r.oppervlakteGeometrie < RECHTHOEK * dx * dy) return undefined;
  return rond(Math.min(dx, dy));
}

const isRaam = (e: IfcElement) => /^IfcWindow/i.test(e.klasse);
const isBinnen = (e: IfcElement) => /^(nee|false|\.f\.)$/i.test(e.eigenschappen?.IsExternal ?? "");

/**
 * De ramen per ruimte (GlobalId van de ruimte). Een raam hoort bij de ruimte waar het over de
 * grootste lengte aan grenst; een binnenraam (IsExternal nee) en een raam dat schuin op de
 * assen staat doen niet mee.
 */
export function ramenPerRuimte(ruimten: readonly IfcRuimte[], elementen: readonly IfcElement[]): Map<string, Raam[]> {
  const uit = new Map<string, Raam[]>();
  for (const e of elementen) {
    if (!isRaam(e) || isBinnen(e)) continue;
    const dx = e.max[0] - e.min[0];
    const dy = e.max[1] - e.min[1];
    const langsX = dx >= dy;
    if (Math.min(dx, dy) > MAX_DIKTE_M || !(Math.max(dx, dy) > 0)) continue;
    // Het raam zit in de wand, naast de ruimte: verbreed het dwars op het raam met de wanddikte.
    const min = [e.min[0] - (langsX ? 0 : WANDDIKTE_M), e.min[1] - (langsX ? WANDDIKTE_M : 0)];
    const max = [e.max[0] + (langsX ? 0 : WANDDIKTE_M), e.max[1] + (langsX ? WANDDIKTE_M : 0)];
    let beste: IfcRuimte | null = null;
    let lengte = 0;
    for (const r of ruimten) {
      if (r.buiten || (e.bouwlaag && r.bouwlaag && e.bouwlaag !== r.bouwlaag)) continue;
      if (!(e.min[2] < r.max[2] && e.max[2] > r.min[2])) continue;
      const ox = Math.min(max[0], r.max[0]) - Math.max(min[0], r.min[0]);
      const oy = Math.min(max[1], r.max[1]) - Math.max(min[1], r.min[1]);
      if (!(ox > 0 && oy > 0)) continue;
      const langs = langsX ? ox : oy;
      if (langs > lengte) {
        lengte = langs;
        beste = r;
      }
    }
    if (!beste) continue;
    const onder = Math.max(e.min[2], beste.min[2] + ONDERGRENS_GLAS_M);
    const glasM2 = rond(Math.max(dx, dy) * Math.max(0, e.max[2] - onder));
    if (!(glasM2 > 0)) continue;
    const naam = `${e.naam.trim() || "Raam"} (${RAAM_UIT_MODEL})`;
    uit.set(beste.globalId, [...(uit.get(beste.globalId) ?? []), { naam, glasM2 }]);
  }
  return uit;
}

/** Per ruimte van de oppervlakteberekening (id) wat het model erover zegt. */
export function afgeleidUitModel(model: Pick<ModelInvoer, "ruimten" | "elementen">, oppervlakte: OppervlakteDocument): Record<string, BblAfgeleid> {
  const opGid = new Map(model.ruimten.map((r) => [r.globalId, r]));
  const ramen = ramenPerRuimte(model.ruimten, model.elementen);
  const uit: Record<string, BblAfgeleid> = {};
  for (const r of oppervlakte.ruimten) {
    const bron = r.globalId && !r.vervallen ? opGid.get(r.globalId) : undefined;
    if (!bron) continue;
    const regel: BblAfgeleid = {};
    const breedte = breedteVan(bron);
    if (breedte !== undefined) regel.breedteM = breedte;
    const lijst = ramen.get(bron.globalId);
    if (lijst?.length) regel.ramen = lijst;
    uit[r.id] = regel;
  }
  return uit;
}

const gelijk = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * De Bbl-toets gevuld uit het model. `oppervlakte` is de oppervlakteberekening ná het overnemen
 * van de ruimten. Met `bestaand` (opnieuw genereren) blijft staan wat de gebruiker zelf invulde.
 * Verandert er iets aan een vastgestelde toets, dan wordt hij weer een concept.
 */
export function genereerBbl(bestaand: BblDocument | undefined, oppervlakte: OppervlakteDocument, model: ModelInvoer, op: string): BblDocument {
  const begin = bestaand ?? leegBbl();
  const vorige = begin.model?.afgeleid ?? {};
  const afgeleid = afgeleidUitModel(model, oppervlakte);
  let doc = begin;
  for (const id of new Set([...Object.keys(afgeleid), ...Object.keys(vorige)])) {
    const nu = bblRuimte(doc, id);
    const nieuw = afgeleid[id] ?? {};
    const oud = vorige[id] ?? {};
    const w: Parameters<typeof zetBblRuimte>[2] = {};
    if (nu.breedteM == null || nu.breedteM === oud.breedteM) w.breedteM = nieuw.breedteM ?? null;
    if (nu.ramen.length === 0 || gelijk(nu.ramen, oud.ramen)) w.ramen = nieuw.ramen ?? [];
    if (Object.keys(w).length) doc = zetBblRuimte(doc, id, w);
  }
  const bron: BblModelbron = {
    bestandsnaam: model.bestandsnaam,
    versie: model.versie,
    op,
    ruimten: Object.fromEntries(model.ruimten.map((r) => [r.globalId, ruimteVingerafdruk(r)])),
    afgeleid,
  };
  const veranderd = !gelijk(doc.ruimten, begin.ruimten);
  return { ...doc, model: bron, status: veranderd ? "concept" : doc.status };
}

/** Wat er aan de ruimten van het model veranderd is sinds het genereren, met de namen. */
export interface Modelverschil {
  nieuw: string[];
  vervallen: string[];
  gewijzigd: string[];
}

export function verschilMetModel(bron: BblModelbron, ruimten: readonly IfcRuimte[]): Modelverschil {
  const uit: Modelverschil = { nieuw: [], vervallen: [], gewijzigd: [] };
  const nu = new Set<string>();
  for (const r of ruimten) {
    nu.add(r.globalId);
    const toen = bron.ruimten[r.globalId];
    if (toen === undefined) uit.nieuw.push(r.naam);
    else if (toen !== ruimteVingerafdruk(r)) uit.gewijzigd.push(r.naam);
  }
  for (const [gid, afdruk] of Object.entries(bron.ruimten)) if (!nu.has(gid)) uit.vervallen.push(afdruk.split("|")[0]);
  return uit;
}

export const aantalVerschillen = (v: Modelverschil) => v.nieuw.length + v.vervallen.length + v.gewijzigd.length;

/**
 * Hoe de toets er ten opzichte van het model voor staat:
 *   los       niet uit een model gegenereerd;
 *   zonder    wel gegenereerd, maar het project heeft geen model meer;
 *   actueel   het model is het bestand van toen;
 *   gewijzigd het model is een ander bestand of een nieuwe versie.
 */
export type Modelstand = "los" | "zonder" | "actueel" | "gewijzigd";

export function modelstand(bron: BblModelbron | undefined, versieNu: string | null): Modelstand {
  if (!bron) return "los";
  if (versieNu === null) return "zonder";
  return bron.versie === versieNu ? "actueel" : "gewijzigd";
}
