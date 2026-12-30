/**
 * Een IFC-model lezen voor het scherm Model: de elementen met hun vorm, de bouwlagen met
 * hun peil en het stramien.
 *
 * Een `.ifc` (STEP) gaat door web-ifc; de aanroeper geeft de gestarte lezer mee, zodat dit
 * bestand in de app (in een worker, model/ifcWorker.ts) en in Node (de controlescripts)
 * hetzelfde doet. Een `.ifcx` gaat door de eigen lezer van de kern (ifcxLezen.ts).
 *
 * Alles komt eruit in meters, met z omhoog, in de coördinaten van het model. web-ifc geeft
 * zijn geometrie in meters met y omhoog; dat wordt hier teruggezet.
 *
 * Wat niet gelezen wordt: een stramienlijn die geen rechte lijn of polylijn is (een boog),
 * en de bouwlaag van een element dat alleen via een ruimte aan een bouwlaag hangt.
 */
import type { FlatMesh, IfcAPI } from "web-ifc";
import { leesIfcx } from "@ifc-calc/core";
import type { ModelAs, ModelPeil } from "../store/modellen.ts";

export interface ModelElement {
  /** De GlobalId uit het IFC, of het pad in een IFCX-document. */
  id: string;
  naam: string;
  /** De IFC-klasse: `IfcBeam`. */
  klasse: string;
  /** De naam van de bouwlaag waar het element in zit. */
  bouwlaag?: string;
  /** De bouwfase, als het model die meegeeft. */
  fase?: "new" | "existing" | "demolished";
  /** x, y, z per punt, in meters. */
  posities: Float32Array;
  /** Drie nummers per driehoek. */
  indices: Uint32Array;
  /** Rood, groen, blauw van 0 tot 1. */
  kleur: [number, number, number];
  /** 1 is dekkend. */
  opaciteit: number;
}

export interface GelezenModel {
  elementen: ModelElement[];
  /**
   * De ruimten (IfcSpace), apart van de bouwdelen: het scherm Model toont ze niet, een aanzicht
   * alleen als het erom vraagt (`toon ruimten`), en maten en labels hangen eraan.
   */
  ruimten: ModelElement[];
  peilen: ModelPeil[];
  stramien: ModelAs[];
  /** Wat niet te lezen was. */
  meldingen: string[];
}

type Vec = [number, number, number];
type Plaats = (p: Vec) => Vec;

interface Regel {
  [veld: string]: unknown;
}

const ref = (x: unknown): number | undefined => {
  const v = (x as { value?: unknown } | null | undefined)?.value;
  return typeof v === "number" ? v : undefined;
};
const tekst = (x: unknown): string => {
  const v = (x as { value?: unknown } | null | undefined)?.value;
  return typeof v === "string" ? v : "";
};
function getal(x: unknown): number {
  if (typeof x === "number") return x;
  const o = x as { value?: unknown; _representationValue?: unknown } | null | undefined;
  const v = o?.value ?? o?._representationValue;
  return typeof v === "number" ? v : Number(v);
}

const VOORVOEGSEL: Readonly<Record<string, number>> = { MILLI: 1e-3, CENTI: 1e-2, DECI: 1e-1, KILO: 1e3 };

