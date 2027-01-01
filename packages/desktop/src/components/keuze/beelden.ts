/**
 * De plaatjes bij de keuzelijsten van een component: per module, keuzelijst en waarde een klein
 * beeld, met het gekozen onderdeel in de accentkleur. Een huis of kap is in 3D getekend (`iso`),
 * een ligger, muur of vloer als aanzicht of doorsnede.
 *
 * Alleen vormen in getallen, zonder React: KeuzePlaatjes.tsx maakt er SVG van en
 * scripts/check-keuzebeelden.mjs loopt ze na.
 */

/** Hoe een vorm eruitziet; de kleuren staan in KeuzePlaatjes.css. */
export type Soort =
  | "wand" | "wand2" | "dak" | "grond" | "beton" | "glas" | "steen"
  | "nieuw" | "nieuw2" | "nieuw3" | "hout" | "staal" | "staal2"
  | "lijn" | "dun" | "accent" | "stippel" | "rood";
export interface Vorm {
  soort: Soort;
  punten: [number, number][];
  /** Een open lijn in plaats van een vlak. */
  open?: true;
  /** Een cirkel om het enige punt, met deze straal. */
  r?: number;
}
export type Beeld = Vorm[];
type P3 = [number, number, number];

// ── In 3D: x naar rechts, y naar achteren, z omhoog ─────────────────────────────

const iso = ([x, y, z]: P3): [number, number] => [x * 0.9 + y * 0.52, x * 0.2 - y * 0.36 - z];
const vlak = (soort: Soort, ...p: P3[]): Vorm => ({ soort, punten: p.map(iso) });
const lijn = (soort: Soort, ...p: P3[]): Vorm => ({ soort, punten: p.map(iso), open: true });

/** Een blok: de voorkant, de rechterkant en de bovenkant. */
function blok(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, s: "wand" | "nieuw" | "beton" | "hout" = "nieuw"): Beeld {
  const [voor, zij, top]: Soort[] = s === "wand" ? ["wand", "wand2", "dak"] : s === "nieuw" ? ["nieuw", "nieuw2", "nieuw3"] : [s, s, s];
  return [
    vlak(voor, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]),
    vlak(zij, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]),
    vlak(top, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]),
  ];
}

/** Een woning met een zadeldak, de nok langs x. */
function woning(x0 = 0, x1 = 10, y0 = 0, y1 = 7, zg = 4.5, zn = 8): Beeld {
  const m = (y0 + y1) / 2;
  return [
    vlak("wand", [x0, y0, 0], [x1, y0, 0], [x1, y0, zg], [x0, y0, zg]),
    vlak("wand2", [x1, y0, 0], [x1, y1, 0], [x1, y1, zg], [x1, m, zn], [x1, y0, zg]),
    vlak("dak", [x0, y0, zg], [x1, y0, zg], [x1, m, zn], [x0, m, zn]),
  ];
}

// De kap van de dakkapel: 10 breed, voet op y = 0, nok op y = 4.
const DAK = 4;
const NOK = 5;
const zd = (y: number) => (y * NOK) / DAK;
function kap(): Beeld {
  return [
    vlak("wand2", [10, 0, 0], [10, 2 * DAK, 0], [10, DAK, NOK]),
    vlak("dak", [0, 0, 0], [10, 0, 0], [10, DAK, NOK], [0, DAK, NOK]),
  ];
}
/** Een dakkapel op dat dakvlak; `lager` is hoeveel de voorkant van het dak lager ligt. */
function kapel(x0: number, x1: number, y0 = 0.7, y1 = 2.9, lager = 0): Beeld {
  const zt = zd(y1);
  const zv = zt - lager;
  return [
    vlak("nieuw2", [x1, y0, zd(y0)], [x1, y1, zt], [x1, y0, zv]),
    vlak("nieuw", [x0, y0, zd(y0)], [x1, y0, zd(y0)], [x1, y0, zv], [x0, y0, zv]),
    vlak("glas", [x0 + 0.4, y0, zd(y0) + 0.4], [x1 - 0.4, y0, zd(y0) + 0.4], [x1 - 0.4, y0, zv - 0.4], [x0 + 0.4, y0, zv - 0.4]),
    vlak("nieuw3", [x0, y0, zv], [x1, y0, zv], [x1, y1, zt], [x0, y1, zt]),
  ];
}
const overDak = (x0: number, x1: number, y: number, soort: Soort = "accent") => lijn(soort, [x0, y, zd(y)], [x1, y, zd(y)]);

/** Een aanbouw met een plat dak van zichzelf gezien, met iets erop of eraan. */
const aanbouw = (meer: Beeld = []): Beeld => [...blok(0, 10, 0, 6, 0, 4), ...meer];
const OP_DAK = 4;
const zadel = (zg: number, zn: number, z0: number): Beeld => [
  vlak("nieuw2", [8, 0, z0], [8, 6, z0], [8, 6, zg], [8, 0, zg]),
  vlak("nieuw3", [8, -0.4, zg - 0.2], [8, 6, zg - 0.2], [4, 6, zn], [4, -0.4, zn]),
  vlak("nieuw", [0, 0, z0], [8, 0, z0], [8, 0, zg], [4, 0, zn], [0, 0, zg]),
];

