/**
 * De beelden van een rekenblad: een eigen verzameling per blad, op naam, die mee het
 * projectbestand in gaat (docs/projectmodel.md, `openaec::calcsheet::blad::beelden`). Een beeld komt
 * uit Open FEM Studio (`@fembeeld`, femBeeldBlok.ts), van de API (`sheet_set_image`) of
 * van de gebruiker.
 *
 *   beeld("vl_mxx")          het beeld op deze plek, met zijn onderschrift
 *   beeld("vl_mxx"; 120)     even breed als 120 mm op papier
 *
 * Net als de afbeeldingen van een Markdown-blad (desktop: store/markdownBlad.ts) staat
 * elk beeld als data-URL in het blad: zo blijft het projectbestand overdraagbaar. De
 * rekenkern kent de beelden niet. Een regel `beeld(…)` wordt een figuur met de naam in
 * een data-attribuut en een nette melding als inhoud; de app vult de figuur met het beeld
 * uit het blad (`vulBladBeelden`), op het scherm en op papier, net als de bronvermelding
 * van `@bron`. Ontbreekt het beeld, dan blijft de melding staan: het blad rekent gewoon.
 *
 * Uitvoer van de kern
 * -------------------
 *   <figure class="calc-blad-beeld" data-beeld="vl_mxx" data-breedte="120">
 *     <p class="calc-blad-beeld-melding">Beeld "vl_mxx" ontbreekt.</p></figure>
 */

/** Waar een beeld vandaan kwam. */
export type BladBeeldBron = 'fem-studio' | 'api' | 'gebruiker';
export const BLAD_BEELD_BRONNEN: readonly BladBeeldBron[] = ['fem-studio', 'api', 'gebruiker'];

/** Eén beeld van een blad. */
export interface BladBeeld {
  /** Het beeld als data-URL met base64: `data:image/png;base64,…`. */
  data: string;
  /** Het onderschrift. */
  titel?: string;
  bron: BladBeeldBron;
  /**
   * De sleutel van wat het beeld maakte: bij een beeld uit FEM Studio de hash van het
   * model, de combinaties en de view (femBeeldBlok.ts). Verschilt hij van de sleutel van
   * nu, dan is het beeld verouderd.
   */
  sleutel?: string;
  /** Wanneer het beeld erbij kwam (ISO 8601). */
  datum: string;
  /** De versie van Open FEM Studio die het beeld maakte. */
  versie?: string;
  /** De maat in pixels, als die bekend is. */
  breedtePx?: number;
  hoogtePx?: number;
}

/** Ten hoogste zo groot per beeld: het projectbestand groeit met elk beeld mee. */
export const BLAD_BEELD_MAX_BYTES = 8 * 1024 * 1024;
/** Ten hoogste zoveel beelden per blad. */
export const BLAD_BEELD_MAX_AANTAL = 64;
/** De soorten die een blad aanneemt. */
export const BLAD_BEELD_MIMES = ['image/png', 'image/jpeg', 'image/svg+xml'] as const;
export type BladBeeldMime = (typeof BLAD_BEELD_MIMES)[number];

/** Een naam van een beeld: zoals een naam in de rekentaal, ten hoogste 64 tekens. */
export const BLAD_BEELD_NAAM = /^[\p{L}_][\p{L}\p{N}_]{0,63}$/u;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Het begin van een base64-tekst als bytes (zonder Buffer of atob: ook in de rekenworker). */
function base64Begin(b64: string, maxBytes: number): Uint8Array {
  const tekens = b64.slice(0, Math.ceil((maxBytes * 4) / 3 / 4) * 4).replace(/=+$/, '');
  const uit: number[] = [];
  let buf = 0;
  let bits = 0;
  for (const c of tekens) {
    const v = B64.indexOf(c);
    if (v < 0) break;
    buf = (buf << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      uit.push((buf >> bits) & 0xff);
    }
  }
  return Uint8Array.from(uit);
}