const norm = (v: Vec): Vec => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const kruis = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const inp = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Een `.ifc` lezen met een gestarte web-ifc. */
export function leesIfcModel(api: IfcAPI, bytes: Uint8Array): GelezenModel {
  const meldingen: string[] = [];
  const model = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: false });
  if (model < 0) return { elementen: [], ruimten: [], peilen: [], stramien: [], meldingen: ["Het bestand is geen leesbaar IFC-bestand."] };
  try {
    const regel = (id: number | undefined): Regel | undefined => {
      if (id === undefined) return undefined;
      try {
        return api.GetLine(model, id) as Regel;
      } catch {
        return undefined;
      }
    };
    const alle = (soort: string): number[] => {
      const lijst = api.GetLineIDsWithType(model, api.GetTypeCodeFromName(soort));
      const uit: number[] = [];
      for (let i = 0; i < lijst.size(); i++) uit.push(lijst.get(i));
      return uit;
    };

    // ── De lengte-eenheid van het bestand, voor de peilen en het stramien ──
    let schaal = 1;
    for (const id of alle("IFCUNITASSIGNMENT")) {
      for (const u of (regel(id)?.Units as unknown[] | undefined) ?? []) {
        const eenheid = regel(ref(u));
        if (!eenheid || (eenheid.UnitType as { value?: unknown } | undefined)?.value !== "LENGTHUNIT") continue;
        if (eenheid.ConversionFactor) {
          // Voet of duim: de factor naar de SI-eenheid erachter.
          const maat = regel(ref(eenheid.ConversionFactor));
          const basis = regel(ref(maat?.UnitComponent));
          schaal = getal(maat?.ValueComponent) * (VOORVOEGSEL[tekst(basis?.Prefix)] ?? 1);
        } else {
          schaal = VOORVOEGSEL[tekst(eenheid.Prefix)] ?? 1;
        }
      }
    }
    if (!Number.isFinite(schaal) || schaal <= 0) schaal = 1;

    // ── Plaatsingen (IfcLocalPlacement), in de eenheid van het bestand ──
    const punt3 = (id: number | undefined): Vec => {
      const c = (regel(id)?.Coordinates as unknown[] | undefined) ?? [];
      return [getal(c[0]) || 0, getal(c[1]) || 0, getal(c[2]) || 0];
    };
    const richting = (id: number | undefined, anders: Vec): Vec => {
      const r = (regel(id)?.DirectionRatios as unknown[] | undefined) ?? [];
      return r.length ? [getal(r[0]) || 0, getal(r[1]) || 0, getal(r[2]) || 0] : anders;
    };
    const assenstelsel = (id: number | undefined): Plaats => {
      const a = regel(id);
      if (!a) return (p) => p;
      const o = punt3(ref(a.Location));
      const z = norm(richting(ref(a.Axis), [0, 0, 1]));
      let x = richting(ref(a.RefDirection), [1, 0, 0]);
      const langs = inp(x, z);
      x = norm([x[0] - langs * z[0], x[1] - langs * z[1], x[2] - langs * z[2]]);
      const y = kruis(z, x);
      return (p) => [
        o[0] + x[0] * p[0] + y[0] * p[1] + z[0] * p[2],
        o[1] + x[1] * p[0] + y[1] * p[1] + z[1] * p[2],
        o[2] + x[2] * p[0] + y[2] * p[1] + z[2] * p[2],
      ];
    };
    const plaatsing = (id: number | undefined, diepte = 0): Plaats => {
      const p = regel(id);
      if (!p || diepte > 64) return (v) => v;
      const eigen = assenstelsel(ref(p.RelativePlacement));
      const ouder = plaatsing(ref(p.PlacementRelTo), diepte + 1);
      return (v) => ouder(eigen(v));
    };

    // ── Bouwlagen ──
    const laagNaam = new Map<number, string>();
    const peilen: ModelPeil[] = [];
    for (const id of alle("IFCBUILDINGSTOREY")) {
      const laag = regel(id);
      if (!laag) continue;
      const naam = tekst(laag.Name) || tekst(laag.LongName) || `#${id}`;
      // Het peil uit het veld; staat dat er niet, dan de hoogte van de plaatsing.
      const veld = laag.Elevation == null ? NaN : getal(laag.Elevation);
      const peil = (Number.isFinite(veld) ? veld : plaatsing(ref(laag.ObjectPlacement))([0, 0, 0])[2]) * schaal;
      laagNaam.set(id, naam);
      peilen.push({ naam, peil: Math.round(peil * 1e6) / 1e6 });
    }
    peilen.sort((a, b) => a.peil - b.peil);

    // Element → bouwlaag: direct, of via het geheel waar het een deel van is.
    const inLaag = new Map<number, number>();
    for (const id of alle("IFCRELCONTAINEDINSPATIALSTRUCTURE")) {
      const r = regel(id);
      const laag = ref(r?.RelatingStructure);
      if (laag === undefined) continue;
      for (const e of (r?.RelatedElements as unknown[] | undefined) ?? []) {
        const el = ref(e);
        if (el !== undefined) inLaag.set(el, laag);
      }
    }
    const geheel = new Map<number, number>();
    for (const id of alle("IFCRELAGGREGATES")) {
      const r = regel(id);
      const ouder = ref(r?.RelatingObject);
      if (ouder === undefined) continue;
      for (const e of (r?.RelatedObjects as unknown[] | undefined) ?? []) {
        const el = ref(e);
        if (el !== undefined) geheel.set(el, ouder);
      }
    }
    const bouwlaagVan = (id: number): string | undefined => {
      let nu: number | undefined = id;
      for (let i = 0; i < 8 && nu !== undefined; i++) {
        if (laagNaam.has(nu)) return laagNaam.get(nu);
        nu = inLaag.get(nu) ?? geheel.get(nu);
      }
      return undefined;
    };

    // ── Stramien ──
    const stramien: ModelAs[] = [];
    let bogen = 0;
    for (const id of alle("IFCGRID")) {
      const raster = regel(id);
      if (!raster) continue;
      const plaats = plaatsing(ref(raster.ObjectPlacement));
      for (const veld of ["UAxes", "VAxes", "WAxes"]) {
        for (const a of (raster[veld] as unknown[] | undefined) ?? []) {
          const as = regel(ref(a));
          const kromme = regel(ref(as?.AxisCurve));
          let eind: [Vec, Vec] | undefined;
          const punten = kromme?.Points as unknown[] | undefined;
          if (Array.isArray(punten) && punten.length >= 2) {
            eind = [punt3(ref(punten[0])), punt3(ref(punten[punten.length - 1]))];
          } else if (kromme?.Pnt && kromme.Dir) {
            // IfcLine: een punt en een vector met een lengte.
            const van = punt3(ref(kromme.Pnt));
            const vector = regel(ref(kromme.Dir));
            const r = norm(richting(ref(vector?.Orientation), [1, 0, 0]));
            const lengte = getal(vector?.Magnitude) || 0;
            eind = [van, [van[0] + r[0] * lengte, van[1] + r[1] * lengte, van[2] + r[2] * lengte]];
          }
          if (!eind) {
            bogen++;
            continue;
          }
          const [p, q] = [plaats(eind[0]), plaats(eind[1])];
          const m = (n: number) => Math.round(n * schaal * 1e6) / 1e6;
          stramien.push({ naam: tekst(as?.AxisTag), van: [m(p[0]), m(p[1])], naar: [m(q[0]), m(q[1])] });
        }
      }
    }
    if (bogen) meldingen.push(`${bogen} stramienlijn(en) zijn geen rechte lijn en zijn overgeslagen.`);

    // ── De bouwfase: de status in Pset_…Common, of de fasering van het tekenpakket ──
    const faseVan = new Map<number, NonNullable<ModelElement["fase"]>>();
    for (const id of alle("IFCRELDEFINESBYPROPERTIES")) {
      const r = regel(id);
      const set = regel(ref(r?.RelatingPropertyDefinition));
      if (!/^(?:Pset_.+Common|phasing|fasering)$/i.test(tekst(set?.Name))) continue;
      let fase: ModelElement["fase"];
      for (const x of (set?.HasProperties as unknown[] | undefined) ?? []) {
        const p = regel(ref(x));
        const w = tekst(p?.NominalValue ?? (p?.EnumerationValues as unknown[] | undefined)?.[0]);
        if (!w || /^(?:none|geen|notknown|unset)$/i.test(w)) continue;
        if (/^(?:Phase Demolished|Fase gesloopt)$/i.test(tekst(p?.Name))) fase = "demolished";
        else if (/^(?:Status|Phase Created|Fase gemaakt)$/i.test(tekst(p?.Name)) && fase !== "demolished") {
          fase = /demolish|sloop|tempor/i.test(w) ? "demolished" : /bestaand|exist/i.test(w) ? "existing" : "new";
        }
      }
      if (!fase) continue;
      for (const e of (r?.RelatedObjects as unknown[] | undefined) ?? []) {
        const el = ref(e);
        if (el !== undefined && faseVan.get(el) !== "demolished") faseVan.set(el, fase);
      }
    }

    // ── Elementen met hun vorm ──
    const elementen: ModelElement[] = [];
    const ruimten: ModelElement[] = [];
    const verwerk = (doel: ModelElement[]) => (mesh: FlatMesh) => {
      const delen: { p: Float32Array; i: Uint32Array }[] = [];
      let punten = 0;
      let nummers = 0;
      let kleur: [number, number, number] = [0.8, 0.8, 0.8];
      let opaciteit = 1;
      let grootste = -1;
      for (let g = 0; g < mesh.geometries.size(); g++) {
        const geplaatst = mesh.geometries.get(g);
        const vorm = api.GetGeometry(model, geplaatst.geometryExpressID);
        // Zes getallen per punt: de plaats en de normaal.
        const v = api.GetVertexArray(vorm.GetVertexData(), vorm.GetVertexDataSize());
        const i = api.GetIndexArray(vorm.GetIndexData(), vorm.GetIndexDataSize());
        const m = geplaatst.flatTransformation;
        const p = new Float32Array((v.length / 6) * 3);
        for (let k = 0, n = 0; k < v.length; k += 6, n += 3) {
          const x = v[k], y = v[k + 1], z = v[k + 2];
          const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
          const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
          const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
          // Van y omhoog (web-ifc) naar z omhoog (het model).
          p[n] = wx;
          p[n + 1] = -wz;
          p[n + 2] = wy;
        }
        delen.push({ p, i: new Uint32Array(i) });
        punten += p.length;
        nummers += i.length;
        // De kleur van het grootste deel is de kleur van het element.
        if (i.length > grootste) {
          grootste = i.length;
          kleur = [geplaatst.color.x, geplaatst.color.y, geplaatst.color.z];
          opaciteit = geplaatst.color.w;
        }
        vorm.delete();
      }
      if (!nummers) return;
      const posities = new Float32Array(punten);
      const indices = new Uint32Array(nummers);
      let op = 0;
      let oi = 0;
      for (const d of delen) {
        posities.set(d.p, op);
        const basis = op / 3;
        for (let k = 0; k < d.i.length; k++) indices[oi + k] = d.i[k] + basis;
        op += d.p.length;
        oi += d.i.length;
      }
      const r = regel(mesh.expressID);
      const soort = r && typeof r.type === "number" ? api.GetNameFromTypeCode(r.type) : "";
      doel.push({
        id: tekst(r?.GlobalId) || `#${mesh.expressID}`,
        naam: tekst(r?.Name),
        klasse: soort || "IfcProduct",
        ...(bouwlaagVan(mesh.expressID) ? { bouwlaag: bouwlaagVan(mesh.expressID) } : {}),
        ...(faseVan.has(mesh.expressID) ? { fase: faseVan.get(mesh.expressID) } : {}),
        posities,
        indices,
        kleur,
        opaciteit,
      });
    };
    api.StreamAllMeshes(model, verwerk(elementen));
    // Ruimten slaat web-ifc daarbij over; ze worden apart gevraagd.
    try {
      api.StreamAllMeshesWithTypes(model, [api.GetTypeCodeFromName("IFCSPACE")], verwerk(ruimten));
    } catch {
      meldingen.push("De ruimten (IfcSpace) konden niet gelezen worden.");
    }
    if (!elementen.length) meldingen.push("Het model heeft geen elementen met een vorm.");
    return { elementen, ruimten, peilen, stramien, meldingen };
  } finally {
    api.CloseModel(model);
  }
}