// ── Plat: aanzicht en doorsnede, y naar beneden ─────────────────────────────────

const r = (soort: Soort, x: number, y: number, b: number, h: number): Vorm => ({ soort, punten: [[x, y], [x + b, y], [x + b, y + h], [x, y + h]] });
const p = (soort: Soort, ...punten: [number, number][]): Vorm => ({ soort, punten });
const l = (soort: Soort, ...punten: [number, number][]): Vorm => ({ soort, punten, open: true });
const rond = (soort: Soort, x: number, y: number, straal: number): Vorm => ({ soort, punten: [[x, y]], r: straal });
const reeks = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

/** Metselwerk: een vlak met lagen en stootvoegen. */
function metsel(x: number, y: number, b: number, h: number): Beeld {
  const lagen = Math.max(1, Math.round(h / 3));
  const d = h / lagen;
  return [r("steen", x, y, b, h), ...reeks(lagen - 1, (i) => l("dun", [x, y + (i + 1) * d], [x + b, y + (i + 1) * d])),
    ...reeks(lagen, (i) => reeks(Math.floor(b / 7), (k) => x + 7 * k + (i % 2 ? 3.5 : 7)).filter((v) => v < x + b - 0.5).map((v) => l("dun", [v, y + i * d], [v, y + (i + 1) * d]))).flat()];
}

/** Een muur met een opening, van voren. */
const muur = (links = true, rechts = true): Beeld => [...metsel(0, 0, 60, 12), ...(links ? metsel(0, 12, 13, 27) : []), ...(rechts ? metsel(47, 12, 13, 27) : []), l("lijn", [-3, 39], [63, 39])];
const HOUT: Beeld = [vlak("hout", [0, 0, 0], [2, 0, 0], [2, 0, 4], [0, 0, 4]), vlak("hout", [2, 0, 0], [2, 11, 0], [2, 11, 4], [2, 0, 4]), vlak("hout", [0, 0, 4], [2, 0, 4], [2, 11, 4], [0, 11, 4]),
  ...[1, 2, 3].map((z) => lijn("dun", [2, 0.6, z], [2, 10.6, z + 0.15])), lijn("dun", [0.5, 0, 0.6], [1, 0, 2], [0.6, 0, 3.4])];
const STAAL: Beeld = [
  vlak("staal2", [0, 0, 0], [3, 0, 0], [3, 11, 0], [0, 11, 0]), vlak("staal", [0, 0, 0], [3, 0, 0], [3, 0, 0.5], [0, 0, 0.5]), vlak("staal", [3, 0, 0], [3, 11, 0], [3, 11, 0.5], [3, 0, 0.5]),
  vlak("staal2", [1.7, 0, 0.5], [1.7, 11, 0.5], [1.7, 11, 3.6], [1.7, 0, 3.6]), vlak("staal", [1.3, 0, 0.5], [1.7, 0, 0.5], [1.7, 0, 3.6], [1.3, 0, 3.6]),
  vlak("staal", [0, 0, 3.6], [3, 0, 3.6], [3, 0, 4.1], [0, 0, 4.1]), vlak("staal2", [3, 0, 3.6], [3, 11, 3.6], [3, 11, 4.1], [3, 0, 4.1]), vlak("staal", [0, 0, 4.1], [3, 0, 4.1], [3, 11, 4.1], [0, 11, 4.1]),
];

/** De dakkapel in doorsnede, met de gording erachter of doorgezaagd. */
const doorsnede = (gord: Beeld): Beeld => [l("lijn", [0, 50], [66, 50]), l("lijn", [2, 50], [52, 5], [66, 18]), l("dun", [6, 50], [52, 9]),
  p("nieuw3", [14, 39], [14, 18], [37.5, 18]), l("accent", [14, 39], [14, 18], [37.5, 18]), ...gord];

const doorbraak = (x: Beeld, links = true, rechts = true): Beeld => [...muur(links, rechts), ...x];
const LIGGER = r("staal", 8, 11, 44, 5);

const DAKLICHT = (z: number): Beeld => [...blok(3, 7, 1.5, 4.5, z, z + 0.4, "wand"), vlak("glas", [3.3, 1.8, z + 0.4], [6.7, 1.8, z + 0.4], [6.7, 4.2, z + 0.4], [3.3, 4.2, z + 0.4])];
const ZON = (z: number): Beeld => [0.8, 3.4].flatMap((y) => [0.8, 3.8, 6.8].map((x) => vlak("glas", [x, y, z + 0.2], [x + 2.4, y, z + 0.2], [x + 2.4, y + 1.7, z + 1], [x, y + 1.7, z + 1])));

/** De opbouw op een bestaande woning met een plat dak. */
const onder = (): Beeld => blok(0, 10, 0, 6, 0, 3, "wand");
const opbouw = (meer: Beeld = []): Beeld => [...onder(), ...blok(0, 10, 0, 6, 3, 6.5), ...meer];
/** Een wanddeel met stenen of met stijlen. */
const wandsoort = (hsb: boolean): Beeld => hsb
  ? [r("nieuw3", 0, 0, 44, 36), r("hout", 0, 0, 44, 3), r("hout", 0, 33, 44, 3), ...[0, 10, 20.5, 31, 41].map((x) => r("hout", x, 3, 3, 30))]
  : metsel(0, 0, 44, 36).map((v) => (v.soort === "steen" ? { ...v, soort: "nieuw3" as const } : v));

