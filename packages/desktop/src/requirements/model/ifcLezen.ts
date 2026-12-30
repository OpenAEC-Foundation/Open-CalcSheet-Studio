/**
 * Een IFC-bestand (STEP) lezen met web-ifc: vormen voor de 3D-weergave en per element
 * de klasse, de bouwlaag en de omhullende doos. Die elementen gaan naar de Rust-kern,
 * die er de feiten uit afleidt (hoogte, contour, bouwlagen, kelder, dakranden…).
 *
 * Coördinaten: web-ifc geeft y omhoog; hier wordt het z omhoog in meter, zoals IFC
 * zelf en de bouwplaats. Een model in landelijke coördinaten krijgt een oorsprong
 * (afgerond op 100 m) zodat de getallen klein blijven; die wordt bij het model bewaard.
 */
import type { FlatMesh } from "web-ifc";
import type { Bouwlaag, IfcElement } from "../typen";

export interface IfcMesh {
  globalId: string;
  klasse: string;
  /** x, y, z per hoekpunt, z omhoog. */
  posities: Float32Array;
  normalen: Float32Array;
  indices: Uint32Array;
  kleur: [number, number, number, number];
}

/** Een ruimte (IfcSpace) met wat de oppervlakteberekening nodig heeft. */
export interface IfcRuimte {
  globalId: string;
  naam: string;
  /** LongName: meestal de functie of omschrijving van de ruimte. */
  omschrijving: string;
  /** ObjectType: vaak de ruimtesoort uit het tekenpakket. */
  soort: string;
  bouwlaag: string | null;
  /** De IfcZone waartoe de ruimte hoort, bijvoorbeeld een verblijfsobject. */
  zone: string | null;
  /** Vloeroppervlak uit de geometrie (de onderkant van de ruimte), m2. */
  oppervlakteGeometrie: number;
  /** NetFloorArea en GrossFloorArea uit Qto_SpaceBaseQuantities, als het model ze heeft. */
  nettoQto: number | null;
  brutoQto: number | null;
  hoogte: number;
  min: [number, number, number];
  max: [number, number, number];
  /** De vloer van de ruimte als driehoeken in het grondvlak, voor de oppervlaktetekening. */
  vlak: [number, number][][];
  /** Pset_SpaceCommon.IsExternal: een buitenruimte. */
  buiten: boolean;
}

export interface GelezenIfc {
  meshes: IfcMesh[];
  elementen: IfcElement[];
  bouwlagen: Bouwlaag[];
  oorsprong: [number, number];
  schema: string;
  ruimten: IfcRuimte[];
  /** Bovenkant van de vloeren per bouwlaag (m2): een benadering van de bruto vloeroppervlakte. */
  vloeren: { bouwlaag: string; oppervlakte: number }[];
  /** De vormen van de ruimten (IfcSpace), apart van de bouwdelen: ze zijn alleen te zien als ze gekleurd worden. */
  ruimteMeshes: IfcMesh[];
}

type Deel = { pos: Float64Array; nor: Float32Array; idx: Uint32Array; kleur: [number, number, number, number] };

/** Lengte (m), oppervlakte (m²) en volume (m³) uit de Qto-sets van een element. */
type ElementMaten = { lengte?: number; oppervlakte?: number; volume?: number };

/** De eigenschappen uit de Pset_…Common-sets die de bestekschrijver gebruikt. */
const EIGENSCHAPPEN = ["IsExternal", "LoadBearing", "FireRating", "ThermalTransmittance", "AcousticRating", "Reference"];

