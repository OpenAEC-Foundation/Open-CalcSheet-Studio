/**
 * Hulp bij het optimalisatiemodel in de tab Varianten: een eerste model uit het blad, en
 * getallen zoals het scherm ze toont. Zuiver, zonder React.
 */
import { leegModel, type Dimensie, type OptModel, type OptVariabele } from "../../../../rekenen/optimalisatie.ts";
import type { Controle } from "../../../../rekenen/narekenen.ts";
import type { Invoerveld } from "../../bladVersie.ts";
import type { Opbouwdeel } from "./reeksen.ts";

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
 * wat de paalkern doorrekent; alleen de HSP-paal niet: die heeft geen verbrede kop, dus zijn maat
 * bepaalt ook de pons en het rekenmodel.
 */
const VOORSTEL: Record<string, readonly (string | OptVariabele)[]> = {
  "balklaag": ["profiel", "hoh", "sterkteklasse"],
  "voorgespannen-heipaal": ["profiel"],
  "vloer-op-palen": [
    { veld: "h", van: "250", tot: "350", stap: "25" },
    { veld: "L_x", van: "3", tot: "4.8", stap: "0.3" },
    { veld: "L_y", gelijk: "L_x" },
    { veld: "paaltype", keuzes: ["1", "2", "3", "4", "5", "6", "7"] },
    { veld: "paal_h", keuzes: ["180", "220", "273"] },
    { veld: "ponskop", keuzes: ["0", "1"] },
    { veld: "b_k", van: "800", tot: "1600", stap: "200" },
    { veld: "t_k", van: "350", tot: "600", stap: "50" },
    { veld: "ponswap", keuzes: ["0", "1"], binnen: true },
    { veld: "ø_o", keuzes: ["8", "10", "12", "16", "20"], binnen: true },
    { veld: "s_o", keuzes: ["100", "125", "150", "175", "200"], binnen: true },
    { veld: "ø_b", keuzes: ["8", "10", "12", "16", "20"], binnen: true },
    { veld: "s_b", keuzes: ["100", "125", "150", "175", "200"], binnen: true },
    { veld: "ø_bb", keuzes: ["8", "10", "12", "16", "20"], binnen: true },
    { veld: "s_bb", keuzes: ["100", "125", "150", "175", "200"], binnen: true },
    { veld: "betonklasse", keuzes: ["20", "25"] },
  ],
};

/** Een maat van de wapening die uit een vaste lijst komt: de staafdiameter of de hart-op-hart-afstand, in mm. */
export interface Staafmaat { standaard: readonly string[]; begin: readonly string[] }
export const DIAMETER: Staafmaat = { standaard: ["8", "10", "12", "14", "16", "20"], begin: ["8", "10", "12", "16", "20"] };
export const AFSTAND: Staafmaat = { standaard: ["75", "100", "125", "150", "175", "200", "250"], begin: ["100", "125", "150", "175", "200"] };
/** De wapeningslagen van een module: het veld van de diameter en dat van de afstand. */
const LAGEN: Record<string, readonly { diameter: string; afstand: string }[]> = {
  "vloer-op-palen": [["ø_o", "s_o"], ["ø_b", "s_b"], ["ø_bb", "s_bb"], ["ø_bs", "s_bs"]].map(([diameter, afstand]) => ({ diameter, afstand })),
};
export const laagVan = (templateId: string | undefined, veld: string) => LAGEN[templateId ?? ""]?.find((l) => l.diameter === veld || l.afstand === veld);
export const staafmaatVan = (templateId: string | undefined, veld: string): Staafmaat | undefined => {
  const l = laagVan(templateId, veld);
  return l && (l.diameter === veld ? DIAMETER : AFSTAND);
};
/** De wapening in mm² per meter bij diameter `d` en afstand `s`, beide in mm. */
export const wapeningVan = (d: number, s: number) => ((Math.PI * d ** 2) / 4) * (1000 / s);

