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
 *   toets <veld> >= <maat>           een eis per rij: er komen kolommen Eis en Oordeel bij.
 *                                    De grens mag een uitdrukking van het blad zijn: `h_eis`
 *   totaal <veld>                    onderaan de som van dat veld
 *   totaal <naam> = <veld>           idem, en de som is in het blad te gebruiken onder die naam
 *   aantal <naam>                    het aantal rijen onder die naam
 *   kleinste <naam> = <veld>         de kleinste waarde van dat veld onder die naam
 *   grootste <naam> = <veld>         de grootste
 *
 * Velden: `naam`, `bouwlaag`, `klasse`, en uit de vorm van het element `oppervlakte` (het
 * grondvlak), `hoogte`, `breedte` (de korte zijde), `lengte` (de lange zijde), `onderkant` en
 * `bovenkant`; bij bouwlagen `naam` en `peil`. Lengtes staan in m, of in de eenheid achter de
 * kolom (`mm`, `cm`, `m`); een oppervlakte in m². Zonder `kolom` krijgt de tabel de naam, de
 * bouwlaag en de oppervlakte.
 *
 * De rekenkern leest zelf geen model: de app geeft de rijen mee als gegevens
 * (`EvalOpties.model`). Daarmee rekent `rekenModelTabel` de namen uit (`totaal A = …`), en de
 * UC en het oordeel van de toetsen: per rij de eis gedeeld door de waarde (bij `>=`) of de
 * waarde gedeeld door de eis (bij `<=`); de hoogste telt. Zonder model rekent de tabel niet en
 * is het blad niet getoetst. De tabel zelf blijft een lege plek met de beschrijving in een
 * data-attribuut, met de grenzen al uitgerekend; de app tekent hem uit het gelezen model, op
 * het scherm en op papier (desktop: components/model/modelTabelBlok.ts en store/modelTabel.ts).
 *
 * Uitvoer
 * -------
 *   <div class="calc-modeltabel" data-def="{…}"></div>
 */
import { SOORTWOORDEN, leesMaat } from './aanzichtBlok.js';
import { math } from './eenheden.js';

export const MODELTABEL_RE = /^@(?:tabel|table)(?:\s+(.*))?$/i;

/** Een ingesprongen regel onder `@tabel`. Een toekenning (`kolom = 3`) is het niet. */
export const MODELTABEL_VERVOLG_RE = /^\s+(waar|kolom|toets|totaal|aantal|kleinste|grootste|where|column|check|total|count|smallest|largest)(?:\s+(?!=\s)(.*))?$/i;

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

export type TabelNaamSoort = 'som' | 'aantal' | 'kleinste' | 'grootste';

const NAAMSOORT: Readonly<Record<string, TabelNaamSoort>> = {
  totaal: 'som', total: 'som', aantal: 'aantal', count: 'aantal', kleinste: 'kleinste', smallest: 'kleinste', grootste: 'grootste', largest: 'grootste',
};
const NAAM_RE = /^[\p{L}_][\p{L}\p{N}_]*$/u;