/** De delen van één vorm samengevoegd tot één mesh, verschoven naar de oorsprong. */
function naarMesh(globalId: string, klasse: string, delen: Deel[], oorsprong: [number, number]): IfcMesh | null {
  let totaal = 0, totaalIdx = 0;
  for (const deel of delen) { totaal += deel.pos.length; totaalIdx += deel.idx.length; }
  if (totaal === 0) return null;
  const posities = new Float32Array(totaal);
  const normalen = new Float32Array(totaal);
  const indices = new Uint32Array(totaalIdx);
  let pi = 0, ii = 0;
  for (const deel of delen) {
    const basis = pi / 3;
    for (let k = 0; k < deel.pos.length; k += 3) {
      posities[pi + k] = deel.pos[k] - oorsprong[0];
      posities[pi + k + 1] = deel.pos[k + 1] - oorsprong[1];
      posities[pi + k + 2] = deel.pos[k + 2];
    }
    normalen.set(deel.nor, pi);
    for (let k = 0; k < deel.idx.length; k++) indices[ii + k] = deel.idx[k] + basis;
    pi += deel.pos.length;
    ii += deel.idx.length;
  }
  return { globalId, klasse, posities, normalen, indices, kleur: delen[0]?.kleur ?? [0.8, 0.8, 0.8, 1] };
}

type WebIfc = typeof import("web-ifc");

let api: InstanceType<WebIfc["IfcAPI"]> | null = null;
let module: WebIfc | null = null;

async function webIfc() {
  if (api && module) return { api, module };
  module = await import("web-ifc");
  const { default: wasmUrl } = await import("web-ifc/web-ifc.wasm?url");
  api = new module.IfcAPI();
  await api.Init((pad: string, prefix: string) => (pad.endsWith(".wasm") ? wasmUrl : prefix + pad), true);
  return { api, module };
}

let klassenamen: Map<string, string> | null = null;

/**
 * De klassenaam in IFC-schrijfwijze (IfcCurtainWall); web-ifc geeft hoofdletters. Uit de
 * sleutels van het schema, niet uit `constructor.name`: een gebouwde app kort die in.
 */
function klasseNaam(module: object, code: string): string {
  if (!klassenamen) {
    klassenamen = new Map();
    for (const schema of ["IFC2X3", "IFC4", "IFC4X3"]) {
      const ns = (module as Record<string, unknown>)[schema];
      if (ns && typeof ns === "object") for (const k of Object.keys(ns)) if (/^Ifc[A-Z]/.test(k)) klassenamen.set(k.toUpperCase(), k);
    }
  }
  const naam = klassenamen.get(code.toUpperCase());
  if (naam) return naam;
  return code.length > 3 ? `Ifc${code.slice(3, 4)}${code.slice(4).toLowerCase()}` : code;
}

const waarde = (x: unknown): unknown => (x && typeof x === "object" && "value" in (x as object) ? (x as { value: unknown }).value : x);