/** Een paal in de grond onder een balk, met zijn doorsnede ernaast. */
const paal = (schacht: Beeld, doorsnede: Beeld): Beeld => [l("lijn", [0, 9], [62, 9]), r("wand", 8, 3, 26, 9), ...schacht, ...doorsnede];
const fundering = (x: Beeld): Beeld => [l("lijn", [-4, 10], [64, 10]), r("wand", 10, -8, 5, 18), r("wand", 45, -8, 5, 18), ...x];
const OP_STAAL = fundering([r("nieuw", 5, 10, 15, 6), r("nieuw", 40, 10, 15, 6)]);
const OP_PALEN = fundering([r("nieuw", 8, 10, 9, 6), r("nieuw", 43, 10, 9, 6), p("nieuw2", [10.5, 16], [14.5, 16], [14.5, 34], [12.5, 38], [10.5, 34]), p("nieuw2", [45.5, 16], [49.5, 16], [49.5, 34], [47.5, 38], [45.5, 34])]);

const VLOER_BG: Readonly<Record<string, Beeld>> = {
  1: [r("nieuw", 0, 0, 60, 7), ...reeks(3, (k) => reeks(12, (i) => rond("dun", 3 + i * 5 + (k % 2) * 2.5, 11 + k * 4.5, 0.7))).flat()],
  2: [p("nieuw", [0, 0], [60, 0], [60, 14], [54, 14], [51, 7], [36, 7], [33, 14], [27, 14], [24, 7], [9, 7], [6, 14], [0, 14]), p("glas", [9, 7], [24, 7], [27, 14], [6, 14]), p("glas", [36, 7], [51, 7], [54, 14], [33, 14])],
  3: [p("nieuw", [0, 0], [60, 0], [60, 5], [56, 5], [55, 18], [51, 18], [50, 5], [10, 5], [9, 18], [5, 18], [4, 5], [0, 5]), p("glas", [10, 5], [50, 5], [50.6, 12], [9.4, 12])],
  4: [r("nieuw", 0, 0, 60, 13), ...reeks(6, (i) => rond("wand", 6 + i * 9.6, 6.5, 3.4))],
  5: [r("nieuw3", 0, 0, 60, 13), l("lijn", [2, 10.5], [58, 10.5]), ...reeks(10, (i) => rond("lijn", 5 + i * 5.6, 9, 0.7))],
};
const PAALTYPE: Readonly<Record<string, Beeld>> = {
  1: paal([r("beton", 17, 12, 8, 34), p("beton", [17, 46], [25, 46], [21, 52])], [r("beton", 47, 24, 10, 10)]),
  2: paal([r("staal", 18, 12, 6, 38), r("staal2", 16.5, 50, 9, 2)], [rond("staal", 52, 29, 6), rond("beton", 52, 29, 4.4)]),
  3: paal([r("beton", 18, 12, 6, 38), ...reeks(6, (i) => p("staal", [14, 19 + i * 5.4], [28, 16.6 + i * 5.4], [28, 18 + i * 5.4], [14, 20.4 + i * 5.4])), p("staal", [18, 50], [24, 50], [21, 55])], [rond("beton", 52, 29, 5)]),
  4: paal([p("beton", [16, 12], [26, 12], [26.8, 20], [25.6, 28], [26.6, 38], [25.8, 51], [16.2, 51], [15.3, 40], [16.4, 30], [15.2, 20])], [rond("beton", 52, 29, 5.5), rond("staal", 50, 27, 0.9), rond("staal", 54, 27, 0.9), rond("staal", 50, 31, 0.9), rond("staal", 54, 31, 0.9)]),
};
const PLAAT = [p("nieuw", [6, 6], [54, 6], [54, 22], [44, 22], [41, 12], [19, 12], [16, 22], [6, 22])];
const PLAAT_OP_PALEN = fundering([r("nieuw", 6, 6, 48, 6), ...[10.5, 28, 45.5].map((x) => p("nieuw2", [x, 12], [x + 4, 12], [x + 4, 32], [x + 2, 36], [x, 32]))]);
/** Een sporenkap op een blok: de dakvlakken met de sporen erin. */
const sporen = (zg: number, zn: number, z0: number): Beeld => [...zadel(zg, zn, z0), ...reeks(7, (i) => lijn("accent", [8, -0.4 + i * 1.05, zg - 0.2], [4, -0.4 + i * 1.05, zn])), lijn("accent", [1.8, 0, zg + (zn - zg) * 0.45], [6.2, 0, zg + (zn - zg) * 0.45])];
/** Gordingen op een blok: lijnen langs de nok. */
const gordingen = (zg: number, zn: number, z0: number): Beeld => [...zadel(zg, zn, z0), ...[0.33, 0.66, 1].map((f) => lijn("accent", [8 - 4 * f, -0.4, zg + (zn - zg) * f], [8 - 4 * f, 6, zg + (zn - zg) * f]))];
/** Een spant van voren: een portaal van staal, een houten spant, of niets dan de kopgevel. */
const KOP = p("nieuw3", [4, 40], [4, 20], [32, 3], [60, 20], [60, 40]);
const OPEN_KOP = p("dun", [4, 40], [4, 20], [32, 3], [60, 20], [60, 40]);
const gording = (x: number, y: number): Vorm => r("hout", x, y, 4, 5);
const GORD = [gording(30, 0), gording(15, 9), gording(45, 9)];
/** De opening in een langsgevel van de schuur. */
const langs = (x: Beeld): Beeld => [p("dak", [4, 0], [64, 0], [68, 10], [0, 10]), ...x, l("lijn", [-2, 38], [70, 38])];

