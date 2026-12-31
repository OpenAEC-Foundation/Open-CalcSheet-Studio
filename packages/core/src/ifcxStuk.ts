import { uuidVan } from './ifcx/identiteit.js';
import { ifcKlasse } from './ifcx/namespace.js';
import type { IfcxBestand, IfcxImport, IfcxKnoop, IfcxSchema } from './ifcx/typen.js';
import { drieDModelKnopen } from './drieDModel.js';
import type { EvaluatedNode } from './types.js';

/**
 * Het IFC-stuk van een blad: wat een module als geometrie aan de IFC van het project
 * levert, en de bouwstenen die elke module daarvoor gebruikt.
 *
 * Een module zegt in haar rekentekst welke geometrie zij levert, met het blok
 * `@ifcx <bron> ifc=ja` (ifcxBlok.ts). De bron is een generator die uit de waarden van
 * het blad een IFCX-document maakt (de balklaag, de vloer op palen). Met `ifc=ja` gaan
 * de elementen van dat document ook in de IFC van het project: onder de bouwlaag, en
 * elk element met een verwijzing naar de toetsing van het blad (ifcx/document.ts). De
 * schakelaar staat in het blad zelf, als een `@select` waar het blok onder hangt: zo
 * werkt elke optie van een blad, en de keuze bewaart zich met de invoer.
 *
 * Eigenschappen die bij elkaar horen (de belastingen, de toetsen, de paalreactie) staan
 * op een element als één attribuut `openaec::calcsheet::set::<Naam>`: een object met per naam een
 * getal, tekst of ja/nee, of `{ waarde, eenheid, omschrijving }`. In de STEP wordt
 * dat een property set `OCSS_<Naam>` (ifcx/step.ts), met de eenheid als maattype.
 */

/** Waar een eigenschappenset onder staat. */
export const IFCX_SET = 'openaec::calcsheet::set::';

/** Eén eigenschap in een set: een getal met eenheid, een tekst of ja/nee. */
export type IfcxSetWaarde =
  | number
  | string
  | boolean
  | { waarde: number; eenheid?: string; omschrijving?: string };

/** Het schema van een set: een object, vrij van vorm (de namen zijn die van het blad). */
export const IFCX_SET_SCHEMA: IfcxSchema = { value: { dataType: 'Object' } };

/** De opties van een los document rond de knopen van een blad. */
export interface IfcxStukOpties {
  bladId?: string;
  auteur?: string;
  /** ISO 8601. Bij het rekenen een vaste waarde: gelijke invoer geeft zo een gelijk document. */
  tijdstip?: string;
  projectNaam?: string;
  /** De namen van de ruimtelijke boom, in de taal van het document. */
  namen?: { project: string; terrein: string; gebouw: string; verdieping: string };
}

const NAMEN_NL = { project: 'Project', terrein: 'Terrein', gebouw: 'Gebouw', verdieping: 'Verdieping' };
const NAMEN_EN = { project: 'Project', terrein: 'Site', gebouw: 'Building', verdieping: 'Storey' };

/** De namen van de ruimtelijke boom in een taal: `en` of standaard Nederlands. */
export const ruimteNamen = (taal?: string) => (taal === 'en' ? NAMEN_EN : NAMEN_NL);

/** Klassen van de ruimtelijke boom: die horen bij een los document, niet bij het stuk. */
const RUIMTE = new Set(['IfcProject', 'IfcSite', 'IfcBuilding', 'IfcBuildingStorey']);

/**
 * De knopen van een blad als compleet IFCX-bestand: kop, imports, schema's, de
 * ruimtelijke boom (project, terrein, gebouw, verdieping) en de knopen. De eerste knoop
 * is de wortel van het stuk; hij komt onder de verdieping als `wortelNaam`.
 *
 * `soort` staat in de paden van de ruimtelijke boom (`<blad>/<soort>/ruimte/…`): zo
 * houdt elk document vaste paden, ook naast een ander blad.
 */
export function ifcxStukDocument(
  knopen: IfcxKnoop[],
  soort: string,
  wortelNaam: string,
  imports: IfcxImport[],
  schemas: Record<string, IfcxSchema>,
  opties: IfcxStukOpties = {},
): IfcxBestand {
  const bladId = opties.bladId ?? soort;
  const N = opties.namen ?? NAMEN_NL;
  const pad = (naam: string) => uuidVan(`${bladId}/${soort}/ruimte/${naam}`);
  const laag = (naam: string, klasse: string, titel: string, kinderen: Record<string, string>): IfcxKnoop => ({
    path: pad(naam),
    children: kinderen,
    attributes: { 'bsi::ifc::class': ifcKlasse(klasse), 'bsi::ifc::prop::Name': titel },
  });
  return {
    header: {
      id: `${bladId}.ifcx`,
      ifcxVersion: 'ifcx_alpha',
      dataVersion: '1.0.0',
      author: opties.auteur ?? 'Open CalcSheet Studio',
      timestamp: opties.tijdstip ?? '2026-01-01T00:00:00Z',
    },
    imports,
    schemas,
    data: [
      laag('project', 'IfcProject', opties.projectNaam ?? N.project, { Terrein: pad('terrein') }),
      laag('terrein', 'IfcSite', N.terrein, { Gebouw: pad('gebouw') }),
      laag('gebouw', 'IfcBuilding', N.gebouw, { Verdieping: pad('verdieping') }),
      laag('verdieping', 'IfcBuildingStorey', N.verdieping, { [wortelNaam]: knopen[0].path }),
      ...knopen,
    ],
  };
}

