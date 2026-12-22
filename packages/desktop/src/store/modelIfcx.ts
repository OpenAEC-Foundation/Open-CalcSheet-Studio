/**
 * De bouwplaats als IFCX-knopen: elk object een element met zijn IFC-klasse,
 * eigenschappen en een eenvoudige vorm, zodat het projectbestand de inrichting
 * zelf bevat en andere IFCX-lezers hem kunnen tonen. Coördinaten in meter, z omhoog.
 *
 * Puur: projectBestand.ts gebruikt dit bestand, en de controlescripts laden het in Node.
 */
import { ifcKlasse, uuidVan, type IfcxKnoop, type IfcxProjectModel } from "@ifc-calc/core";
import soortenJson from "../requirements/objectsoorten.json" with { type: "json" };
import type { BouwplaatsObject, ObjectSoort } from "../requirements/typen.ts";
import { modelAttribuut, type BouwModel } from "./bouwmodel.ts";

const ATTR = {
  klasse: "bsi::ifc::class",
  naam: "bsi::ifc::prop::Name",
  hoogte: "bsi::ifc::prop::Height",
  mesh: "usd::usdgeom::mesh",
  kleur: "bsi::ifc::presentation::diffuseColor",
  dekking: "bsi::ifc::presentation::opacity",
  object: "openaec::calcsheet::bouwplaats::object",
} as const;

export const OBJECTSOORTEN = soortenJson as ObjectSoort[];

export function soortVan(id: string): ObjectSoort | undefined {
  return OBJECTSOORTEN.find((s) => s.id === id);
}

/** Een eigenschap van een object, of de standaard van zijn soort. */
export function eigenschap(o: BouwplaatsObject, naam: string): number {
  const eigen = o.eigenschappen[naam];
  if (typeof eigen === "number" && Number.isFinite(eigen)) return eigen;
  return soortVan(o.soort)?.eigenschappen.find((e) => e.id === naam)?.standaard ?? 0;
}

interface Mesh {
  points: number[][];
  faceVertexIndices: number[];
}

function voegToe(doel: Mesh, bron: Mesh) {
  const start = doel.points.length;
  doel.points.push(...bron.points);
  doel.faceVertexIndices.push(...bron.faceVertexIndices.map((i) => i + start));
}

/** Een blok rond (0,0) in lokale coördinaten, gedraaid en verplaatst naar de wereld. */
function blok(o: { x: number; y: number; z: number; rotatie: number }, l: number, b: number, z0: number, z1: number, dx = 0, dy = 0): Mesh {
  const [s, c] = [Math.sin((o.rotatie * Math.PI) / 180), Math.cos((o.rotatie * Math.PI) / 180)];
  const w = (x: number, y: number, z: number) => [o.x + (x + dx) * c - (y + dy) * s, o.y + (x + dx) * s + (y + dy) * c, o.z + z];
  const [a, bb, cc, d] = [-l / 2, l / 2, -b / 2, b / 2];
  const vlakken = [
    [[a, cc, z0], [a, d, z0], [bb, d, z0], [bb, cc, z0]],
    [[a, cc, z1], [bb, cc, z1], [bb, d, z1], [a, d, z1]],
    [[a, cc, z0], [bb, cc, z0], [bb, cc, z1], [a, cc, z1]],
    [[bb, d, z0], [a, d, z0], [a, d, z1], [bb, d, z1]],
    [[a, d, z0], [a, cc, z0], [a, cc, z1], [a, d, z1]],
    [[bb, cc, z0], [bb, d, z0], [bb, d, z1], [bb, cc, z1]],
  ];
  const m: Mesh = { points: [], faceVertexIndices: [] };
  for (const v of vlakken) {
    const i = m.points.length;
    m.points.push(...v.map(([x, y, z]) => w(x, y, z)));
    m.faceVertexIndices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  return m;
}

function cilinder(x: number, y: number, z: number, r: number, h: number, n = 16): Mesh {
  const m: Mesh = { points: [], faceVertexIndices: [] };
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    m.points.push([x + r * Math.cos(a), y + r * Math.sin(a), z], [x + r * Math.cos(a), y + r * Math.sin(a), z + h]);
  }
  const mo = m.points.length;
  m.points.push([x, y, z], [x, y, z + h]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [a0, a1, b0, b1] = [2 * i, 2 * i + 1, 2 * j, 2 * j + 1];
    m.faceVertexIndices.push(a0, b0, b1, a0, b1, a1, mo, b0, a0, mo + 1, a1, b1);
  }
  return m;
}

