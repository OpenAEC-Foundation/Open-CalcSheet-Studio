import { uuidVan } from './ifcx/identiteit.js';
import { ifcKlasse } from './ifcx/namespace.js';
import type { IfcxBestand, IfcxImport, IfcxKnoop, IfcxSchema } from './ifcx/typen.js';
import { ifcxBlokMesh } from './balklaagIfcx.js';
import {
  afgerond, getalUitScope, IFCX_SET, IFCX_SET_SCHEMA, ifcxSet, ifcxStukDocument, lijstUitScope, maatUitScope, ruimteNamen,
  type IfcxSetWaarde, type IfcxStukOpties,
} from './ifcxStuk.js';

/**
 * De bedrijfsvloer op palen als IFC-stuk (IFC5/IFCX): wat het blad
 * `vloer-op-palen` rekent, als elementen met hun eigenschappen.
 *
 *   - de vloerplaat (IfcSlab) over het hele rekenmodel, n_r × n_r velden met de rand;
 *   - een ponskop per paal en een strook per paalrij (IfcSlab), onder de vloer: de
 *     bovenkant van de vloer blijft vlak;
 *   - de palen (IfcPile) op het raster, Ø d_kop, met de paallengte uit de begroting;
 *   - de wapening: de netten onder en boven als IfcReinforcingMesh, de bijleg boven elke
 *     paal en onder in de stroken als IfcReinforcingBar, elk een set staven;
 *   - de belastingen, de toetsen (UC per toets en het oordeel), de krachtsverdeling, de
 *     paalreacties en de wapening als eigenschappensets op de vloerplaat
 *     (`openaec::calcsheet::set::…`, in de STEP `OCSS_…`), en per paal zijn reactie.
 *
 * Wat FEM Studio levert (de momenten, de reacties, de lengte van de bijleg boven) staat
 * er pas in als het blad gerekend is; zonder antwoord staan er de vloer, de palen, de
 * netten en de belastingen, en het oordeel "niet gerekend".
 *
 * Hier wordt niet gerekend: elke maat en elke uitkomst komt uit de waarden van het blad
 * op de plek van het blok `@ifcx vloer-op-palen` (aan het eind van het blad).
 *
 * Assen zoals in het blad: x en y vanaf de hoek van het model, de eerste paal op
 * (a_r, a_r); z = 0 is de bovenkant van de vloer. Maten in meters, zoals de voorbeelden
 * van buildingSMART.
 *
 * Een staaf is een balkje met de diameter als zijde: acht punten. De staven van één net
 * of één bijleg zijn één element met één vorm; de bijleg van palen met dezelfde vorm
 * (binnen, langs de rand, in de hoek) deelt die vorm met `inherits`, de palen ook.
 */

/** De invoer en de uitkomsten van een blad vloer op palen. Lengtes in mm, krachten in kN. */
export interface VloerOpPalenInvoer {
  Lx: number;
  Ly: number;
  /** Velden per richting in het model. */
  nr: number;
  /** Buitenste paalrij tot de vloerrand. */
  ar: number;
  h: number;
  cnom: number;
  dKop: number;
  /** Veer per paal, MN/m. */
  kPaal?: number;
  betonklasse: string | null;
  /** Ponskop: breedte en totale dikte (t_kd). */
  kop: { b: number; t: number } | null;
  /** Stroken over de paalrijen: in x, in y, breedte en totale dikte (t_sd). */
  stroken: { x: boolean; y: boolean; b: number; t: number } | null;
  /** Paallengte; null als het blad die niet kent. */
  paalLengte: number | null;
  wapening: {
    onder: { d: number; s: number };
    boven: { d: number; s: number };
    /** De lengtes volgen uit de krachtsverdeling: zonder FEM-antwoord ontbreken ze. */
    bijlegBoven: { d: number; s: number; lx?: number; ly?: number };
    bijlegOnder: { d: number; s: number } | null;
    ponswapening: boolean;
  };
  belastingen: Array<[string, IfcxSetWaarde | undefined]>;
  /** De samenvatting van het blad: UC per toets, op naam. */
  toetsen: Array<{ naam: string; uc: number }>;
  /** Alles gerekend: dan pas een maatgevende UC en een oordeel. */
  alles: boolean;
  gerekend: boolean;
  /** Momenten (kNm/m) en de doorbuiging (mm), op naam. */
  krachtsverdeling: Array<{ naam: string; waarde: number; eenheid: string }>;
  /** De reacties per soort paal, kN. */
  reacties: Partial<Record<'R_binnen' | 'R_rand' | 'R_hoek' | 'R_paal', number>>;
  /** Per paal (rij voor rij, de onderste eerst): de grootste rekenwaarde (UGT) en de karakteristieke (BGT). */
  paalReacties: { ugt?: number[]; bgt?: number[] };
}

/** Zoveel staven per richting hooguit in één net; tijdens het typen komt een h.o.h. van 1 mm voorbij. */
export const VLOER_MAX_STAVEN = 400;
/** Zonder paallengte in het blad: zo lang is de aanzet van een paal. */
const PAAL_AANZET = 1000;
const ZIJDEN_ROND = 24;

const BETONKLASSEN: Readonly<Record<number, string>> = { 20: 'C20/25', 25: 'C25/30', 28: 'C28/35', 30: 'C30/37', 35: 'C35/45' };

const ATTR = {
  klasse: 'bsi::ifc::class',
  materiaal: 'bsi::ifc::material',
  naam: 'bsi::ifc::prop::Name',
  omschrijving: 'bsi::ifc::prop::Description',
  type: 'bsi::ifc::prop::TypeName',
  lengte: 'bsi::ifc::prop::Length',
  breedte: 'bsi::ifc::prop::Width',
  dikte: 'bsi::ifc::prop::Depth',
  volume: 'bsi::ifc::prop::NetVolume',
  sterkteklasse: 'bsi::ifc-mat::prop::StrengthClass',
  kleur: 'bsi::ifc::presentation::diffuseColor',
  dekking: 'bsi::ifc::presentation::opacity',
  mesh: 'usd::usdgeom::mesh',
  plaatsing: 'usd::xformop',
  uc: 'openaec::calcsheet::calc::unityCheck',
  diameter: 'openaec::calcsheet::calc::diameter',
  hoh: 'openaec::calcsheet::calc::hartOpHart',
  diameterDwars: 'openaec::calcsheet::calc::diameterDwars',
  hohDwars: 'openaec::calcsheet::calc::hartOpHartDwars',
  aantal: 'openaec::calcsheet::calc::aantalStaven',
  getoond: 'openaec::calcsheet::calc::aantalGetoond',
  opmerking: 'openaec::calcsheet::calc::opmerking',
  belastingen: `${IFCX_SET}Belastingen`,
  toetsen: `${IFCX_SET}Toetsen`,
  krachten: `${IFCX_SET}Krachtsverdeling`,
  reacties: `${IFCX_SET}Paalreacties`,
  wapening: `${IFCX_SET}Wapening`,
  paal: `${IFCX_SET}Paal`,
} as const;

