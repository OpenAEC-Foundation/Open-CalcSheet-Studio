/**
 * Hulp bij het optimalisatiemodel in de tab Varianten: een eerste model uit het blad, en
 * getallen zoals het scherm ze toont. Zuiver, zonder React.
 */
import { leegModel, type OptModel, type OptVariabele } from "../../../../rekenen/optimalisatie.ts";
import type { Invoerveld } from "../../bladVersie.ts";

export const LETTERS = ["A", "B", "C", "D", "E", "F"];

const getal = (t: string | undefined) => (t === undefined ? NaN : Number(t.trim().replace(",", ".")));

/** Een mooie stap: 1, 2, 2,5 of 5 maal een macht van tien, rond een tiende van het bereik. */
export function mooieStap(bereik: number): number {
  if (!(bereik > 0)) return 1;
  const ruw = bereik / 10;
  const macht = 10 ** Math.floor(Math.log10(ruw));
  const f = ruw / macht;
  return (f < 1.5 ? 1 : f < 2.25 ? 2 : f < 3.5 ? 2.5 : f < 7.5 ? 5 : 10) * macht;
}

const kort = (x: number) => String(Number(x.toPrecision(6)));

/**
 * Een nieuwe variabele: een keuzelijst met al zijn keuzes, een getal van de helft tot
 * anderhalf keer de waarde van nu, met een mooie stap. Zonder waarde een leeg bereik.
 */
export function beginVariabele(veld: Invoerveld, huidig: string | undefined): OptVariabele {
  if (veld.soort === "keuze") return { veld: veld.naam, keuzes: veld.keuzes.map((k) => k.value) };
  const x = getal(huidig ?? veld.beginwaarde);
  if (!Number.isFinite(x) || x === 0) return { veld: veld.naam, van: "", tot: "", stap: "" };
  const stap = mooieStap(Math.abs(x));
  const van = Math.round((x * 0.5) / stap) * stap;
  const tot = Math.round((x * 1.5) / stap) * stap;
  return { veld: veld.naam, van: kort(Math.min(van, tot)), tot: kort(Math.max(van, tot)), stap: kort(stap) };
}

/**
 * De ontwerpvariabelen waarmee het eerste model van een module begint: de velden waar een
 * constructeur aan draait om de goedkoopste oplossing te vinden. Een naam alleen krijgt het
 * gewone bereik (beginVariabele); een module kan een eigen bereik of eigen keuzes meegeven.
 * Een veld dat het blad (nu) niet toont, valt weg. Een eigen blad begint zonder.
 *
 * De bedrijfsvloer op palen: het raster (y gelijk aan x), de vloerdikte, het paaltype, de
 * ponskop en de wapening onder en boven. De wapening staat op `binnen`: een andere wapening
 * vraagt geen nieuw rekenmodel. De maat en het puntniveau van de paal kiest het blad zelf uit
 * wat de paalkern doorrekent.
 */
const VOORSTEL: Record<string, readonly (string | OptVariabele)[]> = {
  "balklaag": ["profiel", "hoh", "sterkteklasse"],
  "voorgespannen-heipaal": ["profiel"],
  "vloer-op-palen": [
    { veld: "h", van: "250", tot: "350", stap: "25" },
    { veld: "L_x", van: "3", tot: "4.8", stap: "0.3" },
    { veld: "L_y", gelijk: "L_x" },
    { veld: "paaltype", keuzes: ["1", "2", "3", "4", "5", "6", "7"] },
    { veld: "ponskop", keuzes: ["0", "1"] },
    { veld: "b_k", van: "800", tot: "1600", stap: "200" },
    { veld: "t_k", van: "350", tot: "600", stap: "50" },
    { veld: "ponswap", keuzes: ["0", "1"], binnen: true },
    { veld: "ø_o", keuzes: ["10", "12", "16"], van: "10", tot: "16", stap: "2", binnen: true },
    { veld: "s_o", van: "100", tot: "200", stap: "25", binnen: true },
    { veld: "ø_b", van: "8", tot: "12", stap: "2", binnen: true },
    { veld: "s_b", van: "100", tot: "200", stap: "25", binnen: true },
    { veld: "ø_bb", van: "10", tot: "16", stap: "2", binnen: true },
    { veld: "s_bb", van: "100", tot: "200", stap: "25", binnen: true },
    { veld: "betonklasse", keuzes: ["20", "25"] },
  ],
};

/** De groepen waarin de ontwerpvariabelen van een module staan, met hun velden en een icoon uit de sprite `rapport`. */
export interface VeldGroep { id: string; icoon: string; velden: readonly string[] }
const GROEPEN: Record<string, readonly VeldGroep[]> = {
  "vloer-op-palen": [
    { id: "vloerdikte", icoon: "onderdeel.vloer", velden: ["h"] },
    { id: "raster", icoon: "onderdeel.raster", velden: ["L_x", "L_y", "a_r"] },
    { id: "paal", icoon: "onderdeel.paal", velden: ["paaltype", "paal", "paal_v", "paal_s", "paal_a", "paal_h", "paal_b", "paal_ho", "houtklasse", "t_bw", "z_bron", "z_opg", "d_kop"] },
    { id: "ponskop", icoon: "onderdeel.pons", velden: ["ponskop", "b_k", "t_k", "ponswap"] },
    { id: "onder", icoon: "onderdeel.wapeningonder", velden: ["ø_o", "s_o"] },
    { id: "boven", icoon: "onderdeel.wapeningboven", velden: ["ø_b", "s_b", "ø_bb", "s_bb"] },
    { id: "beton", icoon: "onderdeel.doorsnede", velden: ["betonklasse", "c_nom"] },
  ],
};
export const groepenVan = (templateId: string | undefined): readonly VeldGroep[] => GROEPEN[templateId ?? ""] ?? [];

