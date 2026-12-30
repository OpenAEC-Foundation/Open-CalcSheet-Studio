/**
 * Een hoofdstuk van het rapport in een blad: geen kopie van wat het rapport toonde, maar een
 * plek (`<div data-hoofdstuk="inleiding"></div>`) die bij het tonen en het afdrukken wordt
 * gevuld uit de gegevens van het rapport, met de opmaak van het rapport zelf
 * (components/rapport/afdruk/Knopen.tsx). Het invoerscherm van het blad is het formulier van
 * dat hoofdstuk (components/calc/HoofdstukBlad.tsx): wat je daar invult, staat meteen in het
 * blad, op het scherm en op papier.
 *
 * Een canvasblad (H5) heeft per blok een plek voor één stuk van het hoofdstuk
 * (`data-stuk="sneeuw"`), zodat de blokken op het canvas te verslepen blijven.
 *
 * Een blad van vóór deze opzet heeft de opmaak van het hoofdstuk letterlijk in zijn
 * rekentekst. Dat blijft werken; `alsPlekBlad` maakt er een blad met een plek van.
 *
 * Puur en zonder React: de controlescripts laden dit bestand.
 */
import { leesEenheden, schrijfEenheden, type Eenheid } from "../store/canvasBlad.ts";

/** Eén stuk van een hoofdstuk zoals het rapport het maakt: zijn html, en of het op een nieuw vel begint. */
export interface PlekStuk {
  sleutel: string;
  html: string;
  nieuwePagina: boolean;
}

/** Op een sectie van een blok in een canvasblad: dit blok begint op een nieuw vel (rapportBladSecties.ts). */
const NIEUW_VEL = "data-nieuw-vel";

/**
 * De hoofdstukken met een formulier: hun blad krijgt bij het omzetten een plek in plaats van
 * een kopie. Wat er nog niet bij staat, blijft een kopie zoals het rapport het toonde.
 */
export const HOOFDSTUKKEN_MET_FORMULIER: readonly string[] = ["inleiding", "projectgegevens", "constructie", "uitgangspunten", "belastingen", "berekeningen"];

/**
 * Het hoofdstuk met de uitwerking van rekenbladen erin (H6). Zijn plek wordt gevuld met de
 * bladen doorgerekend (components/calc/HoofdstukBlad.tsx), zodat een wijziging in een blad er
 * meteen in staat.
 */
export const BEREKENINGEN = "berekeningen";

/** Op de uitwerking van een blad in hoofdstuk Berekeningen: van welk blad (Knopen.tsx). */
export const UITWERKING_VAN = "data-uitwerking-van";

/** Op een sectie die uit de plek van een hoofdstuk komt: van welk hoofdstuk. */
export const UIT_PLEK = "data-uit-plek";

/**
 * Het hoofdstuk met een formulier van een blad: met een plek, of als letterlijke kopie van
 * vóór de plek. Null voor elk ander blad.
 */
export function hoofdstukMetFormulier(bron: string | undefined): { anker: string; letterlijk: boolean } | null {
  const plek = hoofdstukVanBlad(bron);
  if (plek) return HOOFDSTUKKEN_MET_FORMULIER.includes(plek) ? { anker: plek, letterlijk: false } : null;
  const kopie = letterlijkHoofdstuk(bron);
  return kopie && HOOFDSTUKKEN_MET_FORMULIER.includes(kopie) ? { anker: kopie, letterlijk: true } : null;
}

/**
 * Het hoofdstuk van een blad dat de opmaak van een hoofdstuk letterlijk bevat (van vóór de
 * plek): het anker van zijn kop. Null voor een blad met een plek of zonder hoofdstuk.
 */
