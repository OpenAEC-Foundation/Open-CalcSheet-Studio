import type { KostenSoort } from './types.js';

/**
 * De prijslijst van een project: de artikelen waar een regel `artikel code; hoeveelheid`
 * in een `@kosten`-blok naar verwijst (kostenBlok.ts).
 *
 * De lijst staat bij de projectgegevens en gaat als gegeven mee naar de rekenkern
 * (`EvalOpties.prijzen`). Een blad houdt zo geen eigen prijzen bij: wie een prijs in de
 * lijst verandert, verandert hem in elk blad en in elk recept dat het artikel gebruikt.
 *
 * Artikelen komen uit een prijsbibliotheek in het bestandsformaat van Open Calc Studio
 * (`leesPrijsbibliotheek`), of de gebruiker typt ze zelf. Voor een bibliotheek geldt de
 * regel van dat formaat: alleen `defaultUnitPrice` is een prijs. Een `referenceUnitPrice`
 * is een indicatie zonder bron en peildatum; die rekent niet mee tot de gebruiker hem in
 * de lijst als prijs overneemt.
 *
 * Zuiver en zonder de rekenkern: de app, de worker en de controlescripts laden dit bestand.
 */

/** Een artikel in de prijslijst. */
export interface PrijsArtikel {
  /** De code waarmee een blad naar het artikel verwijst: `NL.BOUW.B.002`. */
  code: string;
  /** Het artikel-ID in de bibliotheek, `<catalogus>:<artikel>`; een blad mag ook daarmee verwijzen. */
  id?: string;
  omschrijving: string;
  /** De eenheid in de schrijfwijze van de rekentaal: `m^3`, `kg`, `st`. */
  eenheid: string;
  /** De prijs per eenheid in euro; null zolang er geen prijs is vastgesteld. */
  prijs: number | null;
  /** Een indicatie uit de bibliotheek; telt niet als prijs. */
  indicatie?: number;
  soort: KostenSoort;
  /** Waar de prijs vandaan komt en van wanneer hij is. */
  bron?: string;
  peildatum?: string;
  /** De naam van de bibliotheek waar het artikel uit komt. */
  bibliotheek?: string;
}

const SOORT_UIT_BIBLIOTHEEK: Record<string, KostenSoort> = {
  materiaal: 'materiaal',
  arbeid: 'arbeid',
  materieel: 'materieel',
  onderaannemer: 'onderaannemer',
  overig: 'stelpost',
};
const SOORTEN = new Set<string>(Object.values(SOORT_UIT_BIBLIOTHEEK));

/** De eenheden van een bibliotheek die de rekentaal anders schrijft. Wat hier niet staat, blijft zoals het is. */
const EENHEID_UIT_BIBLIOTHEEK: Record<string, string> = {
  m1: 'm',
  m2: 'm^2',
  'm²': 'm^2',
  m3: 'm^3',
  'm³': 'm^3',
  uur: 'h',
  stuk: 'st',
};

/** De eenheid van een artikel zoals de rekentaal hem schrijft: `m3` en `m³` zijn `m^3`. */
export function eenheidUitBibliotheek(eenheid: string): string {
  const e = eenheid.trim();
  return EENHEID_UIT_BIBLIOTHEEK[e.toLowerCase()] ?? e;
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const tekst = (x: unknown): string => (typeof x === 'string' ? x.trim() : typeof x === 'number' && Number.isFinite(x) ? String(x) : '');
const prijsVan = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null);

/** Waarom een bestand geen prijsbibliotheek is. */
export type BibliotheekFout =
  /** Geen JSON. */
  | { soort: 'geenJson' }
  /** Wel JSON, maar zonder `resources`. */
  | { soort: 'geenBibliotheek' }
  /** De prijzen staan niet in euro; het kostenblok rekent in euro. */
  | { soort: 'valuta'; valuta: string }
  /** Geen enkel artikel met een code, een omschrijving en een eenheid. */
  | { soort: 'leeg' };

export type BibliotheekUitslag =
  | { ok: true; naam: string; artikelen: PrijsArtikel[]; overgeslagen: number }
  | { ok: false; fout: BibliotheekFout };

/**
 * Leest een prijsbibliotheek in het bestandsformaat van Open Calc Studio: een object met
 * `resources`, per artikel `code`, `description`, `unit`, `resourceType` en
 * `defaultUnitPrice`. `bestandsnaam` is de naam als het bestand er zelf geen heeft.
 * Een artikel zonder code, omschrijving of eenheid, met een code die al voorkwam, of met
 * een eigen valuta die geen euro is, valt weg en telt in `overgeslagen`.
 */