/** Wat de attributen van dit bestand beschrijft: de bestanden van de standaard. */
export const VLOER_IFCX_IMPORTS: IfcxImport[] = [
  { uri: 'https://ifcx.dev/@standards.buildingsmart.org/ifc/core/ifc@v5a.ifcx' },
  { uri: 'https://ifcx.dev/@standards.buildingsmart.org/ifc/core/prop@v5a.ifcx' },
  { uri: 'https://ifcx.dev/@standards.buildingsmart.org/ifc/ifc-mat/ifc-mat@v1.0.0.ifcx' },
  { uri: 'https://ifcx.dev/@openusd.org/usd@v1.ifcx' },
];

const LENGTE: IfcxSchema = { value: { dataType: 'Real', quantityKind: 'Length' } };
/** De beschrijving van de eigen attributen. */
export const VLOER_IFCX_SCHEMAS: Record<string, IfcxSchema> = {
  [ATTR.uc]: { value: { dataType: 'Real' } },
  [ATTR.diameter]: LENGTE,
  [ATTR.hoh]: LENGTE,
  [ATTR.diameterDwars]: LENGTE,
  [ATTR.hohDwars]: LENGTE,
  [ATTR.aantal]: { value: { dataType: 'Integer' } },
  [ATTR.getoond]: { value: { dataType: 'Integer' } },
  [ATTR.opmerking]: { value: { dataType: 'String' } },
  [ATTR.belastingen]: IFCX_SET_SCHEMA,
  [ATTR.toetsen]: IFCX_SET_SCHEMA,
  [ATTR.krachten]: IFCX_SET_SCHEMA,
  [ATTR.reacties]: IFCX_SET_SCHEMA,
  [ATTR.wapening]: IFCX_SET_SCHEMA,
  [ATTR.paal]: IFCX_SET_SCHEMA,
};

