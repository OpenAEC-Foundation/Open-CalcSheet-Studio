/**
 * Het model en de bouwplaats van het project: één IFC-model van het bouwwerk en de
 * inrichting van de bouwplaats eromheen. Het hoort bij het hele project, niet bij een
 * blad: alle plannen kijken naar hetzelfde model.
 *
 * Het IFC-bestand staat als base64 in het project, zodat het projectbestand
 * overdraagbaar blijft. De feiten (hoogte, contour, bouwlagen…) worden er bij het
 * inlezen uit afgeleid door de Rust-kern en meebewaard, zodat MCP en plannen ze ook
 * kennen voordat de app het model opnieuw heeft gelezen.
 *
 * Puur: projectBestand.ts gebruikt dit bestand, en de controlescripts laden het in Node.
 */
import type { Bouwplaats, BouwplaatsObject, Feiten } from "../requirements/typen.ts";

/** Vaste id van de knoop Model en bouwplaats in de projectboom; geen exemplaar. */
export const BOUWMODEL_ID = "__bouwmodel__";

export interface IfcBestand {
  bestandsnaam: string;
  /** Base64. */
  data: string;
  grootte: number;
  /** Verschuiving (x, y) in meter van een model in landelijke coördinaten naar de bouwplaats. */
  oorsprong?: [number, number];
}

export interface BouwModel {
  ifc?: IfcBestand;
  feiten?: Feiten;
  bouwplaats: Bouwplaats;
}

export function leegBouwmodel(): BouwModel {
  return { bouwplaats: { objecten: [] } };
}

export function heeftModelInhoud(m: BouwModel | undefined): boolean {
  return !!m && (!!m.ifc || m.bouwplaats.objecten.length > 0 || m.bouwplaats.bouwhoogteM !== undefined || (m.bouwplaats.contour?.length ?? 0) > 0);
}

const getal = (x: unknown, standaard = 0) => (typeof x === "number" && Number.isFinite(x) ? x : standaard);

function punten(x: unknown): [number, number][] {
  if (!Array.isArray(x)) return [];
  return x
    .filter((p): p is [number, number] => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map((p) => [p[0], p[1]]);
}

export function leesObject(x: unknown): BouwplaatsObject | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id || typeof o.soort !== "string" || !o.soort) return null;
  const eig = o.eigenschappen && typeof o.eigenschappen === "object" && !Array.isArray(o.eigenschappen)
    ? Object.fromEntries(Object.entries(o.eigenschappen as Record<string, unknown>).filter((e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1])))
    : {};
  return {
    id: o.id,
    soort: o.soort,
    naam: typeof o.naam === "string" ? o.naam : "",
    x: getal(o.x),
    y: getal(o.y),
    z: getal(o.z),
    rotatie: getal(o.rotatie),
    fase: typeof o.fase === "string" ? o.fase : "",
    eigenschappen: eig,
    punten: punten(o.punten),
  };
}

/** Het model uit de opgeslagen staat of uit een bestand (attribuut + objecten). */
export function leesBouwmodel(x: unknown): BouwModel {
  const m = leegBouwmodel();
  if (!x || typeof x !== "object" || Array.isArray(x)) return m;
  const r = x as Record<string, unknown>;
  const ifc = r.ifc as Record<string, unknown> | undefined;
  if (ifc && typeof ifc.data === "string" && ifc.data) {
    m.ifc = { bestandsnaam: typeof ifc.bestandsnaam === "string" ? ifc.bestandsnaam : "model.ifc", data: ifc.data, grootte: getal(ifc.grootte) };
    const o = punten([ifc.oorsprong])[0];
    if (o) m.ifc.oorsprong = o;
  }
  if (r.feiten && typeof r.feiten === "object" && !Array.isArray(r.feiten)) m.feiten = r.feiten as Feiten;
  const bp = (r.bouwplaats && typeof r.bouwplaats === "object" ? r.bouwplaats : r) as Record<string, unknown>;
  m.bouwplaats.objecten = (Array.isArray(bp.objecten) ? bp.objecten : Array.isArray(r.objecten) ? r.objecten : [])
    .map(leesObject)
    .filter((o): o is BouwplaatsObject => o !== null);
  if (typeof bp.bouwhoogteM === "number" && bp.bouwhoogteM > 0) m.bouwplaats.bouwhoogteM = bp.bouwhoogteM;
  const contour = punten(bp.contour);
  if (contour.length >= 3) m.bouwplaats.contour = contour;
  if (Array.isArray(bp.fasen)) m.bouwplaats.fasen = bp.fasen.filter((f): f is string => typeof f === "string");
  return m;
}

/** Het attribuut `openaec::calcsheet::model` zoals het in het IFCX komt; de objecten worden eigen knopen. */
export function modelAttribuut(m: BouwModel): Record<string, unknown> {
  return {
    ...(m.ifc ? { ifc: { bestandsnaam: m.ifc.bestandsnaam, mediaType: "application/x-step", grootte: m.ifc.grootte, data: m.ifc.data, ...(m.ifc.oorsprong ? { oorsprong: m.ifc.oorsprong } : {}) } } : {}),
    ...(m.feiten ? { feiten: m.feiten } : {}),
    ...(m.bouwplaats.bouwhoogteM !== undefined ? { bouwhoogteM: m.bouwplaats.bouwhoogteM } : {}),
    ...(m.bouwplaats.contour?.length ? { contour: m.bouwplaats.contour } : {}),
    ...(m.bouwplaats.fasen?.length ? { fasen: m.bouwplaats.fasen } : {}),
  };
}
