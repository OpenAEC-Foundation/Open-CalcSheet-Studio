/**
 * De profielcatalogus: de Europese staalprofielen met hun doorsnedegrootheden.
 *
 * De getallen komen uit Open FEM Studio (`list_steel_profiles`) en staan in
 * profielCatalogusGegevens.ts, gemaakt door scripts/maak-profielcatalogus.mjs. Hier
 * staat alleen het lezen: een profiel bij zijn naam, de reeksen, en één grootheid met zijn
 * eenheid voor de functie `profiel(naam; grootheid)` van de rekentaal.
 *
 * De kleine tabel in profielTabel.ts (HEA, HEB en IPE van de staalmodules) blijft de bron
 * voor de bladen die er al mee rekenen; `staafProfiel` zoekt daar eerst en dan hier.
 */
import { CATALOGUS_REGELS, CATALOGUS_VERSIE } from './profielCatalogusGegevens.js';

/** I, U, K = koker, B = buis, L = hoekstaal, R = rond, S = strip. */
export type ProfielSoort = 'I' | 'U' | 'K' | 'B' | 'L' | 'R' | 'S';

/** Eén profiel, in mm, mm², mm³, mm⁴ en mm⁶. */
export interface CatalogusProfiel {
  naam: string;
  /** De reeks in hoofdletters: IPE, HEA, RHS, … */
  reeks: string;
  soort: ProfielSoort;
  h: number; b: number; tw: number; tf: number; r: number; r2: number;
  /** De helling van de flens (UNP, INP); 0 bij evenwijdige flenzen. */
  helling: number;
  A: number;
  Iy: number; Iz: number;
  Wely: number; Welz: number; Wply: number; Wplz: number;
  iy: number; iz: number;
  Avy: number; Avz: number;
  It: number; Iw: number;
  /** De knikkromme om y en om z (EN 1993-1-1 tabel 6.2), zoals de server hem geeft. */
  knikY: string; knikZ: string;
  /** Alleen bij hoekstaal: de hoofdtraagheidsmomenten, de hoek van de hoofdas, het zwaartepunt en I_yz. */
  Iu: number; Iv: number; alfa: number; yc: number; zc: number; Iyz: number;
}

/** Een naam zonder spaties en in hoofdletters: `hea340`, `HEA 340` en `HEA340` zijn één profiel. */
export const profielSleutel = (naam: string) => naam.replace(/\s+/g, '').toUpperCase();

const reeksVan = (naam: string) => (naam.match(/^[A-Za-z]+/)?.[0] ?? '').toUpperCase();

function uitRegel(r: readonly (string | number)[]): CatalogusProfiel {
  const g = (i: number) => (typeof r[i] === 'number' ? (r[i] as number) : 0);
  const naam = String(r[0]);
  return {
    naam, reeks: reeksVan(naam), soort: r[1] as ProfielSoort,
    h: g(2), b: g(3), tw: g(4), tf: g(5), r: g(6), r2: g(7), helling: g(8),
    A: g(9), Iy: g(10), Iz: g(11),
    Wely: g(12), Welz: g(13), Wply: g(14), Wplz: g(15),
    iy: g(16), iz: g(17), Avy: g(18), Avz: g(19),
    It: g(20), Iw: g(21),
    knikY: String(r[22] ?? ''), knikZ: String(r[23] ?? ''),
    Iu: g(24), Iv: g(25), alfa: g(26), yc: g(27), zc: g(28), Iyz: g(29),
  };
}

let lijst: readonly CatalogusProfiel[] | null = null;
let opSleutel: Map<string, CatalogusProfiel> | null = null;

/** Alle profielen, per reeks en op maat. */
export function catalogusProfielen(): readonly CatalogusProfiel[] {
  if (!lijst) lijst = CATALOGUS_REGELS.map(uitRegel);
  return lijst;
}

/** Het profiel bij een naam zoals `HEA340`, `RHS 200x100x8` of `chs 219.1x10`; anders null. */
export function catalogusProfiel(naam: string): CatalogusProfiel | null {
  if (!opSleutel) opSleutel = new Map(catalogusProfielen().map((p) => [profielSleutel(p.naam), p]));
  return opSleutel.get(profielSleutel(naam)) ?? null;
}

/** De reeksen in de volgorde van de catalogus. */
export function catalogusReeksen(): readonly string[] {
  return [...new Set(catalogusProfielen().map((p) => p.reeks))];
}

/** De versie van Open FEM Studio waar de catalogus uit komt. */
export const PROFIEL_CATALOGUS_VERSIE = CATALOGUS_VERSIE;