/** Een `.ifcx` lezen: de elementen uit de lezer van de kern, hun vlakken in driehoeken. */
export function leesIfcxModel(bytes: Uint8Array): GelezenModel {
  let document: unknown;
  try {
    document = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return { elementen: [], ruimten: [], peilen: [], stramien: [], meldingen: ["Het bestand is geen leesbaar IFCX-document."] };
  }
  const gelezen = leesIfcx(document as Parameters<typeof leesIfcx>[0]);
  const elementen: ModelElement[] = [];
  for (const e of gelezen.elementen) {
    const posities: number[] = [];
    const indices: number[] = [];
    for (const vlak of e.vlakken) {
      const basis = posities.length / 3;
      for (const p of vlak.punten) posities.push(p[0], p[1], p[2]);
      for (let k = 1; k + 1 < vlak.punten.length; k++) indices.push(basis, basis + k, basis + k + 1);
    }
    if (!indices.length) continue;
    const hex = /^#([0-9a-f]{6})$/i.exec(e.kleur)?.[1] ?? "cccccc";
    elementen.push({
      id: e.pad,
      naam: e.naam,
      klasse: e.klasse || "IfcProduct",
      posities: new Float32Array(posities),
      indices: new Uint32Array(indices),
      kleur: [parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255],
      opaciteit: e.opaciteit,
    });
  }
  const meldingen = [...gelezen.meldingen];
  if (!elementen.length) meldingen.push("Het model heeft geen elementen met een vorm.");
  return { elementen, ruimten: [], peilen: [], stramien: [], meldingen };
}

/** De grenzen van een gelezen model, of null zonder elementen. */
export function modelGrenzen(elementen: readonly ModelElement[]): { min: Vec; max: Vec } | null {
  const min: Vec = [Infinity, Infinity, Infinity];
  const max: Vec = [-Infinity, -Infinity, -Infinity];
  for (const e of elementen) {
    for (let k = 0; k < e.posities.length; k += 3) {
      for (let a = 0; a < 3; a++) {
        const v = e.posities[k + a];
        if (v < min[a]) min[a] = v;
        if (v > max[a]) max[a] = v;
      }
    }
  }
  return Number.isFinite(min[0]) ? { min, max } : null;
}