/** Een wand langs een lijn: hekwerk, route (plat) of zone (laag). */
function langsLijn(punten: [number, number][], dikte: number, z0: number, z1: number, gesloten: boolean): Mesh {
  const m: Mesh = { points: [], faceVertexIndices: [] };
  const n = gesloten ? punten.length : punten.length - 1;
  for (let i = 0; i < n; i++) {
    const p = punten[i];
    const q = punten[(i + 1) % punten.length];
    const lengte = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (lengte < 1e-6) continue;
    const rotatie = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
    voegToe(m, blok({ x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, z: 0, rotatie }, lengte, dikte, z0, z1));
  }
  return m;
}

/** De vorm van een object, zoals in de 3D-weergave maar eenvoudiger. */
export function objectMesh(o: BouwplaatsObject): Mesh {
  const soort = soortVan(o.soort);
  const e = (n: string) => eigenschap(o, n);
  switch (soort?.vorm) {
    case "kraan": {
      const m: Mesh = { points: [], faceVertexIndices: [] };
      const h = Math.max(1, e("hoogte_m"));
      if (o.soort === "kraanschip") voegToe(m, blok(o, e("lengte_m") || 30, e("breedte_m") || 8, -1, 1));
      else voegToe(m, blok(o, 4, 4, 0, 0.6));
      voegToe(m, blok(o, 1.6, 1.6, 0, h + 2));
      const giek = Math.max(1, e("giek_m"));
      const contra = e("contragiek_m");
      voegToe(m, blok(o, giek + contra, 1, h + 2, h + 3, (giek - contra) / 2, 0));
      return m;
    }
    case "blok": {
      const lagen = Math.max(1, Math.round(e("lagen") || 1));
      return blok(o, Math.max(0.1, e("lengte_m")), Math.max(0.1, e("breedte_m")), 0, Math.max(0.1, e("hoogte_m")) * lagen);
    }
    case "cilinder":
      return cilinder(o.x, o.y, o.z, Math.max(0.1, e("diameter_m") / 2), Math.max(0.1, e("hoogte_m")));
    case "vlak":
      return blok(o, Math.max(0.1, e("lengte_m")), Math.max(0.1, e("breedte_m")), 0, 0.05);
    case "lijn":
      if (o.punten.length < 2) return { points: [], faceVertexIndices: [] };
      if (o.soort === "hekwerk") return langsLijn(o.punten, 0.08, 0, Math.max(0.5, e("hoogte_m")), o.punten.length >= 3);
      return langsLijn(o.punten, Math.max(0.2, e("breedte_m") || 0.3), 0, 0.03, o.soort === "bouwveiligheidszone");
    default:
      return blok(o, 0.6, 0.6, 0, 1.2);
  }
}

function kleurFracties(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return [0.6, 0.6, 0.6];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Het model en de bouwplaats als invoer voor `bouwProjectIfcx`. */
export function modelVoorIfcx(model: BouwModel): IfcxProjectModel {
  const kinderen: Record<string, string> = {};
  const knopen: IfcxKnoop[] = [];
  const namen = new Set<string>();
  for (const o of model.bouwplaats.objecten) {
    const soort = soortVan(o.soort);
    const pad = uuidVan(`bouwplaats/${o.id}`);
    const vorm = uuidVan(`bouwplaats/${o.id}/vorm`);
    let naam = (o.naam || soort?.naam || o.soort).replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "") || "Object";
    if (/^[0-9]/.test(naam)) naam = `_${naam}`;
    let kind = naam;
    for (let n = 2; namen.has(kind); n++) kind = `${naam}_${n}`;
    namen.add(kind);
    kinderen[kind] = pad;
    const mesh = objectMesh(o);
    if (mesh.points.length > 0) {
      knopen.push({
        path: vorm,
        attributes: {
          [ATTR.mesh]: mesh,
          [ATTR.kleur]: kleurFracties(soort?.kleur ?? "#999999"),
          ...(soort?.vorm === "vlak" || soort?.id === "bouwveiligheidszone" ? { [ATTR.dekking]: 0.5 } : {}),
        },
      });
    }
    knopen.push({
      path: pad,
      ...(mesh.points.length > 0 ? { children: { Vorm: vorm } } : {}),
      attributes: {
        [ATTR.klasse]: ifcKlasse(soort?.ifc_klasse ?? "IfcBuildingElementProxy"),
        [ATTR.naam]: o.naam || soort?.naam || o.soort,
        ...(eigenschap(o, "hoogte_m") > 0 ? { [ATTR.hoogte]: eigenschap(o, "hoogte_m") } : {}),
        [ATTR.object]: {
          id: o.id,
          soort: o.soort,
          x: o.x,
          y: o.y,
          z: o.z,
          rotatie: o.rotatie,
          fase: o.fase,
          eigenschappen: Object.entries(o.eigenschappen).map(([n, w]) => ({ naam: n, waarde: w })),
          punten: o.punten,
        },
      },
    });
  }
  return { attribuut: modelAttribuut(model), kinderen, knopen };
}