/** De groepen waarin de ontwerpvariabelen van een module staan, met hun velden en een icoon uit de sprite `rapport`. */
export interface VeldGroep { id: string; icoon: string; velden: readonly string[] }
const GROEPEN: Record<string, readonly VeldGroep[]> = {
  "vloer-op-palen": [
    { id: "vloerdikte", icoon: "onderdeel.vloer", velden: ["h"] },
    { id: "raster", icoon: "onderdeel.raster", velden: ["L_x", "L_y", "a_r"] },
    { id: "paal", icoon: "onderdeel.paal", velden: ["paaltype", "paal", "paal_v", "paal_s", "paal_a", "paal_h", "paal_b", "paal_ho", "houtklasse", "t_bw", "z_bron", "z_opg", "d_kop"] },
    { id: "ponskop", icoon: "onderdeel.pons", velden: ["ponskop", "b_k", "t_k", "ponswap"] },
    { id: "onder", icoon: "onderdeel.wapeningonder", velden: ["ø_o", "s_o", "ø_bs", "s_bs"] },
    { id: "boven", icoon: "onderdeel.wapeningboven", velden: ["ø_b", "s_b", "ø_bb", "s_bb"] },
    { id: "beton", icoon: "onderdeel.doorsnede", velden: ["betonklasse", "c_nom"] },
  ],
};
export const groepenVan = (templateId: string | undefined): readonly VeldGroep[] => GROEPEN[templateId ?? ""] ?? [];

/** Uitkomsten die bij een ontwerp horen maar geen variabele zijn: wat het blad zelf kiest. Het eerste getal dat er is, telt. */
const AFGELEID: Record<string, readonly { id: string; namen: readonly string[]; eenheid: string }[]> = {
  "vloer-op-palen": [
    { id: "kosten", namen: ["K"], eenheid: "€/m²" },
    { id: "co2", namen: ["CO2"], eenheid: "kg/m²" },
    { id: "beton", namen: ["V_b"], eenheid: "m³/m²" },
    { id: "wapening", namen: ["M_w"], eenheid: "kg/m²" },
    { id: "paalmaat", namen: ["b_p", "d_pl"], eenheid: "mm" },
    { id: "puntniveau", namen: ["z_punt"], eenheid: "m NAP" },
    { id: "paallengte", namen: ["L_adv"], eenheid: "m" },
    { id: "paalbelasting", namen: ["R_p", "R_paal"], eenheid: "kN" },
    { id: "draagvermogen", namen: ["R_cd"], eenheid: "kN" },
  ],
};
/** De doelen die een module met een klik aanbiedt, met de eenheid per m² vloer. */
export type DoelSoort = "kosten" | "beton" | "wapening" | "co2";
const DOELEN: Record<string, readonly { id: DoelSoort; uitkomst: string; eenheid: string }[]> = {
  "vloer-op-palen": [
    { id: "kosten", uitkomst: "K", eenheid: "€/m²" },
    { id: "beton", uitkomst: "V_b", eenheid: "m³/m²" },
    { id: "wapening", uitkomst: "M_w", eenheid: "kg/m²" },
    { id: "co2", uitkomst: "CO2", eenheid: "kg/m²" },
  ],
};
export const doelenVan = (templateId: string | undefined) => DOELEN[templateId ?? ""] ?? [];
/** Bij een ander hoofddoel dan de kosten wint van gelijke ontwerpen de goedkoopste. */
export function metKostenErna(m: OptModel, uitkomsten: readonly string[]): OptModel {
  const [hoofd, ...rest] = m.doelen;
  return hoofd && hoofd.uitkomst !== "K" && uitkomsten.includes("K") ? { ...m, doelen: [{ ...hoofd, daarna: "K" }, ...rest] } : m;
}

/** De toetsen van een module in de volgorde van haar samenvatting; ook die het blad alleen in de tabel toont. */
const TOETSEN: Record<string, readonly string[]> = {
  "vloer-op-palen": ["UC_max", "UC_pt", "UC_bt", "UC_w", "UC_o", "UC_b", "UC_pk", "UC_p0", "UC_pons", "UC_Rcd", "UC_sch", "UC_ht", "UC_fnl", "UC_σs", "UC_zf", "UC_Amin", "UC_krimp"],
};
/** De getallen van een blad met zijn toetsen erbij; een toets die niet meedoet staat op nul. */
export function metToetsen(templateId: string | undefined, getallen: Record<string, number>, ucs: Record<string, number>): Record<string, number> {
  const namen = TOETSEN[templateId ?? ""];
  return namen ? { ...Object.fromEntries(namen.filter((n) => ucs[n] !== undefined).map((n) => [n, ucs[n]])), ...getallen } : getallen;
}

/**
 * De controle die te zwaar is voor elke stap van het zoeken: daarmee rekent *Optimaliseren* na
 * afloop de beste ontwerpen na. De bedrijfsvloer: gescheurd beton met de gekozen wapening.
 */