/** De teksten in het document, per taal: wat de gebruiker in het viewerpaneel en in de STEP leest. */
const TEKST_NL = {
  vloer: 'Bedrijfsvloer op palen',
  vloerOms: (n: number, Lx: number, Ly: number, ar: number) => `${n} × ${n} velden van ${getal(Lx / 1000)} × ${getal(Ly / 1000)} m, rand ${getal(ar / 1000)} m`,
  plaat: 'Vloerplaat',
  plaatOms: (Bx: number, By: number, h: number) => `${getal(Bx / 1000)} × ${getal(By / 1000)} m, dikte ${h} mm`,
  ponskop: (nr: number) => `Ponskop ${nr}`,
  ponskopOms: 'Verdikking onder de vloer, boven de paal',
  strook: (r: 'x' | 'y', nr: number) => `Strook ${r} ${nr}`,
  strookOms: 'Verdikking onder de vloer, over de paalrij',
  paal: (nr: number) => `Paal ${nr}`,
  soort: { binnen: 'binnenpaal', rand: 'randpaal', hoek: 'hoekpaal' },
  aanzet: 'De paallengte staat niet in het blad: dit is de aanzet.',
  netOnder: 'Net onder', netBoven: 'Net boven',
  bijlegBoven: (nr: number) => `Bijleg boven paal ${nr}`,
  bijlegOnder: (r: 'x' | 'y', nr: number) => `Bijleg onder strook ${r} ${nr}`,
  opmNetOnder: 'Getekend op de dekking tot de onderkant van de vloer; in een ponskop of strook ligt het op de dekking tot hun onderkant.',
  opmGetoond: 'Een gelijk verdeelde selectie van de staven; het aantal staat erbij.',
  netType: (d1: number, s1: number, d2: number, s2: number) => `Ø${d1}-${s1} / Ø${d2}-${s2}`,
  staaf: (d: number, s: number) => `Ø${d}-${s}`,
  bijlegLengte: (lx: number, ly: number) => `, ${getal(lx / 1000)} × ${getal(ly / 1000)} m`,
  bijlegOpen: 'De lengte van de bijleg boven volgt uit de krachtsverdeling: nog niet gerekend.',
  ja: 'ja', nee: 'nee',
  belasting: {
    g_afw: 'afwerking en installaties', q_k: 'veranderlijk (opslag, cat. E)', ψ_1: 'frequente waarde ψ1',
    γ_beton: 'volumiek gewicht beton (eigen gewicht in het model)', heftruck: 'heftruck (NEN-EN 1991-1-1, tabel 6.5 en 6.6)',
    Q_wk: 'wiellast φ·Q_k/2', a_ht: 'asbreedte', c_w: 'contactvlak per wiel, vierkant', ψ_qh: 'deel van q_k naast de heftruck',
    γ_Gd: 'belastingfactor permanent (6.10a)', γ_Q: 'belastingfactor veranderlijk',
    geen: 'geen heftruck',
  },
  toets: {
    UC_pt: 'wapening per punt, drielagenmodel (UGT)', UC_bt: 'beton in de buitenlagen, drielagenmodel (UGT)',
    UC_w: 'scheurwijdte door belasting, frequent (7.3.4)', UC_o: 'momenten per zone, trek onder (net onder, bijlage I)',
    UC_b: 'momenten per zone, trek boven (net boven en bijleg, bijlage I)', UC_pk: 'piekmoment boven de paal, hooguit R/5',
    UC_p0: 'pons bij de paalkop, v_Rd,max (6.4.5(3))', UC_pons: 'pons op u1 (6.4.4, met ponswapening 6.4.5)',
    UC_ht: 'heftruck: veldmoment en pons onder het wiel', UC_fnl: 'draagvermogen, fysisch niet-lineair (GL+FNL)',
    UC_σs: 'staalspanning karakteristiek, GL+FNL (7.2(5))', UC_zf: 'wapening per zone, niet-lineaire verdeling',
    UC_Amin: 'minimumwapening krimp (7.1)', UC_krimp: 'scheurwijdte door krimp',
    UC_max: 'maatgevende UC: de grootste van de toetsen', oordeel: 'oordeel',
  } as Record<string, string>,
  oordeel: { voldoet: 'voldoet', voldoetNiet: 'voldoet niet', nietGerekend: 'niet gerekend' },
  kracht: {
    o_1: 'binnenveld, middenstrook (trek onder)', o_2: 'binnenveld, kolomstrook (trek onder)', o_3: 'randveld (trek onder)',
    o_4: 'hoekveld en randstrook (trek onder)', o_5: 'strook, veld (trek onder)', b_6: 'middenstrook op de paallijn (trek boven)',
    b_7: 'kolomstrook, binnenpaal (trek boven)', b_8: 'kolomstrook, randpalen (trek boven)', b_9: 'ponskop (trek boven)',
    b_10: 'strook bij de paal (trek boven)', m_piek: 'piek op de paal', w_BGT: 'grootste doorbuiging, karakteristiek',
  } as Record<string, string>,
  reactie: {
    R_binnen: 'binnenpaal, rekenwaarde', R_rand: 'randpaal, rekenwaarde', R_hoek: 'hoekpaal, rekenwaarde', R_paal: 'grootste paalreactie, rekenwaarde',
    R_d: 'paalreactie, rekenwaarde (grootste over de UGT-combinaties)', R_k: 'paalreactie, karakteristiek (BGT)', k_paal: 'veer per paal', soort: 'soort paal',
  } as Record<string, string>,
  wap: {
    net_onder: 'net onder (x buiten, y erboven)', net_boven: 'net boven (x buiten, y eronder)', bijleg_boven: 'bijleg boven de palen, in beide richtingen',
    bijleg_onder: 'bijleg onder in de stroken', ponswapening: 'ponswapening rond de paal', c_nom: 'dekking',
  } as Record<string, string>,
  project: 'Project', terrein: 'Terrein', gebouw: 'Gebouw', verdieping: 'Verdieping',
};
type Teksten = typeof TEKST_NL;
const TEKST_EN: Teksten = {
  vloer: 'Pile-supported industrial floor',
  vloerOms: (n, Lx, Ly, ar) => `${n} × ${n} bays of ${getal(Lx / 1000)} × ${getal(Ly / 1000)} m, edge ${getal(ar / 1000)} m`,
  plaat: 'Floor slab',
  plaatOms: (Bx, By, h) => `${getal(Bx / 1000)} × ${getal(By / 1000)} m, thickness ${h} mm`,
  ponskop: (nr) => `Drop panel ${nr}`,
  ponskopOms: 'Thickening below the floor, above the pile',
  strook: (r, nr) => `Strip ${r} ${nr}`,
  strookOms: 'Thickening below the floor, over the pile row',
  paal: (nr) => `Pile ${nr}`,
  soort: { binnen: 'inner pile', rand: 'edge pile', hoek: 'corner pile' },
  aanzet: 'The pile length is not on the sheet: this is the top part only.',
  netOnder: 'Bottom mesh', netBoven: 'Top mesh',
  bijlegBoven: (nr) => `Extra top bars pile ${nr}`,
  bijlegOnder: (r, nr) => `Extra bottom bars strip ${r} ${nr}`,
  opmNetOnder: 'Drawn at the cover to the underside of the floor; in a drop panel or strip it lies at the cover to their underside.',
  opmGetoond: 'An evenly spread selection of the bars; the number is given.',
  netType: (d1, s1, d2, s2) => `Ø${d1}-${s1} / Ø${d2}-${s2}`,
  staaf: (d, s) => `Ø${d}-${s}`,
  bijlegLengte: (lx, ly) => `, ${getal(lx / 1000)} × ${getal(ly / 1000)} m`,
  bijlegOpen: 'The length of the extra top bars follows from the force distribution: not calculated yet.',
  ja: 'yes', nee: 'no',
  belasting: {
    g_afw: 'finishes and services', q_k: 'imposed (storage, cat. E)', ψ_1: 'frequent value ψ1',
    γ_beton: 'unit weight of concrete (self-weight in the model)', heftruck: 'forklift (EN 1991-1-1, tables 6.5 and 6.6)',
    Q_wk: 'wheel load φ·Q_k/2', a_ht: 'axle width', c_w: 'contact area per wheel, square', ψ_qh: 'part of q_k next to the forklift',
    γ_Gd: 'load factor permanent (6.10a)', γ_Q: 'load factor imposed',
    geen: 'no forklift',
  },
  toets: {
    UC_pt: 'reinforcement per point, three-layer model (ULS)', UC_bt: 'concrete in the outer layers, three-layer model (ULS)',
    UC_w: 'crack width due to loading, frequent (7.3.4)', UC_o: 'moments per zone, tension at the bottom (bottom mesh, annex I)',
    UC_b: 'moments per zone, tension at the top (top mesh and extra bars, annex I)', UC_pk: 'peak moment above the pile, at most R/5',
    UC_p0: 'punching at the pile head, v_Rd,max (6.4.5(3))', UC_pons: 'punching at u1 (6.4.4, with punching reinforcement 6.4.5)',
    UC_ht: 'forklift: span moment and punching under the wheel', UC_fnl: 'load-bearing capacity, physically non-linear (GL+PNL)',
    UC_σs: 'steel stress characteristic, GL+PNL (7.2(5))', UC_zf: 'reinforcement per zone, non-linear distribution',
    UC_Amin: 'minimum reinforcement shrinkage (7.1)', UC_krimp: 'crack width due to shrinkage',
    UC_max: 'governing UC: the largest of the checks', oordeel: 'verdict',
  },
  oordeel: { voldoet: 'satisfies', voldoetNiet: 'does not satisfy', nietGerekend: 'not calculated' },
  kracht: {
    o_1: 'inner bay, middle strip (tension at the bottom)', o_2: 'inner bay, column strip (tension at the bottom)', o_3: 'edge bay (tension at the bottom)',
    o_4: 'corner bay and edge strip (tension at the bottom)', o_5: 'strip, span (tension at the bottom)', b_6: 'middle strip on the pile line (tension at the top)',
    b_7: 'column strip, inner pile (tension at the top)', b_8: 'column strip, edge piles (tension at the top)', b_9: 'drop panel (tension at the top)',
    b_10: 'strip at the pile (tension at the top)', m_piek: 'peak at the pile', w_BGT: 'largest deflection, characteristic',
  },
  reactie: {
    R_binnen: 'inner pile, design value', R_rand: 'edge pile, design value', R_hoek: 'corner pile, design value', R_paal: 'largest pile reaction, design value',
    R_d: 'pile reaction, design value (largest over the ULS combinations)', R_k: 'pile reaction, characteristic (SLS)', k_paal: 'spring per pile', soort: 'kind of pile',
  },
  wap: {
    net_onder: 'bottom mesh (x outside, y above)', net_boven: 'top mesh (x outside, y below)', bijleg_boven: 'extra top bars above the piles, both directions',
    bijleg_onder: 'extra bottom bars in the strips', ponswapening: 'punching reinforcement around the pile', c_nom: 'cover',
  },
  project: 'Project', terrein: 'Site', gebouw: 'Building', verdieping: 'Storey',
};
const tekstVoor = (taal: string | undefined): Teksten => (taal === 'en' ? TEKST_EN : TEKST_NL);

function getal(w: number): string {
  return String(Math.round(w * 1000) / 1000);
}

