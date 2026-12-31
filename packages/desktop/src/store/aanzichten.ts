/**
 * De aanzichten van een project: bewaarde blikken op de 3D-modellen (store/modellen.ts),
 * om bij een rekenblad op papier te zetten. Een aanzicht is van het project en geldt voor
 * alle rapporten; een blad noemt de aanzichten die het toont (`aanzichten` op het blad,
 * zoals `elementen`).
 *
 * Een aanzicht legt vast:
 *   • de soort: `3d` (perspectief, met de camerastand), `plattegrond` (recht van boven,
 *     orthografisch) of `aanzicht` (recht van opzij, orthografisch, met een kijkrichting);
 *   • optioneel een doos in de coördinaten van het model (meters, z omhoog): alleen wat
 *     daarbinnen valt, is te zien;
 *   • optioneel welke modellen meedoen en welke bouwlagen en categorieën uit staan.
 *
 * Hier staat ook de meetkunde die daarbij hoort (de doos om een selectie, de vlakken van
 * de doos, de stand van de camera), in gewone getallen en zonder three.js: het scherm
 * Model (model/modelKijker.ts) en het beeld op papier (model/plekbeeld.ts) gebruiken
 * dezelfde uitkomst.
 *
 * Puur en zonder imports van waarde: de controlescripts laden dit bestand in Node.
 */

/** Een punt of een richting in de coördinaten van het model: meters, z omhoog. */
export type Punt3 = [number, number, number];

/** Een doos langs de assen van het model. */
export interface Doos {
  min: Punt3;
  max: Punt3;
}

export type AanzichtSoort = "3d" | "plattegrond" | "aanzicht";
export const AANZICHT_SOORTEN: readonly AanzichtSoort[] = ["3d", "plattegrond", "aanzicht"];

/** Van welke kant een aanzicht het model bekijkt; de voorkant is de kant van −y, zoals op de kubus. */
export type Kijkrichting = "voor" | "achter" | "links" | "rechts";
export const KIJKRICHTINGEN: readonly Kijkrichting[] = ["voor", "achter", "links", "rechts"];

/** Waar de camera staat en waar hij naar kijkt. */
export interface CameraStand {
  positie: Punt3;
  doel: Punt3;
}

export interface Aanzicht {
  /** `a1`, `a2`, …: vast zolang het aanzicht in het project staat. */
  id: string;
  naam: string;
  soort: AanzichtSoort;
  /** Alleen bij `aanzicht`. */
  richting?: Kijkrichting;
  /** Alleen bij `3d`: de stand van de camera toen het aanzicht bewaard werd. */
  camera?: CameraStand;
  /** De doorsnededoos; ontbreekt als het hele model te zien is. */
  doos?: Doos;
  /** De modellen die meedoen (ids uit store/modellen.ts, of het id van een blad met een model); ontbreekt = alle modellen. */
  modellen?: string[];
  /** De bouwlagen die uit staan, op naam; de lege naam is "zonder bouwlaag". */
  lagenUit?: string[];
  /** De categorieën die uit staan (model/categorie.ts). */
  soortenUit?: string[];
  /**
   * De stijl van het beeld op papier: draadmodel, verborgen lijnen, geschaduwd (de standaard)
   * of kleuren. Komt uit de rekentekst (`weergave` onder `@aanzicht`, store/aanzichtDefinitie.ts);
   * een bewaard aanzicht legt hem nog niet vast.
   */
  weergave?: "draad" | "verborgen" | "geschaduwd" | "kleuren";
  /** De ruimten (IfcSpace) doen mee in het beeld, als doorschijnende volumes. Komt uit de rekentekst (`toon ruimten`). */
  ruimten?: boolean;
  /**
   * De doos is een snede: wat erdoor gesneden wordt, is op het snijvlak gevuld in plaats van hol.
   * Komt uit de rekentekst (`snede`); een bewaard aanzicht met een doos blijft open.
   */
  gevuld?: boolean;
  /**
   * Plattegrond en aanzicht: de halve hoogte van het beeld in meters, in plaats van de maat die
   * het kader net vult. Voor een beeld op schaal, of met ruimte voor maatlijnen eromheen
   * (store/aanzichtMaten.ts). Komt uit de rekentekst.
   */
  halveHoogte?: number;
  /**
   * Plattegrond en aanzicht: het punt in het model dat midden in het beeld staat, in plaats van
   * het midden van het kader. Zo schuift de tekening op om plaats te maken voor de maatlijnen.
   */
  midden?: Punt3;
}

