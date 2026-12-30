/**
 * Optimaliseren met een genetisch algoritme (docs/varianten.md): veel invoervelden
 * tegelijk, elk met een eigen lijst waarden, en een doel dat zo laag mogelijk moet, zoals
 * het totaal `K` van een `@kosten`-blok, waarbij het blad voldoet.
 *
 * Een combinatie is een rij indexen, één per veld, in de waarden van dat veld. Het
 * algoritme begint met een willekeurige populatie en maakt per generatie een nieuwe:
 *
 *   - **elitisme**: de beste combinaties gaan ongewijzigd door;
 *   - **selectie**: elke ouder is de beste van drie willekeurig gekozen combinaties;
 *   - **kruising**: met de kans `kruising` krijgt een kind per veld de waarde van de ene
 *     of de andere ouder, anders is het een kopie van de eerste;
 *   - **mutatie**: met de kans `mutatie` schuift een veld een of twee stappen op (een
 *     getal) of krijgt het een andere keuze (een keuzelijst).
 *
 * Wat beter is, volgt `vergelijk`: een combinatie die voldoet, wint altijd van een die niet
 * voldoet, wat het doel ook is. Dat is de straf voor een UC boven de grens. Onderling
 * wint bij voldoen het laagste doel, en bij niet voldoen de kleinste UC.
 *
 * Elke combinatie rekent hoogstens één keer: wat al gerekend is, komt uit de bewaarde
 * uitkomsten en telt niet mee voor `maxBerekeningen`. De toevalsgenerator heeft een vaste
 * startwaarde (`zaad`): met dezelfde waarde, dezelfde velden en hetzelfde blad komt
 * dezelfde zoektocht, berekening voor berekening.
 *
 * Zuiver, zonder React of stores: scripts/check-varianten.mjs laadt dit in Node.
 */
import type { GenetischeZoek, ZoekPunt } from "../store/varianten.ts";

/** Een veld dat meezoekt: zijn naam en de waarden die het mag aannemen, van klein naar groot. */
export interface GenVeld {
  veld: string;
  waarden: readonly string[];
  /** Een getal: mutatie schuift naar een buurwaarde. Een keuzelijst: mutatie kiest vrij. */
  geordend: boolean;
}

/** Het oordeel over één combinatie: voldoet het blad bij de grens, met welke UC en welk doel. */
export interface Beoordeling {
  voldoet: boolean;
  uc: number | null;
  doel: number | null;
}

/**
 * Vergelijkt twee beoordelingen: negatief als `a` beter is. In deze volgorde:
 *
 *   1. voldoet, met een doel dat een getal is: het laagste doel wint;
 *   2. voldoet, zonder getal voor het doel;
 *   3. voldoet niet: de kleinste UC wint, daarna het laagste doel;
 *   4. rekent niet door (`null`).
 *
 * Een combinatie die niet voldoet, is dus nooit beter dan een die wel voldoet.
 */
export function vergelijk(a: Beoordeling | null, b: Beoordeling | null): number {
  const klasse = (x: Beoordeling | null) => (!x ? 3 : x.voldoet ? (x.doel !== null && Number.isFinite(x.doel) ? 0 : 1) : 2);
  const [ka, kb] = [klasse(a), klasse(b)];
  if (ka !== kb) return ka - kb;
  if (!a || !b) return 0;
  const getal = (x: number | null) => (x !== null && Number.isFinite(x) ? x : Infinity);
  if (ka === 0) return a.doel! - b.doel!;
  if (ka === 2) {
    const ucVerschil = getal(a.uc) - getal(b.uc);
    if (ucVerschil !== 0 && !Number.isNaN(ucVerschil)) return ucVerschil;
    const doelVerschil = getal(a.doel) - getal(b.doel);
    return Number.isNaN(doelVerschil) ? 0 : doelVerschil;
  }
  return 0;
}

/**
 * Een toevalsgenerator met een vaste startwaarde (mulberry32): dezelfde startwaarde geeft
 * dezelfde rij getallen van 0 tot 1, op elke machine.
 */
