/**
 * De uitslag van het optimaliseren narekenen met een zwaardere controle van het blad
 * (docs/varianten.md, "Narekenen").
 *
 * Het zoeken rekent elke combinatie met het snelle model. Een blad kan daarnaast een controle
 * hebben die te lang duurt voor elke stap, zoals de fysisch niet-lineaire van de bedrijfsvloer.
 * Die rekent hier pas na het zoeken: het goedkoopste ontwerp eerst, en bij afkeur het volgende,
 * tot er een voldoet. De uitkomst van het zoeken zelf verandert niet: een ontwerp dat de controle
 * niet haalt blijft geldig voor het snelle model, met het oordeel van de controle erbij.
 *
 * Het zoeken slaat een ontwerp over zodra vaststaat dat het duurder is dan de beste van dat moment.
 * Zakt die beste, dan kan zo'n overgeslagen ontwerp het antwoord zijn. Komt het op prijs aan de
 * beurt, dan rekent het hier alsnog met het snelle model, en doet het mee als het voldoet.
 *
 * Zuiver, zonder React of stores: scripts/check-optimalisatie.mjs laadt dit in Node.
 */
import { beoordeelPunt, score, vergelijkPunten, type Beoordeeld, type OptModel, type OptPunt, type OptUitkomst } from "./optimalisatie.ts";

/** De controle van een module: de keuze die hem aanzet, en een uitkomst die alleen met die controle groter is dan nul. */
export interface Controle {
  veld: string;
  waarde: string;
  /** De stand zonder de controle: daarmee rekent het zoeken, ook als het blad haar aan heeft. */
  uit: string;
  bewijs: string;
}

/** De invoer van het blad voor het zoeken: met de controle uit, want per ontwerp duurt die minuten. */
export const lichteInvoer = (waarden: Record<string, string>, controle: Controle | undefined): Record<string, string> =>
  (controle ? { ...waarden, [controle.veld]: controle.uit } : waarden);

/** Wat de controle van een ontwerp zegt. `voldoet: null`: er kwam geen uitkomst, dus ook geen oordeel. */
export interface Nagerekend {
  voldoet: boolean | null;
  uc: number | null;
  getallen: Record<string, number>;
}

/** Zoveel ontwerpen rekent *Optimaliseren* hoogstens na. */
export const MAX_NAREKENEN = 15;
/** Zoveel overgeslagen ontwerpen rekenen er hoogstens alsnog met het snelle model. */
export const MAX_ALSNOG = 60;

export interface NarekenStand {
  /** Zoveel ontwerpen hebben een oordeel, en zoveel komen er hoogstens aan bod. */
  klaar: number;
  totaal: number;
  /** Zoveel daarvan haalden de controle niet. */
  gezakt: number;
  /** Zoveel ontwerpen rekenen er nu. */
  loopt: number;
}

/** Het oordeel over één ontwerp; zonder het bewijs dat de controle liep, geen oordeel. */
export function oordeelNarekenen(b: Beoordeeld | null, model: OptModel, controle: Controle): Nagerekend {
  if (!b || b.fout || b.afgevallen || !(b.getallen[controle.bewijs] > 0)) return { voldoet: null, uc: null, getallen: {} };
  return { voldoet: beoordeelPunt(b, model).geldig, uc: b.resultaat.uc, getallen: b.getallen };
}

/** De ontwerpen die voldoen, het beste eerst. */
export function narekenVolgorde(u: OptUitkomst, model: OptModel): number[] {
  return u.punten.flatMap((p, i) => (p.geldig ? [i] : [])).sort((a, b) => vergelijkPunten(u.punten[a], u.punten[b], model.doelen[0]) || a - b);
}

/**
 * De ontwerpen die het antwoord kunnen zijn, het goedkoopste eerst: wat voldoet, en op zijn
 * ondergrens wat het zoeken op prijs oversloeg. De werkelijke prijs daarvan is nooit lager.
 */
function kandidaten(u: OptUitkomst, model: OptModel): number[] {
  const doel = model.doelen[0];
  const grens = (p: OptPunt) => p.ondergrenzen?.[`${doel?.uitkomst}_ogr`] ?? Infinity;
  const over = u.punten.flatMap((p, i) => (p.reden === "duurder" && Number.isFinite(grens(p)) ? [i] : [])).sort((a, b) => grens(u.punten[a]) - grens(u.punten[b]) || a - b);
  const uit: number[] = [];
  let k = 0;
  for (const i of narekenVolgorde(u, model)) {
    while (k < over.length && grens(u.punten[over[k]]) <= score(u.punten[i], doel)) uit.push(over[k++]);
    uit.push(i);
  }
  return [...uit, ...over.slice(k)];
}

export interface NarekenOpties {
  afbreken?: () => boolean;
  voortgang?: (s: NarekenStand) => void;
  max?: number;
  /** Zoveel ontwerpen rekenen tegelijk; de keuze blijft die van op volgorde rekenen. */
  tegelijk?: number;
  /** Stopt de controles die nog lopen als hun uitkomst niet meer nodig is. */
  stop?: () => void;
}