/**
 * De grootheden die `profiel(naam; grootheid)` kent, met hun eenheid. De namen volgen de
 * schrijfwijze van de rekentaal (`I_y`, `W_el,y`); hoofd- en kleine letters, komma's en
 * liggende streepjes tellen niet mee, dus `Wely`, `W_el_y` en `W_el,y` zijn dezelfde.
 */
const GROOTHEDEN: Readonly<Record<string, readonly [keyof CatalogusProfiel, string]>> = {
  H: ['h', 'mm'], B: ['b', 'mm'], TW: ['tw', 'mm'], TF: ['tf', 'mm'], R: ['r', 'mm'], R2: ['r2', 'mm'],
  A: ['A', 'mm^2'],
  IY: ['Iy', 'mm^4'], IZ: ['Iz', 'mm^4'],
  WELY: ['Wely', 'mm^3'], WELZ: ['Welz', 'mm^3'], WPLY: ['Wply', 'mm^3'], WPLZ: ['Wplz', 'mm^3'],
  IYSTRAAL: ['iy', 'mm'], IZSTRAAL: ['iz', 'mm'],
  AVY: ['Avy', 'mm^2'], AVZ: ['Avz', 'mm^2'],
  IT: ['It', 'mm^4'], IW: ['Iw', 'mm^6'],
  IU: ['Iu', 'mm^4'], IV: ['Iv', 'mm^4'], YC: ['yc', 'mm'], ZC: ['zc', 'mm'], IYZ: ['Iyz', 'mm^4'],
  ALFA: ['alfa', ''], HELLING: ['helling', ''],
};

/** De soorten in de volgorde van hun nummer (`soort_nr`): 1 = I, 2 = U, … */
export const SOORT_NR: readonly ProfielSoort[] = ['I', 'U', 'K', 'B', 'L', 'R', 'S'];

/** De namen die `profiel` als grootheid aanneemt, zoals ze in een foutmelding staan. */
export const PROFIEL_GROOTHEDEN: readonly string[] = [
  'h', 'b', 't_w', 't_f', 'r', 'r_2', 'A', 'I_y', 'I_z', 'W_el,y', 'W_el,z', 'W_pl,y', 'W_pl,z', 'i_y', 'i_z',
  'A_v,y', 'A_v,z', 'I_t', 'I_w', 'I_u', 'I_v', 'y_c', 'z_c', 'I_yz', 'alfa', 'helling', 'knik_y', 'knik_z', 'soort', 'soort_nr', 'reeks', 'naam', 'bestaat',
];

/**
 * Eén grootheid van een profiel: het getal en zijn eenheid, of een tekst (de knikkromme,
 * de soort, de reeks, de naam). De traagheidsstraal is `i_y` en `i_z` met een kleine i: zo
 * schrijft de norm hem, en zo verschilt hij van het traagheidsmoment `I_y`.
 */
export function profielGrootheid(profiel: CatalogusProfiel, grootheid: string): { waarde: number; eenheid: string } | { tekst: string } {
  const kaal = grootheid.replace(/[\s_,.]/g, '');
  if (/^knik[yz]$/i.test(kaal)) return { tekst: kaal.toLowerCase().endsWith('y') ? profiel.knikY : profiel.knikZ };
  if (/^(soort|reeks|naam)$/i.test(kaal)) return { tekst: profiel[kaal.toLowerCase() as 'soort' | 'reeks' | 'naam'] };
  // De soort als getal, voor een `#if` in een blad: 1 = I, 2 = U, 3 = koker, 4 = buis, 5 = hoekstaal, 6 = rond, 7 = strip.
  if (/^soortnr$/i.test(kaal)) return { waarde: SOORT_NR.indexOf(profiel.soort) + 1, eenheid: '' };
  // Alleen bij de traagheidsstraal telt de kleine letter: i_y tegenover I_y.
  const sleutel = /^i[yz]$/.test(kaal) ? `${kaal.toUpperCase()}STRAAL` : kaal.toUpperCase();
  const g = GROOTHEDEN[sleutel];
  if (!g) throw new Error(`profiel: er is geen grootheid ${grootheid} (wel: ${PROFIEL_GROOTHEDEN.join(', ')})`);
  return { waarde: profiel[g[0]] as number, eenheid: g[1] };
}

/**
 * De omtrek van een profiel als pad voor een SVG (`<path d="…" fill-rule="evenodd">`), op
 * schaal en met het midden van de omhullende rechthoek op (x0, y0); y loopt omlaag. Met de
 * walsafrondingen; de flenshelling van UNP en INP tekent het pad niet. Een koker en een buis
 * hebben een tweede omtrek voor de holte.
 */
