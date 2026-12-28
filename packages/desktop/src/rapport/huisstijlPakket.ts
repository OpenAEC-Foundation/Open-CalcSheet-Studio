/**
 * Een huisstijl als los pakket: één map per bureau, met kleuren, letters, briefpapier en de
 * plaats van de teksten op omslag, colofon en bijlagenblad. De app kent geen enkel bureau;
 * alles wat een rapport van een bureau maakt, komt uit zo'n pakket.
 *
 * Het formaat is dat van de rapportserver (tenants/<slug>/), zodat één pakket overal werkt:
 *
 *   brand.yaml                    naam, kleuren, letters, adres
 *   fonts/*.ttf|otf
 *   stationery/*.pdf|png          het briefpapier
 *   templates/cover.yaml          de omslag: foto, laag eroverheen, titel
 *   templates/colofon.yaml        het colofon: achtergrond, titel, velden
 *   templates/standaard.yaml      een gewone pagina: achtergrond, marges, paginanummer
 *   templates/bijlage.yaml        het blad voor de bijlagen
 *
 * Maten staan in punten. Dit bestand is puur: het tekenen van een pdf gebeurt via `beeld`.
 */
import { leesYaml, type Yaml } from "./miniYaml.ts";
import type { BureauProfiel } from "./model.ts";

/** Waar een tekst staat: x van links en y (grondlijn) van boven, in punten. */
export interface Tekstplek {
  x: number;
  y: number;
  pt: number;
  kleur: string;
  /** Naam van een letter uit `letters`; leeg als het pakket het bestand niet heeft. */
  letter: string;
  /** Zonder bestand: de terugvalletter vet of cursief, zoals de naam van de letter zegt (LetterBold). */
  vet?: true;
  cursief?: true;
  /** Zonder eigen letter: de familie voor koppen (`families.kop`) in plaats van die voor tekst. */
  kop?: true;
}

/** Een tekst die altijd op het vel staat, zoals de naam van het bureau op een omslag zonder logo. */
export type VasteTekst = Tekstplek & { tekst: string };

export interface Huisstijlpakket {
  versie: 1;
  slug: string;
  naam: string;
  /** De regel met het adres, uit brand.yaml. */
  adres: string;
  /** Het logo als data-URL, voor waar geen briefpapier ligt (een tekening). Ontbreekt in een pakket van vóór dit veld. */
  logo?: string;
  /** Het logo voor op wit papier, als het pakket daar een eigen versie van heeft. */
  logoLicht?: string;
  /** De naam van de gewone letter zoals een tekstverwerker hem kent. */
  letternaam?: string;
  kleuren: { hoofd: string; accent: string; tekst: string; kop2: string; tabelkop: string; tabelkoptekst: string; lijn: string };
  /** Naam → data-URL. */
  letters: Record<string, string>;
  gewoon: string;
  vet: string;
  cursief: string;
  /** De letter van de koppen, als het pakket die apart noemt (styles.Heading1); anders de gewone. */
  kopletter?: string;
  /** Zonder eigen letterbestanden: de families van de computer of de app, voor tekst en voor koppen. */
  families?: { gewoon: string; kop: string };
  omslag?: {
    foto?: { x: number; y: number; b: number; h: number };
    laag: string;
    titel?: Tekstplek;
    ondertitel?: Tekstplek;
    /** Zonder foto van het gebouw blijft de laag zichtbaar, in plaats van een vlak in de accentkleur. */
    alleenMetFoto?: true;
    vast?: VasteTekst[];
  };
  colofon?: {
    achtergrond: string;
    titel?: Tekstplek;
    ondertitel?: Tekstplek;
    velden: { sleutel: string; plek: Tekstplek }[];
    nummer?: Tekstplek;
    /** Zonder vaste velden op het briefpapier: alle documentgegevens als tabel op deze plek, in punten. */
    tabel?: { x: number; y: number; breedte: number };
  };
  pagina: {
    achtergrond: string;
    marge: { links: number; rechts: number; boven: number; onder: number };
    nummer?: Tekstplek;
    /** De kop en de voet als template (rapport/kopVoet.ts), als het briefpapier ze niet draagt. */
    kop?: string;
    voet?: string;
  };
  bijlage?: { achtergrond: string; nummer?: Tekstplek; titel?: Tekstplek };
  achterblad: string;
  achterVast?: VasteTekst[];
}

