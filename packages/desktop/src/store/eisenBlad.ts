/**
 * Een eisenblad: een lijst eisen (een programma van eisen, eisen uit een norm of een bestek)
 * die als blad in het project staat, tussen de rekenbladen. Elke eis hangt aan een uitkomst
 * van een rekenblad: een grootheid op naam, de maatgevende unity check of het oordeel van het
 * blad. De lijst zegt per eis of het project eraan voldoet, en rekent mee met de bladen.
 *
 * Een eisenblad is een gewoon exemplaar (store/projectStore.ts) met `templateId` EISEN_BLAD,
 * een lege `source` en geen invoer. De lijst staat in een eigen veld (`eisen`).
 *
 * Puur: projectBestand.ts gebruikt dit bestand, en de controlescripts laden dat rechtstreeks
 * in Node.
 */
import { eenheidUitBeeld, omrekenen } from "@ifc-calc/core";

/** `templateId` van een eisenblad. Geen module: er is geen sjabloon met deze naam. */
export const EISEN_BLAD = "eisen";

/**
 * Hoe de uitkomst aan de eis wordt getoetst: tegen een grens, of het oordeel van het blad zelf
 * ("voldoet": het blad zegt dat het voldoet).
 */
export const VERGELIJKINGEN = ["<=", ">=", "=", "voldoet"] as const;
export type Vergelijking = (typeof VERGELIJKINGEN)[number];

/** De grootheid die de maatgevende unity check van het blad betekent, in plaats van een naam uit het blad. */
export const UC = "UC";

export interface Eis {
  /** Vast kenmerk binnen de lijst; verandert niet als de code of de volgorde verandert. */
  id: string;
  /** Het nummer van de eis zoals de bron hem noemt: "E-012", "4.3.2". */
  code: string;
  /** De eis in woorden. */
  tekst: string;
  /** Waar de eis vandaan komt: het document en het artikel. */
  bron: string;
  /** Het id van het rekenblad dat de eis aantoont; leeg: nog niet gekoppeld. */
  blad: string;
  /** De naam van de uitkomst in dat blad, of UC; leeg bij "voldoet". */
  grootheid: string;
  vergelijking: Vergelijking;
  /** De grens zoals getypt, met komma of punt; leeg bij "voldoet". */
  grens: string;
  /**
   * De eenheid van de grens. De waarde uit het blad wordt ernaar omgerekend (N naar kN, m naar
   * mm); leeg: de grens staat in de eenheid waarin het blad de uitkomst geeft.
   */
  eenheid: string;
}

export interface EisenLijst {
  eisen: Eis[];
}

/** Is dit blad een eisenblad? Ook als de lijst ontbreekt. */
export function isEisenBlad(ex: { templateId?: string }): boolean {
  return ex.templateId === EISEN_BLAD;
}

const tekst = (w: unknown, max: number) => (typeof w === "string" ? w.slice(0, max) : "");

/**
 * De lijst uit een bestand of de opgeslagen staat van de app. Wat geen eis is, valt weg; een
 * onbekende vergelijking wordt "<=". Een id dat ontbreekt of dubbel is, krijgt een nieuw.
 */
export function leesEisenLijst(x: unknown): EisenLijst | undefined {
  if (!x || typeof x !== "object" || Array.isArray(x)) return undefined;
  const ruw = (x as { eisen?: unknown }).eisen;
  if (!Array.isArray(ruw)) return undefined;
  const ids = new Set<string>();
  const eisen: Eis[] = [];
  for (const r of ruw) {
    if (!r || typeof r !== "object" || Array.isArray(r)) continue;
    const e = r as Partial<Record<keyof Eis, unknown>>;
    let id = typeof e.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(e.id) ? e.id : "";
    if (!id || ids.has(id)) id = nieuwEisId(ids);
    ids.add(id);
    eisen.push({
      id,
      code: tekst(e.code, 80),
      tekst: tekst(e.tekst, 4000),
      bron: tekst(e.bron, 400),
      blad: tekst(e.blad, 80),
      grootheid: tekst(e.grootheid, 120),
      vergelijking: (VERGELIJKINGEN as readonly unknown[]).includes(e.vergelijking) ? (e.vergelijking as Vergelijking) : "<=",
      grens: tekst(e.grens, 40),
      eenheid: tekst(e.eenheid, 40),
    });
  }
  return { eisen };
}

/** Een id dat in `bezet` nog niet voorkomt: e1, e2, … */
export function nieuwEisId(bezet: ReadonlySet<string>): string {
  let n = bezet.size + 1;
  while (bezet.has(`e${n}`)) n++;
  return `e${n}`;
}

/** Een lege eis achteraan de lijst. */
export function nieuweEis(lijst: EisenLijst): Eis {
  return { id: nieuwEisId(new Set(lijst.eisen.map((e) => e.id))), code: "", tekst: "", bron: "", blad: "", grootheid: "", vergelijking: "<=", grens: "", eenheid: "" };
}

/** Wat een rekenblad aan uitkomsten geeft: zijn unity check, zijn oordeel en zijn getallen op naam. */
export interface BladUitkomst {
  uc: number | null;
  voldoet: boolean | null;
  /** Het blad zegt zelf dat het niet is getoetst. */
  nietGetoetst?: boolean;
  getallen: Readonly<Record<string, number>>;
  /** De eenheid van elk getal, in de schrijfwijze van de rekenkern ("kN m"); ontbreekt bij een getal zonder. */
  eenheden?: Readonly<Record<string, string>>;
  /** Het blad rekende niet door: de melding. */
  fout?: string;
}

export type EisOordeel = "voldoet" | "voldoetNiet" | "nietGetoetst" | "open";

