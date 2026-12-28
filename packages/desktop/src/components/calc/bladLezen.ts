import i18next from "i18next";
import type { EvaluatedNode } from "@ifc-calc/core";
import type { NbKeuze } from "./nbKeuzes";

/*
 * Wat een doorgerekend blad oplevert, gelezen uit de uitgerekende knopen.
 * Zonder React en zonder stores, zodat ook de rekenworker (rekenen/rekenWorker.ts)
 * dit kan gebruiken; bladResultaat.ts exporteert alles hier opnieuw.
 */

/**
 * De uitkomst van een doorgerekend blad: titel, norm, maatgevende UC en het
 * eindoordeel. De afdruk zet die in de kop van elk blad; een parametrisch beeld
 * kan hem in zijn eigen kop tonen. Zo staat er overal hetzelfde getal, en
 * hoeft een beeld de toetsing niet na te bouwen.
 */
export interface Resultaat {
  /** De kop van het rekenblad, zonder normverwijzing. */
  titel: string;
  /** Het deel van de kop na het gedachtestreepje: de norm of het hoofdstuk. */
  norm: string;
  /** De maatgevende unity check (UC_max), als het blad die noemt. */
  uc: number | null;
  /** Het eindoordeel van het blad; null als het blad er geen geeft. */
  voldoet: boolean | null;
  /**
   * Het blad zegt zelf dat het niet is getoetst: een verplichte toets ontbreekt, de
   * invoer is ongeldig of het geval valt buiten het blad. `voldoet` is dan null. Zo is
   * dat te onderscheiden van een blad dat gewoon geen oordeel kent.
   */
  nietGetoetst?: boolean;
  /**
   * Het onderdeel is bij deze keuzes niet nodig ("Eindoordeel: vervalt"): een gording in een
   * sporenkap. Het telt dan niet mee in het oordeel van de groep.
   */
  vervalt?: boolean;
  /** De gemerkte keuzes uit de nationale bijlage (`//@nb`, nbKeuzes.ts); ontbreekt zonder merkteken. */
  nb?: NbKeuze[];
}

/** Twee decimalen in de notatie van de taal, zonder taal die van de app; een oneindige UC als ∞. */
export const ucTekst = (uc: number, taal: string | undefined = i18next.language) => {
  if (!Number.isFinite(uc)) return "∞";
  return taal?.startsWith("nl") ? uc.toFixed(2).replace(".", ",") : uc.toFixed(2);
};

/** Een uitkomst van het blad als getal. ∞ is een geldige UC: weerstand nul. */
function getal(tekst: string): number {
  const t = tekst.trim();
  return t.startsWith("∞") ? Infinity : parseFloat(t.replace(",", "."));
}

/** Loopt de uitgerekende knopen door, ook die binnen een voorwaardelijk blok. */
export function* knopen(lijst: EvaluatedNode[]): Generator<EvaluatedNode> {
  for (const n of lijst) {
    yield n;
    if (n.type === "conditional-branch") yield* knopen(n.children);
  }
}

/**
 * Leest de uitkomst uit een doorgerekend blad.
 *
 * De maatgevende UC is de laatste zichtbare `UC_max`. Het oordeel komt uit de
 * slotzin ("Maatgevende UC = … → voldoet"), want een blad kan ondanks een UC
 * onder 1,0 afkeuren, bijvoorbeeld op de detaillering. Zonder slotzin beslist
 * de UC. De slotzin staat in de taal van de uitvoer: Nederlands, of in het Engels
 * "Governing UC = … → … OK" (templates/vertalingen.ts).
 */
