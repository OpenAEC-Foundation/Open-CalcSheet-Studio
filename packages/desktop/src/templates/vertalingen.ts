import {
  bronNaBewerking,
  uitvoerBron,
  vertaalStuk,
  vertaalTerug,
  vertaalVoorCode,
  type BladVertaling,
  type UitvoerBron,
} from "../components/calc/uitvoerTaal.ts";
import { balklaagEn } from "./balklaag.en.ts";
import { rekentaalDemoEn } from "./rekentaal-demo.en.ts";
import { doorsnedeSpanningenEn } from "./doorsnede-spanningen.en.ts";
import { liggerEn } from "./ligger.en.ts";
import { tweepaalspoerEn } from "./tweepaalspoer.en.ts";
import { meerpaalspoerEn } from "./meerpaalspoer.en.ts";
import { laplengteEn } from "./laplengte.en.ts";
import { voorgespannenHeipaalEn } from "./voorgespannen-heipaal.en.ts";
import { vloerOpPalenEn } from "./vloer-op-palen.en.ts";
import { ponsEn } from "./pons.en.ts";
import { vloerPonsEn } from "./vloer-pons.en.ts";
import { vloerPaalEn } from "./vloer-paal.en.ts";
import { liggerDwarskrachtEn } from "./ligger-dwarskracht.en.ts";
import { kolomvoetplaatEn } from "./kolomvoetplaat.en.ts";
import { kopplaatMomentEn } from "./kopplaat-moment.en.ts";
import { hoeklassenEn } from "./hoeklassen.en.ts";
import { trekstaafBoutenEn } from "./trekstaaf-bouten.en.ts";
import { staalDoorsnedeEn } from "./staal-doorsnede.en.ts";
import { hulpmiddelenEn, hulpmiddelenLt } from "./hulpmiddelen/vertaling.ts";

export { bronNaBewerking };

/**
 * Welke vertaling hoort bij een bladtekst. De koppeling loopt via de kop van het blad,
 * net als bij de parametrische beelden (designerKeuze.tsx). De bron is Nederlands: in
 * die taal is er niets te vertalen.
 */
const ENGELS: BladVertaling[] = [liggerEn, balklaagEn, tweepaalspoerEn, meerpaalspoerEn, laplengteEn, doorsnedeSpanningenEn, rekentaalDemoEn, voorgespannenHeipaalEn, vloerOpPalenEn, vloerPonsEn, vloerPaalEn, ponsEn, liggerDwarskrachtEn, kolomvoetplaatEn, kopplaatMomentEn, trekstaafBoutenEn, hoeklassenEn, staalDoorsnedeEn, ...hulpmiddelenEn];

/**
 * De bladen met een tabel in nog een taal, per taalcode. Een blad zonder tabel in die taal
 * staat er in het Engels: de eigen tabel gaat voor, daarna de Engelse.
 */
const EIGEN_TAAL: Readonly<Record<string, readonly BladVertaling[]>> = { lt: hulpmiddelenLt };

const ALLE: readonly BladVertaling[] = [...ENGELS, ...Object.values(EIGEN_TAAL).flat()];

const inNederlands = (taal: string | undefined) => !taal || taal.startsWith("nl");

const taalCode = (taal: string | undefined) => (taal ?? "").slice(0, 2).toLowerCase();

/** De tabel van dit blad in deze taal, ook als de kop in de tab Code is aangepast. */
function tabelVan(bron: string, taal: string | undefined): BladVertaling | null {
  const tabellen = [...(EIGEN_TAAL[taalCode(taal)] ?? []), ...ENGELS];
  return tabellen.find((v) => bron.includes(v.marker) || bron.includes(v.markerVertaald)) ?? null;
}

export function vertalingVoor(bron: string, taal: string | undefined): BladVertaling | null {
  return inNederlands(taal) ? null : tabelVan(bron, taal);
}

/** De tabel als dit blad helemaal vertaald is: het heeft de vertaalde kop, en niet de kop van de bron. */
function helemaalVertaald(bron: string): BladVertaling | null {
  return ALLE.find((v) => bron.includes(v.markerVertaald) && !bron.includes(v.kenmerkBron ?? v.marker)) ?? null;
}

/**
 * De tekst om door te rekenen voor de uitvoer in deze taal, met de weergavenamen. In de
 * taal van de bron blijft een gewoon blad precies zoals het is.
 */
export function bronVoorUitvoer(bron: string, taal: string | undefined): UitvoerBron {
  if (inNederlands(taal)) {
    const v = helemaalVertaald(bron);
    return { bron: v ? vertaalTerug(bron, v) : bron };
  }
  const v = vertalingVoor(bron, taal);
  // De taal van de tabel: een blad zonder eigen tabel in deze taal staat er in het Engels.
  const eigen = v !== null && (EIGEN_TAAL[taalCode(taal)] ?? []).includes(v);
  return uitvoerBron(bron, v, eigen ? taalCode(taal) : "en");
}

/**
 * De bladtekst zoals de tab Code hem in deze taal toont. De bron zelf verandert niet: de
 * rekenversie, Bladen bijwerken, de invoer en de beelden blijven die lezen.
 */
export function codeInTaal(bron: string, taal: string | undefined): string {
  if (inNederlands(taal)) {
    const v = helemaalVertaald(bron);
    return v ? vertaalTerug(bron, v) : bron;
  }
  const v = tabelVan(bron, taal);
  return v ? vertaalVoorCode(bron, v) : bron;
}

/** De kop van een module in de vertaling, bij het herkenningspunt van zijn beeld. */
const KOP_VERTAALD: Readonly<Record<string, string>> = {
  Balklaag: "Timber joist floor",
  "Ligger van hout of staal": "Timber or steel beam",
  Tweepaalspoer: "Two-pile cap",
  "Poer op drie of vier palen": "Cap on three or four piles",
  "Spanningen in een doorsnede": "Section stresses",
};

/**
 * Hoort deze bladtekst bij het beeld met dit herkenningspunt? Ook als de kop in de vertaling is aangepast.
 * Een blad met een eigen tekening om in te typen heeft dat beeld niet nodig: een blad "Balklaag plat dak" van
 * een component is niet de module Balklaag.
 */
export function hoortBij(bron: string, marker: string): boolean {
  if (bron.includes('data-invoer="')) return false;
  if (bron.includes(marker)) return true;
  const vertaald = KOP_VERTAALD[marker];
  return vertaald !== undefined && bron.includes(vertaald);
}

/** Eén stukje tekst uit een blad in deze taal, voor een venster dat het blad zelf leest (KostenVenster.tsx). */
export function tekstInTaal(bron: string, taal: string | undefined, tekst: string): string {
  const v = vertalingVoor(bron, taal);
  return v ? vertaalStuk(tekst, v) : tekst;
}

/** De naam zoals hij in de uitvoer staat, voor wat een beeld over een invoer zegt. */
export function weergaveNaamVoor(bron: string, taal: string | undefined, naam: string): string {
  return vertalingVoor(bron, taal)?.namen[naam] ?? naam;
}