/** Een schilddak: de hoekkepers zijn nieuw; aan beide einden of alleen vooraan. */
function schild(beide: boolean): Beeld {
  const x0 = beide ? DAK : 0;
  return [
    vlak("dak", [0, 0, 0], [14, 0, 0], [14 - DAK, DAK, NOK], [x0, DAK, NOK]),
    vlak("nieuw2", [14, 0, 0], [14, 2 * DAK, 0], [14 - DAK, DAK, NOK]),
    lijn("accent", [14, 0, 0], [14 - DAK, DAK, NOK]),
    lijn("accent", [14, 2 * DAK, 0], [14 - DAK, DAK, NOK]),
    ...(beide ? [lijn("accent", [0, 0, 0], [DAK, DAK, NOK])] : []),
  ];
}

/** De doorsnede over een prefab kap: twee elementen die in de nok tegen elkaar steunen. */
const PREFAB: Beeld = [p("nieuw3", [2, 38], [32, 8], [32, 2], [-2, 36]), p("hout", [62, 38], [32, 8], [32, 2], [66, 36]), r("wand", -2, 40, 68, 4), l("lijn", [32, 2], [32, 8])];
/** Sporen met een momentvaste borstwering: de schetsplaat in de knik is nieuw. */
const BORSTWERING: Beeld = [p("hout", [2, 40], [2, 26], [32, 4], [62, 26], [62, 40], [58, 40], [58, 28], [32, 9], [6, 28], [6, 40]), p("nieuw", [2, 36], [6, 36], [13, 23], [10, 20], [2, 26]), p("nieuw", [62, 36], [58, 36], [51, 23], [54, 20], [62, 26]), l("lijn", [-2, 40], [66, 40])];