export interface ModelTabel {
  /** Wat er in de tabel staat: de ruimten, een klasse van bouwdelen, of de bouwlagen. */
  bron: { soort: 'ruimten' } | { soort: 'klasse'; klasse: string } | { soort: 'bouwlagen' } | null;
  titel: string;
  waar: { veld: TabelVeld; waarde: string }[];
  kolommen: { kop: string | null; veld: TabelVeld; eenheid: TabelEenheid | null }[];
  /**
   * `grens` in m of m², `tekst` zoals hij in de tabel staat. Met `expr` is de grens een
   * uitdrukking van het blad: `grens` is dan null tot de rekenkern hem heeft uitgerekend
   * (rekenModelTabel), en blijft null als dat niet lukt of als de grens niet boven nul ligt.
   */
  toetsen: { veld: TabelVeld; op: TabelVergelijking; grens: number | null; tekst: string; expr?: string }[];
  totalen: TabelVeld[];
  /** Uitkomsten van de tabel die het blad onder een naam gebruikt. `veld` is null bij een aantal. */
  namen: { naam: string; soort: TabelNaamSoort; veld: TabelVeld | null }[];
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
  const t: ModelTabel = { bron: null, titel: '', waar: [], kolommen: [], toetsen: [], totalen: [], namen: [], onbekend: [] };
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
      const v0 = /^(\S+?)\s*(>=|<=|>|<|≥|≤)\s*(.+)$/.exec(tekst);
      const c = /^(\S+?)\s*(>=|<=|>|<|≥|≤)\s*(-?\d+(?:[.,]\d+)?)\s*(\S+)?$/.exec(tekst);
      const v = c ? veld(c[1]) : null;
      // Geen kaal getal met een maat: dan is de grens een uitdrukking van het blad (`h_eis`).
      const ve = !c && v0 ? veld(v0[1]) : null;
      if (v0 && ve && !TEKSTVELDEN.includes(ve)) {
        const op = (v0[2] === '≥' ? '>=' : v0[2] === '≤' ? '<=' : v0[2]) as TabelVergelijking;
        t.toetsen.push({ veld: ve, op, grens: null, tekst: v0[3].trim(), expr: v0[3].trim() });
        continue;
      }
      // Een oppervlakte is een kaal getal in m²; een lengte mag in mm of cm staan.
      const vlak = v === 'oppervlakte';
      const grens = !c ? null : vlak ? (!c[4] || eenheid(c[4]) === 'm²' ? Number(c[3].replace(',', '.')) : null) : leesMaat(`${c[3]}${c[4] ?? ''}`);
      if (c && v && !TEKSTVELDEN.includes(v) && grens !== null && Number.isFinite(grens)) {
        const op = (c[2] === '≥' ? '>=' : c[2] === '≤' ? '<=' : c[2]) as TabelVergelijking;
        t.toetsen.push({ veld: v, op, grens, tekst: `${c[3]}${c[4] ? ` ${c[4]}` : vlak ? ' m²' : ' m'}` });
      } else mis();
    } else {
      const naamsoort = NAAMSOORT[soort];
      const metNaam = /^(\S+)\s*=\s*(\S+)$/.exec(tekst);
      if (naamsoort === 'aantal') {
        if (NAAM_RE.test(tekst)) t.namen.push({ naam: tekst, soort: 'aantal', veld: null });
        else mis();
      } else if (metNaam) {
        const v = veld(metNaam[2]);
        if (NAAM_RE.test(metNaam[1]) && v && !TEKSTVELDEN.includes(v)) {
          t.namen.push({ naam: metNaam[1], soort: naamsoort, veld: v });
          if (naamsoort === 'som' && !t.totalen.includes(v)) t.totalen.push(v);
        } else mis();
      } else {
        const v = veld(tekst);
        if (naamsoort === 'som' && v && !TEKSTVELDEN.includes(v)) t.totalen.push(v);
        else mis();
      }
    }
  }
  return t;
}

// ── Rekenen met het model ─────────────────────────────────────────────────

/** Een ruimte of een bouwdeel uit het model, met de maten uit zijn vorm in m en m². */
export interface ModelRij {
  naam: string;
  bouwlaag: string;
  klasse: string;
  /** De soort bouwdeel zoals `@tabel wanden` hem noemt: de IFC-klasse zonder haar varianten. */
  soort: string;
  oppervlakte: number;
  hoogte: number;
  breedte: number;
  lengte: number;
  onderkant: number;
  bovenkant: number;
}

/** Wat de app van het model meegeeft aan de rekenkern (`EvalOpties.model`). */
export interface ModelGegevens {
  ruimten: ModelRij[];
  bouwdelen: ModelRij[];
  peilen: { naam: string; peil: number }[];
}

/** De waarde van een veld in een rij: een tekst, een getal in m of m², of null. */
export type TabelRij = (veld: TabelVeld) => string | number | null;

/** De rijen van een tabel: wat de bron vraagt en door `waar` komt, in de volgorde van het model. */
export function tabelRijen(def: ModelTabel, model: ModelGegevens): TabelRij[] {
  const bron = def.bron;
  if (!bron) return [];
  if (bron.soort === 'bouwlagen') return model.peilen.map((p) => (v: TabelVeld) => (v === 'naam' ? p.naam : v === 'peil' ? p.peil : null));
  const rijen = bron.soort === 'ruimten' ? model.ruimten : model.bouwdelen.filter((r) => r.soort.toLowerCase() === bron.klasse.toLowerCase());
  const waarde = (r: ModelRij, v: TabelVeld) => (v === 'peil' ? null : r[v]);
  return rijen
    .filter((r) => def.waar.every((f) => String(waarde(r, f.veld) ?? '').trim().toLowerCase() === f.waarde.trim().toLowerCase()))
    .map((r) => (v: TabelVeld) => waarde(r, v));
}

/** Voldoet een maat aan zijn grens? Met een halve mm speling: 2,6 m in het model is zelden precies 2,6. */
export function vergelijkMaat(waarde: number, op: TabelVergelijking, grens: number): boolean {
  const e = 0.0005;
  return op === '>=' ? waarde >= grens - e : op === '<=' ? waarde <= grens + e : op === '>' ? waarde > grens + e : waarde < grens - e;
}