/** De bestanden van een pakket: pad binnen de map → inhoud. */
export type Pakketbestanden = Map<string, Uint8Array>;

/** Maakt van een bestand (pdf, png, jpg, svg) een data-URL van een afbeelding. */
export type MaakBeeld = (pad: string, inhoud: Uint8Array) => Promise<string>;

export const A4_PT = { b: 595.28, h: 841.89 } as const;

type Los = { [k: string]: Yaml };
const obj = (x: Yaml | undefined): Los => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
const num = (x: Yaml | undefined): number | undefined => (typeof x === "number" ? x : undefined);
const str = (x: Yaml | undefined): string => (typeof x === "string" ? x : typeof x === "number" ? String(x) : "");
const KLEUR = /^#[0-9a-f]{6}$/i;
/** Een kleur, ook als verwijzing naar brand.yaml ("$colors.primary"). */
const kleur = (x: Yaml | undefined, anders: string, merk: Los = {}): string => {
  const s = str(x);
  const v = s.startsWith("$colors.") ? str(merk[s.slice(8)]) : s;
  return KLEUR.test(v) ? v.toLowerCase() : anders;
};

/** Letter-Vet.otf en LetterVet zijn dezelfde letter. */
const letterSleutel = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function naarBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

function plek(x: Yaml | undefined, letter: string, kl: string, merk: Los): Tekstplek | undefined {
  const o = obj(x);
  const px = num(o.x);
  const pt = num(o.size) ?? 10;
  // y_td is de bovenkant van de tekst, van boven; y_bl de grondlijn, van de onderkant.
  const y = num(o.y_td) !== undefined ? num(o.y_td)! + pt * 0.8 : (num(o.y_bl) !== undefined ? A4_PT.h - num(o.y_bl)! : undefined);
  if (px === undefined || y === undefined) return undefined;
  return { x: px, y, pt, kleur: kleur(o.color, kl, merk), letter: str(o.font) || letter };
}

/**
 * De bestanden van een map op hun plek binnen het pakket: alles onder de map waar brand.yaml
 * in staat. Zo mag je de bedrijfsmap kiezen, of een map erboven met één bedrijf erin.
 */
export function pakketWortel(bestanden: Pakketbestanden): Pakketbestanden {
  const paden = [...bestanden.keys()].map((p) => p.replace(/\\/g, "/"));
  const merken = paden.filter((p) => /(^|\/)brand\.yaml$/i.test(p)).sort((a, b) => a.split("/").length - b.split("/").length);
  if (merken.length === 0) throw new Error("geenBrand");
  if (merken.length > 1 && merken[0].split("/").length === merken[1].split("/").length) throw new Error("meerBureaus");
  const basis = merken[0].slice(0, merken[0].length - "brand.yaml".length);
  const uit: Pakketbestanden = new Map();
  for (const [p, d] of bestanden) {
    const q = p.replace(/\\/g, "/");
    if (q.startsWith(basis)) uit.set(q.slice(basis.length), d);
  }
  return uit;
}

