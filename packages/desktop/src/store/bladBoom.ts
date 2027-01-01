/**
 * Lagen in het project: een blad kan onder een ander blad hangen (`Exemplaar.ouder`, het
 * kenmerk van het blad erboven). Zo staat een dakkapel als één onderdeel in het project, met
 * daaronder de balklaag, de slaper en de gording, en daaronder de toets per balk.
 *
 * De lagen zeggen alleen waar een blad staat. Wat het blad overneemt, staat in zijn invoer
 * (`#2.L_b`, rekenen/verwijzingen.ts). De lijst van het project blijft plat en staat op
 * volgorde: een blad met alles eronder direct erachter.
 *
 * Een component (`Component`) is een module van meer bladen, in één keer ingevoegd. In de
 * invoer van een deel verwijst `@sleutel.naam` naar een ander deel; bij het invoegen wordt dat
 * het kenmerk dat het blad dan krijgt. Los van de store, zodat de controles het in Node laden.
 */

export interface InBoom {
  ref?: string;
  ouder?: string;
}

/** Een deel van een component: één blad. */
export interface ComponentDeel {
  sleutel: string;
  naam: { nl: string; en: string };
  /** De sleutel van het deel erboven; ontbreekt bij het bovenste blad. */
  ouder?: string;
  blad: string;
  waarden?: Record<string, string>;
  /** Wat dit onderdeel doet en hoe het is getoetst: de toelichting in hoofdstuk Berekeningen. */
  toelichting?: { nl: string; en: string };
}

export interface Component {
  delen: ComponentDeel[];
}

const SLEUTEL = /^[a-z][a-z0-9_]*$/;

/** Wat er mis is met een component uit een bestand; null als hij klopt. */
export function componentFout(x: unknown): string | null {
  const delen = (x as Component | null)?.delen;
  if (!Array.isArray(delen) || delen.length === 0) return "delen ontbreekt";
  const gezien = new Set<string>();
  for (const [i, d] of delen.entries()) {
    if (!d || typeof d.sleutel !== "string" || !SLEUTEL.test(d.sleutel) || gezien.has(d.sleutel)) return `deel ${i + 1}: sleutel`;
    if (typeof d.blad !== "string" || !d.blad.trim()) return `${d.sleutel}: blad`;
    if (typeof d.naam?.nl !== "string" || typeof d.naam?.en !== "string") return `${d.sleutel}: naam`;
    // Het bovenste blad eerst, en elk deel na het deel erboven.
    if (i === 0 ? d.ouder !== undefined : !d.ouder || !gezien.has(d.ouder)) return `${d.sleutel}: ouder`;
    if (d.toelichting && (typeof d.toelichting.nl !== "string" || typeof d.toelichting.en !== "string")) return `${d.sleutel}: toelichting`;
    if (d.waarden && (typeof d.waarden !== "object" || Object.values(d.waarden).some((w) => typeof w !== "string"))) return `${d.sleutel}: waarden`;
    gezien.add(d.sleutel);
  }
  for (const d of delen) {
    for (const w of Object.values(d.waarden ?? {})) {
      const m = w.match(/^@([a-z0-9_]+)\./);
      if (m && !gezien.has(m[1])) return `${d.sleutel}: @${m[1]}`;
    }
  }
  return null;
}

/** Het eerste vrije nummer voor een kenmerk (bladRefs.ts). */
export function volgendKenmerk(bladen: readonly InBoom[]): number {
  return bladen.reduce((h, b) => (Number.isInteger(Number(b.ref)) ? Math.max(h, Number(b.ref)) : h), 0) + 1;
}

/** De invoer van een deel, met elke `@sleutel.naam` als verwijzing naar het kenmerk van dat blad. */
export function waardenMetKenmerken(waarden: Record<string, string> | undefined, refs: ReadonlyMap<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(waarden ?? {}).map(([k, w]) =>
    [k, w.replace(/@([a-z0-9_]+)\.(?=[\p{L}_])/gu, (heel, s: string) => (refs.has(s) ? `#${refs.get(s)}.` : heel))]));
}

/** Het aantal lagen boven een blad; 0 voor een blad zonder ouder, of met een ouder die er niet (meer) is. */
export function laagVan<T extends InBoom>(bladen: readonly T[], blad: T): number {
  return padVan(bladen, blad).length;
}

/** De bladen boven een blad, het bovenste eerst. */
export function padVan<T extends InBoom>(bladen: readonly T[], blad: T): T[] {
  const pad: T[] = [];
  let nu: T | undefined = blad;
  while (nu?.ouder) {
    const ref: string = nu.ouder;
    nu = bladen.find((b) => b.ref === ref);
    if (!nu || nu === blad || pad.includes(nu)) break;
    pad.unshift(nu);
  }
  return pad;
}

/** Het blad direct boven een blad; null op de bovenste laag. */
export function ouderVan<T extends InBoom>(bladen: readonly T[], blad: T): T | null {
  const pad = padVan(bladen, blad);
  return pad[pad.length - 1] ?? null;
}

/** Alles wat onder een blad hangt, op volgorde van de lijst; zonder het blad zelf. */
export function onder<T extends InBoom>(bladen: readonly T[], blad: T): T[] {
  return blad.ref ? bladen.filter((b) => b !== blad && padVan(bladen, b).includes(blad)) : [];
}

/** Zet de lijst op volgorde: elk blad met alles eronder direct erachter. Dezelfde lijst als het al klopt. */
export function opBoomvolgorde<T extends InBoom>(bladen: T[]): T[] {
  if (!bladen.some((b) => b.ouder)) return bladen;
  const uit: T[] = [];
  const zet = (ouder: T | null) => {
    for (const b of bladen) {
      if (uit.includes(b) || ouderVan(bladen, b) !== ouder) continue;
      uit.push(b);
      zet(b);
    }
  };
  zet(null);
  // Een kring van ouders hoort niet te bestaan; zo'n blad blijft gewoon staan.
  for (const b of bladen) if (!uit.includes(b)) uit.push(b);
  return uit.every((b, i) => b === bladen[i]) ? bladen : uit;
}

/** Een blad, met alles eronder, één plek omhoog of omlaag tussen de bladen van dezelfde laag. */
export function verplaatsInBoom<T extends InBoom>(bladen: T[], blad: T, richting: -1 | 1): T[] {
  const ouder = ouderVan(bladen, blad);
  const broers = bladen.filter((b) => ouderVan(bladen, b) === ouder);
  const ander = broers[broers.indexOf(blad) + richting];
  if (!ander) return bladen;
  const blok = [blad, ...onder(bladen, blad)];
  const rest = bladen.filter((b) => !blok.includes(b));
  const naast = rest.indexOf(ander) + (richting < 0 ? 0 : onder(bladen, ander).length + 1);
  return [...rest.slice(0, naast), ...blok, ...rest.slice(naast)];
}

/** De verwijzingen `#oud.` in een tekst naar de nieuwe kenmerken, voor een kopie van een groep. */
export function metNieuweKenmerken(tekst: string, refs: ReadonlyMap<string, string>): string {
  return tekst.replace(/#([A-Za-z0-9_]+)\.(?=[\p{L}_'])/gu, (heel, r: string) => (refs.has(r) ? `#${refs.get(r)}.` : heel));
}