/** Bytes als tekst, teken voor teken (latin-1), in stukken: een spread van miljoenen argumenten past niet. */
function alsTekst(bytes: Uint8Array): string {
  let uit = '';
  for (let i = 0; i < bytes.length; i += 8192) uit += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return uit;
}

/** Het aantal bytes achter een base64-tekst. */
export function base64Grootte(b64: string): number {
  const schoon = b64.replace(/\s+/g, '');
  const vulling = schoon.endsWith('==') ? 2 : schoon.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((schoon.length * 3) / 4) - vulling);
}

/** Wat de bytes zijn, aan hun begin; niet aan wat erbij staat. */
export function beeldSoort(b64: string): BladBeeldMime | null {
  const kop = base64Begin(b64, 1024);
  if (kop.length >= 8 && kop[0] === 0x89 && kop[1] === 0x50 && kop[2] === 0x4e && kop[3] === 0x47) return 'image/png';
  if (kop.length >= 3 && kop[0] === 0xff && kop[1] === 0xd8 && kop[2] === 0xff) return 'image/jpeg';
  const tekst = alsTekst(kop).replace(/^﻿|^\xEF\xBB\xBF/, '');
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(tekst)) return 'image/svg+xml';
  return null;
}

export type BladBeeldData = { data: string; mime: BladBeeldMime; bytes: number } | { fout: string };

/**
 * Maakt van base64 of een data-URL met base64 de data-URL van een beeld, met de
 * controles: een PNG, JPEG of SVG (aan de bytes), niet groter dan `max`, en een SVG
 * zonder script. De melding is Engels: hij gaat naar de API.
 */
export function maakBeeldData(invoer: string, max = BLAD_BEELD_MAX_BYTES): BladBeeldData {
  let b64 = invoer.trim();
  let gegeven: string | null = null;
  const m = /^data:([^;,]*)((?:;[^;,]*)*),/i.exec(b64);
  if (m) {
    if (!/;base64/i.test(m[2])) return { fout: 'A data URL must be base64 encoded (data:image/png;base64,…).' };
    gegeven = m[1].toLowerCase();
    b64 = b64.slice(m[0].length);
  }
  b64 = b64.replace(/\s+/g, '');
  if (!b64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return { fout: 'The image is not valid base64.' };
  const bytes = base64Grootte(b64);
  if (bytes > max) return { fout: `The image is ${(bytes / 1048576).toFixed(1)} MB; at most ${Math.round(max / 1048576)} MB per image.` };
  const mime = beeldSoort(b64);
  if (!mime) return { fout: `Only PNG, JPEG and SVG images are accepted${gegeven ? ` (got ${gegeven})` : ''}.` };
  if (gegeven && gegeven !== mime && !(gegeven === 'image/jpg' && mime === 'image/jpeg')) {
    return { fout: `The data URL says ${gegeven}, but the bytes are ${mime}.` };
  }
  if (mime === 'image/svg+xml') {
    const tekst = alsTekst(base64Begin(b64, bytes));
    if (/<script\b|<foreignObject\b|\son[a-z]+\s*=/i.test(tekst)) return { fout: 'An SVG image must not contain scripts or event handlers.' };
  }
  return { data: `data:${mime};base64,${b64}`, mime, bytes };
}

/** Een data-URL zoals een blad hem bewaart; alleen die komt als `src` in de uitwerking. */
const DATA_URL = /^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/;

/** De soort en de grootte van een bewaard beeld. */
export function beeldInfo(data: string): { mime: string; bytes: number } {
  const m = /^data:([^;,]+);base64,/.exec(data);
  return { mime: m?.[1] ?? '', bytes: m ? base64Grootte(data.slice(m[0].length)) : 0 };
}

const tekstVan = (x: unknown) => (typeof x === 'string' ? x : undefined);
const geheel = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x > 0 && x < 100000 ? x : undefined);

/**
 * De beelden uit een bestand of de opgeslagen staat van de app, nagelezen: alleen een
 * geldige naam met een data-URL van een PNG, JPEG of SVG. Wat niet klopt, valt weg;
 * niets over: undefined.
 */