export async function leesHuisstijlpakket(bron: Pakketbestanden, beeld: MaakBeeld): Promise<Huisstijlpakket> {
  const bestanden = pakketWortel(bron);
  const tekst = (pad: string) => { const b = bestanden.get(pad); return b ? new TextDecoder().decode(b) : ""; };
  const yaml = (pad: string): Los => {
    const t = tekst(pad);
    if (!t) return {};
    try {
      return obj(leesYaml(t));
    } catch (e) {
      throw new Error(`${pad}: ${(e as Error).message}`);
    }
  };
  const merk = yaml("brand.yaml");
  const b = obj(merk.brand);
  const k = obj(merk.colors);
  const f = obj(merk.fonts);
  const naam = str(b.name);
  if (!naam) throw new Error("geenNaam");
  const slug = (str(b.slug) || naam).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  // Letters: elke naam die in het pakket wordt gebruikt, bij het bestand met die naam.
  const letters: Record<string, string> = {};
  const perSleutel = new Map<string, string>();
  for (const pad of bestanden.keys()) {
    const m = /^fonts\/([^/]+)\.(otf|ttf|woff2?)$/i.exec(pad);
    if (m && (!perSleutel.has(letterSleutel(m[1])) || /otf|woff/i.test(m[2]))) perSleutel.set(letterSleutel(m[1]), pad);
  }
  for (const [naamLetter, pad] of Object.entries(obj(merk.font_files))) if (typeof pad === "string" && bestanden.has(pad)) {
    // Ligt er ook een otf: die. Een browser is strenger op een letter dan een pdf-maker, en een omgezette ttf valt vaak af.
    const otf = pad.replace(/ttf$/i, "otf");
    perSleutel.set(letterSleutel(naamLetter), bestanden.has(otf) ? otf : pad);
  }
  const gebruik = (n: string): string => {
    const pad = perSleutel.get(letterSleutel(n));
    if (!n || !pad) return "";
    const sleutel = letterSleutel(n);
    letters[sleutel] ??= `data:font/${/ttf$/i.test(pad) ? "ttf" : /otf$/i.test(pad) ? "otf" : "woff2"};base64,${naarBase64(bestanden.get(pad)!)}`;
    return sleutel;
  };
  const gewoon = gebruik(str(f.body));
  const vet = gebruik(str(f.heading)) || gewoon;
  // De rol noemt een letter voor koppen, maar het bestand is er niet.
  const vetMist = !!str(f.heading) && !gebruik(str(f.heading));
  const cursief = gebruik(str(f.italic)) || gewoon;

  const kopletter = gebruik(str(obj(obj(merk.styles).Heading1).fontName));

  const kleuren: Huisstijlpakket["kleuren"] = {
    // De kleur van de koppen als het pakket die noemt: een felle merkkleur is niet altijd de kopkleur.
    hoofd: kleur(obj(obj(merk.styles).Heading1).textColor, kleur(k.primary, "#1f3a5f"), k),
    accent: kleur(k.secondary, "#2f7d6d"),
    tekst: kleur(k.text, "#1f2937"),
    kop2: kleur(k.text_accent, kleur(k.secondary, "#2f7d6d")),
    tabelkop: kleur(k.table_header_bg, kleur(k.primary, "#1f3a5f")),
    tabelkoptekst: kleur(k.table_header_text, "#ffffff"),
    lijn: kleur(k.separator, "#d5d9dd"),
  };
  const opPlek = (x: Yaml | undefined, letter: string, kop = false): Tekstplek | undefined => {
    const p = plek(x, letter, kleuren.hoofd, k);
    if (!p) return undefined;
    const eigen = gebruik(p.letter);
    // De letter is genoemd maar zit niet in het pakket: de terugvalletter, in het gewicht dat de naam zegt.
    const mist = !eigen && (!!p.letter || !letter);
    return {
      ...p,
      letter: eigen || letter,
      ...(mist && (/bold|black|heavy|medium|semi|vet/i.test(p.letter) || (!p.letter && kop && vetMist)) ? { vet: true as const } : {}),
      ...(mist && /italic|oblique|cursief/i.test(p.letter) ? { cursief: true as const } : {}),
    };
  };
  const papier = async (bestand: string): Promise<string> => {
    if (!bestand) return "";
    const pad = bestanden.has(`stationery/${bestand}`) ? `stationery/${bestand}` : bestanden.has(bestand) ? bestand : "";
    return pad ? beeld(pad, bestanden.get(pad)!) : "";
  };

  const cover = yaml("templates/cover.yaml");
  const colofon = yaml("templates/colofon.yaml");
  const gewone = yaml("templates/standaard.yaml");
  const bijlage = yaml("templates/bijlage.yaml");

  const foto = obj(cover.photo);
  const laag = await papier(str(obj(cover.overlay).file));
  const cv = obj(cover.dynamic_fields);
  const cf = obj(colofon.dynamic_fields);
  const tabel = obj(colofon.table);
  const rijen = Array.isArray(tabel.rows) ? tabel.rows.map(obj) : [];
  const m = obj(gewone.margins);
  const colofonBeeld = await papier(str(obj(colofon.background).file));
  const bijlageBeeld = await papier(str(obj(bijlage.page).background));
  const bf = obj(bijlage.dynamic_fields);
  const logoPad = str(obj(merk.logos).main);
  const logo = logoPad && bestanden.has(logoPad) ? await beeld(logoPad, bestanden.get(logoPad)!) : "";
  const lichtPad = str(obj(merk.logos).light);
  const logoLicht = lichtPad && bestanden.has(lichtPad) ? await beeld(lichtPad, bestanden.get(lichtPad)!) : "";
  const achter = [...bestanden.keys()].find((p) => /^stationery\/(achterblad|backcover[^/]*)\.(pdf|png|jpe?g|svg)$/i.test(p));

  return {
    versie: 1,
    slug,
    naam,
    adres: str(obj(merk.contact).address) || str(obj(merk.contact).website),
    ...(logo ? { logo } : {}),
    ...(logoLicht ? { logoLicht } : {}),
    ...(kopletter ? { kopletter } : {}),
    ...(str(f.body) ? { letternaam: str(f.body) } : {}),
    kleuren,
    letters,
    gewoon,
    vet,
    cursief,
    ...(laag ? {
      omslag: {
        laag,
        ...(num(foto.x) !== undefined && num(foto.width) !== undefined && num(foto.height) !== undefined
          ? { foto: { x: num(foto.x)!, y: num(foto.y_td) ?? A4_PT.h - (num(foto.y) ?? 0) - num(foto.height)!, b: num(foto.width)!, h: num(foto.height)! } }
          : {}),
        titel: opPlek(cv.rapport_type, vet, true),
        ondertitel: opPlek(cv.project_naam, gewoon),
      },
    } : {}),
    ...(colofonBeeld ? {
      colofon: {
        achtergrond: colofonBeeld,
        titel: opPlek(cf.titel, vet, true),
        ondertitel: opPlek(cf.subtitel, gewoon),
        velden: rijen.flatMap((r) => {
          const y = num(r.y_td);
          return y === undefined || !str(r.key) ? [] : [{ sleutel: str(r.key), plek: { x: num(tabel.value_x) ?? 229, y: y + (num(tabel.value_size) ?? 10) * 0.8, pt: num(tabel.value_size) ?? 10, kleur: kleuren.tekst, letter: gewoon } }];
        }),
        nummer: opPlek(colofon.page_number, gewoon),
      },
    } : {}),
    pagina: {
      achtergrond: await papier(str(obj(gewone.page).background)),
      marge: { links: num(m.left) ?? 57, rechts: num(m.right) ?? 45, boven: num(m.top) ?? 57, onder: num(m.bottom) ?? 57 },
      nummer: opPlek(gewone.page_number, gewoon),
    },
    ...(bijlageBeeld ? { bijlage: { achtergrond: bijlageBeeld, nummer: opPlek(bf.nummer, vet, true), titel: opPlek(bf.titel, gewoon) } } : {}),
    achterblad: achter ? await beeld(achter, bestanden.get(achter)!) : "",
  };
}