export function letterlijkHoofdstuk(bron: string | undefined): string | null {
  if (!bron || heeftHoofdstukPlek(bron) || !bron.includes("rpa-in-blad")) return null;
  return bron.match(/<h1 class="rpa-h1[^"]*" data-inhoud="([^"]+)">/)?.[1] ?? null;
}

/**
 * Een blad met de letterlijke opmaak van een hoofdstuk als blad met een plek: de wortel van
 * het rapport (de eerste regel met `rpa-in-blad`, met de huisstijl) en daarin de plek. Een
 * blad zonder die wortel blijft zoals het is.
 */
export function alsPlekBlad(bron: string, anker: string): string {
  const open = bron.split("\n").find((r) => r.startsWith("'<div class=\"rpa-wortel rpa-in-blad\""));
  return open ? [open, `'${hoofdstukPlek(anker)}`, "'</div>"].join("\n") + "\n" : bron;
}

interface Lezer {
  parseFromString(html: string, soort: "text/html"): Document;
}

/** De html van de tekstregels van een blad: wat de rekenkern ervan neerzet. */
export function htmlVanTekstregels(bron: string): string {
  return bron.split("\n").filter((r) => r.startsWith("'")).map((r) => r.slice(1)).join("\n");
}

/** Wat er van een stuk html op papier komt: de tekst, de afbeeldingen en het aantal vellen dat het begint. */
function inhoudVan(html: string, lezer: Lezer): string {
  const doc = lezer.parseFromString(html, "text/html");
  // Zonder witruimte: de kopie heeft een regeleinde tussen twee stukken, de plek niet, en op
  // papier valt dat weg tussen twee blokken.
  const tekst = (doc.body.textContent ?? "").replace(/\s+/g, "");
  const beelden = Array.from(doc.querySelectorAll("img")).map((i) => i.getAttribute("src") ?? "");
  const secties = doc.querySelectorAll("section").length;
  return JSON.stringify([tekst, beelden, secties]);
}

/**
 * Toont een blad met de letterlijke opmaak van een hoofdstuk hetzelfde als het hoofdstuk uit
 * de gegevens van het rapport? Dezelfde tekst, dezelfde afbeeldingen, evenveel vellen. Dan
 * gaat er niets verloren als het blad een plek wordt.
 */
export function zelfdeInhoud(letterlijk: string, stukken: readonly PlekStuk[], lezer: Lezer = new DOMParser()): boolean {
  // Een getal dat het rapport uitrekent, staat in de kopie als naam voor de rekentaal ('K_FI:F2')
  // en in het hoofdstuk als getal met die naam (raster.tsx, R). Beide komen uit dezelfde
  // gegevens; vergeleken wordt de naam.
  const kopie = htmlVanTekstregels(letterlijk).replace(/'([\p{L}_][\p{L}\p{N}_]*)(?::[A-Z]\d+)?'/gu, "⟦$1⟧");
  // Zonder getal (een lege cel, "—") had de kopie geen rekenregel en staat daar de tekst zelf.
  const plek = sectiesVan(stukken).replace(/<span data-reken="([^"]+)"(?: data-format="[^"]*")?>([^<]*)<\/span>/g,
    (_heel, naam: string, tekst: string) => (/\d/.test(tekst) ? `⟦${naam}⟧` : tekst));
  return inhoudVan(kopie, lezer) === inhoudVan(plek, lezer);
}

/** Is dit een blok met de opmaak van het rapport (van een canvasblad als H5)? */
const isRapportBlok = (e: Eenheid) => e.tekst.includes("rpa-in-blad");

/**
 * Een canvasblad met de letterlijke opmaak van een hoofdstuk (H5 van vóór de plek) als
 * canvasblad met een plek per blok. De blokken met de opmaak van het rapport zijn de stukken
 * van het hoofdstuk, in volgorde (`sleutels`); ze houden hun plek op het canvas. Het blok met
 * de invoer en de rekenregels vervalt: het hoofdstuk rekent zelf, en de symbolen van 5.4 en
 * 5.5 kent elk blad al uit het rapport (belastingBronnen.ts). Een eigen blok (een lastblok)
 * blijft staan.
 */
export function alsPlekCanvas(bron: string, anker: string, sleutels: readonly string[]): string {
  const eenheden = leesEenheden(bron);
  let i = 0;
  const uit: Eenheid[] = [];
  for (const e of eenheden) {
    if (e.id === "invoer") continue;
    if (!isRapportBlok(e)) {
      uit.push(e);
      continue;
    }
    const sleutel = sleutels[i++];
    if (!sleutel) continue;
    const open = e.tekst.split("\n").find((r) => r.startsWith("'<div class=\"rpa-wortel rpa-in-blad\"")) ?? "'<div class=\"rpa-wortel rpa-in-blad\">";
    uit.push({ ...e, id: sleutel, tekst: [open, `'${hoofdstukPlek(anker, sleutel)}`, "'</div>"].join("\n") });
  }
  return schrijfEenheden(uit) + "\n";
}

/**
 * Toont een canvasblad met de letterlijke opmaak van een hoofdstuk per blok hetzelfde als de
 * stukken van het hoofdstuk? Evenveel blokken als stukken, en elk blok gelijk aan zijn stuk.
 */
export function zelfdeBlokken(bron: string, stukken: readonly PlekStuk[], lezer: Lezer = new DOMParser()): boolean {
  const blokken = leesEenheden(bron).filter(isRapportBlok);
  return blokken.length === stukken.length && blokken.every((b, i) => zelfdeInhoud(b.tekst, [{ ...stukken[i], nieuwePagina: true }], lezer));
}

/** De plek van een hoofdstuk, of van één stuk ervan (een blok van een canvasblad). */
export function hoofdstukPlek(anker: string, stuk?: string): string {
  return `<div data-hoofdstuk="${anker}"${stuk ? ` data-stuk="${stuk}"` : ""}></div>`;
}