// Kleuren als fracties, zoals `diffuseColor` ze wil.
const BETON = [0.659, 0.678, 0.71];
const PAAL = [0.886, 0.91, 0.941];
const NET_ONDER = [0.118, 0.251, 0.686];
const NET_BOVEN = [0.725, 0.11, 0.11];
const BIJLEG_BOVEN = [0.706, 0.325, 0.035];
const BIJLEG_ONDER = [0.016, 0.471, 0.341];
/** Het beton is doorzichtig: de wapening moet erdoorheen te zien zijn. */
const BETON_DEKKING = 0.25;

const naarM = (mm: number) => Math.round(mm * 1e3) / 1e6;
const uitM = (m: number) => Math.round(m * 1e6) / 1e6;
const materiaalCode = (code: string) => ({ code, uri: 'https://identifier.buildingsmart.org/uri/buildingsmart/ifc/4.3/class/IfcMaterial' });
const verplaatsing = (x: number, y: number, z: number) => ({
  transform: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [naarM(x), naarM(y), naarM(z), 1]],
});

interface Doos {
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
}

/** Staven als balkjes, in mm, samen in één mesh: acht punten en twaalf driehoeken per staaf. */
function stavenMesh(staven: readonly Doos[]) {
  const points: number[][] = [];
  const faceVertexIndices: number[] = [];
  for (const s of staven) {
    const i = points.length;
    const [a, b, c, d, e, f] = [s.x0, s.x1, s.y0, s.y1, s.z0, s.z1].map(naarM);
    points.push([a, c, e], [b, c, e], [b, d, e], [a, d, e], [a, c, f], [b, c, f], [b, d, f], [a, d, f]);
    for (const [p, q, r, t] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [3, 0, 4, 7], [1, 2, 6, 5]]) {
      faceVertexIndices.push(i + p, i + q, i + r, i + p, i + r, i + t);
    }
  }
  return { points, faceVertexIndices };
}

/** Een staande cilinder om (0, 0), in mm. */
function cilinder(diameter: number, z0: number, z1: number) {
  const r = diameter / 2;
  const points: number[][] = [];
  const faceVertexIndices: number[] = [];
  for (const z of [z0, z1]) {
    for (let j = 0; j < ZIJDEN_ROND; j++) {
      const h = (j / ZIJDEN_ROND) * 2 * Math.PI;
      points.push([naarM(r * Math.cos(h)), naarM(r * Math.sin(h)), naarM(z)]);
    }
  }
  for (let j = 0; j < ZIJDEN_ROND; j++) {
    const k = (j + 1) % ZIJDEN_ROND;
    faceVertexIndices.push(j, k, ZIJDEN_ROND + k, j, ZIJDEN_ROND + k, ZIJDEN_ROND + j);
  }
  for (let j = 1; j + 1 < ZIJDEN_ROND; j++) {
    faceVertexIndices.push(0, j + 1, j);
    faceVertexIndices.push(ZIJDEN_ROND, ZIJDEN_ROND + j, ZIJDEN_ROND + j + 1);
  }
  return { points, faceVertexIndices };
}

/** Plaatsen van staven h.o.h. `s` tussen `van` en `tot` (hart van de buitenste staaf), de eerste op `van`. */
export function staafPlaatsen(van: number, tot: number, s: number): number[] {
  if (!(s > 0) || !(tot >= van)) return [];
  const n = Math.floor((tot - van) / s + 1e-9) + 1;
  return Array.from({ length: n }, (_, k) => van + k * s);
}

/** Een selectie gelijk verdeeld over de lijst, met de eerste en de laatste erbij. */
function selectie<T>(lijst: T[], max: number): T[] {
  if (lijst.length <= max) return lijst;
  return Array.from({ length: max }, (_, k) => lijst[Math.round((k * (lijst.length - 1)) / (max - 1))]);
}

/** Het aantal palen en hun plaats en soort, rij voor rij (de onderste eerst), zoals de reacties in het blad. */
export function vloerPalen(v: Pick<VloerOpPalenInvoer, 'nr' | 'ar' | 'Lx' | 'Ly'>) {
  const uit: Array<{ nr: number; i: number; j: number; x: number; y: number; soort: 'binnen' | 'rand' | 'hoek' }> = [];
  for (let j = 0; j <= v.nr; j++) {
    for (let i = 0; i <= v.nr; i++) {
      const r = Number(i === 0) + Number(i === v.nr) + Number(j === 0) + Number(j === v.nr);
      uit.push({ nr: uit.length + 1, i, j, x: v.ar + i * v.Lx, y: v.ar + j * v.Ly, soort: r >= 2 ? 'hoek' : r === 1 ? 'rand' : 'binnen' });
    }
  }
  return uit;
}

/**
 * Het stuk vloer van één blad als IFCX-knopen, zonder kop en zonder de ruimtelijke
 * boom eromheen. De eerste knoop is de wortel (IfcElementAssembly); de paden zijn vaste
 * UUID's, afgeleid van `bladId` en de plek in de vloer.
 */
