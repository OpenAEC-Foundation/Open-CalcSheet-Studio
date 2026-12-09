/**
 * De maten van een element uit zijn vorm: wat je uit het model als invoer van een
 * rekenblad kunt overnemen. Alles in meters (z omhoog), zoals model/ifcLezen.ts de vorm
 * levert.
 *
 * De lengte is de grootste afmeting langs de hoofdrichting van het element: ook een
 * schuine ligger krijgt zo zijn eigen lengte en niet die van zijn omhullende doos. Van de
 * twee richtingen dwars daarop is de hoogte de meest verticale en de breedte de andere;
 * bij een staand element (een kolom, een paal) is de hoogte de grootste van de twee.
 * Het volume is dat van de gesloten vorm; een open vorm geeft geen betrouwbaar volume.
 */
import type { ModelElement } from "./ifcLezen";

export interface ElementMaten {
  lengte: number;
  breedte: number;
  hoogte: number;
  /** Onderkant en bovenkant, als peil in het model. */
  onderkant: number;
  bovenkant: number;
  volume: number;
}

type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const kruis = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** De afmeting van de punten langs een richting. */
function maat(p: Float32Array, as: V3): number {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const d = p[i] * as[0] + p[i + 1] * as[1] + p[i + 2] * as[2];
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return max - min;
}

/** De hoofdrichting van de punten: de richting waarin ze het meest gespreid liggen. */
function hoofdrichting(p: Float32Array): V3 {
  const n = p.length / 3;
  const m: V3 = [0, 0, 0];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) m[k] += p[i + k] / n;
  // De covariantie van de punten, en daarvan de grootste eigenvector (machtsmethode).
  const c = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < p.length; i += 3) {
    const d = [p[i] - m[0], p[i + 1] - m[1], p[i + 2] - m[2]];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) c[a][b] += d[a] * d[b];
  }
  // Begin bij de as met de grootste spreiding: dan loopt de methode nooit vast op nul.
  const start = [c[0][0], c[1][1], c[2][2]];
  const k = start.indexOf(Math.max(...start));
  let v: V3 = [k === 0 ? 1 : 0.01, k === 1 ? 1 : 0.01, k === 2 ? 1 : 0.01];
  for (let stap = 0; stap < 60; stap++) {
    v = norm([dot(c[0] as V3, v), dot(c[1] as V3, v), dot(c[2] as V3, v)]);
  }
  return v;
}

export function elementMaten(e: Pick<ModelElement, "posities" | "indices">): ElementMaten | null {
  const p = e.posities;
  if (p.length < 9) return null;
  let as = hoofdrichting(p);
  // Bijna langs een hoofdas van het model: dan precies die as. Zo krijgt een rechte ligger
  // of kolom zijn zuivere doorsnede en geen afronding uit de schatting.
  for (let k = 0; k < 3; k++) if (Math.abs(as[k]) > 0.9995) as = [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0];
  const omhoog: V3 = [0, 0, 1];
  const staand = Math.abs(as[2]) > 0.9;
  // De twee richtingen dwars op de as: bij een liggend element één horizontaal en één zo
  // verticaal als kan; bij een staand element de assen van het model.
  const dwars1 = staand ? norm(kruis(as, [0, 1, 0])) : norm(kruis(omhoog, as));
  const dwars2 = norm(kruis(as, dwars1));
  const a = maat(p, dwars1);
  const b = maat(p, dwars2);
  let onderkant = Infinity;
  let bovenkant = -Infinity;
  for (let i = 2; i < p.length; i += 3) {
    if (p[i] < onderkant) onderkant = p[i];
    if (p[i] > bovenkant) bovenkant = p[i];
  }
  // Het volume van de gesloten vorm: de som van de viervlakken naar de oorsprong.
  let volume = 0;
  const ix = e.indices;
  for (let i = 0; i < ix.length; i += 3) {
    const [x, y, z] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3];
    volume += (p[x] * (p[y + 1] * p[z + 2] - p[y + 2] * p[z + 1])
      - p[x + 1] * (p[y] * p[z + 2] - p[y + 2] * p[z])
      + p[x + 2] * (p[y] * p[z + 1] - p[y + 1] * p[z])) / 6;
  }
  return {
    lengte: maat(p, as),
    breedte: staand ? Math.min(a, b) : a,
    hoogte: staand ? Math.max(a, b) : b,
    onderkant,
    bovenkant,
    volume: Math.abs(volume),
  };
}

/** Een lengte uit het model (in meters) in de eenheid van een invoerveld; null als dat geen lengte is. */
export function inEenheid(meters: number, eenheid: string): number | null {
  const factor: Record<string, number> = { m: 1, dm: 10, cm: 100, mm: 1000 };
  const f = factor[eenheid.trim()];
  if (!f) return null;
  // Tienden van een millimeter: wat in een model als maat staat, niet de ruis van de vorm.
  return Math.round(meters * f * (10000 / f)) / (10000 / f);
}