/**
 * Hetzelfde document met paden van een ander blad: alle paden worden opnieuw
 * afgeleid. Bij het bewaren: de uitwerking kent het blad-id niet, en twee
 * bewaarde bladen mogen elkaars knopen niet overschrijven als ze samen worden
 * ingelezen.
 */
export function ifcxVoorBlad<T extends { data: IfcxKnoop[] }>(document: T, bladId: string): T {
  const nieuw = new Map(document.data.map((k) => [k.path, uuidVan(`${bladId}/${k.path}`)]));
  const doelen = (r?: Record<string, string | null>) =>
    r && Object.fromEntries(Object.entries(r).map(([n, d]) => [n, d === null ? null : nieuw.get(d) ?? d]));
  return {
    ...document,
    data: document.data.map((k) => ({
      ...k,
      path: nieuw.get(k.path) ?? k.path,
      ...(k.children ? { children: doelen(k.children) } : {}),
      ...(k.inherits ? { inherits: doelen(k.inherits) } : {}),
    })),
  };
}

/**
 * Het stuk uit een los document, voor `IfcCalcSheet.geometrie`: de paden opnieuw
 * afgeleid van het blad (ifcxVoorBlad), zonder de ruimtelijke boom eromheen. De
 * wortels van het stuk komen in het projectdocument onder de bouwlaag.
 */
export function ifcxStukUitDocument(document: IfcxBestand, bladId: string): IfcxKnoop[] {
  const klasse = (k: IfcxKnoop) => (k.attributes?.['bsi::ifc::class'] as { code?: string } | undefined)?.code ?? '';
  return ifcxVoorBlad(document, bladId).data.filter((k) => !RUIMTE.has(klasse(k)));
}

/**
 * Het IFC-stuk van een doorgerekend blad: de documenten van elk `@ifcx`-blok met
 * `ifc=ja`, met de paden van dit blad. Null als het blad niets levert. Twee blokken in
 * één blad krijgen elk hun eigen paden.
 */
export function ifcGeometrieUitNodes(nodes: readonly EvaluatedNode[], bladId: string): IfcxKnoop[] | null {
  const uit: IfcxKnoop[] = [];
  let nr = 0;
  const loop = (lijst: readonly EvaluatedNode[]) => {
    for (const n of lijst) {
      if (n.type === 'ifcx' && n.ifc && n.document) {
        uit.push(...ifcxStukUitDocument(n.document, nr === 0 ? bladId : `${bladId}/${nr}`));
        nr++;
      }
      // Een bouwmodel (`@3d` met een regel `model`) is altijd een stuk van de IFC.
      if (n.type === '3d' && n.scene.model) uit.push(...drieDModelKnopen(n.scene, bladId));
      const kinderen = (n as { children?: EvaluatedNode[] }).children;
      if (kinderen) loop(kinderen);
    }
  };
  loop(nodes);
  return uit.length > 0 ? uit : null;
}

// ── Bouwstenen voor een generator ────────────────────────────────────────────

/** Een grootheid uit de scope van een blad (mathjs) in deze eenheid; undefined als dat niet kan. */
export function maatUitScope(v: unknown, eenheid: string): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'object' && v !== null && typeof (v as { toNumber?: unknown }).toNumber === 'function') {
    try {
      const n = (v as { toNumber(e?: string): number }).toNumber(eenheid);
      return Number.isFinite(n) ? n : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/** Een getal zonder eenheid uit de scope: ook ja/nee als 1/0 en een verhouding waar de eenheden wegvallen. */
export function getalUitScope(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const u = v as { toNumber?: () => number; dimensions?: number[] } | undefined;
  if (u && typeof u.toNumber === 'function' && u.dimensions?.every((d) => d === 0)) {
    const n = u.toNumber();
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

/** Een lijst getallen uit de scope (een vector of matrix van mathjs), in deze eenheid. */
export function lijstUitScope(v: unknown, eenheid: string): number[] | undefined {
  const ruw = v as { toArray?: () => unknown[] } | unknown[] | undefined;
  const lijst = Array.isArray(ruw) ? ruw : typeof (ruw as { toArray?: unknown })?.toArray === 'function' ? (ruw as { toArray(): unknown[] }).toArray() : undefined;
  if (!lijst) return undefined;
  const uit = lijst.flat(Infinity as 1).map((w) => maatUitScope(w, eenheid));
  return uit.every((w): w is number => w !== undefined) ? uit : undefined;
}

/** Een getal op zoveel decimalen: meer zegt een uitkomst niet. */
export const afgerond = (w: number, decimalen = 4) => Math.round(w * 10 ** decimalen) / 10 ** decimalen;

/**
 * Een set uit een lijst eigenschappen: wat ontbreekt (undefined of geen eindig getal)
 * blijft weg. Null als er niets overblijft.
 */
export function ifcxSet(rijen: Array<[string, IfcxSetWaarde | undefined]>): Record<string, IfcxSetWaarde> | null {
  const uit: Record<string, IfcxSetWaarde> = {};
  for (const [naam, w] of rijen) {
    if (w === undefined) continue;
    if (typeof w === 'number' && !Number.isFinite(w)) continue;
    if (typeof w === 'object' && !Number.isFinite(w.waarde)) continue;
    uit[naam] = w;
  }
  return Object.keys(uit).length > 0 ? uit : null;
}