/**
 * Waarom een eis nog open staat of niet getoetst is:
 * geenBlad (nog niet gekoppeld), bladWeg (het blad bestaat niet meer), rekenfout (het blad
 * rekent niet door), geenGrootheid (geen naam gekozen), onbekend (het blad kent die naam
 * niet), geenGrens (geen getal als grens), geenOordeel (het blad geeft geen oordeel of UC),
 * eenheid (de eenheid van de eis past niet bij die van de uitkomst: mm tegen kN).
 */
export type EisReden = "geenBlad" | "bladWeg" | "rekenfout" | "geenGrootheid" | "onbekend" | "geenGrens" | "geenOordeel" | "bladNietGetoetst" | "eenheid";

export interface EisUitkomst {
  oordeel: EisOordeel;
  /** De waarde uit het blad waar de eis aan is getoetst, in `eenheid`; null als die er niet is. */
  waarde: number | null;
  /** De eenheid van `waarde`: die van de eis als die er een heeft, anders die van het blad. Ontbreekt bij een getal zonder. */
  eenheid?: string;
  reden?: EisReden;
}

/** Een getypt getal: "0,004", "1.5", "1e-3". NaN als het geen getal is. */
export function getalVan(s: string): number {
  const t = s.trim().replace(/\s/g, "").replace(",", ".");
  return t === "" || !/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t) ? NaN : Number(t);
}

/** Gelijk binnen de afronding van een getypt getal: een miljoenste van de grootste van de twee. */
const gelijk = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * Toetst één eis aan de uitkomst van zijn blad. `uitkomstVan` geeft de uitkomst van een blad op
 * id, of undefined als het blad niet (meer) bestaat.
 */
export function toetsEis(eis: Eis, uitkomstVan: (bladId: string) => BladUitkomst | undefined): EisUitkomst {
  if (!eis.blad) return { oordeel: "open", waarde: null, reden: "geenBlad" };
  const u = uitkomstVan(eis.blad);
  if (!u) return { oordeel: "open", waarde: null, reden: "bladWeg" };
  if (u.fout) return { oordeel: "nietGetoetst", waarde: null, reden: "rekenfout" };

  if (eis.vergelijking === "voldoet") {
    if (u.nietGetoetst) return { oordeel: "nietGetoetst", waarde: u.uc, reden: "bladNietGetoetst" };
    if (u.voldoet === null) return { oordeel: "nietGetoetst", waarde: u.uc, reden: "geenOordeel" };
    return { oordeel: u.voldoet ? "voldoet" : "voldoetNiet", waarde: u.uc };
  }

  const naam = eis.grootheid.trim();
  if (!naam) return { oordeel: "open", waarde: null, reden: "geenGrootheid" };
  // Een blad zonder maatgevende unity check kan zelf een uitkomst UC hebben: dan telt die.
  const uitBlad = naam === UC ? (u.uc ?? u.getallen[UC] ?? null) : (u.getallen[naam] ?? null);
  if (uitBlad === null || !Number.isFinite(uitBlad)) return { oordeel: "nietGetoetst", waarde: null, reden: naam === UC ? "geenOordeel" : "onbekend" };
  // De waarde in de eenheid van de eis: het blad geeft 1410000 N, de eis vraagt kN.
  const vanBlad = (naam === UC && u.uc !== null ? "" : u.eenheden?.[naam]) ?? "";
  const vanEis = eenheidUitBeeld(eis.eenheid);
  let waarde = uitBlad;
  let eenheid = vanBlad;
  if (vanEis && vanBlad && vanEis !== vanBlad) {
    try {
      waarde = omrekenen(uitBlad, vanBlad, vanEis);
      eenheid = vanEis;
    } catch {
      return { oordeel: "nietGetoetst", waarde: uitBlad, eenheid: vanBlad, reden: "eenheid" };
    }
    if (!Number.isFinite(waarde)) return { oordeel: "nietGetoetst", waarde: uitBlad, eenheid: vanBlad, reden: "eenheid" };
  } else if (vanEis && !vanBlad) {
    // Het blad geeft een kaal getal: de eenheid van de eis staat er dan alleen bij.
    eenheid = vanEis;
  }
  const met = eenheid ? { eenheid } : {};
  const grens = getalVan(eis.grens);
  if (Number.isNaN(grens)) return { oordeel: "open", waarde, ...met, reden: "geenGrens" };
  const ok = eis.vergelijking === "<=" ? waarde <= grens || gelijk(waarde, grens)
    : eis.vergelijking === ">=" ? waarde >= grens || gelijk(waarde, grens)
    : gelijk(waarde, grens);
  return { oordeel: ok ? "voldoet" : "voldoetNiet", waarde, ...met };
}

/** Hoeveel eisen per oordeel. */
export function telOordelen(uitkomsten: readonly EisUitkomst[]): Record<EisOordeel, number> {
  const tel: Record<EisOordeel, number> = { voldoet: 0, voldoetNiet: 0, nietGetoetst: 0, open: 0 };
  for (const u of uitkomsten) tel[u.oordeel]++;
  return tel;
}

/**
 * Het oordeel over de hele lijst: voldoet niet zodra één eis niet voldoet; voldoet als elke eis
 * voldoet; anders is de lijst nog niet rond. Een lege lijst heeft geen oordeel.
 */
export function lijstOordeel(uitkomsten: readonly EisUitkomst[]): EisOordeel | null {
  if (uitkomsten.length === 0) return null;
  const tel = telOordelen(uitkomsten);
  if (tel.voldoetNiet > 0) return "voldoetNiet";
  if (tel.voldoet === uitkomsten.length) return "voldoet";
  return tel.nietGetoetst > 0 ? "nietGetoetst" : "open";
}