export function leesBladBeelden(x: unknown): Record<string, BladBeeld> | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const paren: [string, unknown][] = Array.isArray(x)
    ? x.map((b) => [tekstVan((b as { naam?: unknown })?.naam) ?? '', b])
    : Object.entries(x);
  const uit: Record<string, BladBeeld> = {};
  for (const [naam, b] of paren) {
    if (!BLAD_BEELD_NAAM.test(naam) || !b || typeof b !== 'object') continue;
    const r = b as Partial<Record<keyof BladBeeld, unknown>>;
    const data = tekstVan(r.data);
    if (!data || !DATA_URL.test(data)) continue;
    const bron = BLAD_BEELD_BRONNEN.includes(r.bron as BladBeeldBron) ? (r.bron as BladBeeldBron) : 'gebruiker';
    const beeld: BladBeeld = { data, bron, datum: tekstVan(r.datum) ?? '' };
    const titel = tekstVan(r.titel);
    if (titel) beeld.titel = titel;
    const sleutel = tekstVan(r.sleutel);
    if (sleutel) beeld.sleutel = sleutel;
    const versie = tekstVan(r.versie);
    if (versie) beeld.versie = versie;
    const bp = geheel(r.breedtePx);
    const hp = geheel(r.hoogtePx);
    if (bp) beeld.breedtePx = bp;
    if (hp) beeld.hoogtePx = hp;
    uit[naam] = beeld;
    if (Object.keys(uit).length >= BLAD_BEELD_MAX_AANTAL) break;
  }
  return Object.keys(uit).length ? uit : undefined;
}

/** De beelden als lijst voor het projectbestand, op naam gesorteerd. */
export function bladBeeldenVoorBestand(beelden: Record<string, BladBeeld> | undefined): (BladBeeld & { naam: string })[] | undefined {
  if (!beelden) return undefined;
  const lijst = Object.keys(beelden).sort().map((naam) => ({ naam, ...beelden[naam] }));
  return lijst.length ? lijst : undefined;
}

// ── De regel `beeld("naam" [; breedte])` ─────────────────────────────────────

/** `beeld("naam")`, `beeld("naam"; 120)` of `beeld("naam"; 120 mm)`; Engels `image(…)`. */
export const BEELD_RE = /^(?:beeld|image)\s*\(\s*"([^"]*)"\s*(?:[;,]\s*([^)]*?)\s*)?\)\s*$/i;

/** De kleinste en grootste breedte op papier, in mm: dezelfde grenzen als `@aanzicht`. */
export const BEELD_BREEDTE = { min: 30, max: 180 } as const;

export interface BeeldRegel {
  naam: string;
  /** In mm, of null voor de breedte van de tekst. */
  breedte: number | null;
  /** Wat er niet klopt aan de regel. */
  fout?: string;
}

/** Leest wat tussen de haakjes staat. */
export function leesBeeldRegel(naam: string, breedte: string | undefined): BeeldRegel {
  const n = naam.trim();
  if (!BLAD_BEELD_NAAM.test(n)) return { naam: n, breedte: null, fout: `"${n}" is geen naam van een beeld` };
  if (breedte === undefined || breedte.trim() === '') return { naam: n, breedte: null };
  const b = /^(\d+(?:[.,]\d+)?)\s*(mm|cm)?$/i.exec(breedte.trim());
  if (!b) return { naam: n, breedte: null, fout: `de breedte "${breedte.trim()}" is geen getal in mm` };
  const mm = Number(b[1].replace(',', '.')) * (b[2]?.toLowerCase() === 'cm' ? 10 : 1);
  return { naam: n, breedte: Math.min(BEELD_BREEDTE.max, Math.max(BEELD_BREEDTE.min, mm)) };
}

