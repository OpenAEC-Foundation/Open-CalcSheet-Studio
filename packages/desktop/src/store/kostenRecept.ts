import { browserVoorkeur } from "../werkplek/werkplek.ts";
import { KOSTEN_START_RE, KOSTENSOORTEN, leesKostenBlok, leesKostenKop, schrijfKostenBlok, type KostenBlok, type KostenRegel, type KostenSoort } from "@ifc-calc/core";

/**
 * Het recept van een `@kosten`-blok: de posten met hun hoeveelheid als formule uit het blad,
 * hun eenheid en hun prijs. Het venster Kosten (components/calc/KostenVenster.tsx) leest het
 * blok uit de bladtekst, laat de posten bewerken en schrijft het blok terug. Een recept is
 * ook los te bewaren, om het in een ander blad of project te laden.
 *
 * Puur en zonder React: scripts/check-kosten-venster.mjs laadt dit bestand in Node.
 */

/** Waar een blok in de bladtekst staat: de regels van `@kosten …` tot en met `@end`. */
export interface KostenPlek {
  /** De eerste en de laatste regel, vanaf 0. */
  begin: number;
  eind: number;
  /** De inspringing van de kop; elke regel van het blok krijgt haar terug. */
  inspringing: string;
  blok: KostenBlok;
}

const regelsVan = (bron: string) => bron.split(/\r?\n/);
const eindeVan = (bron: string) => (bron.includes("\r\n") ? "\r\n" : "\n");

/** Het blok met dit symbool in de bladtekst, of niets. */
export function vindKostenBlok(bron: string, symbool: string): KostenPlek | null {
  const regels = regelsVan(bron);
  for (let i = 0; i < regels.length; i++) {
    const t = regels[i].trim();
    if (!KOSTEN_START_RE.test(t) || leesKostenKop(t).symbool !== symbool) continue;
    let eind = i + 1;
    while (eind < regels.length && !/^@end\s*$/.test(regels[eind].trim())) eind++;
    if (eind >= regels.length) return null;
    return { begin: i, eind, inspringing: /^\s*/.exec(regels[i])![0], blok: leesKostenBlok(regels.slice(i, eind + 1)) };
  }
  return null;
}

/** De symbolen van alle blokken in de bladtekst, in volgorde. */
export function kostenSymbolen(bron: string): string[] {
  return regelsVan(bron)
    .map((r) => r.trim())
    .filter((t) => KOSTEN_START_RE.test(t))
    .map((t) => leesKostenKop(t).symbool)
    .filter(Boolean);
}

/** De bladtekst met de posten van dit blok vervangen. De rest van het blad blijft letter voor letter staan. */
export function zetKostenBlok(bron: string, symbool: string, deel: { naam?: string; regels: readonly KostenRegel[] }): string {
  const plek = vindKostenBlok(bron, symbool);
  if (!plek) return bron;
  const regels = regelsVan(bron);
  const nieuw = schrijfKostenBlok({ symbool, naam: deel.naam ?? plek.blok.naam, regels: [...deel.regels] })
    .split("\n")
    .map((r) => plek.inspringing + r);
  return [...regels.slice(0, plek.begin), ...nieuw, ...regels.slice(plek.eind + 1)].join(eindeVan(bron));
}

/** Een nieuw blok onderaan het blad, met een symbool dat nog vrij is. */
export function voegKostenBlokToe(bron: string, naam: string): { bron: string; symbool: string } {
  const bezet = new Set(kostenSymbolen(bron));
  let symbool = "K";
  for (let n = 2; bezet.has(symbool) || new RegExp(`^\\s*${symbool}\\s*=`, "m").test(bron); n++) symbool = `K_${n}`;
  const blok = schrijfKostenBlok({ symbool, naam, regels: [] });
  const einde = eindeVan(bron);
  const kaal = bron.replace(/\s+$/, "");
  return { bron: `${kaal}${kaal ? einde + einde : ""}${blok.split("\n").join(einde)}${einde}`, symbool };
}