/** De eenheid waarin een veld staat. */
export const veldEenheid = (v: TabelVeld): 'm' | 'm^2' => (v === 'oppervlakte' ? 'm^2' : 'm');

export interface ModelTabelRekenaar {
  /** Rekent een uitdrukking van het blad uit; werpt bij een fout. */
  reken: (expr: string) => unknown;
  /** Een getal zoals het blad het schrijft. */
  getal: (n: number) => string;
}

export interface ModelTabelUitkomst {
  /** De beschrijving met de grenzen uitgerekend. */
  def: ModelTabel;
  /** `geenModel`: de app gaf geen model mee; de namen zijn er dan niet. */
  status: 'klaar' | 'geenModel';
  aantal: number;
  /** De namen met hun waarde (met eenheid), om in de scope te zetten. */
  namen: { naam: string; waarde: unknown }[];
  /** De hoogste UC van de toetsen, of null zonder toets die rekende. */
  uc: number | null;
  /** Het oordeel van de toetsen; null zonder toets, zonder model, zonder rij of met een grens die niet rekende. */
  voldoet: boolean | null;
}

/** De grens van een toets als getal in de eenheid van het veld; null als hij er niet is. */
function grensVan(expr: string, v: TabelVeld, r: ModelTabelRekenaar): number | null {
  try {
    const w = r.reken(expr) as unknown;
    const n = typeof w === 'number' ? w : w && typeof (w as { toNumber?: unknown }).toNumber === 'function' ? (w as { toNumber: (e: string) => number }).toNumber(veldEenheid(v)) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** Rekent een tabel uit met het model van de app: de grenzen, de namen, de UC en het oordeel. */
export function rekenModelTabel(def: ModelTabel, model: ModelGegevens | undefined, r: ModelTabelRekenaar): ModelTabelUitkomst {
  const toetsen = def.toetsen.map((t) => {
    if (t.expr === undefined) return t;
    const grens = grensVan(t.expr, t.veld, r);
    return { ...t, grens, tekst: grens === null ? t.expr : `${r.getal(grens)} ${t.veld === 'oppervlakte' ? 'm²' : 'm'}` };
  });
  const uit: ModelTabelUitkomst = { def: { ...def, toetsen }, status: 'klaar', aantal: 0, namen: [], uc: null, voldoet: null };
  if (!model) {
    uit.status = 'geenModel';
    return uit;
  }
  const rijen = tabelRijen(def, model);
  uit.aantal = rijen.length;
  for (const n of def.namen) {
    if (n.veld === null) {
      uit.namen.push({ naam: n.naam, waarde: rijen.length });
      continue;
    }
    const veld = n.veld;
    const getallen = rijen.map((rij) => rij(veld)).filter((w): w is number => typeof w === 'number' && Number.isFinite(w));
    // Zonder rijen is er geen kleinste of grootste: de naam bestaat dan niet.
    if (n.soort !== 'som' && getallen.length === 0) continue;
    const w = n.soort === 'som' ? getallen.reduce((s, g) => s + g, 0) : n.soort === 'kleinste' ? Math.min(...getallen) : Math.max(...getallen);
    uit.namen.push({ naam: n.naam, waarde: math.unit(w, veldEenheid(veld)) });
  }
  if (toetsen.length > 0 && rijen.length > 0) {
    let uc = 0;
    let voldoet: boolean | null = true;
    for (const t of toetsen) {
      if (t.grens === null) {
        voldoet = null;
        continue;
      }
      for (const rij of rijen) {
        const w = rij(t.veld);
        if (typeof w !== 'number' || !Number.isFinite(w)) {
          if (voldoet !== null) voldoet = false;
          uc = Infinity;
          continue;
        }
        const goed = vergelijkMaat(w, t.op, t.grens);
        const groter = t.op === '>=' || t.op === '>';
        const deel = groter ? (w > 0 ? t.grens / w : Infinity) : w <= 0 ? 0 : w / t.grens;
        // Binnen de speling voldoet de rij: dan is de UC ook niet boven 1.
        uc = Math.max(uc, goed ? Math.min(deel, 1) : deel);
        if (!goed && voldoet !== null) voldoet = false;
      }
    }
    // Een grens die niet rekende geeft geen oordeel, tenzij een andere toets aantoonbaar niet voldoet.
    if (uc > 1) voldoet = false;
    uit.voldoet = voldoet;
    uit.uc = toetsen.some((t) => t.grens !== null) ? uc : null;
  }
  return uit;
}

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** De lege plek waar de app de tabel in zet. */
export function modelTabelHtml(t: ModelTabel): string {
  return `<div class="calc-modeltabel" data-def="${attr(JSON.stringify(t))}"></div>`;
}