export function vloerOpPalenIfcxKnopen(v: VloerOpPalenInvoer, bladId: string, taal?: string): IfcxKnoop[] {
  const T = tekstVoor(taal);
  const pad = (naam: string) => uuidVan(`${bladId}/vloer-op-palen/${naam}`);
  const knopen: IfcxKnoop[] = [];
  const kinderen: Record<string, string> = {};
  const Bx = v.nr * v.Lx + 2 * v.ar;
  const By = v.nr * v.Ly + 2 * v.ar;
  const c = v.cnom;

  // ── materialen en vormen ──────────────────────────────────────────────────
  const materialen = new Map<string, string>();
  const materiaal = (naam: string, kleur: number[], dekking: number, code?: string) => {
    const al = materialen.get(naam);
    if (al) return al;
    const m = pad(`materiaal/${naam}`);
    materialen.set(naam, m);
    knopen.push({
      path: m,
      attributes: {
        ...(code ? { [ATTR.materiaal]: materiaalCode(code) } : {}),
        ...(code === 'CONCRETE' && v.betonklasse ? { [ATTR.sterkteklasse]: v.betonklasse } : {}),
        [ATTR.kleur]: kleur,
        [ATTR.dekking]: dekking,
      },
    });
    return m;
  };
  /** Een vorm: een knoop zonder klasse, die een element overneemt met `inherits`. Gelijke vormen één keer. */
  const vormen = new Map<string, string>();
  const vorm = (soort: string, mesh: { points: number[][]; faceVertexIndices: number[] }) => {
    const sleutel = `${soort}|${JSON.stringify(mesh.points)}`;
    const al = vormen.get(sleutel);
    if (al) return al;
    const p = pad(`vorm/${soort}/${vormen.size}`);
    knopen.push({ path: p, attributes: { [ATTR.mesh]: mesh } });
    vormen.set(sleutel, p);
    return p;
  };
  const beton = materiaal('beton', BETON, BETON_DEKKING, 'CONCRETE');

  // ── de sets op de vloerplaat ──────────────────────────────────────────────
  const sets: Record<string, unknown> = {};
  const lastTekst = T.belasting as Record<string, string>;
  const belastingen = ifcxSet(v.belastingen.map(([naam, w]): [string, IfcxSetWaarde | undefined] => [
    naam,
    typeof w === 'object' ? { ...w, omschrijving: lastTekst[naam] ?? w.omschrijving } : naam === 'heftruck' && w === 'geen' ? T.belasting.geen : w,
  ]));
  if (belastingen) sets[ATTR.belastingen] = belastingen;

  const ucs = v.toetsen.filter((t) => Number.isFinite(t.uc));
  const maatgevend = v.alles && ucs.length > 0 ? Math.max(...ucs.map((t) => t.uc)) : undefined;
  const oordeel = maatgevend === undefined ? T.oordeel.nietGerekend : maatgevend <= 1 ? T.oordeel.voldoet : T.oordeel.voldoetNiet;
  sets[ATTR.toetsen] = ifcxSet([
    ...ucs.map((t): [string, IfcxSetWaarde] => [t.naam, { waarde: afgerond(t.uc), omschrijving: T.toets[t.naam] ?? t.naam }]),
    ['UC_max', maatgevend === undefined ? undefined : { waarde: afgerond(maatgevend), omschrijving: T.toets.UC_max }],
    ['oordeel', oordeel],
  ]);
  const krachten = ifcxSet(v.krachtsverdeling.map((k) => [k.naam, { waarde: afgerond(k.waarde, 3), eenheid: k.eenheid, omschrijving: T.kracht[k.naam] ?? k.naam }]));
  if (krachten) sets[ATTR.krachten] = krachten;
  const reacties = ifcxSet(Object.entries(v.reacties).map(([naam, w]) => [naam, w === undefined ? undefined : { waarde: afgerond(w, 2), eenheid: 'kN', omschrijving: T.reactie[naam] }]));
  if (reacties) sets[ATTR.reacties] = reacties;

  const w = v.wapening;
  const bijlegTekst = T.staaf(w.bijlegBoven.d, w.bijlegBoven.s)
    + (w.bijlegBoven.lx !== undefined && w.bijlegBoven.ly !== undefined ? T.bijlegLengte(w.bijlegBoven.lx, w.bijlegBoven.ly) : '');
  sets[ATTR.wapening] = ifcxSet([
    ['net_onder', T.staaf(w.onder.d, w.onder.s)],
    ['net_boven', T.staaf(w.boven.d, w.boven.s)],
    ['bijleg_boven', bijlegTekst],
    ['bijleg_onder', w.bijlegOnder ? T.staaf(w.bijlegOnder.d, w.bijlegOnder.s) : undefined],
    ['ponswapening', w.ponswapening ? T.ja : T.nee],
    ['c_nom', { waarde: c, eenheid: 'mm', omschrijving: T.wap.c_nom }],
  ]);

  // ── de vloerplaat ──────────────────────────────────────────────────────────
  const plaat = pad('plaat');
  knopen.push({
    path: plaat,
    inherits: { vorm: vorm('plaat', ifcxBlokMesh(0, Bx, 0, By, -v.h, 0)), materiaal: beton },
    attributes: {
      [ATTR.klasse]: ifcKlasse('IfcSlab'),
      [ATTR.naam]: T.plaat,
      [ATTR.omschrijving]: T.plaatOms(Bx, By, v.h),
      [ATTR.lengte]: naarM(Bx),
      [ATTR.breedte]: naarM(By),
      [ATTR.dikte]: naarM(v.h),
      [ATTR.volume]: uitM(naarM(Bx) * naarM(By) * naarM(v.h)),
      ...(maatgevend !== undefined ? { [ATTR.uc]: afgerond(maatgevend) } : {}),
      ...sets,
    },
  });
  kinderen[T.plaat] = plaat;

  const palen = vloerPalen(v);

  // ── ponskoppen en stroken ───────────────────────────────────────────────────
  if (v.kop && v.kop.t > v.h && v.kop.b > 0) {
    for (const p of palen) {
      const x0 = Math.max(p.x - v.kop.b / 2, 0);
      const x1 = Math.min(p.x + v.kop.b / 2, Bx);
      const y0 = Math.max(p.y - v.kop.b / 2, 0);
      const y1 = Math.min(p.y + v.kop.b / 2, By);
      const k = pad(`ponskop/${p.nr}`);
      knopen.push({
        path: k,
        inherits: { vorm: vorm('ponskop', ifcxBlokMesh(x0 - p.x, x1 - p.x, y0 - p.y, y1 - p.y, -v.kop.t, -v.h)), materiaal: beton },
        attributes: {
          [ATTR.klasse]: ifcKlasse('IfcSlab'),
          [ATTR.naam]: T.ponskop(p.nr),
          [ATTR.omschrijving]: T.ponskopOms,
          [ATTR.lengte]: naarM(x1 - x0),
          [ATTR.breedte]: naarM(y1 - y0),
          [ATTR.dikte]: naarM(v.kop.t),
          [ATTR.volume]: uitM(naarM(x1 - x0) * naarM(y1 - y0) * naarM(v.kop.t - v.h)),
          [ATTR.plaatsing]: verplaatsing(p.x, p.y, 0),
        },
      });
      kinderen[T.ponskop(p.nr)] = k;
    }
  }
  const s = v.stroken;
  if (s && s.t > v.h && s.b > 0) {
    for (const r of ['x', 'y'] as const) {
      if (!s[r]) continue;
      for (let j = 0; j <= v.nr; j++) {
        const m = v.ar + j * (r === 'x' ? v.Ly : v.Lx);
        const lang = r === 'x' ? Bx : By;
        const dwars = r === 'x' ? By : Bx;
        const a0 = Math.max(m - s.b / 2, 0);
        const a1 = Math.min(m + s.b / 2, dwars);
        const st = pad(`strook/${r}/${j + 1}`);
        const mesh = r === 'x' ? ifcxBlokMesh(0, lang, a0, a1, -s.t, -v.h) : ifcxBlokMesh(a0, a1, 0, lang, -s.t, -v.h);
        knopen.push({
          path: st,
          inherits: { vorm: vorm(`strook-${r}`, mesh), materiaal: beton },
          attributes: {
            [ATTR.klasse]: ifcKlasse('IfcSlab'),
            [ATTR.naam]: T.strook(r, j + 1),
            [ATTR.omschrijving]: T.strookOms,
            [ATTR.lengte]: naarM(lang),
            [ATTR.breedte]: naarM(a1 - a0),
            [ATTR.dikte]: naarM(s.t),
            [ATTR.volume]: uitM(naarM(lang) * naarM(a1 - a0) * naarM(s.t - v.h)),
          },
        });
        kinderen[T.strook(r, j + 1)] = st;
      }
    }
  }

  // ── palen ──────────────────────────────────────────────────────────────────
  const tPaal = v.kop && v.kop.t > v.h ? v.kop.t : s && (s.x || s.y) && s.t > v.h ? s.t : v.h;
  const lengte = v.paalLengte && v.paalLengte > 0 ? v.paalLengte : PAAL_AANZET;
  if (v.dKop > 0) {
    const paalMat = materiaal('paal', PAAL, 1, 'CONCRETE');
    const paalVorm = vorm('paal', cilinder(v.dKop, -lengte, 0));
    for (const p of palen) {
      const ugt = v.paalReacties.ugt?.[p.nr - 1];
      const bgt = v.paalReacties.bgt?.[p.nr - 1];
      const set = ifcxSet([
        ['soort', T.soort[p.soort]],
        ['R_d', ugt === undefined ? undefined : { waarde: afgerond(ugt, 2), eenheid: 'kN', omschrijving: T.reactie.R_d }],
        ['R_k', bgt === undefined ? undefined : { waarde: afgerond(bgt, 2), eenheid: 'kN', omschrijving: T.reactie.R_k }],
        ['k_paal', v.kPaal === undefined ? undefined : { waarde: afgerond(v.kPaal, 3), eenheid: 'MN / m', omschrijving: T.reactie.k_paal }],
      ]);
      const pp = pad(`paal/${p.nr}`);
      knopen.push({
        path: pp,
        inherits: { vorm: paalVorm, materiaal: paalMat },
        attributes: {
          [ATTR.klasse]: ifcKlasse('IfcPile'),
          [ATTR.naam]: T.paal(p.nr),
          [ATTR.omschrijving]: T.soort[p.soort],
          [ATTR.diameter]: naarM(v.dKop),
          [ATTR.lengte]: naarM(lengte),
          ...(v.paalLengte && v.paalLengte > 0 ? {} : { [ATTR.opmerking]: T.aanzet }),
          ...(set ? { [ATTR.paal]: set } : {}),
          [ATTR.plaatsing]: verplaatsing(p.x, p.y, -tPaal),
        },
      });
      kinderen[T.paal(p.nr)] = pp;
    }
  }

  // ── wapening ───────────────────────────────────────────────────────────────
  const staafElement = (
    sleutel: string, naam: string, klasse: string, kleur: number[], staven: Doos[], attr: Record<string, unknown>, plek?: { x: number; y: number },
  ) => {
    if (staven.length === 0) return;
    const mat = materiaal(sleutel.split('/')[0], kleur, 1, 'STEEL');
    const e = pad(sleutel);
    knopen.push({
      path: e,
      inherits: { vorm: vorm(sleutel.split('/')[0], stavenMesh(staven)), materiaal: mat },
      attributes: {
        [ATTR.klasse]: ifcKlasse(klasse),
        [ATTR.naam]: naam,
        ...attr,
        ...(plek ? { [ATTR.plaatsing]: verplaatsing(plek.x, plek.y, 0) } : {}),
      },
    });
    kinderen[naam] = e;
  };

  /** Een net: x-staven en y-staven over de hele vloer, binnen de dekking; `zx` en `zy` is het hart van elke laag. */
  const net = (sleutel: string, naam: string, kleur: number[], d: number, hoh: number, zx: number, zy: number, opmerking?: string) => {
    if (!(d > 0 && hoh > 0)) return;
    const xs = staafPlaatsen(c + d / 2, Bx - c - d / 2, hoh);
    const ys = staafPlaatsen(c + d / 2, By - c - d / 2, hoh);
    const xg = selectie(ys, VLOER_MAX_STAVEN);
    const yg = selectie(xs, VLOER_MAX_STAVEN);
    const staven: Doos[] = [
      ...xg.map((y) => ({ x0: c, x1: Bx - c, y0: y - d / 2, y1: y + d / 2, z0: zx - d / 2, z1: zx + d / 2 })),
      ...yg.map((x) => ({ x0: x - d / 2, x1: x + d / 2, y0: c, y1: By - c, z0: zy - d / 2, z1: zy + d / 2 })),
    ];
    const getoond = xg.length + yg.length < xs.length + ys.length;
    staafElement(sleutel, naam, 'IfcReinforcingMesh', kleur, staven, {
      [ATTR.type]: T.netType(d, hoh, d, hoh),
      [ATTR.lengte]: naarM(Bx - 2 * c),
      [ATTR.breedte]: naarM(By - 2 * c),
      [ATTR.diameter]: naarM(d),
      [ATTR.hoh]: naarM(hoh),
      [ATTR.diameterDwars]: naarM(d),
      [ATTR.hohDwars]: naarM(hoh),
      [ATTR.aantal]: xs.length + ys.length,
      ...(getoond ? { [ATTR.getoond]: xg.length + yg.length } : {}),
      ...(opmerking || getoond ? { [ATTR.opmerking]: [opmerking, getoond ? T.opmGetoond : ''].filter(Boolean).join(' ') } : {}),
    });
  };
  net('net-onder', T.netOnder, NET_ONDER, w.onder.d, w.onder.s, -v.h + c + w.onder.d / 2, -v.h + c + 1.5 * w.onder.d, T.opmNetOnder);
  // Boven: de x-staven buiten, de y-staven eronder; bijleg en net in dezelfde lagen (het hart als bij de pons in het blad).
  const dBm = Math.max(w.boven.d, w.bijlegBoven.d);
  const zBx = -c - dBm / 2;
  const zBy = -c - 1.5 * dBm;
  net('net-boven', T.netBoven, NET_BOVEN, w.boven.d, w.boven.s, zBx, zBy);

  // De bijleg boven elke paal: over de kolomstrook (een half veld breed), zo lang als het blad zegt.
  const bb = w.bijlegBoven;
  if (bb.d > 0 && bb.s > 0 && bb.lx !== undefined && bb.ly !== undefined && bb.lx > 0 && bb.ly > 0) {
    for (const p of palen) {
      const staven: Doos[] = [];
      const binnen = (a: number, b: number, max: number) => [Math.max(a, c), Math.min(b, max - c)];
      // x-staven, lengte lx, verdeeld over Ly/2 dwars
      const [xa, xb] = binnen(p.x - bb.lx / 2, p.x + bb.lx / 2, Bx);
      const yPos = staafPlaatsen(-Math.floor(v.Ly / 4 / bb.s) * bb.s, Math.floor(v.Ly / 4 / bb.s) * bb.s, bb.s)
        .map((dy) => p.y + dy).filter((y) => y - bb.d / 2 >= c && y + bb.d / 2 <= By - c);
      for (const y of selectie(yPos, VLOER_MAX_STAVEN)) staven.push({ x0: xa - p.x, x1: xb - p.x, y0: y - bb.d / 2 - p.y, y1: y + bb.d / 2 - p.y, z0: zBx - bb.d / 2, z1: zBx + bb.d / 2 });
      // y-staven, lengte ly, verdeeld over Lx/2 dwars
      const [ya, yb] = binnen(p.y - bb.ly / 2, p.y + bb.ly / 2, By);
      const xPos = staafPlaatsen(-Math.floor(v.Lx / 4 / bb.s) * bb.s, Math.floor(v.Lx / 4 / bb.s) * bb.s, bb.s)
        .map((dx) => p.x + dx).filter((x) => x - bb.d / 2 >= c && x + bb.d / 2 <= Bx - c);
      for (const x of selectie(xPos, VLOER_MAX_STAVEN)) staven.push({ x0: x - bb.d / 2 - p.x, x1: x + bb.d / 2 - p.x, y0: ya - p.y, y1: yb - p.y, z0: zBy - bb.d / 2, z1: zBy + bb.d / 2 });
      staafElement(`bijleg-boven/${p.nr}`, T.bijlegBoven(p.nr), 'IfcReinforcingBar', BIJLEG_BOVEN, staven, {
        [ATTR.type]: T.staaf(bb.d, bb.s) + T.bijlegLengte(bb.lx, bb.ly),
        [ATTR.diameter]: naarM(bb.d),
        [ATTR.hoh]: naarM(bb.s),
        [ATTR.lengte]: naarM(Math.max(xb - xa, yb - ya)),
        [ATTR.aantal]: yPos.length + xPos.length,
      }, p);
    }
  }

  // De bijleg onder in de stroken: langs de strook, over haar breedte; met stroken in x en y ligt y erboven.
  const bo = w.bijlegOnder;
  if (s && bo && bo.d > 0 && bo.s > 0 && s.t > v.h) {
    for (const r of ['x', 'y'] as const) {
      if (!s[r]) continue;
      const laag = r === 'y' && s.x ? 1.5 : 0.5;
      const z = -s.t + c + laag * bo.d;
      for (let j = 0; j <= v.nr; j++) {
        const m = v.ar + j * (r === 'x' ? v.Ly : v.Lx);
        const lang = r === 'x' ? Bx : By;
        const dwars = r === 'x' ? By : Bx;
        const a0 = Math.max(m - s.b / 2, 0) + c + bo.d / 2;
        const a1 = Math.min(m + s.b / 2, dwars) - c - bo.d / 2;
        const plaatsen = selectie(staafPlaatsen(a0, a1, bo.s), VLOER_MAX_STAVEN);
        const staven = plaatsen.map((a) => (r === 'x'
          ? { x0: c, x1: lang - c, y0: a - bo.d / 2, y1: a + bo.d / 2, z0: z - bo.d / 2, z1: z + bo.d / 2 }
          : { x0: a - bo.d / 2, x1: a + bo.d / 2, y0: c, y1: lang - c, z0: z - bo.d / 2, z1: z + bo.d / 2 }));
        staafElement(`bijleg-onder-${r}/${j + 1}`, T.bijlegOnder(r, j + 1), 'IfcReinforcingBar', BIJLEG_ONDER, staven, {
          [ATTR.type]: T.staaf(bo.d, bo.s),
          [ATTR.diameter]: naarM(bo.d),
          [ATTR.hoh]: naarM(bo.s),
          [ATTR.lengte]: naarM(lang - 2 * c),
          [ATTR.aantal]: plaatsen.length,
        });
      }
    }
  }

  const wortel: IfcxKnoop = {
    path: pad('wortel'),
    children: kinderen,
    attributes: {
      [ATTR.klasse]: ifcKlasse('IfcElementAssembly'),
      [ATTR.naam]: T.vloer,
      [ATTR.omschrijving]: T.vloerOms(v.nr, v.Lx, v.Ly, v.ar) + (bb.lx === undefined ? `. ${T.bijlegOpen}` : ''),
      ...(maatgevend !== undefined ? { [ATTR.uc]: afgerond(maatgevend) } : {}),
    },
  };
  return [wortel, ...knopen];
}

