/**
 * `@tabel` — een tabel die uit het 3D-model van het project komt, op deze plek in het blad.
 *
 *   @tabel ruimten "Ruimten begane grond"
 *     waar bouwlaag = "00 begane grond"
 *     kolom "Ruimte" = naam
 *     kolom "Oppervlakte" = oppervlakte
 *     kolom "Vrije hoogte" = hoogte
 *     toets hoogte >= 2,6 m
 *     totaal oppervlakte
 *
 * De eerste regel noemt wat er in de tabel staat: `ruimten` (IfcSpace), een soort bouwdeel
 * (`wanden`, `ramen`, … of een IFC-klasse zoals `IfcWall`) of `bouwlagen`. Daarachter mag een
 * titel tussen aanhalingstekens. De ingesprongen regels eronder:
 *
 *   waar <veld> = "<tekst>"          alleen de rijen waar dat veld die tekst heeft
 *   kolom "<kop>" = <veld> [eenheid] een kolom; zonder kop: `kolom <veld>`
 *   toets <veld> >= <maat>           een eis per rij: er komen kolommen Eis en Oordeel bij
 *   totaal <veld>                    onderaan de som van dat veld
 *
 * Velden: `naam`, `bouwlaag`, `klasse`, en uit de vorm van het element `oppervlakte` (het
 * grondvlak), `hoogte`, `breedte` (de korte zijde), `lengte` (de lange zijde), `onderkant` en
 * `bovenkant`; bij bouwlagen `naam` en `peil`. Lengtes staan in m, of in de eenheid achter de
 * kolom (`mm`, `cm`, `m`); een oppervlakte in m². Zonder `kolom` krijgt de tabel de naam, de
 * bouwlaag en de oppervlakte.
 *
 * De rekenkern kent het model niet. De regel wordt een lege plek met de beschrijving in een
 * data-attribuut; de app vult de tabel uit het gelezen model, op het scherm en op papier
 * (desktop: components/model/modelTabelBlok.ts en store/modelTabel.ts). De waarden uit een
 * tabel zijn daardoor nog niet te gebruiken in een formule van het blad.
 *
 * Uitvoer
 * -------
 *   <div class="calc-modeltabel" data-def="{…}"></div>
 */
import { SOORTWOORDEN, leesMaat } from './aanzichtBlok.js';

export const MODELTABEL_RE = /^@(?:tabel|table)(?:\s+(.*))?$/i;

/** Een ingesprongen regel onder `@tabel`. Een toekenning (`kolom = 3`) is het niet. */
export const MODELTABEL_VERVOLG_RE = /^\s+(waar|kolom|toets|totaal|where|column|check|total)(?:\s+(?!=\s)(.*))?$/i;

export type TabelVeld = 'naam' | 'bouwlaag' | 'klasse' | 'oppervlakte' | 'hoogte' | 'breedte' | 'lengte' | 'onderkant' | 'bovenkant' | 'peil';
export type TabelEenheid = 'm' | 'cm' | 'mm' | 'm²';
export type TabelVergelijking = '>=' | '<=' | '>' | '<';

const VELDEN: Readonly<Record<string, TabelVeld>> = {
  naam: 'naam', name: 'naam', bouwlaag: 'bouwlaag', storey: 'bouwlaag', story: 'bouwlaag', level: 'bouwlaag', klasse: 'klasse', class: 'klasse',
  oppervlakte: 'oppervlakte', oppervlak: 'oppervlakte', area: 'oppervlakte', hoogte: 'hoogte', height: 'hoogte', breedte: 'breedte', width: 'breedte',
  lengte: 'lengte', length: 'lengte', onderkant: 'onderkant', bottom: 'onderkant', bovenkant: 'bovenkant', top: 'bovenkant', peil: 'peil', elevation: 'peil',
};
/** Velden met een tekst; de andere zijn getallen in m of m². */
export const TEKSTVELDEN: readonly TabelVeld[] = ['naam', 'bouwlaag', 'klasse'];

export interface ModelTabel {
  /** Wat er in de tabel staat: de ruimten, een klasse van bouwdelen, of de bouwlagen. */
  bron: { soort: 'ruimten' } | { soort: 'klasse'; klasse: string } | { soort: 'bouwlagen' } | null;
  titel: string;
  waar: { veld: TabelVeld; waarde: string }[];
  kolommen: { kop: string | null; veld: TabelVeld; eenheid: TabelEenheid | null }[];
  /** `grens` in m of m², `tekst` zoals het blad hem schreef. */
  toetsen: { veld: TabelVeld; op: TabelVergelijking; grens: number; tekst: string }[];
  totalen: TabelVeld[];
  /** Regels of woorden die niet te lezen waren, letterlijk. */
  onbekend: string[];
}