const WOORDEN = {
  nl: {
    ontbreekt: (n: string) => `Beeld "${n}" ontbreekt.`,
    fout: (t: string) => `beeld(): ${t}.`,
    verouderd: 'Verouderd beeld: het model is veranderd sinds dit beeld is gemaakt.',
    wacht: 'Wordt opgehaald uit Open FEM Studio…',
    door: (versie?: string) => `Open FEM Studio${versie ? ` ${versie}` : ''}`,
  },
  en: {
    ontbreekt: (n: string) => `Image "${n}" is missing.`,
    fout: (t: string) => `image(): ${t}.`,
    verouderd: 'Outdated image: the model has changed since this image was made.',
    wacht: 'Being fetched from Open FEM Studio…',
    door: (versie?: string) => `Open FEM Studio${versie ? ` ${versie}` : ''}`,
  },
} as const;

export const beeldTaal = (taal: string | undefined) => (taal?.toLowerCase().startsWith('en') ? 'en' : 'nl');
export const beeldWoorden = (taal: string | undefined) => WOORDEN[beeldTaal(taal)];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ontsnap = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export interface BeeldPlek {
  naam: string;
  breedte?: number | null;
  /** De sleutel van nu (een `@fembeeld`-blok); verschilt die van het beeld, dan is het verouderd. */
  sleutel?: string;
  /** Het onderschrift van nu, in de taal van het blad; anders dat van het beeld. */
  titel?: string;
}

/** De figuur die de app vult; met de melding dat het beeld ontbreekt, tot het er is. */
export function beeldPlekHtml(p: BeeldPlek, taal: string | undefined): string {
  const attr = [
    `data-beeld="${esc(p.naam)}"`,
    p.breedte ? `data-breedte="${p.breedte}"` : '',
    p.sleutel ? `data-sleutel="${esc(p.sleutel)}"` : '',
    p.titel ? `data-titel="${esc(p.titel)}"` : '',
  ].filter(Boolean).join(' ');
  return `<figure class="calc-blad-beeld calc-blad-beeld-leeg" ${attr}><p class="calc-blad-beeld-melding">${esc(beeldWoorden(taal).ontbreekt(p.naam))}</p></figure>`;
}

/** De html van een regel `beeld(…)`; een fout in de regel wordt een melding op het blad. */
export function beeldRegelHtml(r: BeeldRegel, taal: string | undefined): string {
  if (r.fout) return `<p class="calc-blad-beeld-melding">${esc(beeldWoorden(taal).fout(r.fout))}</p>`;
  return beeldPlekHtml({ naam: r.naam, breedte: r.breedte }, taal);
}

/** Wat de app per sleutel van een view weet terwijl hij ophaalt: onderweg, of wat er misging. */
export type BeeldMelding = { soort: 'wacht' } | { soort: 'fout'; tekst: string };

export interface VulOpties {
  taal?: string;
  /** Per sleutel: het beeld is onderweg, of het ophalen mislukte. */
  meldingen?: Record<string, BeeldMelding>;
}

const FIGUUR_RE = /<figure class="calc-blad-beeld[^"]*"((?:\s+data-[a-z]+="[^"]*")*)\s*>[\s\S]*?<\/figure>/g;
const SLEUTELS_RE = /<span class="calc-fembeeld-sleutels" data-sleutels="([^"]*)"><\/span>/g;

/** De onderschriften van nu uit de `@fembeeld`-blokken in de uitwerking, per naam: in de taal van het blad. */
function titelsVan(html: string): Map<string, string> {
  const uit = new Map<string, string>();
  for (const m of html.matchAll(/<figure class="calc-blad-beeld[^"]*" data-beeld="([^"]*)"[^>]*? data-titel="([^"]*)"/g)) {
    if (!uit.has(ontsnap(m[1]))) uit.set(ontsnap(m[1]), ontsnap(m[2]));
  }
  return uit;
}

/** De sleutels van nu uit de `@fembeeld`-blokken in de uitwerking, per naam. */
function sleutelsVan(html: string): Map<string, string> {
  const uit = new Map<string, string>();
  for (const m of html.matchAll(SLEUTELS_RE)) {
    for (const paar of ontsnap(m[1]).split(/\s+/)) {
      const i = paar.lastIndexOf('=');
      if (i > 0) uit.set(paar.slice(0, i), paar.slice(i + 1));
    }
  }
  return uit;
}