/** Het stuk vloer als compleet IFCX-bestand, met de ruimtelijke boom eromheen. */
export function vloerOpPalenIfcxDocument(v: VloerOpPalenInvoer, opties: IfcxStukOpties & { taal?: string } = {}): IfcxBestand {
  const bladId = opties.bladId ?? 'vloer-op-palen';
  return ifcxStukDocument(vloerOpPalenIfcxKnopen(v, bladId, opties.taal), 'vloer-op-palen', 'Vloer', VLOER_IFCX_IMPORTS, VLOER_IFCX_SCHEMAS, {
    ...opties,
    bladId,
    namen: opties.namen ?? ruimteNamen(opties.taal),
  });
}

// ── Uit het doorgerekende blad ────────────────────────────────────────────

/**
 * De UC's van de samenvatting van het blad, en wanneer ze meetellen: het drielagenmodel en de
 * scheurwijdte als alles gerekend is, de zones, de piek en de pons zodra de krachtsverdeling er is.
 * Zonder antwoord staan sommige op 0: die tellen dan niet.
 */
const TOETSEN_ALLES = ['UC_pt', 'UC_bt', 'UC_w'] as const;
const TOETSEN_GEREKEND = ['UC_o', 'UC_b', 'UC_pk', 'UC_p0', 'UC_pons'] as const;