export function profielOmtrek(p: CatalogusProfiel, x0: number, y0: number, schaal: number): string {
  const f = (v: number) => (Number.isFinite(v) ? Number(v.toFixed(2)) : 0);
  const X = (v: number) => f(x0 + schaal * v);
  const Y = (v: number) => f(y0 + schaal * v);
  const M = (x: number, y: number) => `M${X(x)} ${Y(y)}`;
  const L = (x: number, y: number) => `L${X(x)} ${Y(y)}`;
  /** Een boog met straal r naar (x, y); `met` = met de klok mee op het scherm. */
  const A = (r: number, x: number, y: number, met: boolean) => (r > 0 ? `A${f(schaal * r)} ${f(schaal * r)} 0 0 ${met ? 1 : 0} ${X(x)} ${Y(y)}` : L(x, y));
  const H = p.h / 2;
  const B = p.b / 2;
  /** Een rechthoek b × h om het midden met afgeronde hoeken r, met de klok mee of ertegenin. */
  const rechthoek = (b: number, h: number, r: number, met: boolean) => {
    const s = Math.max(0, Math.min(r, b, h));
    const hoeken: [number, number][] = [[-b, -h], [b, -h], [b, h], [-b, h]];
    const volg = met ? hoeken : [hoeken[0], hoeken[3], hoeken[2], hoeken[1]];
    const delen: string[] = [];
    volg.forEach(([x, y], i) => {
      const [vx, vy] = volg[(i + 3) % 4];
      const [nx, ny] = volg[(i + 1) % 4];
      // Het punt vóór de hoek ligt s terug naar de vorige hoek, het punt erna s verder naar de volgende.
      const voor: [number, number] = [x + Math.sign(vx - x) * s, y + Math.sign(vy - y) * s];
      const na: [number, number] = [x + Math.sign(nx - x) * s, y + Math.sign(ny - y) * s];
      delen.push(i === 0 ? M(voor[0], voor[1]) : L(voor[0], voor[1]));
      if (s > 0) delen.push(A(s, na[0], na[1], met));
    });
    return `${delen.join(' ')} Z`;
  };
  const cirkel = (R: number, met: boolean) => `${M(-R, 0)} ${A(R, R, 0, met)} ${A(R, -R, 0, met)} Z`;

  switch (p.soort) {
    case 'I': {
      const T = p.tw / 2;
      const r = Math.max(0, Math.min(p.r, B - T, H - p.tf));
      return [
        M(-B, -H), L(B, -H), L(B, -H + p.tf), L(T + r, -H + p.tf), A(r, T, -H + p.tf + r, false),
        L(T, H - p.tf - r), A(r, T + r, H - p.tf, false), L(B, H - p.tf), L(B, H), L(-B, H), L(-B, H - p.tf),
        L(-T - r, H - p.tf), A(r, -T, H - p.tf - r, false), L(-T, -H + p.tf + r), A(r, -T - r, -H + p.tf, false), L(-B, -H + p.tf), 'Z',
      ].join(' ');
    }
    case 'U': {
      const r = Math.max(0, Math.min(p.r, p.b - p.tw, H - p.tf));
      const xw = -B + p.tw;
      return [
        M(-B, -H), L(B, -H), L(B, -H + p.tf), L(xw + r, -H + p.tf), A(r, xw, -H + p.tf + r, false),
        L(xw, H - p.tf - r), A(r, xw + r, H - p.tf, false), L(B, H - p.tf), L(B, H), L(-B, H), 'Z',
      ].join(' ');
    }
    case 'K': {
      const t = p.tw;
      // De binnenstraal van de norm: r_i = 1,0·t bij r_o = 1,5·t (EN 10210-2).
      return `${rechthoek(B, H, p.r, true)} ${rechthoek(B - t, H - t, Math.max(p.r - t / 2, 0), false)}`;
    }
    case 'B':
      return `${cirkel(H, true)} ${cirkel(Math.max(H - p.tw, 0), false)}`;
    case 'R':
      return cirkel(H, true);
    case 'S':
      return rechthoek(B, H, 0, true);
    case 'L': {
      const t = p.tw;
      const r = Math.max(0, Math.min(p.r, p.b - t, p.h - t));
      return [M(-B, -H), L(-B + t, -H), L(-B + t, H - t - r), A(r, -B + t + r, H - t, false), L(B, H - t), L(B, H), L(-B, H), 'Z'].join(' ');
    }
  }
}
