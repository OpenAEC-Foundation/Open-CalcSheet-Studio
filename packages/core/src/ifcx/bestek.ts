/**
 * Een bestek als IFCX-document, en weer terug.
 *
 *   Project (IfcProject)
 *   ├─ Gegevens            per `@node` een knoop: openaec::calcsheet::gegeven
 *   └─ Bestek              openaec::calcsheet::blad::rekentekst, openaec::calcsheet::bestek::bron
 *      └─ hoofdstuk → paragraaf → artikel    openaec::calcsheet::bestek
 *
 * Een artikel verwijst met het pad naar de gegevens die erin staan. Teruglezen gebruikt alleen
 * de rekentekst en de bron van de gegevens; de boom is afgeleid, voor andere lezers.
 */
import { gegevenTekst, leesNodes, nodesVan, nodeVerwijzingen, type GegevenNode } from '../gegevens.js';
import { OBJECT_EIGENSCHAP_RE, OBJECT_RE, type ElementGegevens } from '../objecten.js';
import type { IfcxBestand, IfcxKnoop, IfcxSchema } from './typen.js';
import { padVanElement, uuidVan } from './identiteit.js';
import { ATTR, IFCX_VERSIE, OCSS_SCHEMAS, ifcKlasse, importsVoor } from './namespace.js';

export const BESTEK_ATTR = { gegeven: 'openaec::calcsheet::gegeven', bestek: 'openaec::calcsheet::bestek', bron: 'openaec::calcsheet::bestek::bron', object: 'openaec::calcsheet::object' } as const;

const TEKST = { dataType: 'String' } as const;
const tekst = (opt = false) => ({ ...TEKST, ...(opt ? { optional: true } : {}) });
const object = (values: Record<string, unknown>) => ({ dataType: 'Object', objectRestrictions: { values } });
const lijst = (value: unknown) => ({ dataType: 'Array', arrayRestrictions: { value } });

const SCHEMAS: Record<string, IfcxSchema> = {
  [BESTEK_ATTR.gegeven]: { value: object({
    naam: TEKST,
    omschrijving: tekst(true),
    velden: lijst(object({ naam: TEKST, waarde: TEKST, bron: TEKST, open: { dataType: 'Boolean' } })),
  }) } as unknown as IfcxSchema,
  [BESTEK_ATTR.bestek]: { value: object({
    soort: { dataType: 'Enum', enumRestrictions: { options: ['hoofdstuk', 'paragraaf', 'artikel'] } },
    code: TEKST,
    titel: TEKST,
    tekst: lijst(TEKST),
    verwijzingen: lijst(object({ naam: TEKST, veld: tekst(true), pad: TEKST })),
  }) } as unknown as IfcxSchema,
  [BESTEK_ATTR.object]: { value: object({
    soort: TEKST,
    code: TEKST,
    koppeling: tekst(true),
    elementen: lijst(object({ id: TEKST, naam: TEKST, klasse: TEKST, pad: TEKST })),
  }) } as unknown as IfcxSchema,
  [BESTEK_ATTR.bron]: { value: TEKST } as unknown as IfcxSchema,
};

/** De nodes in hun rekentekst. */
function nodesBron(nodes: Iterable<GegevenNode>): string {
  return [...nodes].map((n) => [
    `@node ${n.naam}${n.titel ? ` "${n.titel}"` : ''}${n.klasse ? ` : ${n.klasse}` : ''}`,
    ...n.velden.map((v) => `  ${v.naam} = ${v.waarde}`), '@end',
  ].join('\n')).join('\n\n') + '\n';
}

export interface BestekIfcxInvoer {
  naam: string;
  project: string;
  /** Waar alle paden van afhangen: de id van het project. */
  projectId: string;
  bron: string;
  nodes: ReadonlyMap<string, GegevenNode>;
  auteur?: string;
  tijdstip?: string;
  taal?: string;
  /** De elementen van het model bij een koppeling (`model = …` op een object). */
  elementen?: (koppeling: string) => readonly ElementGegevens[];
}