/** Een pakket uit de instellingen; iets anders dan een pakket wordt niets. */
export function normaliseerPakket(x: unknown): Huisstijlpakket | null {
  if (!x || typeof x !== "object") return null;
  const p = x as Partial<Huisstijlpakket>;
  return p.versie === 1 && typeof p.slug === "string" && typeof p.naam === "string" && !!p.kleuren && !!p.pagina?.marge && typeof p.letters === "object" ? (p as Huisstijlpakket) : null;
}

/** De CSS-familie van een letter uit een pakket. */
export const letterFamilie = (p: Pick<Huisstijlpakket, "slug">, letter: string) => `hs-${p.slug}-${letter}`;

/** De familie met de gewone, de vette en de cursieve letter samen: `font-weight: 700` geeft dan de echte vette letter. */
export const pakketFamilie = (p: Pick<Huisstijlpakket, "slug">) => `hs-${p.slug}`;

/**
 * Het bureau op papier met de huisstijl van een pakket: kleuren, letter en logo komen uit het
 * pakket, de gegevens van het bureau blijven staan waar ze zijn ingevuld. Zo volgt alles wat
 * een bureau op papier zet (rapport, los blad, tekening, tekstdocument) hetzelfde pakket.
 */
export function bureauMetPakket(b: BureauProfiel, p: Huisstijlpakket): BureauProfiel {
  const letters = [p.gewoon && pakketFamilie(p), p.letternaam].filter(Boolean).map((l) => `"${l}", `).join("");
  return {
    ...b,
    naam: b.naam || p.naam,
    ...(p.logo ? { logo: p.logo } : {}),
    huisstijl: {
      hoofdkleur: p.kleuren.hoofd,
      accentkleur: p.kleuren.kop2,
      tabeltekst: p.kleuren.tekst,
      invoerkleur: p.kleuren.kop2,
      lettertype: `${letters}Inter, "Segoe UI", Arial, sans-serif`,
    },
  };
}