/** De marge om een selectie, in meters. */
export const MARGE_SELECTIE = 0.5;
/** De marge om het hele model, in meters. */
export const MARGE_MODEL = 0.1;
/** De openingshoek van de camera van een 3D-aanzicht op papier, in graden. */
export const HOEK_3D = 35;

/** Het id van een nieuw aanzicht: het eerste nummer na het hoogste. */
export function nieuweAanzichtId(bezet: readonly string[]): string {
  let hoogste = 0;
  for (const id of bezet) {
    const m = /^a([0-9]+)$/.exec(id);
    if (m) hoogste = Math.max(hoogste, Number(m[1]));
  }
  return `a${hoogste + 1}`;
}

const eindig = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const punt3 = (x: unknown): x is Punt3 => Array.isArray(x) && x.length === 3 && x.every(eindig);
const mm = (n: number) => Math.round(n * 1000) / 1000;

/** Een doos heeft in elke richting een maat. */
export function geldigeDoos(d: Doos | null | undefined): d is Doos {
  return !!d && punt3(d.min) && punt3(d.max) && d.min.every((v, i) => v < d.max[i]);
}

function leesDoos(x: unknown): Doos | undefined {
  const d = x as Doos | undefined;
  return d && typeof d === "object" && geldigeDoos(d) ? { min: [...d.min] as Punt3, max: [...d.max] as Punt3 } : undefined;
}

function leesNamen(x: unknown): string[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const uit = [...new Set(x.filter((n): n is string => typeof n === "string"))];
  return uit.length ? uit : undefined;
}

/** De aanzichten uit een bestand of de opgeslagen staat. Wat onbruikbaar is, valt weg. */
export function leesAanzichten(x: unknown): Aanzicht[] {
  if (!Array.isArray(x)) return [];
  const uit: Aanzicht[] = [];
  for (const ruw of x) {
    if (!ruw || typeof ruw !== "object" || Array.isArray(ruw)) continue;
    const a = ruw as Partial<Record<keyof Aanzicht, unknown>>;
    if (typeof a.id !== "string" || !/^a[0-9]+$/.test(a.id) || uit.some((u) => u.id === a.id)) continue;
    const soort = AANZICHT_SOORTEN.find((s) => s === a.soort);
    if (!soort) continue;
    const aanzicht: Aanzicht = { id: a.id, naam: typeof a.naam === "string" && a.naam.trim() ? a.naam : a.id, soort };
    if (soort === "aanzicht") aanzicht.richting = KIJKRICHTINGEN.find((r) => r === a.richting) ?? "voor";
    const camera = a.camera as CameraStand | undefined;
    if (soort === "3d" && camera && typeof camera === "object" && punt3(camera.positie) && punt3(camera.doel)) {
      aanzicht.camera = { positie: [...camera.positie] as Punt3, doel: [...camera.doel] as Punt3 };
    }
    const doos = leesDoos(a.doos);
    if (doos) aanzicht.doos = doos;
    const modellen = leesNamen(a.modellen)?.filter((id) => /^(m[0-9]+|ex-[a-z0-9-]+)$/.test(id));
    if (modellen?.length) aanzicht.modellen = modellen;
    const lagenUit = leesNamen(a.lagenUit);
    if (lagenUit) aanzicht.lagenUit = lagenUit;
    const soortenUit = leesNamen(a.soortenUit);
    if (soortenUit) aanzicht.soortenUit = soortenUit;
    uit.push(aanzicht);
  }
  return uit;
}