const PLEK_RE = /<div data-hoofdstuk="([^"]+)"(?: data-stuk="([^"]*)")?><\/div>/g;

/** De plekken in een tekst, in volgorde. */
export function plekkenIn(tekst: string | undefined): { anker: string; stuk?: string }[] {
  return [...(tekst ?? "").matchAll(PLEK_RE)].map((m) => ({ anker: m[1], ...(m[2] ? { stuk: m[2] } : {}) }));
}

/** Heeft dit blad een plek voor een hoofdstuk? */
export const heeftHoofdstukPlek = (bron: string | undefined) => !!bron && bron.includes("<div data-hoofdstuk=");

/** Het hoofdstuk van een blad met een plek, of null. */
export function hoofdstukVanBlad(bron: string | undefined): string | null {
  return plekkenIn(bron)[0]?.anker ?? null;
}

/**
 * De stukken van een hoofdstuk in secties, zoals het rapport ze zet (RapportAfdruk.tsx): het
 * eerste stuk begint een sectie, en elk stuk dat op een nieuw vel hoort ook.
 */
export function sectiesVan(stukken: readonly PlekStuk[]): string {
  const secties: string[][] = [];
  stukken.forEach((s, i) => {
    if (i === 0 || s.nieuwePagina) secties.push([]);
    secties[secties.length - 1].push(s.html);
  });
  return secties.map((s) => `<section class="rpa-sectie">${s.join("")}</section>`).join("");
}

/**
 * Eén stuk als blok van een canvasblad: een eigen sectie, met `data-nieuw-vel` als het in
 * het rapport op een nieuw vel begint (WANDEN van 5.5). Het eerste stuk van het hoofdstuk
 * begint het vel van het blad al.
 */
export function blokVan(stukken: readonly PlekStuk[], sleutel: string): string {
  const i = stukken.findIndex((s) => s.sleutel === sleutel);
  if (i < 0) return "";
  const s = stukken[i];
  return `<section class="rpa-sectie"${s.nieuwePagina && i > 0 ? ` ${NIEUW_VEL}` : ""}>${s.html}</section>`;
}

/** Per hoofdstuk de blokken die een eigen plek hebben, en het laatste daarvan. */
export type Blokken = ReadonlyMap<string, { stukken: ReadonlySet<string>; laatste: string }>;

/**
 * De blokken van de canvasbladen: welke stukken een eigen plek hebben, per hoofdstuk. Uit de
 * rekentekst van alle bladen samen, zodat een blok dat los wordt getekend (op het scherm
 * tekent elk blok apart) weet wat de andere blokken al tonen.
 */
export function blokkenVan(bronnen: readonly (string | undefined)[]): Blokken {
  const uit = new Map<string, { stukken: Set<string>; laatste: string }>();
  for (const bron of bronnen) {
    for (const p of plekkenIn(bron)) {
      if (!p.stuk) continue;
      const b = uit.get(p.anker) ?? { stukken: new Set<string>(), laatste: "" };
      b.stukken.add(p.stuk);
      b.laatste = p.stuk;
      uit.set(p.anker, b);
    }
  }
  return uit;
}

/**
 * Vult de plekken in `html` met de stukken van hun hoofdstuk. Een hoofdstuk dat het rapport
 * niet (meer) heeft, laat een lege plek achter. De stukken van een canvasblad die geen eigen
 * blok hebben (een groep die er later bij kwam), komen achter het laatste blok van het blad.
 * `blokken`: wat alle blokken samen tonen (blokkenVan); zonder: alleen wat in `html` staat.
 */
export function vulHoofdstukPlekken(
  html: string,
  stukkenVan: (anker: string) => readonly PlekStuk[] | undefined,
  blokken: Blokken = blokkenVan([html]),
): string {
  if (!heeftHoofdstukPlek(html)) return html;
  return html.replace(PLEK_RE, (_heel, anker: string, stuk: string | undefined) => {
    const stukken = stukkenVan(anker) ?? [];
    // H6 gevuld: zijn secties dragen het hoofdstuk, zodat bijlage A alleen de bladen met hun
    // uitwerking hier (UITWERKING_VAN) overslaat, en niet elk blad met een paragraaf.
    if (!stuk && anker === BEREKENINGEN) return sectiesVan(stukken).replace(/<section class="rpa-sectie">/g, `<section class="rpa-sectie" ${UIT_PLEK}="${anker}">`);
    if (!stuk) return sectiesVan(stukken);
    let uit = blokVan(stukken, stuk);
    const b = blokken.get(anker);
    if (b?.laatste === stuk) {
      for (const s of stukken) if (!b.stukken.has(s.sleutel)) uit += blokVan(stukken, s.sleutel);
    }
    return uit;
  });
}