/**
 * De invoer van de generator uit de waarden van een doorgerekend blad vloer op palen
 * (de scope op de plek van het blok, of `extractScope`). Null als dit blad geen vloer op
 * een paalraster is.
 */
export function vloerOpPalenInvoerUitScope(scope: Record<string, unknown>): VloerOpPalenInvoer | null {
  const mm = (naam: string) => maatUitScope(scope[naam], 'mm');
  const g = (naam: string) => getalUitScope(scope[naam]);
  const Lx = mm('L_x');
  const Ly = mm('L_y');
  const nr = g('n_r');
  const ar = mm('a_r');
  const h = mm('h');
  if (!(Lx! > 0 && Ly! > 0 && h! > 0 && nr! >= 1 && nr! <= 20) || ar === undefined || ar < 0) return null;
  const rond = (w: number | undefined) => (w === undefined ? 0 : Math.round(w * 1000) / 1000);

  const kop = g('kop') === 1 ? { b: rond(mm('b_k')), t: rond(mm('t_kd')) } : null;
  const stX = g('st_x') === 1;
  const stY = g('st_y') === 1;
  const stroken = stX || stY ? { x: stX, y: stY, b: rond(mm('b_s')), t: rond(mm('t_sd')) } : null;
  const klasse = g('betonklasse');

  const kNm2 = (naam: string) => maatUitScope(scope[naam], 'kN/m^2');
  const ht = g('heftruck') ?? 0;
  const metEenheid = (w: number | undefined, eenheid: string, dec = 3): IfcxSetWaarde | undefined =>
    w === undefined ? undefined : { waarde: afgerond(w, dec), eenheid };
  const belastingen: Array<[string, IfcxSetWaarde | undefined]> = [
    ['g_afw', metEenheid(kNm2('g_afw'), 'kN / m^2')],
    ['q_k', metEenheid(kNm2('q_k'), 'kN / m^2')],
    ['ψ_1', g('ψ_1') === undefined ? undefined : { waarde: afgerond(g('ψ_1')!) }],
    ['γ_beton', { waarde: 25, eenheid: 'kN / m^3' }],
    ['heftruck', ht >= 1 ? `FL ${Math.round(ht)}` : 'geen'],
    ...(ht >= 1 ? [
      ['Q_wk', metEenheid(maatUitScope(scope.Q_wk, 'kN'), 'kN')],
      ['a_ht', metEenheid(maatUitScope(scope.a_ht, 'm'), 'm')],
      ['c_w', metEenheid(mm('c_w'), 'mm')],
      ['ψ_qh', g('ψ_qh') === undefined ? undefined : { waarde: afgerond(g('ψ_qh')!) }],
    ] as Array<[string, IfcxSetWaarde | undefined]> : []),
    ['γ_Gd', g('γ_Gd') === undefined ? undefined : { waarde: afgerond(g('γ_Gd')!) }],
    ['γ_Q', g('γ_Q') === undefined ? undefined : { waarde: afgerond(g('γ_Q')!) }],
  ];

  const gerekend = g('gerekend') === 1;
  const alles = g('alles') === 1;
  const toetsen: Array<{ naam: string; uc: number }> = [];
  for (const naam of [...(alles ? TOETSEN_ALLES : []), ...(gerekend ? TOETSEN_GEREKEND : [])]) {
    const uc = g(naam);
    if (uc !== undefined) toetsen.push({ naam, uc });
  }
  if (ht >= 1 && gerekend) {
    const w = [g('UC_hm'), g('UC_hp0'), g('UC_hp1')].filter((x): x is number => x !== undefined);
    if (w.length > 0) toetsen.push({ naam: 'UC_ht', uc: Math.max(...w) });
  }
  if (g('fnl_aan') === 1 && g('ger_fnl') === 1) {
    for (const naam of ['UC_fnl', 'UC_σs', ...(g('ger_zf') === 1 ? ['UC_zf'] : [])]) {
      const uc = g(naam);
      if (uc !== undefined) toetsen.push({ naam, uc });
    }
  }
  if (g('krimp_verh') === 2) {
    for (const naam of ['UC_Amin', 'UC_krimp']) {
      const uc = g(naam);
      if (uc !== undefined) toetsen.push({ naam, uc });
    }
  }

  const krachtsverdeling: VloerOpPalenInvoer['krachtsverdeling'] = [];
  for (const naam of ['o_1', 'o_2', 'o_3', 'o_4', 'o_5', 'b_6', 'b_7', 'b_8', 'b_9', 'b_10', 'm_piek']) {
    if ((naam === 'o_5' || naam === 'b_10') && !stroken) continue;
    if (naam === 'b_9' && !kop) continue;
    const w = maatUitScope(scope[naam], 'kN*m/m');
    if (w !== undefined) krachtsverdeling.push({ naam, waarde: w, eenheid: 'kN m / m' });
  }
  const wBgt = mm('w_BGT');
  if (wBgt !== undefined) krachtsverdeling.push({ naam: 'w_BGT', waarde: wBgt, eenheid: 'mm' });

  const kN = (naam: string) => maatUitScope(scope[naam], 'kN');
  const reacties: VloerOpPalenInvoer['reacties'] = {};
  for (const naam of ['R_binnen', 'R_rand', 'R_hoek', 'R_paal'] as const) {
    const w = kN(naam);
    // Zonder antwoord staat R_paal in het blad op 0 kN: dat is geen reactie.
    if (gerekend && w !== undefined) reacties[naam] = w;
  }
  // Per paal de grootste over de UGT-combinaties, zoals het blad R_binnen, R_rand en R_hoek bepaalt.
  const n = (Math.round(nr!) + 1) ** 2;
  const vectoren = ['vol', 'sb1', 'sb2', 'ht1', 'ht2']
    .map((cmb) => lijstUitScope(scope[`vloer_UGT_${cmb}_R`], 'kN'))
    .filter((l): l is number[] => !!l && l.length === n);
  const ugt = vectoren.length > 0 ? vectoren[0].map((_, i) => Math.max(...vectoren.map((l) => l[i]))) : undefined;
  const bgtLijst = lijstUitScope(scope.vloer_BGT_R, 'kN');
  const bgt = bgtLijst && bgtLijst.length === n ? bgtLijst : undefined;

  const lb = (naam: string) => {
    const w = mm(naam);
    return w !== undefined && w > 0 ? rond(w) : undefined;
  };
  const paalLengte = mm('L_paal');
  return {
    Lx: rond(Lx),
    Ly: rond(Ly),
    nr: Math.round(nr!),
    ar: rond(ar),
    h: rond(h),
    cnom: rond(mm('c_nom')),
    dKop: rond(mm('d_kop')),
    ...(maatUitScope(scope.k_paal, 'MN/m') !== undefined ? { kPaal: maatUitScope(scope.k_paal, 'MN/m') } : {}),
    betonklasse: klasse === undefined ? null : BETONKLASSEN[klasse] ?? `C${klasse}`,
    kop,
    stroken,
    paalLengte: paalLengte !== undefined && paalLengte > 0 ? rond(paalLengte) : null,
    wapening: {
      onder: { d: rond(mm('ø_o')), s: rond(mm('s_o')) },
      boven: { d: rond(mm('ø_b')), s: rond(mm('s_b')) },
      bijlegBoven: { d: rond(mm('ø_bb')), s: rond(mm('s_bb')), ...(lb('l_bx') !== undefined && lb('l_by') !== undefined ? { lx: lb('l_bx'), ly: lb('l_by') } : {}) },
      bijlegOnder: stroken ? { d: rond(mm('ø_bs')), s: rond(mm('s_bs')) } : null,
      ponswapening: g('ponswap') === 1,
    },
    belastingen,
    toetsen,
    alles,
    gerekend,
    krachtsverdeling,
    reacties,
    paalReacties: { ...(ugt ? { ugt } : {}), ...(bgt ? { bgt } : {}) },
  };
}