/** De aanzichten voor het bestand en de opslag; zonder aanzichten niets. */
export function aanzichtenVoorOpslag(aanzichten: readonly Aanzicht[]): Aanzicht[] | undefined {
  return aanzichten.length ? [...aanzichten] : undefined;
}

/** De aanzichten van een blad (ids), uit een bestand of de opgeslagen staat; zonder niets. */
export function leesBladAanzichten(x: unknown): string[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const uit = [...new Set(x.filter((id): id is string => typeof id === "string" && /^a[0-9]+$/.test(id)))];
  return uit.length ? uit : undefined;
}

// ── De doos ───────────────────────────────────────────────────────────────────

/** De omhullende doos van een aantal vormen (punten x, y, z achter elkaar); zonder punten niets. */
export function grenzenVan(vormen: Iterable<{ posities: ArrayLike<number> }>): Doos | null {
  const min: Punt3 = [Infinity, Infinity, Infinity];
  const max: Punt3 = [-Infinity, -Infinity, -Infinity];
  for (const { posities } of vormen) {
    for (let i = 0; i + 2 < posities.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = posities[i + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
  }
  return min[0] <= max[0] ? { min, max } : null;
}

/** Een doos met een marge eromheen, op de millimeter. */
export function doosOm(grenzen: Doos, marge: number): Doos {
  return {
    min: grenzen.min.map((v) => mm(v - marge)) as Punt3,
    max: grenzen.max.map((v) => mm(v + marge)) as Punt3,
  };
}

/**
 * Wat een aanzicht in beeld brengt: het deel van het model binnen de doos. Zonder doos het
 * hele model; raakt de doos het model niet, dan de doos zelf.
 */
export function kaderVan(doos: Doos | undefined, grenzen: Doos | null): Doos | null {
  if (!geldigeDoos(doos)) return grenzen;
  if (!grenzen) return doos;
  const deel: Doos = {
    min: doos.min.map((v, i) => Math.max(v, grenzen.min[i])) as Punt3,
    max: doos.max.map((v, i) => Math.min(v, grenzen.max[i])) as Punt3,
  };
  return deel.min.every((v, i) => v <= deel.max[i]) ? deel : doos;
}

/**
 * De zes vlakken van een doos als [nx, ny, nz, c]: een punt p ligt binnen de doos als voor
 * elk vlak n·p + c ≥ 0.
 */
export function doosVlakken(doos: Doos): [number, number, number, number][] {
  const uit: [number, number, number, number][] = [];
  for (let k = 0; k < 3; k++) {
    const n: Punt3 = [0, 0, 0];
    n[k] = 1;
    uit.push([n[0], n[1], n[2], -doos.min[k]]);
    uit.push([-n[0], -n[1], -n[2], doos.max[k]]);
  }
  return uit;
}

/** Of een element in een aanzicht meedoet: zijn bouwlaag en zijn categorie staan aan. */
export function inAanzicht(a: Pick<Aanzicht, "lagenUit" | "soortenUit">, bouwlaag: string | undefined, categorie: string): boolean {
  return !a.lagenUit?.includes(bouwlaag ?? "") && !a.soortenUit?.includes(categorie);
}

// ── De camera ─────────────────────────────────────────────────────────────────

/** De richting van het startaanzicht van het scherm Model, van het doel naar de camera. */
const START: Punt3 = [12, -12, 10];

const lengte = (v: Punt3) => Math.hypot(v[0], v[1], v[2]);
const eenheid = (v: Punt3): Punt3 => {
  const l = lengte(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** De richting van het doel naar de camera, als eenheidsvector. */
export function kijkrichting(a: Pick<Aanzicht, "soort" | "richting" | "camera">): Punt3 {
  if (a.soort === "plattegrond") return [0, 0, 1];
  if (a.soort === "aanzicht") {
    return a.richting === "achter" ? [0, 1, 0] : a.richting === "links" ? [-1, 0, 0] : a.richting === "rechts" ? [1, 0, 0] : [0, -1, 0];
  }
  const c = a.camera;
  const v: Punt3 = c ? [c.positie[0] - c.doel[0], c.positie[1] - c.doel[1], c.positie[2] - c.doel[2]] : START;
  return eenheid(lengte(v) > 1e-9 ? v : START);
}

/** De stand van de camera van een aanzicht op papier. */
export interface Stand {
  /** Plattegrond en aanzicht: evenwijdige projectie, zonder perspectief. */
  orthografisch: boolean;
  positie: Punt3;
  doel: Punt3;
  /** Wat in het beeld boven is. */
  op: Punt3;
  /** Orthografisch: de halve hoogte van het beeld in meters. Anders 0. */
  halveHoogte: number;
  /** Perspectief: de openingshoek in graden. Anders 0. */
  hoek: number;
  /** De afstand van de camera tot het doel, en de straal van wat in beeld moet. */
  afstand: number;
  straal: number;
}

/**
 * De camera van een aanzicht voor een beeld met de verhouding breedte : hoogte, zo dat het
 * kader (kaderVan) er helemaal in past.
 *
 * Een plattegrond kijkt recht omlaag met het noorden (+y) boven. Een aanzicht kijkt
 * horizontaal met z boven. Een 3D-aanzicht houdt de kijkrichting van de bewaarde stand;
 * de afstand volgt uit het kader, zodat het beeld ook bij een andere verhouding dan het
 * scherm gevuld is.
 */
export function aanzichtStand(a: Pick<Aanzicht, "soort" | "richting" | "camera" | "halveHoogte" | "midden">, kader: Doos, verhouding: number): Stand {
  const hart: Punt3 = [(kader.min[0] + kader.max[0]) / 2, (kader.min[1] + kader.max[1]) / 2, (kader.min[2] + kader.max[2]) / 2];
  const doel: Punt3 = a.soort !== "3d" && a.midden ? a.midden : hart;
  const maat: Punt3 = [kader.max[0] - kader.min[0], kader.max[1] - kader.min[1], kader.max[2] - kader.min[2]];
  const straal = Math.max(lengte(maat) / 2, 0.01);
  const naar = kijkrichting(a);
  const op: Punt3 = a.soort === "plattegrond" ? [0, 1, 0] : [0, 0, 1];
  if (a.soort === "3d") {
    const halveHoek = (HOEK_3D / 2) * (Math.PI / 180);
    const afstand = (straal / Math.sin(Math.min(halveHoek, Math.atan(Math.tan(halveHoek) * verhouding)))) * 1.02;
    return {
      orthografisch: false, doel, op, halveHoogte: 0, hoek: HOEK_3D, afstand, straal,
      positie: [doel[0] + naar[0] * afstand, doel[1] + naar[1] * afstand, doel[2] + naar[2] * afstand],
    };
  }
  // De maat van het kader in het beeld: horizontaal en verticaal.
  const [breed, hoog] = a.soort === "plattegrond" ? [maat[0], maat[1]] : naar[0] !== 0 ? [maat[1], maat[2]] : [maat[0], maat[2]];
  const halveHoogte = a.halveHoogte && a.halveHoogte > 0 ? a.halveHoogte : Math.max(hoog / 2, breed / 2 / verhouding, 0.01) * 1.04;
  const afstand = straal * 2 + 1;
  return {
    orthografisch: true, doel, op, halveHoogte, hoek: 0, afstand, straal,
    positie: [doel[0] + naar[0] * afstand, doel[1] + naar[1] * afstand, doel[2] + naar[2] * afstand],
  };
}