export const BEELDEN: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, Beeld>>>>>> = {
  dakkapel: {
    kapvorm: {
      1: [...kap(), overDak(0, 10, 2), overDak(0, 10, 0.02), overDak(0, 10, 3.98)],
      2: [...kap(), ...reeks(9, (i) => lijn("accent", [i * 1.25, 0, 0], [i * 1.25, DAK, NOK]))],
      3: [
        vlak("wand2", [10, 0, 0], [10, 8, 0], [10, 6.8, 3.2], [10, 4, 5], [10, 1.2, 3.2]),
        vlak("dak", [0, 0, 0], [10, 0, 0], [10, 1.2, 3.2], [0, 1.2, 3.2]), vlak("dak", [0, 1.2, 3.2], [10, 1.2, 3.2], [10, 4, 5], [0, 4, 5]),
        lijn("accent", [0, 1.2, 3.2], [10, 1.2, 3.2]), lijn("accent", [10, 0, 0], [10, 1.2, 3.2], [10, 4, 5], [10, 6.8, 3.2], [10, 8, 0]),
      ],
    },
    rand: { 1: [...kap(), ...kapel(3, 7)], 2: [...kap(), ...kapel(0, 4.6)], 3: [...kap(), ...kapel(0, 10)] },
    n_dk: { 1: [...kap(), ...kapel(3.3, 6.7)], 2: [...kap(), ...kapel(1, 4), ...kapel(6, 9)] },
    gord: {
      1: doorsnede([r("hout", 42, 16, 5, 8)]),
      2: doorsnede([r("stippel", 26, 27, 5, 8), l("rood", [24, 25], [33, 37]), l("rood", [33, 25], [24, 37]), r("hout", 49.5, 9, 5, 8)]),
    },
    mat: { 1: HOUT, 2: STAAL },
    mat_l: { 1: HOUT, 2: STAAL },
    velden: {
      1: [r("hout", 0, 10, 60, 6), r("wand", 0, 16, 5, 18), r("wand", 55, 16, 5, 18), l("accent", [5, 18], [18, 23.5], [30, 25], [42, 23.5], [55, 18])],
      2: [r("hout", 0, 10, 60, 6), r("wand", 0, 16, 5, 18), r("wand", 55, 16, 5, 18), r("nieuw", 28, 16, 4, 18), l("accent", [5, 18], [16, 21], [28, 18]), l("accent", [32, 18], [44, 21], [55, 18])],
    },
    spoor: { 1: [r("dak", 0, 0, 60, 3), r("wand", 4, 3, 7, 22), r("nieuw", 24, 3, 13, 26), r("wand", 50, 3, 7, 22)], 2: [r("dak", 0, 0, 60, 3), r("wand", 4, 3, 7, 22), r("nieuw", 20, 3, 6, 22), r("wand", 27, 3, 7, 22), r("nieuw", 35, 3, 6, 22), r("wand", 50, 3, 7, 22)] },
    dakje: { 1: [...kap(), ...kapel(3, 7)], 2: [...kap(), ...kapel(3, 7, 0.7, 3.3, 1.5)] },
    vg: {
      1: [...blok(0, 10, 0, 8, -3.5, 0, "wand"), ...kap(), ...kapel(3, 7, 1.5, 3.2)],
      2: [...blok(0, 10, 0, 8, -3.5, 0, "wand"), ...kap(), ...kapel(3, 7, 0, 2.2)],
    },
  },
  aanbouw: {
    plek: {
      1: [...woning(), ...blok(1.5, 8.5, -4, 0, 0, 3)],
      2: [...woning(), ...blok(10, 14, 0.8, 6, 0, 3)],
      3: [...woning(), ...blok(10, 14, -4, 5.5, 0, 3), ...blok(1.5, 10, -4, 0, 0, 3).filter((_, i) => i !== 1), lijn("dun", [10, -4, 0], [10, -4, 3])],
    },
    vorm: {
      1: blok(0, 10, 0, 6, 0, 3),
      2: [...blok(0, 10, 5, 9, 0, 3), ...blok(0, 3.6, -1, 5, 0, 3), lijn("nieuw3", [0.1, 5, 3], [3.5, 5, 3])],
      3: [...blok(0, 10, 2.6, 8, 0, 3), ...blok(0, 7.4, 0, 2.6, 0, 3), lijn("nieuw3", [0.1, 2.6, 3], [7.3, 2.6, 3]), lijn("stippel", [7.4, 0, 3], [10, 0, 3], [10, 2.6, 3]), lijn("stippel", [7.4, 0, 0], [10, 0, 0], [10, 2.6, 0]), lijn("stippel", [10, 0, 0], [10, 0, 3])],
    },
    verd: {
      1: blok(0, 8, 0, 6, 0, 3),
      2: [...blok(0, 8, 0, 6, 0, 3), ...blok(0, 8, 0, 6, 3, 3.5, "hout"), ...blok(0, 8, 0, 6, 3.5, 6.5)],
      3: [...blok(0, 8, 0, 6, 0, 3), ...blok(0, 8, 0, 6, 3, 4, "beton"), ...blok(0, 8, 0, 6, 4, 7)],
      4: [...blok(0, 8, 0, 6, 0, 3), ...blok(0, 8, 0, 6, 3, 4, "hout"), lijn("dun", [0, 0, 3.33], [8, 0, 3.33], [8, 6, 3.33]), lijn("dun", [0, 0, 3.66], [8, 0, 3.66], [8, 6, 3.66]), ...blok(0, 8, 0, 6, 4, 7)],
    },
    dak: { 1: blok(0, 8, 0, 6, 0, 3.4), 2: gordingen(3.4, 6.4, 0), 3: sporen(3.4, 6.4, 0), 4: [...blok(0, 8, 0, 6, 0, 3.4), ...blok(0, 8, 0, 6, 3.4, 4.2, "hout"), ...[2, 4, 6].map((x) => lijn("dun", [x, 0, 4.2], [x, 6, 4.2]))] },
    opening: { 1: doorbraak([LIGGER]), 2: doorbraak([p("staal", [8, 11], [52, 11], [52, 39], [47, 39], [47, 16], [13, 16], [13, 39], [8, 39])]), 3: metsel(0, 0, 60, 39), 4: doorbraak([r("beton", 8, 10, 44, 7)]) },
    voet: {
      1: [r("staal", 8, 0, 5, 16), r("staal", 47, 0, 5, 16), r("nieuw", 4, 16, 52, 5), r("beton", -3, 21, 66, 9)],
      2: [r("staal", 8, 0, 5, 16), r("staal", 47, 0, 5, 16), l("lijn", [-3, 16], [63, 16]), r("nieuw", 1, 16, 19, 12), r("nieuw", 40, 16, 19, 12)],
    },
    pui: {
      1: [r("steen", 0, 0, 60, 9), r("staal", 4, 9, 52, 5), r("glas", 8, 14, 44, 26), l("lijn", [-3, 40], [63, 40]), ...[8, 30, 52].map((x) => l("lijn", [x, 14], [x, 40]))],
      2: [r("steen", 0, 0, 60, 9), r("hout", 4, 9, 52, 5), r("glas", 8, 14, 44, 26), l("lijn", [-3, 40], [63, 40]), ...[6, 20, 34, 50].map((x) => r("nieuw", x, 14, 4, 26))],
    },
    wand: { 1: wandsoort(false), 2: wandsoort(true), 3: [r("hout", 0, 0, 44, 36), ...[11, 22, 33].map((x) => l("dun", [x, 0], [x, 36])), ...reeks(4, (i) => l("dun", [2 + i * 11, 3], [5 + i * 11, 16], [3 + i * 11, 33]))] },
    kelder: {
      1: [l("lijn", [-4, 20], [64, 20]), r("nieuw3", 8, 0, 44, 20)],
      2: [l("lijn", [-4, 20], [64, 20]), r("nieuw3", 8, 0, 44, 20), p("nieuw", [8, 20], [12, 20], [12, 38], [48, 38], [48, 20], [52, 20], [52, 42], [8, 42]), l("accent", [0, 28], [8, 28]), l("accent", [60, 28], [52, 28])],
    },
    vloer_bg: VLOER_BG,
    zon: { 1: aanbouw(), 2: aanbouw(ZON(OP_DAK)) },
    overstek: { 1: aanbouw(blok(0, 10, 0, 6, 4, 4.5, "hout")), 2: aanbouw(blok(-0.2, 10.2, -2.6, 6, 4, 4.5, "hout")) },
    daklicht: { 1: aanbouw(), 2: aanbouw(DAKLICHT(OP_DAK)) },
    fundering: {
      1: OP_STAAL,
      2: OP_PALEN,
      3: fundering(PLAAT),
      4: PLAAT_OP_PALEN,
    },
    paaltype: PAALTYPE,
  },
  dakopbouw: {
    // De bestaande fundering onder de woning.
    fundering: { 1: OP_STAAL, 2: OP_PALEN },
    dak: {
      1: opbouw(),
      2: [...blok(0, 8, 0, 6, 0, 3, "wand"), ...gordingen(5.6, 8.4, 3)],
      3: [...blok(0, 8, 0, 6, 0, 3, "wand"), ...sporen(5.6, 8.4, 3)],
      4: opbouw(reeks(9, (i) => lijn("accent", [0.6 + i * 1.1, 0, 6.5], [0.6 + i * 1.1, 6, 6.5]))),
    },
    wand: { 1: wandsoort(false), 2: wandsoort(true) },
    vloer_b: {
      1: [r("nieuw3", 0, 0, 60, 3), ...[2, 16, 30, 44, 54].map((x) => r("nieuw", x, 3, 4, 13)), r("beton", 0, 20, 60, 8)],
      2: [r("beton", 0, 14, 60, 12), ...reeks(6, (i) => rond("wand", 6 + i * 9.6, 20, 3)), r("nieuw", 3, 0, 5, 14), r("nieuw", 52, 0, 5, 14)],
      3: [r("nieuw3", 0, 0, 60, 3), ...[4, 24, 44].flatMap((x) => [r("hout", x, 3, 5, 12), r("nieuw", x + 5.5, 3, 5, 17)])],
    },
    terras: {
      1: opbouw(),
      2: [...onder(), ...blok(0, 10, 3, 6, 3, 6.5), ...reeks(6, (i) => lijn("accent", [i * 2, 0, 3], [i * 2, 0, 4.8])), lijn("accent", [0, 0, 4.8], [10, 0, 4.8], [10, 3, 4.8]), lijn("accent", [10, 1.5, 3], [10, 1.5, 4.8])],
    },
    zon: { 1: opbouw(), 2: opbouw(ZON(6.5)) },
    daklicht: { 1: opbouw(), 2: opbouw(DAKLICHT(6.5)) },
    trapgat: {
      1: blok(0, 10, 0, 7, 0, 0.8),
      2: [...blok(0, 10, 0, 7, 0, 0.8), vlak("wand2", [2.5, 2.5, 0.8], [7.5, 2.5, 0.8], [7.5, 4.8, 0.8], [2.5, 4.8, 0.8]), ...reeks(4, (i) => vlak("hout", [2.7 + i * 1.1, 2.6, 0.7 - i * 0.05], [3.6 + i * 1.1, 2.6, 0.7 - i * 0.05], [3.6 + i * 1.1, 4.7, 0.7 - i * 0.05], [2.7 + i * 1.1, 4.7, 0.7 - i * 0.05]))],
    },
  },
  "hsb-kap": {
    kaptype: {
      1: [...PREFAB, l("accent", [2, 38], [32, 8], [62, 38])],
      2: [...PREFAB, r("nieuw", 14, 27, 3, 13), r("nieuw", 47, 27, 3, 13)],
      3: [...PREFAB, r("nieuw", 15, 25, 4, 7), r("nieuw", 45, 25, 4, 7), r("nieuw", 30, 9, 4, 8)],
      4: BORSTWERING,
    },
    eind: {
      1: kap(),
      2: schild(true),
      3: schild(false),
    },
    top: {
      1: [...PREFAB, l("accent", [20, 20], [30, 13]), l("accent", [44, 20], [34, 13])],
      2: [...PREFAB, r("nieuw", 30, 8, 4, 32)],
    },
    vlier: { 1: BORSTWERING, 2: [...BORSTWERING, r("nieuw", 16, 17, 32, 4)] },
    n_pl: {
      1: [r("hout", 12, 0, 12, 40), r("nieuw", 24, 4, 5, 32)],
      2: [r("hout", 12, 0, 12, 40), r("nieuw", 24, 4, 5, 32), r("nieuw", 7, 4, 5, 32)],
    },
    dakraam: {
      1: [...kap(), lijn("lijn", [5, 0, 0], [5, DAK, NOK])],
      2: [...kap(), lijn("lijn", [5, 0, 0], [5, DAK, NOK]), vlak("glas", [1.7, 1.2, zd(1.2)], [3.3, 1.2, zd(1.2)], [3.3, 2.5, zd(2.5)], [1.7, 2.5, zd(2.5)]), lijn("accent", [1.7, 1.2, zd(1.2)], [3.3, 1.2, zd(1.2)], [3.3, 2.5, zd(2.5)], [1.7, 2.5, zd(2.5)], [1.7, 1.2, zd(1.2)])],
    },
  },
  nokverhoging: {
    wand: { 1: wandsoort(false), 2: wandsoort(true) },
    verst: {
      1: [r("nieuw3", 0, 0, 60, 3), ...[4, 24, 44].map((x) => r("hout", x, 3, 5, 12))],
      2: [r("nieuw3", 0, 0, 60, 3), ...[4, 24, 44].flatMap((x) => [r("hout", x, 3, 5, 12), r("nieuw", x + 5.5, 3, 5, 17)])],
    },
    fundering: { 1: OP_STAAL, 2: OP_PALEN },
  },
  schuur: {
    dak: { 1: blok(0, 8, 0, 6, 0, 3.4), 2: gordingen(3.4, 6.4, 0), 3: sporen(3.4, 6.4, 0) },
    draag: {
      1: [KOP, ...GORD],
      2: [OPEN_KOP, p("staal", [6, 40], [6, 23], [32, 7], [58, 23], [58, 40], [54, 40], [54, 25], [32, 12], [10, 25], [10, 40]), ...GORD],
      3: [OPEN_KOP, p("hout", [3, 22], [61, 22], [61, 26], [3, 26]), p("hout", [4, 22], [32, 5], [60, 22], [55, 22], [32, 9], [9, 22]), r("hout", 22, 12, 20, 3), r("nieuw", 22, 15, 3, 7), r("nieuw", 39, 15, 3, 7), ...GORD],
    },
    bedek: {
      1: [p("hout", [0, 30], [60, 8], [60, 12], [0, 34]), ...reeks(6, (i) => p("nieuw", [i * 10, 27 - i * 3.67], [11 + i * 10, 21.5 - i * 3.67], [11 + i * 10, 24 - i * 3.67], [i * 10, 29.5 - i * 3.67]))],
      2: [p("nieuw3", [0, 26], [60, 4], [60, 12], [0, 34]), l("staal", [0, 26], [60, 4]), l("staal", [0, 34], [60, 12]), ...reeks(5, (i) => r("staal", 4 + i * 12, 22 - i * 4.4, 3, 2))],
      3: [p("nieuw", [0, 22], [60, 0], [60, 12], [0, 34]), ...reeks(9, (i) => l("dun", [i * 6, 31 - i * 2.2], [8 + i * 6, 19 - i * 2.2])), p("hout", [0, 34], [60, 12], [60, 15], [0, 37])],
    },
    wand: { 1: wandsoort(false), 2: wandsoort(true), 3: [r("nieuw3", 0, 0, 44, 36), ...reeks(3, (i) => l("lijn", [11 + i * 11, 0], [11 + i * 11, 36])), r("staal", -2, 7, 48, 3), r("staal", -2, 26, 48, 3)] },
    verd: { 1: [KOP], 2: [KOP, r("nieuw", 4, 20, 56, 4)] },
    onder: {
      1: [r("nieuw3", 0, 0, 60, 3), r("hout", 0, 3, 60, 6), r("wand", 0, 9, 4, 26), r("wand", 56, 9, 4, 26)],
      2: [r("nieuw3", 0, 0, 60, 3), r("hout", 0, 3, 60, 6), r("wand", 0, 9, 4, 26), r("wand", 56, 9, 4, 26), r("staal", 26, 9, 8, 7), r("staal", 28.5, 16, 3, 19)],
    },
    zijde: {
      1: langs([r("nieuw3", 4, 10, 60, 28)]),
      2: langs([r("nieuw3", 4, 10, 14, 28), r("nieuw3", 50, 10, 14, 28), r("nieuw3", 18, 10, 32, 3), r("staal", 15, 13, 38, 4)]),
      3: langs([r("nieuw", 2, 10, 64, 5), ...[4, 23, 42, 61].map((x) => r("nieuw", x, 15, 3.5, 23))]),
    },
    vloer_bg: VLOER_BG,
    fundering: { 1: OP_STAAL, 2: OP_PALEN, 3: fundering(PLAAT), 4: PLAAT_OP_PALEN },
    paaltype: PAALTYPE,
    zon: { 1: blok(0, 10, 0, 6, 0, 4), 2: [...blok(0, 10, 0, 6, 0, 4), ...ZON(4)] },
  },
  staalbouw: {
    verd: { 1: blok(0, 10, 0, 6, 0, 3), 2: [...blok(0, 10, 0, 6, 0, 3), ...blok(0, 10, 0, 6, 3, 3.9, "beton"), ...blok(0, 10, 0, 6, 3.9, 6.6)] },
    gevel: { 1: [r("nieuw3", 0, 0, 44, 36), ...reeks(3, (i) => l("lijn", [11 + i * 11, 0], [11 + i * 11, 36])), r("staal", -2, 7, 48, 3), r("staal", -2, 26, 48, 3)], 2: wandsoort(true) },
    vloer_bg: VLOER_BG,
    fundering: { 1: OP_STAAL, 2: OP_PALEN },
    paaltype: PAALTYPE,
  },
  overkapping: {
    plaats: {
      1: [...blok(-1, 11, 5, 6, 0, 6, "wand"), ...[0.3, 5, 9.7].map((x) => lijn("accent", [x, 0, 0], [x, 0, 3.6])), ...blok(0, 10, 0, 5, 3.6, 4.1)],
      2: [...[0.3, 9.7].map((x) => lijn("accent", [x, 5, 0], [x, 5, 3.6])), ...[0.3, 5, 9.7].map((x) => lijn("accent", [x, 0, 0], [x, 0, 3.6])), ...blok(0, 10, 0, 5, 3.6, 4.1)],
    },
    midden: {
      1: [r("hout", 0, 0, 60, 6), r("nieuw", 3, 6, 5, 28), r("nieuw", 52, 6, 5, 28)],
      2: [r("hout", 0, 0, 28, 6), r("hout", 32, 0, 28, 6), r("staal", 27, -2, 6, 10), r("nieuw", 3, 6, 5, 28), r("nieuw", 52, 6, 5, 28), r("nieuw", 27.5, 8, 5, 26)],
    },
    onder_dak: {
      1: [r("hout", 0, 0, 60, 6), r("nieuw", 3, 6, 4, 28), r("nieuw", 53, 6, 4, 28), l("accent", [-4, 20], [64, 20]), l("accent", [58, 16], [64, 20], [58, 24])],
      2: [r("hout", 0, 0, 60, 6), r("nieuw", 3, 6, 4, 28), r("wand", 53, 6, 5, 28), l("accent", [-4, 20], [46, 20]), l("accent", [40, 16], [46, 20], [40, 24])],
    },
  },
  doorbraak: {
    opzet: {
      1: doorbraak([LIGGER]),
      2: doorbraak([LIGGER, r("staal", 8, 16, 5, 23)]),
      3: doorbraak([LIGGER, r("staal", 47, 16, 5, 23)]),
      4: doorbraak([LIGGER, r("staal", 8, 16, 5, 23), r("staal", 47, 16, 5, 23)]),
      5: doorbraak([p("staal", [8, 11], [52, 11], [52, 39], [47, 39], [47, 16], [13, 16], [13, 39], [8, 39]), p("staal", [13, 16], [20, 16], [13, 23]), p("staal", [47, 16], [40, 16], [47, 23])]),
    },
    voet: {
      1: [r("staal", 8, 0, 5, 16), r("staal", 47, 0, 5, 16), r("nieuw", 4, 16, 52, 5), r("beton", -3, 21, 66, 9)],
      2: [r("staal", 8, 0, 5, 16), r("staal", 47, 0, 5, 16), l("lijn", [-3, 16], [63, 16]), r("nieuw", 1, 16, 19, 12), r("nieuw", 40, 16, 19, 12)],
    },
    gevel: {
      1: [...metsel(16, 0, 14, 21), r("nieuw", 14, 21, 18, 4), r("nieuw", 21, 25, 4, 9), r("nieuw", 14, 34, 18, 4)],
      2: [...metsel(6, 0, 12, 21), ...metsel(28, 0, 12, 21), r("nieuw", 4, 21, 16, 4), r("nieuw", 10, 25, 4, 9), r("nieuw", 4, 34, 16, 4), r("nieuw", 26, 21, 16, 4), r("nieuw", 32, 25, 4, 9), r("nieuw", 26, 34, 16, 4)],
    },
    n_v: Object.fromEntries([0, 1, 2, 3].map((n) => [n, [...metsel(26, 0, 8, 38), ...reeks(n, (i) => r("nieuw", 4, 3 + i * 13, 52, 4))]])),
  },
};

