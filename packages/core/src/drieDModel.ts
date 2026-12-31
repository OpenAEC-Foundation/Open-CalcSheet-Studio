import { drieDVlakken } from './drieD.js';
import { uuidVan } from './ifcx/identiteit.js';
import { ATTR, ifcKlasse } from './ifcx/namespace.js';
import type { IfcxKnoop } from './ifcx/typen.js';
import type { DrieDElement, DrieDScene, Punt3D } from './types.js';

/**
 * Een bouwmodel uit een blad: een `@3d`-blok met een regel `model`.
 *
 *   @3d
 *   eenheid m
 *   model "Dakkapel"
 *   deel ligger "Raveelspoor" van b_r materiaal "Hout"
 *   balk 0 0 0 0 {{x_t}} {{z_n}} {{b_r}} {{h_r}} hout
 *   @end
 *
 * Elke vorm na een `deel` is een onderdeel met die naam, soort en dat materiaal. `van` noemt de
 * naam in het blad waar de maat vandaan komt. Is dat een invoerveld dat aan een ander blad
 * gekoppeld is (`#5.b`), dan weet de app welk blad dit onderdeel toetst (scherm Model).
 *
 * Alles hieronder is in meters, z omhoog, op de plaats van het model in het project. De app
 * (scherm Model) en de IFC van het project gebruiken dezelfde onderdelen met dezelfde id's.
 */

export interface DrieDModelDeel {
  /** Een vaste UUID, afgeleid van het blad en de naam: hij blijft gelijk als een maat verandert. */
  id: string;
  naam: string;
  /** De IFC-klasse: `IfcBeam`. */
  klasse: string;
  /** De naam in het blad waar de maat vandaan komt. */
  van?: string;
  materiaal?: string;
  /** De lengte en de doorsnede van een balk in meters; ontbreken bij een vrije vorm. */
  lengte?: number;
  b?: number;
  h?: number;
  /** `#rrggbb`. */
  kleur: string;
  opaciteit: number;
  punten: Punt3D[];
  /** Drie nummers per driehoek. */
  driehoeken: number[];
}

export interface DrieDModel {
  naam: string;
  delen: DrieDModelDeel[];
  /** De maatlijnen, met de naam uit het blad. */
  maten: { van: Punt3D; naar: Punt3D; invoer: string; tekst: string }[];
}

/** `bsi::ifc::material` wil een code en een uri; IFC zelf heeft geen klasse per materiaal. */
const MATERIAAL_URI = 'https://identifier.buildingsmart.org/uri/buildingsmart/ifc/4.3/class/IfcMaterial';

const PER_METER = { mm: 1000, cm: 100, m: 1 } as const;
const rond = (n: number) => Math.round(n * 1e6) / 1e6;

/** Van de scène naar meters, op de plaats van het model. */
function plaatser(scene: DrieDScene): (p: Punt3D) => Punt3D {
  const f = PER_METER[scene.eenheid];
  const [x, y, z, graden] = scene.plaats ?? [0, 0, 0, 0];
  const c = Math.cos((graden * Math.PI) / 180);
  const s = Math.sin((graden * Math.PI) / 180);
  return (p) => [rond((p[0] * c - p[1] * s + x) / f), rond((p[0] * s + p[1] * c + y) / f), rond((p[2] + z) / f)];
}

/** De vorm van een element als net, zonder dubbele punten. */
function net(el: DrieDElement, plaats: (p: Punt3D) => Punt3D): Pick<DrieDModelDeel, 'punten' | 'driehoeken'> {
  const punten: Punt3D[] = [];
  const nummers = new Map<string, number>();
  const nummer = (p: Punt3D) => {
    const q = plaats(p);
    const sleutel = q.join(' ');
    let k = nummers.get(sleutel);
    if (k === undefined) {
      k = punten.push(q) - 1;
      nummers.set(sleutel, k);
    }
    return k;
  };
  const driehoeken: number[] = [];
  for (const v of drieDVlakken(el)) {
    const n = v.punten.map(nummer);
    for (let k = 1; k + 1 < n.length; k++) driehoeken.push(n[0], n[k], n[k + 1]);
  }
  return { punten, driehoeken };
}