export function toevalVan(zaad: number): () => number {
  let s = zaad >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Zoveel combinaties heeft de zoekruimte: het product van het aantal waarden per veld. */
export function zoekruimte(velden: readonly GenVeld[]): number {
  return velden.reduce((n, v) => n * Math.max(1, v.waarden.length), 1);
}

/** De stand tijdens het zoeken, voor de voortgang in het venster. */
export interface GenetischeStand {
  /** De generatie die nu rekent; 0 is de beginpopulatie. */
  generatie: number;
  generaties: number;
  berekeningen: number;
  maxBerekeningen: number;
  beste: { waarden: Record<string, string>; beoordeling: Beoordeling } | null;
}

export interface GenetischeUitkomst {
  /** De beste combinatie die voldoet; `null` als er geen voldoet. */
  beste: { waarden: Record<string, string>; beoordeling: Beoordeling } | null;
  /** Elke doorgerekende combinatie, in de volgorde van rekenen. */
  punten: ZoekPunt[];
  /** De index in `punten` van de beste. */
  optimum?: number;
  /** Per generatie (0 is de beginpopulatie): het beste doel dat tot dan voldoet, en het aantal berekeningen tot dan. */
  generaties: { beste: number | null; berekeningen: number }[];
  berekeningen: number;
  afgebroken: boolean;
  /** Er voldoet iets, maar het doel had daar geen getal. */
  geenDoel: boolean;
  /** Waarom het zoeken stopte. */
  reden: "generaties" | "berekeningen" | "uitgeput" | "afgebroken";
}

export type GenetischeInstellingen = Omit<GenetischeZoek, "velden">;

/**
 * Zoekt de combinatie van waarden waarmee het blad voldoet en het doel het laagst is.
 * `beoordeel` rekent het blad door met die waarden; `null` is een blad dat niet
 * doorrekent. `afbreken` wordt vóór elke berekening gevraagd; na afbreken komt het beste
 * tot dan terug. `voortgang` hoort elke berekening.
 */
export async function zoekGenetisch(
  velden: readonly GenVeld[],
  beoordeel: (waarden: Record<string, string>) => Promise<Beoordeling | null>,
  inst: GenetischeInstellingen,
  opties: { afbreken?: () => boolean; voortgang?: (stand: GenetischeStand) => void } = {},
): Promise<GenetischeUitkomst> {
  const toeval = toevalVan(inst.zaad);
  const kies = (n: number) => Math.min(n - 1, Math.floor(toeval() * n));
  const populatie = Math.max(2, Math.round(inst.populatie));
  const elite = Math.min(populatie - 1, Math.max(0, Math.round(inst.elite)));
  const ruimte = zoekruimte(velden);
  const afbreken = opties.afbreken ?? (() => false);

  const sleutel = (g: readonly number[]) => g.join(",");
  const waardenVan = (g: readonly number[]) => Object.fromEntries(velden.map((v, i) => [v.veld, v.waarden[g[i]]]));
  const bewaard = new Map<string, { beoordeling: Beoordeling | null; punt: number }>();
  const punten: ZoekPunt[] = [];
  const generaties: GenetischeUitkomst["generaties"] = [];
  let beste: { genoom: number[]; beoordeling: Beoordeling } | null = null;
  let generatie = 0;
  let gestopt: GenetischeUitkomst["reden"] | null = null;

  const stand = (): GenetischeStand => ({
    generatie,
    generaties: inst.generaties,
    berekeningen: punten.length,
    maxBerekeningen: inst.maxBerekeningen,
    beste: beste ? { waarden: waardenVan(beste.genoom), beoordeling: beste.beoordeling } : null,
  });

  /** De beoordeling van een combinatie: bewaard, of nu gerekend. `undefined`: niet gerekend (gestopt). */
  const waardeer = async (g: number[]): Promise<Beoordeling | null | undefined> => {
    const k = sleutel(g);
    const al = bewaard.get(k);
    if (al) return al.beoordeling;
    if (gestopt) return undefined;
    if (afbreken()) {
      gestopt = "afgebroken";
      return undefined;
    }
    if (punten.length >= inst.maxBerekeningen) {
      gestopt = "berekeningen";
      return undefined;
    }
    const waarden = waardenVan(g);
    const b = await beoordeel(waarden);
    const punt: ZoekPunt = { waarden, uc: b?.uc ?? null, doel: b?.doel ?? null, voldoet: !!b?.voldoet, generatie };
    bewaard.set(k, { beoordeling: b, punt: punten.length });
    punten.push(punt);
    // De beste is een combinatie die voldoet en waar het doel een getal is.
    const telt = !!b && b.voldoet && b.doel !== null && Number.isFinite(b.doel);
    if (telt && (beste === null || vergelijk(b, beste.beoordeling) < 0)) beste = { genoom: [...g], beoordeling: b! };
    opties.voortgang?.(stand());
    return b;
  };

  const willekeurig = () => velden.map((v) => kies(v.waarden.length));
  const muteer = (g: number[], kans: number): number[] => {
    const kind = [...g];
    velden.forEach((v, i) => {
      const n = v.waarden.length;
      if (n < 2 || toeval() >= kans) return;
      if (v.geordend) {
        const stap = (toeval() < 0.7 ? 1 : 2) * (toeval() < 0.5 ? -1 : 1);
        kind[i] = Math.min(n - 1, Math.max(0, kind[i] + stap));
        if (kind[i] === g[i]) kind[i] = Math.min(n - 1, Math.max(0, g[i] - stap));
      } else {
        const ander = kies(n - 1);
        kind[i] = ander >= g[i] ? ander + 1 : ander;
      }
    });
    return kind;
  };

  // De beginpopulatie: verschillende willekeurige combinaties, zolang de zoekruimte ze heeft.
  let pop: number[][] = [];
  const gezien = new Set<string>();
  for (let poging = 0; pop.length < Math.min(populatie, ruimte) && poging < populatie * 50; poging++) {
    const g = willekeurig();
    if (gezien.has(sleutel(g))) continue;
    gezien.add(sleutel(g));
    pop.push(g);
  }
  while (pop.length < populatie) pop.push(willekeurig());

  type Lid = { genoom: number[]; beoordeling: Beoordeling | null | undefined };
  const rangschik = (leden: Lid[]) =>
    // Niet gerekend (gestopt) telt als het slechtst; de sortering is stabiel, dus herhaalbaar.
    [...leden].sort((a, b) => (a.beoordeling === undefined ? 1 : 0) - (b.beoordeling === undefined ? 1 : 0) || vergelijk(a.beoordeling ?? null, b.beoordeling ?? null));
  const legBesteVast = () => generaties.push({ beste: beste?.beoordeling.doel ?? null, berekeningen: punten.length });

  let leden: Lid[] = [];
  for (const g of pop) leden.push({ genoom: g, beoordeling: await waardeer(g) });
  legBesteVast();

  for (generatie = 1; generatie <= inst.generaties && !gestopt; generatie++) {
    if (bewaard.size >= ruimte) {
      gestopt = "uitgeput";
      break;
    }
    const gerangschikt = rangschik(leden);
    const toernooi = () => {
      let winnaar = gerangschikt[kies(gerangschikt.length)];
      for (let i = 0; i < 2; i++) {
        const ander = gerangschikt[kies(gerangschikt.length)];
        if (gerangschikt.indexOf(ander) < gerangschikt.indexOf(winnaar)) winnaar = ander;
      }
      return winnaar.genoom;
    };
    const volgende: number[][] = gerangschikt.slice(0, elite).map((l) => l.genoom);
    const inVolgende = new Set(volgende.map(sleutel));
    while (volgende.length < populatie) {
      const a = toernooi();
      const b = toernooi();
      let kind = toeval() < inst.kruising ? a.map((x, i) => (toeval() < 0.5 ? x : b[i])) : [...a];
      kind = muteer(kind, inst.mutatie);
      // Een kind dat er al is of al gerekend is, levert niets nieuws: harder muteren, een paar keer.
      for (let poging = 0; poging < 10 && (bewaard.has(sleutel(kind)) || inVolgende.has(sleutel(kind))) && bewaard.size + inVolgende.size < ruimte; poging++) {
        kind = muteer(kind, Math.max(inst.mutatie, 0.5));
      }
      inVolgende.add(sleutel(kind));
      volgende.push(kind);
    }
    leden = [];
    for (const g of volgende) leden.push({ genoom: g, beoordeling: await waardeer(g) });
    legBesteVast();
  }
  // `gestopt` verandert ook in `waardeer`: TypeScript ziet dat niet.
  const reden: GenetischeUitkomst["reden"] = (gestopt as GenetischeUitkomst["reden"] | null) ?? "generaties";

  const b = beste as { genoom: number[]; beoordeling: Beoordeling } | null;
  return {
    beste: b ? { waarden: waardenVan(b.genoom), beoordeling: b.beoordeling } : null,
    punten,
    ...(b ? { optimum: bewaard.get(sleutel(b.genoom))!.punt } : {}),
    generaties,
    berekeningen: punten.length,
    afgebroken: reden === "afgebroken",
    geenDoel: !b && punten.some((p) => p.voldoet),
    reden,
  };
}