export async function leesIfc(bytes: Uint8Array, bekendeOorsprong?: [number, number]): Promise<GelezenIfc> {
  const { api, module: W } = await webIfc();
  const model = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: false, CIRCLE_SEGMENTS: 12 });
  try {
    const schema = String(api.GetModelSchema?.(model) ?? "");
    // 1. Vormen, in wereldcoördinaten (y omhoog) uit web-ifc.
    type Ruw = { expressID: number; delen: Deel[] };
    const ruw: Ruw[] = [];
    const ruimteRuw: Ruw[] = [];
    let mx = 0, my = 0, n = 0;
    const verwerk = (doel: Ruw[]) => (mesh: FlatMesh) => {
      const delen = [];
      const geometrieen = mesh.geometries;
      for (let i = 0; i < geometrieen.size(); i++) {
        const g = geometrieen.get(i);
        const geo = api.GetGeometry(model, g.geometryExpressID);
        const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize());
        const idx = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize()).slice();
        const t = g.flatTransformation;
        const aantal = v.length / 6;
        const pos = new Float64Array(aantal * 3);
        const nor = new Float32Array(aantal * 3);
        for (let k = 0; k < aantal; k++) {
          const [x, y, z, nx, ny, nz] = [v[6 * k], v[6 * k + 1], v[6 * k + 2], v[6 * k + 3], v[6 * k + 4], v[6 * k + 5]];
          const wx = t[0] * x + t[4] * y + t[8] * z + t[12];
          const wy = t[1] * x + t[5] * y + t[9] * z + t[13];
          const wz = t[2] * x + t[6] * y + t[10] * z + t[14];
          const vx = t[0] * nx + t[4] * ny + t[8] * nz;
          const vy = t[1] * nx + t[5] * ny + t[9] * nz;
          const vz = t[2] * nx + t[6] * ny + t[10] * nz;
          // y omhoog → z omhoog: (x, y, z) → (x, −z, y).
          pos[3 * k] = wx; pos[3 * k + 1] = -wz; pos[3 * k + 2] = wy;
          nor[3 * k] = vx; nor[3 * k + 1] = -vz; nor[3 * k + 2] = vy;
          if (k % 16 === 0) { mx += wx; my += -wz; n++; }
        }
        geo.delete();
        delen.push({ pos, nor, idx, kleur: [g.color.x, g.color.y, g.color.z, g.color.w] as [number, number, number, number] });
      }
      doel.push({ expressID: mesh.expressID, delen });
    };
    api.StreamAllMeshes(model, verwerk(ruw));
    // Ruimten zitten niet in de gewone stroom: apart opvragen.
    api.StreamAllMeshesWithTypes(model, [W.IFCSPACE], verwerk(ruimteRuw));

    // 2. Oorsprong: alleen bij grote coördinaten, afgerond op 100 m.
    let oorsprong: [number, number] = bekendeOorsprong ?? [0, 0];
    if (!bekendeOorsprong && n > 0) {
      const [cx, cy] = [mx / n, my / n];
      if (Math.abs(cx) > 1000 || Math.abs(cy) > 1000) oorsprong = [Math.round(cx / 100) * 100, Math.round(cy / 100) * 100];
    }

    // 3. Bouwlaag per element, en sparingen met hun gastheer.
    const laagVan = new Map<number, string>();
    const lagen: { id: number; naam: string; peil: number }[] = [];
    const storeys = api.GetLineIDsWithType(model, W.IFCBUILDINGSTOREY);
    for (let i = 0; i < storeys.size(); i++) {
      const id = storeys.get(i);
      const l = api.GetLine(model, id);
      lagen.push({ id, naam: String(waarde(l?.Name) ?? `Bouwlaag ${i + 1}`), peil: Number(waarde(l?.Elevation) ?? 0) });
    }
    const rels = api.GetLineIDsWithType(model, W.IFCRELCONTAINEDINSPATIALSTRUCTURE);
    const laagNaam = new Map(lagen.map((l) => [l.id, l.naam]));
    for (let i = 0; i < rels.size(); i++) {
      const r = api.GetLine(model, rels.get(i));
      const laag = laagNaam.get(Number(waarde(r?.RelatingStructure)));
      if (!laag) continue;
      for (const e of (r?.RelatedElements ?? []) as unknown[]) laagVan.set(Number(waarde(e)), laag);
    }
    // Ruimten hangen met IfcRelAggregates aan hun bouwlaag.
    const aggs = api.GetLineIDsWithType(model, W.IFCRELAGGREGATES);
    for (let i = 0; i < aggs.size(); i++) {
      const r = api.GetLine(model, aggs.get(i));
      const laag = laagNaam.get(Number(waarde(r?.RelatingObject)));
      if (!laag) continue;
      for (const e of (r?.RelatedObjects ?? []) as unknown[]) if (!laagVan.has(Number(waarde(e)))) laagVan.set(Number(waarde(e)), laag);
    }
    // Hoeveelheden uit Qto_SpaceBaseQuantities, en zones (verblijfsobjecten).
    const qto = new Map<number, { netto?: number; bruto?: number }>();
    const maten = new Map<number, ElementMaten>();
    const buiten = new Set<number>();
    const eigenschappen = new Map<number, Record<string, string>>();
    const defs = api.GetLineIDsWithType(model, W.IFCRELDEFINESBYPROPERTIES);
    for (let i = 0; i < defs.size(); i++) {
      const r = api.GetLine(model, defs.get(i));
      const defId = Number(waarde(r?.RelatingPropertyDefinition));
      if (!defId) continue;
      const defType = api.GetLineType(model, defId);
      if (defType === W.IFCPROPERTYSET) {
        const ps = api.GetLine(model, defId);
        const psNaam = String(waarde(ps?.Name) ?? "");
        // Eigenschappen uit de Pset_…Common-sets voor de bestekschrijver: buiten, dragend, brand, U-waarde, geluid, referentie.
        if (/^Pset_\w+Common$/i.test(psNaam)) {
          const gevonden: Record<string, string> = {};
          for (const ref of (ps?.HasProperties ?? []) as unknown[]) {
            const p = api.GetLine(model, Number(waarde(ref)));
            const naam = String(waarde(p?.Name) ?? "");
            if (!EIGENSCHAPPEN.includes(naam)) continue;
            const w = waarde(p?.NominalValue);
            if (w === undefined || w === null || w === "") continue;
            gevonden[naam] = typeof w === "boolean" ? (w ? "ja" : "nee") : String(w);
          }
          if (Object.keys(gevonden).length) {
            for (const o of (r?.RelatedObjects ?? []) as unknown[]) eigenschappen.set(Number(waarde(o)), { ...eigenschappen.get(Number(waarde(o))), ...gevonden });
          }
        }
        // De bouwfase: nieuw of bestaand (Pset_…Common.Status, of de fasering van het tekenpakket).
        if (/^Pset_\w+Common$/i.test(psNaam) || /^(phasing|fasering)$/i.test(psNaam)) {
          const fase: Record<string, string> = {};
          for (const ref of (ps?.HasProperties ?? []) as unknown[]) {
            const p = api.GetLine(model, Number(waarde(ref)));
            const naam = String(waarde(p?.Name) ?? "");
            const enkel = p?.NominalValue ?? (p?.EnumerationValues as unknown[] | undefined)?.[0];
            const w = waarde(enkel);
            if (typeof w !== "string" || !w || /^(none|geen|notknown|unset)$/i.test(w)) continue;
            if (/^(Status|Phase Created|Fase gemaakt)$/i.test(naam)) fase.Fase = w;
            if (/^(Phase Demolished|Fase gesloopt)$/i.test(naam)) fase.Sloop = w;
          }
          if (Object.keys(fase).length) {
            for (const o of (r?.RelatedObjects ?? []) as unknown[]) eigenschappen.set(Number(waarde(o)), { ...eigenschappen.get(Number(waarde(o))), ...fase });
          }
        }
        if (!/^Pset_SpaceCommon$/i.test(psNaam)) continue;
        for (const ref of (ps?.HasProperties ?? []) as unknown[]) {
          const p = api.GetLine(model, Number(waarde(ref)));
          if (String(waarde(p?.Name) ?? "") === "IsExternal" && waarde(p?.NominalValue) === true) {
            for (const o of (r?.RelatedObjects ?? []) as unknown[]) buiten.add(Number(waarde(o)));
          }
        }
        continue;
      }
      if (defType !== W.IFCELEMENTQUANTITY) continue;
      const set = api.GetLine(model, defId);
      const setNaam = String(waarde(set?.Name) ?? "");
      // Maten van bouwdelen (Qto_WallBaseQuantities, Qto_PileBaseQuantities …) voor de staat van hoeveelheden.
      if (/^Qto_.+BaseQuantities$/i.test(setNaam) || /^BaseQuantities$/i.test(setNaam)) {
        const gevonden: Record<string, number> = {};
        for (const ref of (set?.Quantities ?? []) as unknown[]) {
          const ql = api.GetLine(model, Number(waarde(ref)));
          const naam = String(waarde(ql?.Name) ?? "");
          const w = Number(waarde(ql?.LengthValue ?? ql?.AreaValue ?? ql?.VolumeValue));
          if (naam && Number.isFinite(w) && w > 0) gevonden[naam] = w;
        }
        const eerste = (namen: string[]) => namen.map((n) => gevonden[n]).find((w) => w !== undefined);
        const h: ElementMaten = {};
        const lengte = eerste(["Length", "NetLength", "GrossLength"]);
        const oppervlakte = eerste(["NetSideArea", "NetArea", "NetSurfaceArea", "GrossSideArea", "GrossArea", "GrossSurfaceArea", "NetFootprintArea", "GrossFootprintArea", "OuterSurfaceArea"]);
        const volume = eerste(["NetVolume", "GrossVolume"]);
        if (lengte !== undefined) h.lengte = lengte;
        if (oppervlakte !== undefined) h.oppervlakte = oppervlakte;
        if (volume !== undefined) h.volume = volume;
        if (Object.keys(h).length) {
          for (const o of (r?.RelatedObjects ?? []) as unknown[]) maten.set(Number(waarde(o)), { ...maten.get(Number(waarde(o))), ...h });
        }
      }
      // IFC2x3-modellen noemen de set vaak "BaseQuantities".
      if (!/^(Qto_SpaceBaseQuantities|BaseQuantities)$/i.test(setNaam)) continue;
      const q: { netto?: number; bruto?: number } = {};
      for (const ref of (set?.Quantities ?? []) as unknown[]) {
        const ql = api.GetLine(model, Number(waarde(ref)));
        const naam = String(waarde(ql?.Name) ?? "");
        const w = Number(waarde(ql?.AreaValue));
        if (!Number.isFinite(w)) continue;
        if (naam === "NetFloorArea") q.netto = w;
        if (naam === "GrossFloorArea") q.bruto = w;
      }
      for (const o of (r?.RelatedObjects ?? []) as unknown[]) qto.set(Number(waarde(o)), { ...qto.get(Number(waarde(o))), ...q });
    }
    // Materialen (IfcRelAssociatesMaterial) en typen (IfcRelDefinesByType), voor de bestekschrijver.
    // Een materiaal aan het type geldt voor elk element van dat type zonder eigen materiaal.
    const materiaalNamen = (id: number, diepte = 0): string[] => {
      if (!id || diepte > 5) return [];
      const l = api.GetLine(model, id);
      if (!l) return [];
      const type = api.GetLineType(model, id);
      if (type === W.IFCMATERIAL) return [String(waarde(l.Name) ?? "")].filter(Boolean);
      const uit: string[] = [];
      for (const veld of ["ForLayerSet", "ForProfileSet", "Material", "MaterialLayers", "Materials", "MaterialConstituents", "MaterialProfiles"]) {
        const v = (l as Record<string, unknown>)[veld];
        for (const ref of (Array.isArray(v) ? v : v ? [v] : []) as unknown[]) uit.push(...materiaalNamen(Number(waarde(ref)), diepte + 1));
      }
      return uit;
    };
    const materialenVan = new Map<number, string[]>();
    const assoc = api.GetLineIDsWithType(model, W.IFCRELASSOCIATESMATERIAL);
    for (let i = 0; i < assoc.size(); i++) {
      const r = api.GetLine(model, assoc.get(i));
      const namen = [...new Set(materiaalNamen(Number(waarde(r?.RelatingMaterial))))];
      if (!namen.length) continue;
      for (const o of (r?.RelatedObjects ?? []) as unknown[]) materialenVan.set(Number(waarde(o)), namen);
    }
    const typeVan = new Map<number, { naam: string; id: number }>();
    const typeRels = api.GetLineIDsWithType(model, W.IFCRELDEFINESBYTYPE);
    for (let i = 0; i < typeRels.size(); i++) {
      const r = api.GetLine(model, typeRels.get(i));
      const tid = Number(waarde(r?.RelatingType));
      const naam = String(waarde(api.GetLine(model, tid)?.Name) ?? "");
      for (const o of (r?.RelatedObjects ?? []) as unknown[]) typeVan.set(Number(waarde(o)), { naam, id: tid });
    }
    // Een type draagt zijn eigenschappen zelf (HasPropertySets), niet via IfcRelDefinesByProperties.
    const typeEigenschappen = new Map<number, Record<string, string>>();
    const vanType = (tid: number): Record<string, string> => {
      if (typeEigenschappen.has(tid)) return typeEigenschappen.get(tid)!;
      const gevonden: Record<string, string> = {};
      for (const ref of (api.GetLine(model, tid)?.HasPropertySets ?? []) as unknown[]) {
        const ps = api.GetLine(model, Number(waarde(ref)));
        if (!/^Pset_\w+Common$/i.test(String(waarde(ps?.Name) ?? ""))) continue;
        for (const pr of (ps?.HasProperties ?? []) as unknown[]) {
          const e = api.GetLine(model, Number(waarde(pr)));
          const naam = String(waarde(e?.Name) ?? "");
          const w = waarde(e?.NominalValue);
          if (EIGENSCHAPPEN.includes(naam) && w !== undefined && w !== null && w !== "") gevonden[naam] = typeof w === "boolean" ? (w ? "ja" : "nee") : String(w);
        }
      }
      typeEigenschappen.set(tid, gevonden);
      return gevonden;
    };    const extra = (id: number): Partial<IfcElement> => {
      const t = typeVan.get(id);
      const materialen = materialenVan.get(id) ?? (t ? materialenVan.get(t.id) : undefined);
      const eig = { ...(t ? vanType(t.id) : undefined), ...eigenschappen.get(id) };
      return {
        ...(materialen?.length ? { materialen } : {}),
        ...(Object.keys(eig).length ? { eigenschappen: eig } : {}),
        ...(t?.naam ? { typeNaam: t.naam } : {}),
      };
    };    const zoneVan = new Map<number, string>();
    const groepen = api.GetLineIDsWithType(model, W.IFCRELASSIGNSTOGROUP);
    for (let i = 0; i < groepen.size(); i++) {
      const r = api.GetLine(model, groepen.get(i));
      const gid = Number(waarde(r?.RelatingGroup));
      if (!gid || api.GetLineType(model, gid) !== W.IFCZONE) continue;
      const zn = String(waarde(api.GetLine(model, gid)?.Name) ?? "Zone");
      for (const o of (r?.RelatedObjects ?? []) as unknown[]) zoneVan.set(Number(waarde(o)), zn);
    }
    const hostVan = new Map<number, number>();
    const voids = api.GetLineIDsWithType(model, W.IFCRELVOIDSELEMENT);
    for (let i = 0; i < voids.size(); i++) {
      const r = api.GetLine(model, voids.get(i));
      hostVan.set(Number(waarde(r?.RelatedOpeningElement)), Number(waarde(r?.RelatingBuildingElement)));
    }
    const gevuld = new Set<number>();
    const fills = api.GetLineIDsWithType(model, W.IFCRELFILLSELEMENT);
    for (let i = 0; i < fills.size(); i++) gevuld.add(Number(waarde(api.GetLine(model, fills.get(i))?.RelatingOpeningElement)));

    // 4. Elementen en vormen, verschoven naar de oorsprong.
    const elementen: IfcElement[] = [];
    const meshes: IfcMesh[] = [];
    const bbox = new Map<number, { min: [number, number, number]; max: [number, number, number] }>();
    const info = (id: number) => {
      const l = api.GetLine(model, id);
      const code = api.GetNameFromTypeCode(api.GetLineType(model, id)) ?? "";
      return {
        globalId: String(waarde(l?.GlobalId) ?? `#${id}`),
        klasse: klasseNaam(W, code),
        naam: String(waarde(l?.Name) ?? ""),
        typeEnum: (waarde(l?.PredefinedType) as string | undefined) ?? null,
      };
    };
    for (const r of ruw) {
      const d = info(r.expressID);
      const min: [number, number, number] = [Infinity, Infinity, Infinity];
      const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
      let totaal = 0, totaalIdx = 0;
      for (const deel of r.delen) { totaal += deel.pos.length; totaalIdx += deel.idx.length; }
      const posities = new Float32Array(totaal);
      const normalen = new Float32Array(totaal);
      const indices = new Uint32Array(totaalIdx);
      let pi = 0, ii = 0;
      for (const deel of r.delen) {
        const basis = pi / 3;
        for (let k = 0; k < deel.pos.length; k += 3) {
          const x = deel.pos[k] - oorsprong[0], y = deel.pos[k + 1] - oorsprong[1], z = deel.pos[k + 2];
          posities[pi + k] = x; posities[pi + k + 1] = y; posities[pi + k + 2] = z;
          min[0] = Math.min(min[0], x); min[1] = Math.min(min[1], y); min[2] = Math.min(min[2], z);
          max[0] = Math.max(max[0], x); max[1] = Math.max(max[1], y); max[2] = Math.max(max[2], z);
        }
        normalen.set(deel.nor, pi);
        for (let k = 0; k < deel.idx.length; k++) indices[ii + k] = deel.idx[k] + basis;
        pi += deel.pos.length;
        ii += deel.idx.length;
      }
      if (!Number.isFinite(min[0])) continue;
      bbox.set(r.expressID, { min, max });
      meshes.push({ globalId: d.globalId, klasse: d.klasse, posities, normalen, indices, kleur: r.delen[0]?.kleur ?? [0.8, 0.8, 0.8, 1] });
      const m = maten.get(r.expressID);
      elementen.push({ ...d, bouwlaag: laagVan.get(r.expressID) ?? null, min, max, ...(m ? { hoeveelheden: m } : {}), ...extra(r.expressID) });
    }
    // Sparingen hebben geen eigen vorm; ze krijgen de doos van hun gastheer.
    for (const [opening, host] of hostVan) {
      const b = bbox.get(host);
      const d = info(opening);
      const h = info(host);
      elementen.push({
        ...d,
        bouwlaag: laagVan.get(host) ?? null,
        min: b?.min ?? [0, 0, 0],
        max: b?.max ?? [0, 0, 0],
        host: h.klasse,
        gevuld: gevuld.has(opening),
      });
    }

    // Ruimten: de vloer is de onderkant van de geometrie.
    const ruimten: IfcRuimte[] = [];
    const ruimteMeshes: IfcMesh[] = [];
    for (const r of ruimteRuw) {
      const d = info(r.expressID);
      const vorm = naarMesh(d.globalId, d.klasse, r.delen, oorsprong);
      if (vorm) ruimteMeshes.push(vorm);
      const l = api.GetLine(model, r.expressID);
      const min: [number, number, number] = [Infinity, Infinity, Infinity];
      const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
      for (const deel of r.delen) {
        for (let k = 0; k < deel.pos.length; k += 3) {
          const p = [deel.pos[k] - oorsprong[0], deel.pos[k + 1] - oorsprong[1], deel.pos[k + 2]];
          for (let a = 0; a < 3; a++) {
            min[a] = Math.min(min[a], p[a]);
            max[a] = Math.max(max[a], p[a]);
          }
        }
      }
      if (!Number.isFinite(min[0])) continue;
      const vlak: [number, number][][] = [];
      let opp = 0;
      for (const deel of r.delen) {
        const P = (i: number): [number, number, number] => [deel.pos[3 * i] - oorsprong[0], deel.pos[3 * i + 1] - oorsprong[1], deel.pos[3 * i + 2]];
        for (let k = 0; k < deel.idx.length; k += 3) {
          const [a, b, c] = [P(deel.idx[k]), P(deel.idx[k + 1]), P(deel.idx[k + 2])];
          // De vloer wijst naar beneden en ligt onderin de ruimte.
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
          const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const lengte = Math.hypot(nx, ny, nz);
          if (lengte < 1e-9 || nz / lengte > -0.7) continue;
          if (Math.max(a[2], b[2], c[2]) > min[2] + 0.3) continue;
          opp += Math.abs(nz) / 2;
          vlak.push([[a[0], a[1]], [b[0], b[1]], [c[0], c[1]]]);
        }
      }
      const q = qto.get(r.expressID);
      ruimten.push({
        globalId: d.globalId,
        naam: d.naam,
        omschrijving: String(waarde(l?.LongName) ?? ""),
        soort: String(waarde(l?.ObjectType) ?? ""),
        bouwlaag: laagVan.get(r.expressID) ?? null,
        zone: zoneVan.get(r.expressID) ?? null,
        oppervlakteGeometrie: Math.round(opp * 1000) / 1000,
        nettoQto: q?.netto ?? null,
        brutoQto: q?.bruto ?? null,
        hoogte: Math.round((max[2] - min[2]) * 1000) / 1000,
        min,
        max,
        vlak,
        buiten: buiten.has(r.expressID),
      });
      elementen.push({ ...d, bouwlaag: laagVan.get(r.expressID) ?? null, min, max });
    }
    // Bovenkant van de vloeren per bouwlaag.
    const vloerPerLaag = new Map<string, number>();
    for (const r of ruw) {
      const d = info(r.expressID);
      if (!/^IfcSlab/i.test(d.klasse) || (d.typeEnum && !/^(FLOOR|BASESLAB|NOTDEFINED)$/i.test(String(d.typeEnum)))) continue;
      const laag = laagVan.get(r.expressID);
      if (!laag) continue;
      let top = -Infinity;
      for (const deel of r.delen) for (let k = 2; k < deel.pos.length; k += 3) top = Math.max(top, deel.pos[k]);
      let opp = 0;
      for (const deel of r.delen) {
        for (let k = 0; k < deel.idx.length; k += 3) {
          const [i, j, m] = [deel.idx[k], deel.idx[k + 1], deel.idx[k + 2]];
          const a = [deel.pos[3 * i], deel.pos[3 * i + 1], deel.pos[3 * i + 2]];
          const b = [deel.pos[3 * j], deel.pos[3 * j + 1], deel.pos[3 * j + 2]];
          const c = [deel.pos[3 * m], deel.pos[3 * m + 1], deel.pos[3 * m + 2]];
          const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
          if (nz <= 0 || Math.min(a[2], b[2], c[2]) < top - 0.05) continue;
          opp += nz / 2;
        }
      }
      vloerPerLaag.set(laag, (vloerPerLaag.get(laag) ?? 0) + opp);
    }
    const vloeren = [...vloerPerLaag].map(([bouwlaag, oppervlakte]) => ({ bouwlaag, oppervlakte: Math.round(oppervlakte * 100) / 100 }));

    // 5. Peil van de bouwlagen in meter. Staan ze in millimeter (veel groter dan het
    //    model hoog is), dan schalen.
    const hoogte = elementen.reduce((m, e) => Math.max(m, e.max[2]), 0);
    const grootste = lagen.reduce((m, l) => Math.max(m, Math.abs(l.peil)), 0);
    const schaal = grootste > Math.max(50, hoogte * 3 + 10) ? 0.001 : 1;
    const bouwlagen = lagen.map((l) => ({ naam: l.naam, peil: Math.round(l.peil * schaal * 1000) / 1000 }));
    return { meshes, elementen, bouwlagen, oorsprong, schema, ruimten, vloeren, ruimteMeshes };
  } finally {
    api.CloseModel(model);
  }
}

export function base64NaarBytes(b64: string): Uint8Array {
  const s = atob(b64);
  const uit = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) uit[i] = s.charCodeAt(i);
  return uit;
}

export function bytesNaarBase64(bytes: Uint8Array): string {
  let s = "";
  const stap = 0x8000;
  for (let i = 0; i < bytes.length; i += stap) s += String.fromCharCode(...bytes.subarray(i, i + stap));
  return btoa(s);
}