/**
 * Vult de figuren van `beeld(…)` en `@fembeeld` in een uitwerking met de beelden van het
 * blad: het beeld, het onderschrift, en of het verouderd is. Puur: de app roept het aan
 * na het opschonen van de uitwerking (het beeld is dan al nagelezen: alleen een data-URL
 * van een PNG, JPEG of SVG komt als `src` in de pagina).
 */
export function vulBladBeelden(html: string, beelden: Record<string, BladBeeld> | undefined, opties: VulOpties = {}): string {
  if (!html.includes('calc-blad-beeld')) return html;
  const w = beeldWoorden(opties.taal);
  const nu = sleutelsVan(html);
  const titels = titelsVan(html);
  return html.replace(FIGUUR_RE, (geheel, attrs: string) => {
    const a = Object.fromEntries([...attrs.matchAll(/data-([a-z]+)="([^"]*)"/g)].map((x) => [x[1], ontsnap(x[2])]));
    const naam = a.beeld ?? '';
    if (!naam) return geheel;
    const sleutel = a.sleutel || nu.get(naam);
    const b = beelden?.[naam];
    const melding = sleutel ? opties.meldingen?.[sleutel] : undefined;
    const meldingHtml = melding
      ? `<p class="calc-blad-beeld-melding${melding.soort === 'wacht' ? ' calc-blad-beeld-wacht' : ''} alleen-scherm">${esc(melding.soort === 'wacht' ? w.wacht : melding.tekst)}</p>`
      : '';
    const breedte = a.breedte && /^\d+(\.\d+)?$/.test(a.breedte) ? Number(a.breedte) : null;
    const data = `data-beeld="${esc(naam)}"${breedte ? ` data-breedte="${breedte}"` : ''}${sleutel ? ` data-sleutel="${esc(sleutel)}"` : ''}`;
    if (!b || !DATA_URL.test(b.data)) {
      return `<figure class="calc-blad-beeld calc-blad-beeld-leeg" ${data}>${melding?.soort === 'wacht' ? '' : `<p class="calc-blad-beeld-melding">${esc(w.ontbreekt(naam))}</p>`}${meldingHtml}</figure>`;
    }
    const verouderd = !!sleutel && b.sleutel !== sleutel && b.bron === 'fem-studio';
    const titel = a.titel || titels.get(naam) || b.titel || naam;
    const stijl = breedte ? `width:${breedte}mm;max-width:100%` : 'max-width:100%';
    const herkomst = b.bron === 'fem-studio' ? ` <span class="calc-blad-beeld-herkomst">(${esc(w.door(b.versie))})</span>` : '';
    return `<figure class="calc-blad-beeld${verouderd ? ' calc-blad-beeld-verouderd' : ''}" ${data}>`
      + `<img src="${b.data}" alt="${esc(titel)}" style="${stijl}" />`
      + `<figcaption>${esc(titel)}${herkomst}</figcaption>`
      + (verouderd ? `<p class="calc-blad-beeld-melding">${esc(w.verouderd)}</p>` : '')
      + `${meldingHtml}</figure>`;
  });
}

/** De opmaak, bij de andere blokken in renderer.ts. */
export const BLAD_BEELD_CSS = `
.calc-blad-beeld { margin: 6px 0 10px; break-inside: avoid; page-break-inside: avoid; }
.calc-blad-beeld img { display: block; height: auto; }
.calc-blad-beeld figcaption { font-size: 0.9em; color: #374151; margin-top: 2px; }
.calc-blad-beeld-herkomst { color: #6b7280; }
.calc-blad-beeld-melding { color: #b45309; font-style: italic; margin: 2px 0; }
.calc-blad-beeld-wacht { color: #6b7280; }
.calc-blad-beeld-verouderd img { opacity: 0.75; outline: 2px dashed #f59e0b; }
.calc-fembeeld-sleutels { display: none; }
`;