/** De module van een blad van een component: het deel vóór de schuine streep. */
const moduleVan = (templateId: string | undefined) => templateId?.split("/")[0] ?? "";

/** De keuzes die de vorm of de constructie bepalen; de ontwerptool zet ze bovenaan, in deze volgorde. */
export const HOOFDKEUZES: readonly string[] = ["plek", "vorm", "kaptype", "kapvorm", "rand", "n_dk", "dak", "draag", "verd", "opzet", "opening", "zijde", "fundering", "paaltype", "voet"];

/** De plaatjes bij een keuzelijst, of null als er geen zijn. */
export const beeldenVan = (templateId: string | undefined, naam: string): Readonly<Record<string, Beeld>> | null => BEELDEN[moduleVan(templateId)]?.[naam] ?? null;

/** Het kader om een beeld, met ruimte voor de lijndikte: x, y, breedte, hoogte. */
export function kader(beeld: Beeld, marge = 0.05): [number, number, number, number] {
  const x = beeld.flatMap((v) => v.punten.flatMap((q) => [q[0] - (v.r ?? 0), q[0] + (v.r ?? 0)]));
  const y = beeld.flatMap((v) => v.punten.flatMap((q) => [q[1] - (v.r ?? 0), q[1] + (v.r ?? 0)]));
  const [x0, x1, y0, y1] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
  const m = Math.max(x1 - x0, y1 - y0) * marge;
  return [x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m];
}
