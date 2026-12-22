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
 * De bedrijfsvloer op palen: de vloerdikte, het raster en de paalmaat, met een smal bereik.
 * Elke combinatie is daar een berekening door Open FEM Studio; dit zijn er 256.
 */
const VOORSTEL: Record<string, readonly (string | OptVariabele)[]> = {
  "balklaag": ["profiel", "hoh", "sterkteklasse"],
  "voorgespannen-heipaal": ["profiel"],
  "vloer-op-palen": [
    { veld: "h", van: "200", tot: "350", stap: "50" },
    { veld: "L_x", van: "3", tot: "3.9", stap: "0.3" },
    { veld: "L_y", van: "3", tot: "3.9", stap: "0.3" },
    { veld: "paal", keuzes: ["250", "290", "320", "350"] },
  ],
};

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
    if (veld) m.variabelen.push(typeof keuze === "string" ? beginVariabele(veld, waarden[naam]) : { ...keuze });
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