export function leesPrijsbibliotheek(bron: unknown, bestandsnaam = ''): BibliotheekUitslag {
  let x = bron;
  if (typeof bron === 'string') {
    try {
      x = JSON.parse(bron.replace(/^﻿/, ''));
    } catch {
      return { ok: false, fout: { soort: 'geenJson' } };
    }
  }
  if (!isObject(x) || !Array.isArray(x.resources)) return { ok: false, fout: { soort: 'geenBibliotheek' } };
  const valuta = tekst(x.currency).toUpperCase() || 'EUR';
  if (valuta !== 'EUR') return { ok: false, fout: { soort: 'valuta', valuta } };
  const naam = tekst(x.name) || tekst(x.id) || bestandsnaam.replace(/\.[^.]+$/, '');
  const catalogus = tekst(x.id) || tekst(x.name) || bestandsnaam.replace(/\.[^.]+$/, '');
  const artikelen: PrijsArtikel[] = [];
  const gezien = new Set<string>();
  let overgeslagen = 0;
  for (const r of x.resources) {
    const code = isObject(r) ? tekst(r.code) || tekst(r.id) : '';
    const omschrijving = isObject(r) ? tekst(r.description) : '';
    const eenheid = isObject(r) ? eenheidUitBibliotheek(tekst(r.unit)) : '';
    const eigenValuta = isObject(r) ? tekst(r.currency).toUpperCase() : '';
    if (!isObject(r) || !code || !omschrijving || !eenheid || gezien.has(code) || (eigenValuta && eigenValuta !== 'EUR')) {
      overgeslagen++;
      continue;
    }
    gezien.add(code);
    const artikelId = tekst(r.id) || code;
    const indicatie = prijsVan(r.referenceUnitPrice);
    const bronTekst = tekst(r.source);
    const peildatum = tekst(r.priceDate);
    artikelen.push({
      code,
      ...(catalogus ? { id: `${catalogus}:${artikelId}` } : {}),
      omschrijving,
      eenheid,
      prijs: prijsVan(r.defaultUnitPrice),
      ...(indicatie !== null ? { indicatie } : {}),
      soort: SOORT_UIT_BIBLIOTHEEK[tekst(r.resourceType).toLowerCase()] ?? 'materiaal',
      ...(bronTekst ? { bron: bronTekst } : {}),
      ...(peildatum ? { peildatum } : {}),
      ...(naam ? { bibliotheek: naam } : {}),
    });
  }
  if (artikelen.length === 0) return { ok: false, fout: { soort: 'leeg' } };
  return { ok: true, naam, artikelen, overgeslagen };
}

/**
 * De prijslijst zoals hij in de projectgegevens staat. Iets onbruikbaars valt weg; een
 * regel die nog wordt ingevuld (zonder code of eenheid) blijft staan, zodat het venster
 * hem kan tonen. De rekenkern vindt zo'n regel niet: `zoekArtikel` vraagt een code.
 */
export function leesPrijslijst(x: unknown): PrijsArtikel[] {
  if (!Array.isArray(x)) return [];
  const uit: PrijsArtikel[] = [];
  for (const r of x) {
    if (!isObject(r)) continue;
    const soort = tekst(r.soort);
    const id = tekst(r.id);
    const indicatie = prijsVan(r.indicatie);
    const bron = tekst(r.bron);
    const peildatum = tekst(r.peildatum);
    const bibliotheek = tekst(r.bibliotheek);
    uit.push({
      code: tekst(r.code),
      ...(id ? { id } : {}),
      omschrijving: tekst(r.omschrijving),
      eenheid: tekst(r.eenheid),
      prijs: prijsVan(r.prijs),
      ...(indicatie !== null ? { indicatie } : {}),
      soort: SOORTEN.has(soort) ? (soort as KostenSoort) : 'materiaal',
      ...(bron ? { bron } : {}),
      ...(peildatum ? { peildatum } : {}),
      ...(bibliotheek ? { bibliotheek } : {}),
    });
  }
  return uit;
}

/** Het artikel met deze code, of anders met dit artikel-ID. Hoofdletters tellen. */
export function zoekArtikel(lijst: readonly PrijsArtikel[] | undefined, code: string): PrijsArtikel | undefined {
  const c = code.trim();
  if (!c || !lijst) return undefined;
  return lijst.find((a) => a.code === c && a.eenheid !== '') ?? lijst.find((a) => a.id === c && a.eenheid !== '');
}

/**
 * Voegt artikelen bij de lijst. Een artikel met een code die er al staat, vervangt het
 * oude op zijn plaats: zo werkt een nieuwe versie van een bibliotheek de lijst bij. Heeft
 * het nieuwe artikel geen prijs en het oude wel, dan blijft die prijs staan, met zijn
 * bron en peildatum: een prijs die de gebruiker heeft vastgesteld, raakt niet weg.
 */
export function voegPrijzenSamen(
  lijst: readonly PrijsArtikel[],
  nieuw: readonly PrijsArtikel[],
): { lijst: PrijsArtikel[]; toegevoegd: number; bijgewerkt: number } {
  const uit = [...lijst];
  let toegevoegd = 0;
  let bijgewerkt = 0;
  for (const a of nieuw) {
    const i = uit.findIndex((b) => b.code === a.code);
    if (i === -1) {
      uit.push(a);
      toegevoegd++;
      continue;
    }
    const oud = uit[i];
    uit[i] = a.prijs === null && oud.prijs !== null
      ? { ...a, prijs: oud.prijs, ...(oud.bron ? { bron: oud.bron } : {}), ...(oud.peildatum ? { peildatum: oud.peildatum } : {}) }
      : a;
    bijgewerkt++;
  }
  return { lijst: uit, toegevoegd, bijgewerkt };
}