export function bouwBestekIfcx(x: BestekIfcxInvoer): IfcxBestand {
  const wortel = uuidVan(`${x.projectId}/bestek/${x.naam}`);
  const onder = (deel: string) => uuidVan(`${wortel}/${deel}`);
  const taal = x.taal ?? 'nl';
  const padVan = (naam: string) => onder(`gegeven/${naam}`);
  const data: IfcxKnoop[] = [];

  // Alleen de gegevens die het bestek gebruikt, en waar die weer naar verwijzen.
  const gebruikt = new Map<string, GegevenNode>();
  const loop = (t: string) => {
    for (const { naam } of nodeVerwijzingen(t)) {
      const n = x.nodes.get(naam);
      if (!n || gebruikt.has(naam)) continue;
      gebruikt.set(naam, n);
      for (const v of n.velden) loop(v.waarde);
    }
  };
  loop(x.bron);

  const gegevensKinderen: Record<string, string> = {};
  const gegevenKnopen = [...gebruikt.values()].map((n): IfcxKnoop => {
    gegevensKinderen[n.naam] = padVan(n.naam);
    return {
      path: padVan(n.naam),
      attributes: {
        ...(n.klasse ? { [ATTR.klasse]: ifcKlasse(n.klasse) } : {}),
        [ATTR.naam]: n.titel || n.naam,
        [BESTEK_ATTR.gegeven]: {
          naam: n.naam,
          ...(n.titel ? { omschrijving: n.titel } : {}),
          velden: n.velden.map((v) => {
            const u = gegevenTekst(x.nodes, n.naam, v.naam, taal);
            return { naam: v.naam, waarde: u.open ? '' : u.tekst, bron: v.waarde, open: u.open };
          }),
        },
      },
    };
  });

  interface Deel { knoop: IfcxKnoop; kinderen: Record<string, string>; regels: string[]; niveau: number }
  const top: Record<string, string> = {};
  const delen: Deel[] = [];
  const stapel: Deel[] = [];
  let inNode = false;
  let laatsteObject: { soort: string; code: string; koppeling: string; elementen: unknown[] } | null = null;
  x.bron.split(/\r?\n/).forEach((ruw, i) => {
    const r = ruw.trim();
    if (inNode) { if (/^@end\b/i.test(r)) inNode = false; return; }
    if (/^@node\b/.test(r) && !r.includes('=')) { inNode = true; return; }
    const o = OBJECT_RE.exec(r);
    if (o) laatsteObject = { soort: (o[1] ?? 'article').toLowerCase(), code: o[2], koppeling: '', elementen: [] };
    const kop = o ? ['', '###', [o[2], o[3]].filter(Boolean).join(' ')] : /^(#{1,3})\s+(.+)$/.exec(r);
    const eigenschap = laatsteObject && OBJECT_EIGENSCHAP_RE.exec(ruw);
    if (eigenschap && laatsteObject) {
      if (eigenschap[1].toLowerCase() === 'model' && eigenschap[2]) {
        laatsteObject.koppeling = eigenschap[2];
        laatsteObject.elementen = (x.elementen?.(eigenschap[2]) ?? []).map((e) => ({ id: e.id, naam: e.naam, klasse: e.klasse, pad: padVanElement(e.id) }));
      }
      return;
    }
    if (kop) {
      const niveau = kop[1].length;
      const m = /^(\d\d(?:\.\d\d(?:\.\d{2,3}(?:-[a-z])?)?)?)\s+(.+)$/.exec(kop[2]);
      const code = m?.[1] ?? '';
      const path = onder(`deel/${code || `regel-${i}`}`);
      while (stapel.length && stapel[stapel.length - 1].niveau >= niveau) stapel.pop();
      const ouder = stapel[stapel.length - 1]?.kinderen ?? top;
      ouder[`_${(code || `regel_${i}`).replace(/[^A-Za-z0-9]/g, '_')}`] = path;
      const deel: Deel = {
        knoop: { path, attributes: {
          [ATTR.klasse]: ifcKlasse('IfcGroup'),
          [ATTR.naam]: kop[2],
          [BESTEK_ATTR.bestek]: { soort: ['hoofdstuk', 'paragraaf', 'artikel'][niveau - 1], code, titel: m?.[2] ?? kop[2], tekst: [], verwijzingen: [] },
          ...(o && laatsteObject ? { [BESTEK_ATTR.object]: laatsteObject } : {}),
        } },
        kinderen: {}, regels: [], niveau,
      };
      delen.push(deel);
      stapel.push(deel);
      return;
    }
    const tekstregel = /^(?:#{4,6}\s+|')(.+)$/.exec(r)?.[1];
    if (tekstregel) stapel[stapel.length - 1]?.regels.push(tekstregel);
  });
  for (const d of delen) {
    const b = d.knoop.attributes![BESTEK_ATTR.bestek] as { tekst: string[]; verwijzingen: unknown[] };
    b.tekst = d.regels;
    const gezien = new Set<string>();
    for (const t of d.regels) for (const v of nodeVerwijzingen(t)) {
      const s = `${v.naam}.${v.veld}`;
      if (gezien.has(s) || !gebruikt.has(v.naam)) continue;
      gezien.add(s);
      b.verwijzingen.push({ naam: v.naam, ...(v.veld ? { veld: v.veld } : {}), pad: padVan(v.naam) });
    }
    if (Object.keys(d.kinderen).length) d.knoop.children = d.kinderen;
  }

  const bestekP = onder('bestek');
  const gegevensP = onder('gegevens');
  data.push(
    { path: wortel, children: { Bestek: bestekP, Gegevens: gegevensP }, attributes: { [ATTR.klasse]: ifcKlasse('IfcProject'), [ATTR.naam]: x.project } },
    { path: gegevensP, ...(Object.keys(gegevensKinderen).length ? { children: gegevensKinderen } : {}), attributes: { [ATTR.naam]: 'Gegevens', [BESTEK_ATTR.bron]: nodesBron(gebruikt.values()) } },
    ...gegevenKnopen,
    { path: bestekP, ...(Object.keys(top).length ? { children: top } : {}), attributes: { [ATTR.klasse]: ifcKlasse('IfcGroup'), [ATTR.naam]: x.naam, [ATTR.rekentekst]: x.bron } },
    ...delen.map((d) => d.knoop),
  );
  return {
    header: { id: `ocss:bestek:${wortel}`, ifcxVersion: IFCX_VERSIE, dataVersion: '1.0.0', author: x.auteur ?? 'Open CalcSheet Studio', timestamp: x.tijdstip ?? new Date().toISOString() },
    imports: importsVoor([]),
    schemas: { ...SCHEMAS, [ATTR.rekentekst]: OCSS_SCHEMAS[ATTR.rekentekst] },
    data,
  };
}

/** Het bestek en de gegevens uit een document van `bouwBestekIfcx`; null als het dat niet is. */
export function leesBestekIfcx(doc: unknown): { project: string; naam: string; bron: string; gegevens: string } | null {
  const data = (doc as Partial<IfcxBestand> | null)?.data;
  if (!Array.isArray(data)) return null;
  const b = data.find((k) => typeof k?.attributes?.[ATTR.rekentekst] === 'string');
  if (!b || !data.some((k) => k?.attributes?.[BESTEK_ATTR.bron] !== undefined)) return null;
  const g = data.find((k) => typeof k?.attributes?.[BESTEK_ATTR.bron] === 'string')?.attributes?.[BESTEK_ATTR.bron];
  const bron = b.attributes![ATTR.rekentekst] as string;
  const naam = b.attributes![ATTR.naam];
  // Gegevens die al in het bestek zelf staan, hoeven niet nog eens.
  const eigen = new Set(leesNodes(bron).map((n) => n.naam));
  const rest = [...nodesVan([typeof g === 'string' ? g : '']).values()].filter((n) => !eigen.has(n.naam));
  const p = data.find((k) => (k?.attributes?.[ATTR.klasse] as { code?: unknown } | undefined)?.code === 'IfcProject')?.attributes?.[ATTR.naam];
  return { project: typeof p === 'string' ? p : '', naam: typeof naam === 'string' ? naam : 'Bestek', bron, gegevens: rest.length ? nodesBron(rest) : '' };
}