export function leesResultaat(nodes: EvaluatedNode[], naam: string): Resultaat {
  let titel = naam;
  let norm = "";
  let uc: number | null = null;
  // De laatste UC_max gaf geen getal (0/0, een onbekende naam): dan geldt een eerdere ook niet.
  let ucMislukt = false;
  const tekstdelen: string[] = [];
  // Een invoerveld dat aan een spreadsheetcel hangt en niet rekende (rekenkern,
  // EvaluatedInputPrompt.koppeling): dan geen UC en geen oordeel, ook niet een oud.
  let koppelingFout = false;
  // De tabellen uit het model die iets toetsen of een naam zetten (`@tabel`, core: modelTabelBlok.ts).
  const tabellen: { status: "klaar" | "geenModel"; uc: number | null; voldoet: boolean | null; def: { toetsen: unknown[] } }[] = [];
  for (const n of knopen(nodes)) {
    if (n.type === "input-prompt" && n.koppeling?.fout !== undefined) koppelingFout = true;
    if (n.type === "text" && /^#[A-Za-z0-9_]+\..*?!\S+: (?:koppeling niet gerekend|link not calculated):/.test(n.text)) koppelingFout = true;
    if (n.type === "heading" && n.level === 1 && titel === naam) {
      const [voor, na] = n.text.split(/\s+—\s+/, 2);
      titel = voor || naam;
      norm = na ?? "";
    }
    if ((n.type === "assignment" || n.type === "var-display") && n.name === "UC_max" && String(n.result).trim()) {
      const w = getal(String(n.result));
      ucMislukt = Number.isNaN(w);
      uc = ucMislukt ? null : w;
    }
    if (n.type === "text") tekstdelen.push(n.text);
    if (n.type === "modeltabel" && n.rekent && !n.scherm) tabellen.push(n);
  }
  const tekst = tekstdelen.join(" ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const slot = Math.max(tekst.lastIndexOf("Maatgevende UC"), tekst.lastIndexOf("Governing UC"));
  let voldoet: boolean | null = null;
  // "Maatgevende UC = 0,76 ≤ 1,0, maar … niet volledig getoetst": geen goedkeuring en geen afkeuring.
  let onvolledig = false;
  if (slot >= 0) {
    const zin = tekst.slice(slot, slot + 240);
    voldoet = !/voldoe[nt] niet|\bnot OK\b/.test(zin) && /voldoe[nt]|\bOK\b/.test(zin);
    if (!voldoet && !/voldoe[nt] niet|\bnot OK\b/.test(zin) && /niet volledig getoetst|not fully verified/.test(zin)) {
      voldoet = null;
      onvolledig = true;
    }
    // Staat UC_max niet zichtbaar in het blad, dan het getal uit de slotzin.
    if (uc === null && !ucMislukt) {
      const m = zin.match(/(?:Maatgevende|Governing) UC\s*=\s*([\d.,]+|∞)/);
      const w = m ? getal(m[1]) : NaN;
      if (!Number.isNaN(w)) uc = w;
    }
  } else if (uc !== null) {
    voldoet = uc <= 1;
  }
  if (onvolledig && !koppelingFout && !ucMislukt && uc !== null && uc <= 1) return { titel, norm, uc, voldoet: null, nietGetoetst: true };
  if (koppelingFout) return { titel, norm, uc: null, voldoet: null, nietGetoetst: true };
  // Een tabel zonder model rekende niet: dan is het blad niet getoetst, ook niet met een oude UC.
  if (tabellen.some((t) => t.status === "geenModel")) return { titel, norm, uc: null, voldoet: null, nietGetoetst: true };
  // Zonder geldige UC_max keurt niets het blad goed, ook de slotzin niet; afkeuren mag nog wel.
  if (ucMislukt) return voldoet === false ? { titel, norm, uc: null, voldoet } : { titel, norm, uc: null, voldoet: null, nietGetoetst: true };
  // De toetsen van de tabellen tellen mee: de hoogste UC geldt, en één rij die niet voldoet
  // keurt het blad af. Een grens die niet rekende, laat het blad zonder oordeel.
  const toetsend = tabellen.filter((t) => t.def.toetsen.length > 0);
  if (toetsend.length > 0) {
    for (const t of toetsend) if (t.uc !== null) uc = Math.max(uc ?? 0, t.uc);
    if (toetsend.some((t) => t.voldoet === false)) voldoet = false;
    else if (toetsend.some((t) => t.voldoet === null)) {
      if (voldoet !== false) return { titel, norm, uc, voldoet: null, nietGetoetst: true };
    } else if (voldoet === null) voldoet = true;
  }
  const r: Resultaat = { titel, norm, uc, voldoet };
  // Alleen zonder slotzin: "Maatgevende UC … voldoet niet" gaat altijd voor.
  if (slot < 0 && /Eindoordeel: (?:ongeldige invoer, )?niet getoetst|Overall result: (?:invalid input, )?not verified/.test(tekst)) {
    r.nietGetoetst = true;
  }
  if (slot < 0 && /Eindoordeel: vervalt|Overall result: not applicable/.test(tekst)) r.vervalt = true;
  return r;
}

/**
 * Elke zichtbare uitkomst van het blad op naam, zonder eenheid: `h_ef` → 2100.
 * De eenheid is die van het blad (`to mm`, `to kN`). Staat een naam er twee
 * keer, dan telt de laatste — net als in de uitwerking zelf. Het getal is
 * onafgerond (`waarde`): een beeld dat ermee verder rekent, komt dan op
 * dezelfde uitkomst als het blad en niet op een cijfer ernaast. Ook het totaal
 * en de bedragen van een `@kosten`-blok staan erbij.
 */
export function leesGetallen(nodes: EvaluatedNode[]): Record<string, number> {
  const uit: Record<string, number> = {};
  for (const n of knopen(nodes)) {
    if (n.type === "assignment" || n.type === "var-display") {
      const w = typeof n.waarde === "number" && Number.isFinite(n.waarde) ? n.waarde : getal(String(n.result));
      if (!Number.isNaN(w)) uit[n.name] = w;
      // Een mislukte laatste berekening: de eerdere uitkomst van die naam geldt niet meer.
      else if (String(n.result).trim()) delete uit[n.name];
    }
    // Een kostenblok: het totaal en het bedrag per post, in euro, onder hun naam in de rekenkern.
    if (n.type === "kosten" && n.status === "klaar" && n.totaal) {
      uit[n.totaal.scope] = n.totaal.waarde;
      for (const rij of n.rijen) uit[rij.scope] = rij.bedrag;
    }
  }
  return uit;
}

/**
 * Een schakelaar tussen de twee lezingen: `X = if(rekenwijze ≡ 1; X_ref; X_nb)`.
 * Groep 2 is het achtervoegsel van de referentietak, zonder scheidingsteken.
 */
const SCHAKELAAR = /^[ \t]*([^\s=]+)[ \t]*=[ \t]*if\(rekenwijze ≡ 1;[ \t]*\1[,_]([^\s;,_]+)[ \t]*;/gmu;

/**
 * Zet de referentietakken van een blad onder hun huidige naam, `X_ref`.
 *
 * Een blad draagt zijn eigen rekentekst mee, dus een blad dat vóór die
 * naamgeving is opgeslagen, noemt zijn referentietakken nog anders. Welk
 * achtervoegsel het blad gebruikt, staat in zijn eigen schakelaars; dat lezen
 * we daar af. Zo hoeft een beeld alleen de huidige naam te kennen en leest het
 * een ouder blad toch goed. Bij een blad dat al `_ref` schrijft, verandert er
 * niets.
 */
export function metRefNamen(getallen: Record<string, number>, bron: string): Record<string, number> {
  const ander = new Set<string>();
  for (const m of bron.matchAll(SCHAKELAAR)) if (m[2] !== "ref") ander.add(m[2]);
  if (ander.size === 0) return getallen;
  const uit: Record<string, number> = {};
  for (const [naam, w] of Object.entries(getallen)) {
    const i = naam.lastIndexOf("_");
    uit[i > 0 && ander.has(naam.slice(i + 1)) ? `${naam.slice(0, i)}_ref` : naam] = w;
  }
  return uit;
}

/** Wat een beeld van zijn blad laat zien: het oordeel en de getallen van de uitwerking. */
export interface BladUitkomst {
  resultaat: Resultaat;
  getallen: Record<string, number>;
  /** De velden die aan een ander blad of een cel gekoppeld zijn: het getal waarmee het blad rekende. */
  gekoppeld?: Record<string, number>;
}