const CONTROLE: Record<string, Controle> = {
  "vloer-op-palen": { veld: "krachtsverdeling", waarde: "1", uit: "0", bewijs: "UC_fnl" },
};
export const controleVan = (templateId: string | undefined): Controle | undefined => CONTROLE[templateId ?? ""];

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
  // Met een tweede doel valt niets meer af op prijs: bij een duur rekenmodel (binnenste variabelen) blijft CO₂ een uitkomst.
  const duur = gekozen.some((k) => typeof k !== "string" && k.binnen);
  if (co2 && co2 !== kosten && !(kosten && duur)) m.doelen.push({ uitkomst: co2, richting: "min" });
  for (const keuze of gekozen) {
    const naam = typeof keuze === "string" ? keuze : keuze.veld;
    const veld = velden.find((v) => v.naam === naam);
    if (!veld) continue;
    if (typeof keuze === "string") m.variabelen.push(beginVariabele(veld, waarden[naam]));
    else if (keuze.gelijk) m.variabelen.push({ ...keuze });
    else {
      // Het voorstel mag voor een keuzelijst en voor een getal gelden: alleen wat bij het veld past.
      const { keuzes, van, tot, stap, ...rest } = keuze;
      m.variabelen.push(veld.soort === "keuze" ? { ...rest, keuzes: keuzes ?? veld.keuzes.map((k) => k.value) } : { ...rest, ...(keuzes && van === undefined ? { keuzes } : { van, tot, stap }) });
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

/**
 * Een keuze die *Optimaliseren* per waarde apart doorzoekt, zoals het paaltype: elk type krijgt
 * zijn eigen beste ontwerp en zijn eigen verloop. Een lichte paal (HSP, hout) draagt te weinig
 * voor het gewone raster; daar loopt het bereik van `fijner.veld` van `fijner.van` tot het begin
 * van het bereik uit het model, met dezelfde stap.
 */
export interface PerKeuze { veld: string; fijner?: { veld: string; keuzes: readonly string[]; van: number } }
const PER_KEUZE: Record<string, PerKeuze> = {
  "vloer-op-palen": { veld: "paaltype", fijner: { veld: "L_x", keuzes: ["5", "7"], van: 1.2 } },
};
export const perKeuzeVan = (templateId: string | undefined): PerKeuze | undefined => PER_KEUZE[templateId ?? ""];

/** De variabelen als alleen keuze `w` van `veld` meedoet, met het kleinere raster als die keuze dat vraagt. */
export function variabelenPer(model: OptModel, per: PerKeuze | undefined, veld: string, w: string): OptVariabele[] {
  const f = per?.veld === veld && per.fijner?.keuzes.includes(w) ? per.fijner : undefined;
  return model.variabelen.map((v) => {
    if (v.veld === veld) return { ...v, keuzes: [w] };
    const van = getal(v.van);
    return f && v.veld === f.veld && van > f.van ? { ...v, van: String(f.van), tot: v.van } : v;
  });
}

/** De assen over alle delen van een zoektocht: van elk veld alle waarden die ergens meedoen, een getal op volgorde. */
export function alleDimensies(basis: readonly Dimensie[], delen: readonly (readonly Dimensie[])[]): Dimensie[] {
  return basis.map((d) => {
    const extra = delen.flatMap((x) => x.find((y) => y.veld === d.veld)?.waarden ?? []);
    const waarden = [...new Set([...d.waarden, ...extra])];
    return waarden.length === d.waarden.length ? d : { ...d, waarden: waarden.every((w) => Number.isFinite(getal(w))) ? waarden.sort((a, b) => getal(a) - getal(b)) : waarden };
  });
}

/** Waaruit een uitkomst bestaat, met de namen uit het blad: `K_1` is de eerste post van de begroting. */
const OPBOUW: Record<string, readonly { id: string; uitkomst: string; delen: readonly Opbouwdeel[] }[]> = {
  "vloer-op-palen": [
    { id: "kosten", uitkomst: "K", delen: [
      { id: "paal", namen: ["K_5", "K_7"] },
      { id: "stelling", namen: ["K_6"] },
      { id: "ponskop", namen: ["K_8", "K_9", "K_10", "K_11", "K_12", "K_13"] },
      { id: "wapening", namen: ["K_3", "K_4"] },
      { id: "beton", namen: ["K_1", "K_2"] },
    ] },
    { id: "co2", uitkomst: "CO2", delen: [
      { id: "paal", namen: ["E_pl"] },
      { id: "ponskop", namen: ["E_kp"] },
      { id: "wapening", namen: ["E_wp"] },
      { id: "beton", namen: ["E_bt"] },
    ] },
  ],
};
export const opbouwSoorten = (templateId: string | undefined) => OPBOUW[templateId ?? ""] ?? [];