/** Het bouwmodel van een scène; null zonder regel `model`. `bladId` bepaalt de id's. */
export function drieDModel(scene: DrieDScene, bladId: string): DrieDModel | null {
  if (!scene.model) return null;
  const f = PER_METER[scene.eenheid];
  const plaats = plaatser(scene);
  const delen = scene.delen ?? [];
  const vormen = scene.elementen.filter((el) => el.deel !== undefined && delen[el.deel]);
  const aantal = new Map<string, number>();
  for (const el of vormen) aantal.set(delen[el.deel!].naam, (aantal.get(delen[el.deel!].naam) ?? 0) + 1);
  const teller = new Map<string, number>();
  return {
    naam: scene.model,
    delen: vormen.map((el): DrieDModelDeel => {
      const d = delen[el.deel!];
      const nr = (teller.get(d.naam) ?? 0) + 1;
      teller.set(d.naam, nr);
      return {
        id: uuidVan(`${bladId}/model/${d.naam}/${nr}`),
        naam: aantal.get(d.naam)! > 1 ? `${d.naam} ${nr}` : d.naam,
        klasse: d.klasse,
        ...(d.van ? { van: d.van } : {}),
        ...(d.materiaal ? { materiaal: d.materiaal } : {}),
        ...(el.soort === 'balk' || el.soort === 'ibalk' ? {
          lengte: rond(Math.hypot(el.naar[0] - el.van[0], el.naar[1] - el.van[1], el.naar[2] - el.van[2]) / f), b: rond(el.b / f), h: rond(el.h / f),
        } : {}),
        kleur: el.kleur,
        opaciteit: d.opaciteit ?? 1,
        ...net(el, plaats),
      };
    }),
    maten: scene.elementen.flatMap((el) =>
      el.soort === 'maat' && el.invoer ? [{ van: plaats(el.van), naar: plaats(el.naar), invoer: el.invoer, tekst: el.tekst }] : []),
  };
}

/** Het bouwmodel als IFCX-knopen voor `IfcCalcSheet.geometrie`: een samenstelling met zijn onderdelen. */
export function drieDModelKnopen(scene: DrieDScene, bladId: string): IfcxKnoop[] {
  const model = drieDModel(scene, bladId);
  if (!model || model.delen.length === 0) return [];
  const kleur = (hex: string) => [1, 3, 5].map((k) => Math.round((parseInt(hex.slice(k, k + 2), 16) / 255) * 1000) / 1000);
  return [
    {
      path: uuidVan(`${bladId}/model`),
      children: Object.fromEntries(model.delen.map((d, k) => [`Deel_${String(k + 1).padStart(3, '0')}`, d.id])),
      attributes: { [ATTR.klasse]: ifcKlasse('IfcElementAssembly'), [ATTR.naam]: model.naam },
    },
    ...model.delen.map((d): IfcxKnoop => ({
      path: d.id,
      attributes: {
        [ATTR.klasse]: ifcKlasse(d.klasse),
        [ATTR.naam]: d.naam,
        ...(d.lengte !== undefined ? { [ATTR.lengte]: d.lengte } : {}),
        ...(d.b !== undefined ? { [ATTR.breedte]: d.b } : {}),
        ...(d.h !== undefined ? { [ATTR.hoogte]: d.h } : {}),
        ...(d.materiaal ? { 'bsi::ifc::material': { code: d.materiaal, uri: MATERIAAL_URI } } : {}),
        'bsi::ifc::presentation::diffuseColor': kleur(d.kleur),
        ...(d.opaciteit < 1 ? { 'bsi::ifc::presentation::opacity': d.opaciteit } : {}),
        [ATTR.mesh]: {
          points: d.punten,
          faceVertexIndices: d.driehoeken,
        },
      },
    })),
  ];
}