/** Wacht op `werk`, maar niet langer dan tot er afgebroken wordt: een controle duurt minuten. */
async function ofAfgebroken<T>(werk: Promise<T>, afbreken: () => boolean): Promise<T | undefined> {
  let klok: ReturnType<typeof setInterval> | undefined;
  const gestopt = new Promise<undefined>((ok) => { klok = setInterval(() => { if (afbreken()) ok(undefined); }, 100); });
  try {
    return await Promise.race([werk, gestopt]);
  } finally {
    clearInterval(klok);
  }
}

/**
 * Rekent de ontwerpen op volgorde na tot er een voldoet; dat wordt de beste. Voldoet er geen, dan
 * blijft het goedkoopste van het zoeken staan. Wat al een oordeel heeft, rekent niet nog eens.
 * `beoordeel` krijgt de controle in de invoer mee; zonder rekent het snelle model.
 */
export async function narekenen(
  u: OptUitkomst,
  model: OptModel,
  controle: Controle,
  beoordeel: (waarden: Record<string, string>) => Promise<Beoordeeld | null>,
  opties: NarekenOpties = {},
): Promise<OptUitkomst> {
  const afbreken = opties.afbreken ?? (() => false);
  const max = opties.max ?? MAX_NAREKENEN;
  const tegelijk = Math.max(1, opties.tegelijk ?? 1);
  const nu: OptUitkomst = { ...u, punten: [...u.punten] };
  const oordeel = new Map<number, Nagerekend>();
  nu.punten.forEach((p, i) => { if (p.nagerekend && p.nagerekend.voldoet !== null) oordeel.set(i, p.nagerekend); });
  /** Wat er nu rekent: de controle, en de overgeslagen ontwerpen met het snelle model. */
  const zwaar = new Set<number>();
  const licht = new Set<number>();
  let alsnog = 0;
  let dicht = false;
  let wek = () => {};
  const reken = (waarden: Record<string, string>) => Promise.resolve().then(() => beoordeel(waarden)).catch(() => null);
  const controleer = (i: number) => {
    zwaar.add(i);
    void reken({ ...nu.punten[i].waarden, [controle.veld]: controle.waarde }).then((b) => {
      zwaar.delete(i);
      if (!dicht) oordeel.set(i, oordeelNarekenen(b, model, controle));
      wek();
    });
  };
  const rekenAlsnog = (i: number) => {
    licht.add(i);
    alsnog++;
    void reken(nu.punten[i].waarden).then((b) => {
      licht.delete(i);
      if (dicht) return;
      nu.punten[i] = { ...nu.punten[i], getallen: b?.getallen ?? {}, uc: b?.resultaat.uc ?? null, ...beoordeelPunt(b, model) };
      nu.berekeningen++;
      nu.afgevallen = Math.max(0, nu.afgevallen - 1);
      wek();
    });
  };
  let beste: number | undefined;
  while (!afbreken()) {
    const iets = new Promise<void>((ok) => { wek = ok; });
    // Tot en met het eerste dat voldoet, en hoogstens `max` voor de controle: daarachter hoeft niets.
    const rij: number[] = [];
    let geldig = 0;
    let gevonden: number | undefined;
    for (const i of kandidaten(nu, model)) {
      if (!nu.punten[i].geldig && !licht.has(i) && alsnog >= MAX_ALSNOG) continue;
      if (nu.punten[i].geldig && ++geldig > max) break;
      rij.push(i);
      if (oordeel.get(i)?.voldoet) {
        gevonden = i;
        break;
      }
    }
    const open = rij.filter((i) => !oordeel.has(i));
    if (!open.length) {
      beste = gevonden;
      break;
    }
    // Een ontwerp dat zakt rekent veel langer dan een dat voldoet: de volgende wachten daar niet op.
    // Een overgeslagen ontwerp rekent alvast als er een plek voor de controle zou zijn.
    for (const i of open.slice(0, tegelijk)) {
      if (nu.punten[i].geldig) {
        if (!zwaar.has(i) && zwaar.size < tegelijk) controleer(i);
      } else if (!licht.has(i) && alsnog < MAX_ALSNOG) rekenAlsnog(i);
    }
    opties.voortgang?.({ klaar: rij.length - open.length, totaal: Math.min(max, rij.length), gezakt: [...oordeel.values()].filter((o) => o.voldoet === false).length, loopt: zwaar.size });
    await ofAfgebroken(iets, afbreken);
  }
  dicht = true;
  // Wat nog loopt is duurder dan de beste: het antwoord is niet meer nodig.
  if (zwaar.size) opties.stop?.();
  const punten = nu.punten.map((p, i) => (oordeel.has(i) ? { ...p, nagerekend: oordeel.get(i)! } : p));
  return { ...nu, punten, ...(beste !== undefined ? { beste } : {}) };
}