/** Uitkomsten die bij een ontwerp horen maar geen variabele zijn: wat het blad zelf kiest. Het eerste getal dat er is, telt. */
const AFGELEID: Record<string, readonly { id: string; namen: readonly string[]; eenheid: string }[]> = {
  "vloer-op-palen": [
    { id: "paalmaat", namen: ["b_p", "d_pl"], eenheid: "mm" },
    { id: "puntniveau", namen: ["z_punt"], eenheid: "m NAP" },
    { id: "paallengte", namen: ["L_adv"], eenheid: "m" },
    { id: "paalbelasting", namen: ["R_p", "R_paal"], eenheid: "kN" },
    { id: "draagvermogen", namen: ["R_cd"], eenheid: "kN" },
  ],
};
/** De toetsen van een module in de volgorde van haar samenvatting; ook die het blad alleen in de tabel toont. */
const TOETSEN: Record<string, readonly string[]> = {
  "vloer-op-palen": ["UC_max", "UC_pt", "UC_bt", "UC_w", "UC_o", "UC_b", "UC_pk", "UC_p0", "UC_pons", "UC_Rcd", "UC_sch", "UC_ht", "UC_fnl", "UC_σs", "UC_zf", "UC_Amin", "UC_krimp"],
};
/** De getallen van een blad met zijn toetsen erbij; een toets die niet meedoet staat op nul. */
export function metToetsen(templateId: string | undefined, getallen: Record<string, number>, ucs: Record<string, number>): Record<string, number> {
  const namen = TOETSEN[templateId ?? ""];
  return namen ? { ...Object.fromEntries(namen.filter((n) => ucs[n] !== undefined).map((n) => [n, ucs[n]])), ...getallen } : getallen;
}

export const afgeleidVan = (templateId: string | undefined) => AFGELEID[templateId ?? ""] ?? [];

/** De variabelen voor het eerste model: wat al in de tabel varieert, anders het voorstel van de module. */
export function beginVelden(templateId: string | undefined, gekozen: readonly string[]): readonly (string | OptVariabele)[] {
  return gekozen.length ? gekozen : VOORSTEL[templateId ?? ""] ?? [];
}

/**
 * Het eerste model van een blad: de kosten als hoofddoel als het blad ze heeft (`K` of
 * een naam met "kost"/"cost"), daarnaast CO₂ als Pareto-doel; de velden die al in de tabel
 * variëren als variabelen; elke deel-UC, en de hoogste UC van elk blad eronder, als randvoorwaarde ≤ 1.
 */
export function beginModel(velden: readonly Invoerveld[], waarden: Record<string, string>, uitkomsten: readonly string[], gekozen: readonly (string | OptVariabele)[]): OptModel {
  const m = leegModel();
  const kosten = uitkomsten.find((u) => u === "K") ?? uitkomsten.find((u) => /kost|cost/i.test(u));
  if (kosten) m.doelen.push({ uitkomst: kosten, richting: "min" });
  const co2 = uitkomsten.find((u) => /co2|co₂|mki|ghg/i.test(u));
  if (co2 && co2 !== kosten) m.doelen.push({ uitkomst: co2, richting: "min" });
  for (const keuze of gekozen) {
    const naam = typeof keuze === "string" ? keuze : keuze.veld;
    const veld = velden.find((v) => v.naam === naam);
    if (!veld) continue;
    if (typeof keuze === "string") m.variabelen.push(beginVariabele(veld, waarden[naam]));
    else if (keuze.gelijk) m.variabelen.push({ ...keuze });
    else {
      // Het voorstel mag voor een keuzelijst en voor een getal gelden: alleen wat bij het veld past.
      const { keuzes, van, tot, stap, ...rest } = keuze;
      m.variabelen.push(veld.soort === "keuze" ? { ...rest, keuzes: keuzes ?? veld.keuzes.map((k) => k.value) } : { ...rest, van, tot, stap });
    }
  }
  for (const u of uitkomsten) if ((/^UC_/i.test(u) && u !== "UC_max") || ONDERDEEL_UC.test(u)) m.voorwaarden.push({ uitkomst: u, teken: "<=", grens: 1 });
  return m;
}

/** De maatgevende UC van een blad eronder: `3.UC_max` (rekenen/varianten.ts, `groepVan`). */
const ONDERDEEL_UC = /^[A-Za-z0-9_]+\.UC_max$/;

/** De getallen die als toets tellen: UC_max eerst, dan de andere UC's in de volgorde van het blad, en per blad eronder de hoogste. */
export function toetsNamen(getallen: Record<string, number>): string[] {
  const namen = Object.keys(getallen).filter((n) => /^UC(_|$)/i.test(n) || ONDERDEEL_UC.test(n));
  return [...namen.filter((n) => n === "UC_max"), ...namen.filter((n) => n !== "UC_max")];
}

/** Zoveel decimalen voor een getal op het scherm: kleiner getal, meer decimalen. */
export function decimalenVoor(x: number): number {
  const a = Math.abs(x);
  return a >= 1000 ? 0 : a >= 10 ? 2 : a >= 1 ? 2 : 3;
}