/** Een lege post: de gebruiker vult hem in. */
export const legePost = (): KostenRegel => ({ omschrijving: "", hoeveelheid: "1", eenheid: "st", prijs: "0", soort: "materiaal" });
/** Een post uit de prijslijst van het project. */
export const artikelPost = (code: string): KostenRegel => ({ omschrijving: "", hoeveelheid: "1", eenheid: "", prijs: "", soort: "materiaal", artikel: code });

/** Is een post af genoeg om in het blad te zetten? Een halve regel maakt het hele blok ongeldig. */
export function postIsAf(r: KostenRegel): boolean {
  if (r.artikel !== undefined) return r.artikel.trim() !== "" && r.hoeveelheid.trim() !== "";
  return r.omschrijving.trim() !== "" && r.hoeveelheid.trim() !== "" && r.eenheid.trim() !== "" && r.prijs.trim() !== "";
}

// ── Bewaarde recepten ──────────────────────────────────────────────────

/** Een bewaard recept: een naam en de posten. De namen in de formules horen bij het blad waar het vandaan komt. */
export interface KostenRecept {
  naam: string;
  /** De naam van het blok waar het recept uit kwam, als omschrijving. */
  blok: string;
  regels: KostenRegel[];
}

export const RECEPTEN_SLEUTEL = "ocss.kostenrecepten";

function leesRegel(x: unknown): KostenRegel | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const tekst = (v: unknown) => (typeof v === "string" ? v : "");
  const soort = (KOSTENSOORTEN as readonly string[]).includes(tekst(o.soort)) ? (o.soort as KostenSoort) : "materiaal";
  const regel: KostenRegel = { omschrijving: tekst(o.omschrijving), hoeveelheid: tekst(o.hoeveelheid), eenheid: tekst(o.eenheid), prijs: tekst(o.prijs), soort };
  if (typeof o.artikel === "string") regel.artikel = o.artikel;
  return regel;
}

/** De bewaarde recepten uit een opgeslagen tekst; wat niet klopt, valt weg. */
export function leesRecepten(tekst: string | null | undefined): KostenRecept[] {
  if (!tekst) return [];
  let x: unknown;
  try {
    x = JSON.parse(tekst);
  } catch {
    return [];
  }
  if (!Array.isArray(x)) return [];
  const uit: KostenRecept[] = [];
  for (const r of x) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (typeof o.naam !== "string" || !o.naam.trim() || !Array.isArray(o.regels)) continue;
    uit.push({ naam: o.naam.trim(), blok: typeof o.blok === "string" ? o.blok : "", regels: o.regels.map(leesRegel).filter((p): p is KostenRegel => p !== null) });
  }
  return uit;
}

/** De lijst met dit recept erin; een recept met dezelfde naam wordt vervangen. Op naam gesorteerd. */
export function metRecept(lijst: readonly KostenRecept[], recept: KostenRecept): KostenRecept[] {
  return [...lijst.filter((r) => r.naam !== recept.naam), recept].sort((a, b) => a.naam.localeCompare(b.naam));
}

export const zonderRecept = (lijst: readonly KostenRecept[], naam: string): KostenRecept[] => lijst.filter((r) => r.naam !== naam);

/** De recepten van deze computer, als voorkeur van de app (browserVoorkeur). Zonder opslag is de lijst leeg. */
export function bewaardeRecepten(): KostenRecept[] {
  try {
    return leesRecepten(browserVoorkeur.lees(RECEPTEN_SLEUTEL));
  } catch {
    return [];
  }
}

export function bewaarRecepten(lijst: readonly KostenRecept[]): void {
  try {
    browserVoorkeur.bewaar(RECEPTEN_SLEUTEL, JSON.stringify(lijst));
  } catch {
    /* geen opslag: het recept blijft in het blad staan */
  }
}