const veld = (s: string): TabelVeld | null => VELDEN[s.trim().toLowerCase()] ?? null;

function eenheid(s: string): TabelEenheid | null {
  const e = s.trim().toLowerCase().replace('m2', 'm²').replace('m^2', 'm²');
  return e === 'm' || e === 'cm' || e === 'mm' || e === 'm²' ? e : null;
}

/** Leest wat na `@tabel` staat, met de ingesprongen regels eronder. */
export function leesModelTabel(rest: string, vervolg: readonly string[] = []): ModelTabel {
  const t: ModelTabel = { bron: null, titel: '', waar: [], kolommen: [], toetsen: [], totalen: [], onbekend: [] };
  let s = rest.trim();
  const titel = /\s*"([^"]*)"\s*$/.exec(s);
  if (titel) {
    t.titel = titel[1].trim();
    s = s.slice(0, titel.index).trim();
  }
  const woord = s.toLowerCase();
  if (/^(ruimte|ruimten|ruimtes|space|spaces|rooms?)$/.test(woord)) t.bron = { soort: 'ruimten' };
  else if (/^(bouwlaag|bouwlagen|storeys?|stories|levels?)$/.test(woord)) t.bron = { soort: 'bouwlagen' };
  else if (SOORTWOORDEN[woord]) t.bron = SOORTWOORDEN[woord] === 'IfcSpace' ? { soort: 'ruimten' } : { soort: 'klasse', klasse: SOORTWOORDEN[woord] };
  else if (/^ifc[a-z]+$/i.test(s)) t.bron = /^ifcspace$/i.test(s) ? { soort: 'ruimten' } : { soort: 'klasse', klasse: `Ifc${s.slice(3)}` };
  else t.onbekend.push(s ? `@tabel ${s}` : '@tabel');

  for (const regel of vervolg) {
    const m = MODELTABEL_VERVOLG_RE.exec(regel);
    if (!m) continue;
    const soort = m[1].toLowerCase();
    const tekst = (m[2] ?? '').trim();
    const mis = () => t.onbekend.push(regel.trim());
    if (soort === 'waar' || soort === 'where') {
      const w = /^(\S+)\s*=\s*(?:"([^"]*)"|(.+))$/.exec(tekst);
      const v = w ? veld(w[1]) : null;
      if (w && v && TEKSTVELDEN.includes(v)) t.waar.push({ veld: v, waarde: (w[2] ?? w[3]).trim() });
      else mis();
    } else if (soort === 'kolom' || soort === 'column') {
      const k = /^(?:"([^"]*)"\s*=\s*)?(\S+)(?:\s+(\S+))?$/.exec(tekst);
      const v = k ? veld(k[2]) : null;
      const e = k?.[3] ? eenheid(k[3]) : null;
      if (k && v && (!k[3] || e)) t.kolommen.push({ kop: k[1] ?? null, veld: v, eenheid: e });
      else mis();
    } else if (soort === 'toets' || soort === 'check') {
      const c = /^(\S+)\s*(>=|<=|>|<|≥|≤)\s*(-?\d+(?:[.,]\d+)?)\s*(\S+)?$/.exec(tekst);
      const v = c ? veld(c[1]) : null;
      // Een oppervlakte is een kaal getal in m²; een lengte mag in mm of cm staan.
      const vlak = v === 'oppervlakte';
      const grens = !c ? null : vlak ? (!c[4] || eenheid(c[4]) === 'm²' ? Number(c[3].replace(',', '.')) : null) : leesMaat(`${c[3]}${c[4] ?? ''}`);
      if (c && v && !TEKSTVELDEN.includes(v) && grens !== null && Number.isFinite(grens)) {
        const op = (c[2] === '≥' ? '>=' : c[2] === '≤' ? '<=' : c[2]) as TabelVergelijking;
        t.toetsen.push({ veld: v, op, grens, tekst: `${c[3]}${c[4] ? ` ${c[4]}` : vlak ? ' m²' : ' m'}` });
      } else mis();
    } else {
      const v = veld(tekst);
      if (v && !TEKSTVELDEN.includes(v)) t.totalen.push(v);
      else mis();
    }
  }
  return t;
}

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** De lege plek waar de app de tabel in zet. */
export function modelTabelHtml(t: ModelTabel): string {
  return `<div class="calc-modeltabel" data-def="${attr(JSON.stringify(t))}"></div>`;
}
