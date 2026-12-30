/**
 * Optimaliseren in de tab Varianten (docs/varianten.md, "Optimalisatie").
 *
 * Een optimalisatiemodel zegt welke invoervelden van het blad mogen variëren
 * (ontwerpvariabelen), welke uitkomsten zo laag of zo hoog mogelijk moeten (doelen: het
 * eerste is het hoofddoel, de rest telt mee voor het Pareto-front), welke toetsen moeten
 * voldoen (randvoorwaarden) en hoe er gezocht wordt (strategieën, elk een rij zoekblokken).
 *
 * Het model is één tekst (`modelTekst`/`leesModel`): de weergave Code toont die tekst, de
 * weergave Visueel bewerkt hetzelfde model. Zo blijven de instellingen en de volgorde van
 * de zoekblokken gelijk bij het wisselen.
 *
 * Elke combinatie die een strategie kiest, rekent het blad echt door (`beoordeel`): er
 * wordt niets geïnterpoleerd. Een combinatie is alleen geldig als het blad zelf voldoet,
 * zonder fout, elke actieve randvoorwaarde een getal heeft dat binnen de grens ligt en het
 * hoofddoel een getal is. Een ontbrekende toets telt dus nooit als "voldoet".
 *
 * Zuiver, zonder React of stores: scripts/check-optimalisatie.mjs laadt dit in Node.
 */
import type { Invoerveld } from "../components/calc/bladVersie.ts";
import { kandidaten, voldoetAan } from "./varianten.ts";
import { toevalVan } from "./genetisch.ts";
import { afkoelen, convex, exact, gradient, type ZoekOmgeving } from "./zoekmethoden.ts";
import type { Nagerekend } from "./narekenen.ts";

export type Richting = "min" | "max";

export interface OptDoel {
  /** Een uitkomst van het blad die een getal is, zoals de kosten `K`. */
  uitkomst: string;
  richting: Richting;
  /** Bij een gelijk doel wint de laagste van deze uitkomst: bij minste beton de goedkoopste. Niet in de tekst van het model. */
  daarna?: string;
}

export interface OptVariabele {
  veld: string;
  /** Bij een getal: van, tot en stap in de eenheid van het veld. */
  van?: string;
  tot?: string;
  stap?: string;
  /** Bij een keuzelijst: de waarden van de keuzes die meedoen. Bij een getal: een vaste lijst in plaats van een bereik, zoals staafdiameters. */
  keuzes?: string[];
  /**
   * Een binnenste variabele, zoals de wapening: een andere waarde vraagt geen nieuw duur
   * rekenmodel. Het blok `gelaagd` zoekt hem apart uit bij elke keuze van de andere.
   */
  binnen?: boolean;
  /** Gekoppeld: krijgt altijd de waarde van dit andere veld, zoals L_y die van L_x. Dan geen eigen bereik. */
  gelijk?: string;
}

export interface OptVoorwaarde {
  uitkomst: string;
  teken: "<=" | ">=";
  grens: number;
  /** Uitgezet: telt niet mee, maar blijft in het model staan. */
  uit?: boolean;
}

export type OptBlok =
  | { soort: "rooster" }
  | { soort: "verkennen"; aantal: number; zaad: number }
  | { soort: "genetisch"; populatie: number; generaties: number; zaad: number }
  | { soort: "patroon"; max: number }
  | { soort: "gelaagd"; buiten: number; binnen: number; zaad: number }
  | { soort: "convex"; max: number }
  | { soort: "afkoelen"; max: number; zaad: number }
  | { soort: "gradient"; max: number }
  | { soort: "exact"; max: number };

export interface OptStrategie {
  naam: string;
  /** Kiest zelf de blokken bij de grootte van de zoekruimte (`automatischeBlokken`). */
  automatisch?: boolean;
  blokken: OptBlok[];
}

export interface OptModel {
  doelen: OptDoel[];
  variabelen: OptVariabele[];
  voorwaarden: OptVoorwaarde[];
  /** De hoogste maatgevende UC van het blad die nog telt als voldoet. */
  grens: number;
  strategieen: OptStrategie[];
}

/** Zoveel combinaties rekent een rooster hoogstens door. */
export const MAX_ROOSTER_OPT = 2000;
/** Zoveel waarden heeft een getal hoogstens. */
export const MAX_WAARDEN = 200;
/** Tot zoveel combinaties rekent de automatische strategie alles door. */
export const AUTOMATISCH_ROOSTER = 1000;

export const BLOK_STANDAARD: Record<OptBlok["soort"], OptBlok> = {
  rooster: { soort: "rooster" },
  verkennen: { soort: "verkennen", aantal: 40, zaad: 1 },
  genetisch: { soort: "genetisch", populatie: 16, generaties: 12, zaad: 1 },
  patroon: { soort: "patroon", max: 80 },
  gelaagd: { soort: "gelaagd", buiten: 40, binnen: 24, zaad: 1 },
  convex: { soort: "convex", max: 80 },
  afkoelen: { soort: "afkoelen", max: 150, zaad: 1 },
  gradient: { soort: "gradient", max: 80 },
  exact: { soort: "exact", max: 300 },
};

export function leegModel(): OptModel {
  return { doelen: [], variabelen: [], voorwaarden: [], grens: 1, strategieen: [{ naam: "", automatisch: true, blokken: [] }] };
}

// ─── Tekstvorm ────────────────────────────────────────────────────────────────

const getal = (t: string | undefined) => (t === undefined ? NaN : Number(t.trim().replace(",", ".")));
const metAanhalingstekens = (t: string) => `"${t.replace(/"/g, "'")}"`;

/**
 * Het model als tekst, regel voor regel:
 *
 *     doel min K
 *     doel min CO2
 *     variabele h van 150 tot 400 stap 25
 *     variabele d keuzes 300 | 350 | 400
 *     variabele s_o binnen van 100 tot 200 stap 25
 *     variabele L_y gelijk aan L_x
 *     voorwaarde UC_pons <= 1
 *     voorwaarde UC_doorbuiging <= 1 uit
 *     grens 1
 *     strategie "Automatisch" automatisch
 *     strategie "Genetisch algoritme"
 *       genetisch populatie 16 generaties 12 zaad 1
 *       patroon max 80
 *     strategie "Gelaagd"
 *       gelaagd buiten 40 binnen 24 zaad 1
 *     strategie "Convex"
 *       convex max 80
 *       exact max 300
 *     strategie "Dalen"
 *       gradient max 80
 *       afkoelen max 150 zaad 1
 */
export function modelTekst(m: OptModel, taal = "nl"): string {
  const nl = modelTekstNl(m);
  return taal.startsWith("nl") ? nl : nl.split("\n").map((r) => zetWoorden(r, NAAR_EN)).join("\n");
}

/**
 * De sleutelwoorden in het Engels: de weergave Code volgt de taal van de app, zoals de
 * rekentaal. `leesModel` leest beide; bewaard wordt altijd de Nederlandse vorm.
 */
const NAAR_EN: Record<string, string> = {
  doel: "objective", variabele: "variable", van: "from", tot: "to", stap: "step", keuzes: "choices",
  voorwaarde: "constraint", uit: "off", grens: "limit", strategie: "strategy", automatisch: "automatic",
  rooster: "grid", verkennen: "explore", genetisch: "genetic", patroon: "pattern",
  aantal: "count", zaad: "seed", populatie: "population", generaties: "generations", max: "max",
  gelaagd: "layered", buiten: "outer", binnen: "inner", gelijk: "equal",
  afkoelen: "anneal", gradient: "gradient", convex: "convex", exact: "exact",
};
const NAAR_NL: Record<string, string> = Object.fromEntries(Object.entries(NAAR_EN).map(([a, b]) => [b, a]));

/**
 * Vertaalt de sleutelwoorden van één regel, alleen op de plaatsen waar een sleutelwoord
 * staat: een veld dat `to` of `step` heet, blijft zo heten.
 */
function zetWoorden(regel: string, kaart: Record<string, string>): string {
  const inspring = /^\s*/.exec(regel)![0];
  const romp = regel.slice(inspring.length);
  const w = (t: string | undefined) => (t !== undefined && kaart[t] !== undefined ? kaart[t] : t);
  const eerste = /^\S+/.exec(romp)?.[0] ?? "";
  const opdracht = w(eerste)!;
  const nl = NAAR_NL[opdracht] ?? opdracht;
  if (nl === "strategie") {
    const m = /^(\S+)(\s+"[^"]*")(\s*)(\S+)?\s*$/.exec(romp);
    return m ? `${inspring}${opdracht}${m[2]}${m[4] ? `${m[3]}${w(m[4])}` : ""}` : `${inspring}${opdracht}${romp.slice(eerste.length)}`;
  }
  const delen = romp.split(/\s+/);
  delen[0] = opdracht;
  if (nl === "variabele") {
    if (["gelijk", "equal"].includes(delen[2] ?? "") && delen.length === 5) {
      const naarEn = kaart === NAAR_EN;
      return `${inspring}${opdracht} ${delen[1]} ${naarEn ? "equal to" : "gelijk aan"} ${delen[4]}`;
    }
    // `binnen` staat vóór het bereik en schuift de rest een plaats op.
    const o = ["binnen", "inner"].includes(delen[2] ?? "") ? 1 : 0;
    if (["keuzes", "choices"].includes(delen[2 + o] ?? "")) {
      const na = romp.replace(o ? /^\S+\s+\S+\s+\S+\s+\S+/ : /^\S+\s+\S+\s+\S+/, "");
      return `${inspring}${opdracht} ${delen[1]} ${o ? `${w(delen[2])} ` : ""}${w(delen[2 + o])}${na}`;
    }
    for (const i of o ? [2, 3, 5, 7] : [2, 4, 6]) delen[i] = w(delen[i])!;
  } else if (nl === "voorwaarde") delen[4] = w(delen[4])!;
  else if (nl in BLOK_STANDAARD) for (let i = 1; i < delen.length; i += 2) delen[i] = w(delen[i])!;
  return inspring + delen.filter((d) => d !== undefined).join(" ");
}

function modelTekstNl(m: OptModel): string {
  const r: string[] = [];
  for (const d of m.doelen) r.push(`doel ${d.richting} ${d.uitkomst}`);
  for (const v of m.variabelen) {
    if (v.gelijk) r.push(`variabele ${v.veld} gelijk aan ${v.gelijk}`);
    else if (v.keuzes) r.push(`variabele ${v.veld}${v.binnen ? " binnen" : ""} keuzes ${v.keuzes.join(" | ")}`);
    else r.push(`variabele ${v.veld}${v.binnen ? " binnen" : ""} van ${v.van ?? ""} tot ${v.tot ?? ""} stap ${v.stap ?? ""}`.replace(/\s+/g, " ").trim());
  }
  for (const c of m.voorwaarden) r.push(`voorwaarde ${c.uitkomst} ${c.teken} ${c.grens}${c.uit ? " uit" : ""}`);
  r.push(`grens ${m.grens}`);
  for (const s of m.strategieen) {
    r.push(`strategie ${metAanhalingstekens(s.naam)}${s.automatisch ? " automatisch" : ""}`);
    if (s.automatisch) continue;
    for (const b of s.blokken) {
      if (b.soort === "rooster") r.push("  rooster");
      else if (b.soort === "verkennen") r.push(`  verkennen aantal ${b.aantal} zaad ${b.zaad}`);
      else if (b.soort === "genetisch") r.push(`  genetisch populatie ${b.populatie} generaties ${b.generaties} zaad ${b.zaad}`);
      else if (b.soort === "gelaagd") r.push(`  gelaagd buiten ${b.buiten} binnen ${b.binnen} zaad ${b.zaad}`);
      else r.push(`  ${b.soort} max ${b.max}${b.soort === "afkoelen" ? ` zaad ${b.zaad}` : ""}`);
    }
  }
  return r.join("\n");
}

export interface TekstFout {
  /** Het regelnummer, vanaf 1. */
  regel: number;
  /** Een sleutel voor de schermtekst (`optimalisatie.code.<sleutel>`). */
  sleutel: string;
}

/** De sleutel-waardeparen na een opdracht: `populatie 16 generaties 12` → { populatie: "16", … }. */
function paren(delen: string[]): Record<string, string> {
  const uit: Record<string, string> = {};
  for (let i = 0; i + 1 < delen.length; i += 2) uit[delen[i]] = delen[i + 1];
  return uit;
}

const heelGetal = (t: string | undefined, standaard: number, min: number, max: number) => {
  const x = Math.round(getal(t));
  return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : standaard;
};

/** Leest de tekstvorm. Een regel die niet klopt, komt in `fouten` en telt niet mee. */
export function leesModel(tekst: string): { model: OptModel; fouten: TekstFout[] } {
  const model: OptModel = { doelen: [], variabelen: [], voorwaarden: [], grens: 1, strategieen: [] };
  const fouten: TekstFout[] = [];
  const regels = tekst.split(/\r?\n/);
  regels.forEach((ruw, i) => {
    const regel = zetWoorden(ruw.replace(/(^|\s)#.*$/, "").trim(), NAAR_NL);
    if (!regel) return;
    const fout = (sleutel: string) => fouten.push({ regel: i + 1, sleutel });
    const delen = regel.split(/\s+/);
    const [opdracht] = delen;
    if (opdracht === "doel") {
      const [, richting, uitkomst] = delen;
      if ((richting !== "min" && richting !== "max") || !uitkomst || delen.length !== 3) return fout("doel");
      if (model.doelen.some((d) => d.uitkomst === uitkomst)) return fout("dubbel");
      model.doelen.push({ uitkomst, richting });
    } else if (opdracht === "variabele") {
      const veld = delen[1];
      if (!veld) return fout("variabele");
      if (model.variabelen.some((v) => v.veld === veld)) return fout("dubbel");
      if (delen[2] === "gelijk") {
        if (delen[3] !== "aan" || !delen[4] || delen.length !== 5 || delen[4] === veld) return fout("variabele");
        model.variabelen.push({ veld, gelijk: delen[4] });
        return;
      }
      const binnen = delen[2] === "binnen" ? { binnen: true } : {};
      if (delen[2] === "binnen") delen.splice(2, 1);
      if (delen[2] === "keuzes") {
        const keuzes = regel.slice(regel.indexOf("keuzes") + 6).split("|").map((k) => k.trim()).filter(Boolean);
        if (!keuzes.length) return fout("variabele");
        model.variabelen.push({ veld, keuzes, ...binnen });
      } else {
        const p = paren(delen.slice(2));
        if (p.van === undefined || p.tot === undefined) return fout("variabele");
        model.variabelen.push({ veld, van: p.van, tot: p.tot, ...(p.stap !== undefined ? { stap: p.stap } : {}), ...binnen });
      }
    } else if (opdracht === "voorwaarde") {
      const [, uitkomst, teken, grens, extra] = delen;
      const g = getal(grens);
      if (!uitkomst || (teken !== "<=" && teken !== ">=") || !Number.isFinite(g) || (extra !== undefined && extra !== "uit") || delen.length > 5) return fout("voorwaarde");
      model.voorwaarden.push({ uitkomst, teken, grens: g, ...(extra === "uit" ? { uit: true } : {}) });
    } else if (opdracht === "grens") {
      const g = getal(delen[1]);
      if (!(g > 0) || delen.length !== 2) return fout("grens");
      model.grens = g;
    } else if (opdracht === "strategie") {
      const m = /^strategie\s+"([^"]*)"\s*(automatisch)?\s*$/.exec(regel);
      if (!m) return fout("strategie");
      model.strategieen.push({ naam: m[1], ...(m[2] ? { automatisch: true } : {}), blokken: [] });
    } else if (opdracht in BLOK_STANDAARD) {
      const s = model.strategieen[model.strategieen.length - 1];
      if (!s) return fout("zonderStrategie");
      if (s.automatisch) return fout("automatisch");
      const p = paren(delen.slice(1));
      if (opdracht === "rooster") s.blokken.push({ soort: "rooster" });
      else if (opdracht === "verkennen") s.blokken.push({ soort: "verkennen", aantal: heelGetal(p.aantal, 40, 1, 2000), zaad: heelGetal(p.zaad, 1, 0, 2 ** 31) });
      else if (opdracht === "genetisch") {
        s.blokken.push({ soort: "genetisch", populatie: heelGetal(p.populatie, 16, 4, 200), generaties: heelGetal(p.generaties, 12, 1, 200), zaad: heelGetal(p.zaad, 1, 0, 2 ** 31) });
      } else if (opdracht === "gelaagd") {
        s.blokken.push({ soort: "gelaagd", buiten: heelGetal(p.buiten, 40, 1, 2000), binnen: heelGetal(p.binnen, 24, 1, 500), zaad: heelGetal(p.zaad, 1, 0, 2 ** 31) });
      } else if (opdracht === "afkoelen") s.blokken.push({ soort: "afkoelen", max: heelGetal(p.max, 150, 1, 2000), zaad: heelGetal(p.zaad, 1, 0, 2 ** 31) });
      else if (opdracht === "exact") s.blokken.push({ soort: "exact", max: heelGetal(p.max, 300, 1, 2000) });
      else s.blokken.push({ soort: opdracht as "patroon" | "convex" | "gradient", max: heelGetal(p.max, 80, 1, 2000) });
    } else fout("onbekend");
  });
  if (!model.strategieen.length) model.strategieen.push({ naam: "", automatisch: true, blokken: [] });
  return { model, fouten };
}

// ─── De zoekruimte ────────────────────────────────────────────────────────────

/** Een variabele met de waarden die hij mag aannemen, van klein naar groot (of in de volgorde van de keuzelijst). */
export interface Dimensie {
  veld: string;
  waarden: string[];
  /** Een getal: buren liggen naast elkaar. Een keuzelijst: alleen bij een geordende lijst. */
  geordend: boolean;
  /** Een keuzelijst: de waarden zijn nummers van keuzes, geen maten. */
  keuze?: boolean;
  /** Zie `OptVariabele.binnen`. */
  binnen?: boolean;
  /** Doet alleen mee bij deze keuze van een ander veld, zoals de maat van een ponskop bij "ja". */
  voorwaarde?: { veld: string; waarde: string };
}

/** Een invoerveld, met de keuze waaronder het meedoet als het blad die heeft (varianten/velden.ts). */
export type OptVeld = Invoerveld & { voorwaarde?: { veld: string; waarde: string } };

export function dimensies(model: OptModel, velden: readonly OptVeld[]): Dimensie[] {
  const uit: Dimensie[] = [];
  for (const v of model.variabelen) {
    const veld = velden.find((x) => x.naam === v.veld);
    if (!veld || v.gelijk) continue;
    const waarden = veld.soort === "keuze"
      ? kandidaten(veld, { van: "", tot: "", keuzes: v.keuzes ?? veld.keuzes.map((k) => k.value) })
      : v.keuzes
      ? [...new Set(v.keuzes.map(getal).filter(Number.isFinite))].sort((a, b) => a - b).slice(0, MAX_WAARDEN).map(String)
      : kandidaten(veld, { van: v.van ?? "", tot: v.tot ?? "", stap: v.stap ?? "" }, MAX_WAARDEN);
    if (waarden.length) uit.push({ veld: v.veld, waarden, geordend: veld.soort !== "keuze" || waarden.every((w) => Number.isFinite(getal(w))), ...(veld.soort === "keuze" ? { keuze: true } : {}), ...(v.binnen ? { binnen: true } : {}), ...(veld.voorwaarde ? { voorwaarde: veld.voorwaarde } : {}) });
  }
  return uit;
}

/** De gekoppelde velden met het veld waarvan ze de waarde krijgen; alleen als dat veld zelf varieert. */
export function koppelingen(model: OptModel, dims: readonly Pick<Dimensie, "veld">[]): { veld: string; van: string }[] {
  return model.variabelen.flatMap((v) => (v.gelijk && dims.some((d) => d.veld === v.gelijk) ? [{ veld: v.veld, van: v.gelijk }] : []));
}

/**
 * Het aantal verschillende combinaties: het product van het aantal waarden per variabele,
 * waarbij een variabele onder een keuze alleen bij die keuze telt.
 */
export function ruimteVan(dims: readonly Dimensie[]): number {
  if (!dims.length) return 0;
  const onder = (d: Dimensie) => dims.filter((x) => x.voorwaarde?.veld === d.veld && x !== d);
  const vrij = dims.filter((d) => !dims.some((x) => x !== d && x.veld === d.voorwaarde?.veld));
  return vrij.reduce((n, d) => n * d.waarden.reduce((som, w) => som + onder(d).reduce((m, x) => m * (x.voorwaarde!.waarde === w ? x.waarden.length : 1), 1), 0), 1);
}

/** Doet deze variabele mee bij deze waarden? Een maat van de ponskop niet als er geen kop is. */
export function doetMee(d: Pick<Dimensie, "voorwaarde">, waarden: Readonly<Record<string, string | undefined>>): boolean {
  const w = d.voorwaarde ? waarden[d.voorwaarde.veld] : undefined;
  return w === undefined || w.trim() === d.voorwaarde!.waarde;
}

/**
 * De blokken van een automatische strategie: alles doorrekenen als dat kan. Anders met
 * binnenste variabelen (`gelaagd`) in twee lagen, en zonder verkennen, genetisch en verfijnen.
 */
export function automatischeBlokken(ruimte: number, gelaagd = false): OptBlok[] {
  if (ruimte <= AUTOMATISCH_ROOSTER) return [{ soort: "rooster" }];
  if (gelaagd) return [BLOK_STANDAARD.gelaagd, { soort: "patroon", max: 160 }];
  return [{ soort: "verkennen", aantal: 40, zaad: 1 }, { soort: "genetisch", populatie: 20, generaties: 12, zaad: 1 }, { soort: "patroon", max: 120 }];
}

// ─── Doorrekenen ──────────────────────────────────────────────────────────────

/** Wat het blad bij één combinatie zegt; `null` als het niet doorrekent. */
export interface Beoordeeld {
  resultaat: { uc: number | null; voldoet: boolean | null; nietGetoetst?: boolean };
  getallen: Record<string, number>;
  fout?: string;
  /**
   * De ondergrenzen die het blad gaf vóór het dure rekenmodel (varianten.ts): `K_ogr` is nooit
   * groter dan `K`, `K_buiten_ogr` ook niet bij een andere keuze van de binnenste variabelen.
   */
  ondergrenzen?: Record<string, number>;
  /** Niet doorgerekend: de ondergrens was al genoeg om hem te laten afvallen (`stop`). */
  afgevallen?: boolean;
}

/**
 * Waarom een combinatie niet telt. `duurder`: de ondergrens van het hoofddoel was al niet beter
 * dan de beste. `zeker`: een ondergrens van een UC was al te hoog. Beide zonder het rekenmodel.
 */
export type Reden = "fout" | "blad" | "voorwaarde" | "doel" | "duurder" | "zeker" | null;

export interface OptPunt {
  /** De waarden van de variabelen. */
  waarden: Record<string, string>;
  /** Alle getallen uit de uitwerking; leeg als het blad niet doorrekent. */
  getallen: Record<string, number>;
  uc: number | null;
  /** Geldig: het blad voldoet, elke actieve randvoorwaarde ook, en het hoofddoel is een getal. */
  geldig: boolean;
  /** Waarom niet geldig. */
  reden: Reden;
  /** De strategie die hem als eerste doorrekende, en het blok daarin. */
  strategie: number;
  blok: number;
  ondergrenzen?: Record<string, number>;
  /** Het oordeel van de zwaardere controle van het blad, als die dit ontwerp narekende (narekenen.ts). */
  nagerekend?: Nagerekend;
}

/** Eén stap van het zoeken: welk punt, en waarom daar gekeken is. */
export interface OptStap {
  /** Index in de punten. */
  p: number;
  strategie: number;
  blok: number;
  fase: Fase;
  /** Het beste punt van de strategie na deze stap; ontbreekt zolang niets voldoet. */
  beste?: number;
}

/**
 * De fasen van het zoeken: gespreid verkennen, vanaf de beste naar de buren (richting), met twee
 * variabelen tegelijk (sprong), de binnenste variabelen bij één keuze (binnen), of alles op een rij.
 */
export type Fase = "start" | "spreiden" | "richting" | "sprong" | "binnen" | "alles" | "generatie";

export interface BlokVerloop {
  soort: OptBlok["soort"];
  /** Zoveel combinaties vroeg het blok. */
  evaluaties: number;
  /** Zoveel daarvan waren nieuw voor deze strategie. */
  nieuw: number;
  /** Het beste hoofddoel van de strategie na dit blok; null zonder geldige combinatie. */
  beste: number | null;
  /** Waarom het blok niet (helemaal) liep. */
  melding?: "teGroot" | "afgebroken" | "omgevingBewezen" | "omgevingNietAf";
}

export interface StrategieUitkomst {
  naam: string;
  automatisch: boolean;
  blokken: BlokVerloop[];
  /** De punten (index in `OptUitkomst.punten`) die deze strategie bezocht, in volgorde. */
  bezocht: number[];
  /** De beste geldige combinatie; ontbreekt als er geen is. */
  beste?: number;
  /** Het verloop van het beste hoofddoel na elke berekening, voor het zoekverloop. */
  verloop: (number | null)[];
  /** Alles is doorgerekend: het optimum is bewezen voor deze zoekruimte. */
  bewezen: boolean;
}

export interface OptUitkomst {
  punten: OptPunt[];
  strategieen: StrategieUitkomst[];
  /** De beste geldige combinatie over alle strategieën. */
  beste?: number;
  /** Het Pareto-front over alle doelen, gesorteerd op het hoofddoel. */
  pareto: number[];
  /** Per doel de beste geldige combinatie: de uitersten. */
  uitersten: (number | undefined)[];
  ruimte: number;
  /** Zoveel keer rekende het blad echt. */
  berekeningen: number;
  /** Zoveel combinaties vielen af op hun ondergrens, zonder het rekenmodel. */
  afgevallen: number;
  /** De ondergrens van het blad bleek hoger dan de uitkomst: daarna viel niets meer af op prijs. */
  ondergrensFout?: boolean;
  /** Elke stap in volgorde, om het zoeken terug te kijken. */
  stappen: OptStap[];
  afgebroken: boolean;
}

export interface OptStand {
  strategie: number;
  blok: number;
  berekeningen: number;
  beste: number | null;
  /** De soort van het zoekblok dat loopt. */
  soort?: OptBlok["soort"];
  /** De grootte van de zoekruimte: bij een rooster het aantal dat er komt. */
  ruimte?: number;
  /** De combinatie die nu doorgerekend wordt; weg zodra haar uitkomst er is. */
  nu?: Record<string, string>;
  /** De laatste combinatie met een uitkomst. */
  laatste?: OptPunt;
  /** De beste combinatie tot nu toe, ook als die niet voldoet. */
  bestePunt?: OptPunt;
  /** Het aantal doorgerekende combinaties dat voldoet. */
  geldig?: number;
  /** Zie `OptUitkomst`; tijdens het zoeken groeien deze lijsten door. */
  afgevallen?: number;
  fase?: Fase;
  punten?: readonly OptPunt[];
  stappen?: readonly OptStap[];
}

/** Het hoofddoel als getal dat zo laag mogelijk moet; Infinity zonder getal. */
export function score(p: Pick<OptPunt, "getallen">, doel: OptDoel | undefined): number {
  if (!doel) return 0;
  const x = p.getallen[doel.uitkomst];
  if (typeof x !== "number" || !Number.isFinite(x)) return Infinity;
  return doel.richting === "max" ? -x : x;
}

/** Wat een combinatie waard is; `null` als het blad niet doorrekent. */
export function beoordeelPunt(b: Beoordeeld | null, model: OptModel): { geldig: boolean; reden: Reden } {
  if (!b || b.fout) return { geldig: false, reden: "fout" };
  if (b.afgevallen) return { geldig: false, reden: (b.ondergrenzen?.UC_max_ogr ?? 0) > model.grens ? "zeker" : "duurder" };
  if (!voldoetAan(b.resultaat, model.grens)) return { geldig: false, reden: "blad" };
  for (const c of model.voorwaarden) {
    if (c.uit) continue;
    const x = b.getallen[c.uitkomst];
    if (typeof x !== "number" || !Number.isFinite(x)) return { geldig: false, reden: "voorwaarde" };
    if (c.teken === "<=" ? x > c.grens : x < c.grens) return { geldig: false, reden: "voorwaarde" };
  }
  const doel = model.doelen[0];
  if (doel) {
    const x = b.getallen[doel.uitkomst];
    if (typeof x !== "number" || !Number.isFinite(x)) return { geldig: false, reden: "doel" };
  }
  return { geldig: true, reden: null };
}

/** Binnen deze afstand zijn twee doelen gelijk: afronding in het blad telt niet. */
const gelijkMarge = (x: number) => 1e-9 * Math.max(1, Math.abs(x));

/**
 * Vergelijkt twee punten om de beste te kiezen: negatief als `a` beter is. Geldig wint
 * altijd van ongeldig; tussen geldige het laagste hoofddoel; tussen ongeldige de kleinste UC.
 */
export function vergelijkPunten(a: OptPunt, b: OptPunt, doel: OptDoel | undefined): number {
  if (a.geldig !== b.geldig) return a.geldig ? -1 : 1;
  if (a.geldig) {
    const [x, y] = [score(a, doel), score(b, doel)];
    if (!doel?.daarna || Math.abs(x - y) > gelijkMarge(y)) return x - y;
    const s = score(a, { uitkomst: doel.daarna, richting: "min" }) - score(b, { uitkomst: doel.daarna, richting: "min" });
    return Number.isNaN(s) ? 0 : s;
  }
  const uc = (p: OptPunt) => (p.uc !== null && Number.isFinite(p.uc) ? p.uc : Infinity);
  const d = uc(a) - uc(b);
  if (d && !Number.isNaN(d)) return d;
  // Twee die op prijs afvielen: de laagste ondergrens is het dichtst bij de beste.
  const g = (p: OptPunt) => p.ondergrenzen?.[`${doel?.uitkomst}_ogr`];
  return a.reden === "duurder" && b.reden === "duurder" ? (g(a) ?? 0) - (g(b) ?? 0) : 0;
}

/** Het Pareto-front: de geldige punten waarvan geen ander op elk doel minstens zo goed en op één beter is. */
export function paretoFront(punten: readonly OptPunt[], doelen: readonly OptDoel[]): number[] {
  if (!doelen.length) return [];
  const kandidaat = punten
    .map((p, i) => ({ i, s: doelen.map((d) => score(p, d)) }))
    .filter((x) => punten[x.i].geldig && x.s.every(Number.isFinite));
  const front = kandidaat.filter((a) => !kandidaat.some((b) => b !== a && b.s.every((x, k) => x <= a.s[k]) && b.s.some((x, k) => x < a.s[k])));
  // Gelijke punten (dezelfde doelen) één keer.
  const gezien = new Set<string>();
  return front
    .sort((a, b) => a.s[0] - b.s[0] || (a.s[1] ?? 0) - (b.s[1] ?? 0))
    .filter((x) => {
      const k = x.s.join(",");
      if (gezien.has(k)) return false;
      gezien.add(k);
      return true;
    })
    .map((x) => x.i);
}

export interface OptOpties {
  afbreken?: () => boolean;
  voortgang?: (stand: OptStand) => void;
  /** De invoer van het blad nu: daar begint patroonzoeken zonder eerder punt. */
  start?: Record<string, string>;
  /** Zoveel combinaties van een rooster rekenen tegelijk (standaard 1); de volgorde en de uitkomst blijven gelijk. */
  tegelijk?: number;
}

/**
 * Zoekt met elke strategie van het model. Een combinatie die al gerekend is, rekent niet
 * nog eens (ook niet in een andere strategie), maar telt voor elke strategie die hem
 * vraagt als evaluatie, zodat strategieën eerlijk te vergelijken zijn.
 */
export async function optimaliseer(
  model: OptModel,
  velden: readonly OptVeld[],
  /** `stop` zegt bij de ondergrenzen van het blad of het dure rekenmodel nog zin heeft. */
  beoordeel: (waarden: Record<string, string>, stop: (ondergrenzen: Record<string, number>) => boolean) => Promise<Beoordeeld | null>,
  opties: OptOpties = {},
): Promise<OptUitkomst> {
  const dims = dimensies(model, velden);
  const ruimte = ruimteVan(dims);
  const doel = model.doelen[0];
  const afbreken = opties.afbreken ?? (() => false);
  const punten: OptPunt[] = [];
  const index = new Map<string, number>();
  const koppels = koppelingen(model, dims);
  const stappen: OptStap[] = [];
  let berekeningen = 0;
  let afgevallen = 0;
  let afgebroken = false;
  let ondergrensFout = false;
  const sleutel = (g: readonly number[]) => g.join(",");
  /** Een variabele die niet meedoet krijgt zijn eerste waarde: zo rekent dezelfde vloer maar één keer. */
  const normaal = (g: readonly number[]) => {
    const w: Record<string, string | undefined> = { ...opties.start, ...waardenVan(g) };
    return g.map((x, k) => (doetMee(dims[k], w) ? x : 0));
  };
  const waardenVan = (g: readonly number[]) => {
    const w: Record<string, string> = Object.fromEntries(dims.map((d, k) => [d.veld, d.waarden[g[k]]]));
    for (const { veld, van } of koppels) w[veld] = w[van];
    return w;
  };
  /** De waarden van een punt, zonder wat bij deze keuzes niet meedoet: de maat van een ponskop die er niet is. */
  const puntWaarden = (g: readonly number[]) => {
    const w = waardenVan(g);
    const samen = { ...opties.start, ...w };
    return Object.fromEntries(Object.entries(w).filter(([veld]) => { const d = dims.find((x) => x.veld === veld); return !d || doetMee(d, samen); }));
  };
  const strategieen: StrategieUitkomst[] = [];
  /** Combinaties van een rooster die alvast rekenen; `reken` haalt ze op volgorde op. */
  const vooruit = new Map<string, Promise<Beoordeeld | null>>();
  const oordeel = (g: readonly number[]) => Promise.resolve().then(() => beoordeel(puntWaarden(g), (o) => valtAf(o))).catch(() => null);
  /** Het laagste hoofddoel van de strategie die loopt, als er iets voldoet. */
  let drempel = Infinity;
  /** Bij een gelijk doel telt de tweede uitkomst (`daarna`): dan pas te duur als ook die niet lager kan. */
  let drempelDaarna = Infinity;
  const teDuur = (o: Record<string, number> | undefined, soort: "_ogr" | "_buiten_ogr") => {
    if (ondergrensFout || model.doelen.length !== 1 || doel.richting !== "min") return false;
    const x = o?.[doel.uitkomst + soort] ?? -Infinity;
    if (!doel.daarna || !(drempel < Infinity)) return x >= drempel;
    return x > drempel + gelijkMarge(drempel) || (x >= drempel - gelijkMarge(drempel) && (o?.[doel.daarna + soort] ?? -Infinity) >= drempelDaarna);
  };
  /** Een helling meten kan alleen met de echte uitkomst: dan valt niets vooraf af op prijs. */
  let helling = false;
  /** Alleen bij één doel: met een tweede doel kan een duurdere combinatie op het front liggen. */
  const valtAf = (o: Record<string, number>) => (o.UC_max_ogr ?? 0) > model.grens || (!helling && teDuur(o, "_ogr"));

  /** Laat combinaties die eraan komen alvast rekenen, zoveel als er tegelijk mogen. */
  const alvast = (lijst: number[][]) => {
    const tegelijk = Math.max(1, opties.tegelijk ?? 1);
    if (tegelijk === 1 || afbreken()) return;
    for (const ruw of lijst.slice(0, tegelijk)) {
      const g = normaal(ruw);
      const k = sleutel(g);
      if (!index.has(k) && !vooruit.has(k)) vooruit.set(k, oordeel(g));
    }
  };

  for (let si = 0; si < model.strategieen.length && dims.length; si++) {
    const s = model.strategieen[si];
    const blokken = s.automatisch ? automatischeBlokken(ruimte, dims.some((d) => d.binnen)) : s.blokken;
    const su: StrategieUitkomst = { naam: s.naam, automatisch: !!s.automatisch, blokken: [], bezocht: [], verloop: [], bewezen: false };
    strategieen.push(su);
    const bezocht = new Set<number>();
    let fase: Fase = "start";
    drempel = Infinity;
    drempelDaarna = Infinity;
    let beste: number | undefined;
    let besteGenoom: number[] | undefined;
    let laatste: OptPunt | undefined;

    const reken = async (ruw: number[], bi: number): Promise<OptPunt | null> => {
      const g = normaal(ruw);
      if (afbreken()) {
        afgebroken = true;
        return null;
      }
      const k = sleutel(g);
      let i = index.get(k);
      // Op prijs afgevallen bij een eerdere strategie, maar hier nog niet te duur: dan alsnog rekenen.
      const opnieuw = i !== undefined && punten[i].reden === "duurder" && !valtAf(punten[i].ondergrenzen ?? {});
      if (i === undefined || opnieuw) {
        const waarden = puntWaarden(g);
        // Vóór het rekenen: wat er nu aan de beurt is. Een blad met Open FEM Studio rekent lang.
        opties.voortgang?.({ ...stand(bi), nu: waarden });
        const b = await (vooruit.get(k) ?? oordeel(g));
        vooruit.delete(k);
        if (b?.afgevallen) afgevallen++;
        else berekeningen++;
        const o = beoordeelPunt(b, model);
        const grens = b?.ondergrenzen?.[`${doel?.uitkomst}_ogr`];
        if (!b?.afgevallen && doel && grens !== undefined && grens > (b?.getallen[doel.uitkomst] ?? Infinity) + 0.01) ondergrensFout = true;
        const punt: OptPunt = { waarden, getallen: b?.afgevallen ? {} : b?.getallen ?? {}, uc: b?.afgevallen ? null : b?.resultaat.uc ?? null, ...o, strategie: si, blok: bi, ...(b?.ondergrenzen ? { ondergrenzen: b.ondergrenzen } : {}) };
        if (i === undefined) {
          i = punten.length;
          punten.push(punt);
          index.set(k, i);
        } else punten[i] = punt;
      }
      const p = punten[i];
      if (!bezocht.has(i)) {
        bezocht.add(i);
        su.bezocht.push(i);
        verloop.nieuw++;
      }
      verloop.evaluaties++;
      if (beste === undefined || vergelijkPunten(p, punten[beste], doel) < 0) {
        beste = i;
        besteGenoom = [...g];
        if (p.geldig) {
          drempel = score(p, doel);
          drempelDaarna = doel?.daarna ? score(p, { uitkomst: doel.daarna, richting: "min" }) : Infinity;
        }
      }
      stappen.push({ p: i, strategie: si, blok: bi, fase, ...(beste !== undefined && punten[beste].geldig ? { beste } : {}) });
      su.verloop.push(beste !== undefined && punten[beste].geldig ? score(punten[beste], doel) * (doel?.richting === "max" ? -1 : 1) : null);
      laatste = p;
      opties.voortgang?.(stand(bi));
      return p;
    };
    const stand = (bi: number): OptStand => ({
      strategie: si,
      blok: bi,
      berekeningen,
      beste: beste !== undefined && punten[beste].geldig ? punten[beste].getallen[doel?.uitkomst ?? ""] ?? null : null,
      soort: blokken[bi]?.soort,
      ruimte,
      ...(beste !== undefined ? { bestePunt: punten[beste] } : {}),
      ...(laatste ? { laatste } : {}),
      geldig: geldigAantal(),
      afgevallen,
      fase,
      punten,
      stappen,
    });
    const geldigAantal = () => punten.reduce((n, q) => n + (q.geldig ? 1 : 0), 0);

    let verloop: BlokVerloop = { soort: "rooster", evaluaties: 0, nieuw: 0, beste: null };
    for (let bi = 0; bi < blokken.length && !afgebroken; bi++) {
      const blok = blokken[bi];
      verloop = { soort: blok.soort, evaluaties: 0, nieuw: 0, beste: null };
      su.blokken.push(verloop);
      const toeval = toevalVan("zaad" in blok ? blok.zaad + si * 7919 : si);
      const willekeurig = () => dims.map((d) => Math.min(d.waarden.length - 1, Math.floor(toeval() * d.waarden.length)));

      if (blok.soort === "rooster") {
        fase = "alles";
        const vol = dims.reduce((n, d) => n * d.waarden.length, 1);
        if (vol > MAX_ROOSTER_OPT) verloop.melding = "teGroot";
        else {
          /** De n-de combinatie: de laatste variabele loopt het snelst. */
          const combinatie = (n: number) => {
            const g = dims.map(() => 0);
            for (let k = dims.length - 1, rest = n; k >= 0; k--) {
              g[k] = rest % dims[k].waarden.length;
              rest = Math.floor(rest / dims[k].waarden.length);
            }
            return g;
          };
          const tegelijk = Math.max(1, opties.tegelijk ?? 1);
          let compleet = true;
          for (let n = 0; n < vol; n++) {
            // Alvast de volgende: `reken` wacht op volgorde. Zonder `tegelijk` is er niets vooruit te rekenen.
            if (tegelijk > 1 && !afbreken()) for (let j = n; j < Math.min(vol, n + tegelijk); j++) {
              const h = normaal(combinatie(j));
              const k = sleutel(h);
              if (!index.has(k) && !vooruit.has(k)) vooruit.set(k, oordeel(h));
            }
            const c = combinatie(n);
            if (sleutel(c) !== sleutel(normaal(c))) continue;
            if (!(await reken(c, bi))) {
              compleet = false;
              break;
            }
          }
          if (compleet) su.bewezen = true;
        }
      } else if (blok.soort === "verkennen") {
        fase = "spreiden";
        for (let n = 0; n < blok.aantal; n++) if (!(await reken(willekeurig(), bi))) break;
      } else if (blok.soort === "genetisch") {
        fase = "generatie";
        await genetisch(blok, dims, toeval, () => besteGenoom, (g) => reken(g, bi), doel, (g) => {
          const i = index.get(sleutel(g));
          return i !== undefined && bezocht.has(i);
        });
      } else if (blok.soort === "gelaagd") {
        await gelaagd(blok, dims, toeval, besteGenoom ?? startGenoom(dims, opties.start), normaal, (g) => reken(g, bi), doel, alvast, (f) => { fase = f; }, (p) => p.reden === "zeker" || teDuur(p.ondergrenzen, "_buiten_ogr"));
      } else if (blok.soort !== "patroon") {
        fase = "richting";
        const omgeving: ZoekOmgeving = { model, dims, start: besteGenoom ?? startGenoom(dims, opties.start), toeval, reken: (g) => reken(g, bi), alvast };
        helling = blok.soort === "gradient" || blok.soort === "convex";
        if (blok.soort === "convex") await convex(blok.max, omgeving);
        else if (blok.soort === "gradient") await gradient(blok.max, omgeving);
        else if (blok.soort === "afkoelen") await afkoelen(blok.max, omgeving);
        else verloop.melding = (await exact(blok.max, omgeving)) ? "omgevingBewezen" : "omgevingNietAf";
        helling = false;
      } else {
        fase = "richting";
        await patroon(blok, dims, besteGenoom ?? startGenoom(dims, opties.start), (g) => reken(g, bi), doel, () => afgebroken);
      }
      if (afgebroken) verloop.melding = "afgebroken";
      verloop.beste = beste !== undefined && punten[beste].geldig ? punten[beste].getallen[doel?.uitkomst ?? ""] ?? null : null;
    }
    if (beste !== undefined && punten[beste].geldig) su.beste = beste;
  }

  let beste: number | undefined;
  for (const su of strategieen) {
    if (su.beste !== undefined && (beste === undefined || vergelijkPunten(punten[su.beste], punten[beste], doel) < 0)) beste = su.beste;
  }
  const uitersten = model.doelen.map((d) => {
    let b: number | undefined;
    punten.forEach((p, i) => {
      if (p.geldig && Number.isFinite(score(p, d)) && (b === undefined || score(p, d) < score(punten[b], d))) b = i;
    });
    return b;
  });
  return { punten, strategieen, ...(beste !== undefined ? { beste } : {}), pareto: paretoFront(punten, model.doelen), uitersten, ruimte, berekeningen, afgevallen, ...(ondergrensFout ? { ondergrensFout } : {}), stappen, afgebroken };
}

/**
 * Twee zoektochten op hetzelfde blad als één uitkomst: de punten en de stappen van `b` achter die
 * van `a`. Voor het zoeken per keuze (per paaltype): elke keuze houdt zo zijn beste ontwerp.
 */
export function voegSamen(a: OptUitkomst, b: OptUitkomst, doelen: readonly OptDoel[]): OptUitkomst {
  const n = a.punten.length;
  const s = a.strategieen.length;
  const punten = [...a.punten, ...b.punten.map((p) => ({ ...p, strategie: p.strategie + s }))];
  const op = (i: number | undefined) => (i === undefined ? undefined : i + n);
  const besten = [a.beste, op(b.beste)].filter((i): i is number => i !== undefined);
  const beste = besten.sort((x, y) => vergelijkPunten(punten[x], punten[y], doelen[0]))[0];
  // De beste tot dan loopt door over beide zoektochten: na de naad begint hij niet opnieuw.
  let tot = a.stappen[a.stappen.length - 1]?.beste;
  const vervolg = b.stappen.map((x) => {
    const hier = op(x.beste);
    if (hier !== undefined && (tot === undefined || vergelijkPunten(punten[hier], punten[tot], doelen[0]) < 0)) tot = hier;
    const { beste: _eigen, ...rest } = x;
    return { ...rest, p: x.p + n, strategie: x.strategie + s, ...(tot !== undefined ? { beste: tot } : {}) };
  });
  return {
    punten,
    strategieen: [...a.strategieen, ...b.strategieen.map((x) => ({ ...x, bezocht: x.bezocht.map((i) => i + n), ...(x.beste !== undefined ? { beste: x.beste + n } : {}) }))],
    ...(beste !== undefined ? { beste } : {}),
    pareto: paretoFront(punten, doelen),
    uitersten: doelen.map((d, k) => [a.uitersten[k], op(b.uitersten[k])].filter((i): i is number => i !== undefined).sort((x, y) => score(punten[x], d) - score(punten[y], d))[0]),
    ruimte: Math.max(a.ruimte, b.ruimte),
    berekeningen: a.berekeningen + b.berekeningen,
    afgevallen: a.afgevallen + b.afgevallen,
    ...(a.ondergrensFout || b.ondergrensFout ? { ondergrensFout: true } : {}),
    stappen: [...a.stappen, ...vervolg],
    afgebroken: a.afgebroken || b.afgebroken,
  };
}

/** Het genoom van de invoer van het blad: per variabele de dichtstbijzijnde waarde, anders de middelste. */
function startGenoom(dims: readonly Dimensie[], start: Record<string, string> | undefined): number[] {
  return dims.map((d) => {
    const w = start?.[d.veld];
    if (w === undefined) return Math.floor((d.waarden.length - 1) / 2);
    const exact = d.waarden.indexOf(w.trim());
    if (exact >= 0) return exact;
    const x = getal(w);
    if (!d.geordend || !Number.isFinite(x)) return Math.floor((d.waarden.length - 1) / 2);
    let beste = 0;
    d.waarden.forEach((v, i) => {
      if (Math.abs(getal(v) - x) < Math.abs(getal(d.waarden[beste]) - x)) beste = i;
    });
    return beste;
  });
}

/**
 * Een genetisch algoritme over de indices van de waarden: toernooiselectie, uniforme
 * kruising, mutatie naar een buurwaarde (geordend) of een vrije waarde, en de twee beste
 * gaan ongewijzigd door. Het beste punt van eerdere blokken zit in de beginpopulatie.
 */
async function genetisch(
  blok: Extract<OptBlok, { soort: "genetisch" }>,
  dims: readonly Dimensie[],
  toeval: () => number,
  eerder: () => number[] | undefined,
  reken: (g: number[]) => Promise<OptPunt | null>,
  doel: OptDoel | undefined,
  /** Al bezocht door deze strategie: dan een andere mutatie, zodat elke generatie nieuwe combinaties brengt. */
  bekend: (g: number[]) => boolean,
): Promise<void> {
  const kies = (n: number) => Math.min(n - 1, Math.floor(toeval() * n));
  const nieuw = () => dims.map((d) => kies(d.waarden.length));
  let populatie: { g: number[]; p: OptPunt }[] = [];
  const begin = eerder();
  for (let n = 0; n < blok.populatie; n++) {
    const g = n === 0 && begin ? [...begin] : nieuw();
    const p = await reken(g);
    if (!p) return;
    populatie.push({ g, p });
  }
  const beter = (a: { p: OptPunt }, b: { p: OptPunt }) => vergelijkPunten(a.p, b.p, doel);
  const toernooi = () => {
    const a = populatie[kies(populatie.length)];
    const b = populatie[kies(populatie.length)];
    return beter(a, b) <= 0 ? a : b;
  };
  for (let gen = 0; gen < blok.generaties; gen++) {
    populatie.sort(beter);
    const volgende = populatie.slice(0, Math.min(2, populatie.length));
    while (volgende.length < blok.populatie) {
      const [x, y] = [toernooi(), toernooi()];
      const g = x.g.map((v, k) => (toeval() < 0.5 ? v : y.g[k]));
      // Mutatie; is het kind al bekend, dan nog eens muteren, met een grotere kans per veld.
      for (let poging = 0; poging < 6; poging++) {
        const kans = 0.2 + poging * 0.15;
        for (let k = 0; k < g.length; k++) {
          if (toeval() >= kans) continue;
          const n = dims[k].waarden.length;
          if (dims[k].geordend) g[k] = Math.min(n - 1, Math.max(0, g[k] + (toeval() < 0.5 ? -1 : 1) * (1 + kies(2 + poging))));
          else g[k] = kies(n);
        }
        if (!bekend(g)) break;
      }
      const p = await reken(g);
      if (!p) return;
      volgende.push({ g, p });
    }
    populatie = volgende;
  }
}

/**
 * Zoeken in twee lagen, voor een blad met een duur rekenmodel. De buitenste variabelen (het
 * raster, de dikte, de ponskop, de paal) bepalen dat model; de binnenste (de wapening) niet.
 * Elke buitenste combinatie krijgt daarom eerst haar eigen goedkoopste wapening die voldoet,
 * per variabele een stap op of neer vanaf de beste wapening tot dan. Pas die uitkomst telt
 * bij het vergelijken van de buitenste combinaties.
 *
 * De buitenste laag: past alles in het budget, dan alles. Anders een derde van het budget
 * gelijkmatig gespreid (elke waarde van elke variabele even vaak), en daarna vanaf de beste
 * de buren, met één variabele tegelijk en met twee; loopt dat vast, dan vanaf de volgende.
 */
async function gelaagd(
  blok: Extract<OptBlok, { soort: "gelaagd" }>,
  dims: readonly Dimensie[],
  toeval: () => number,
  start: number[],
  normaal: (g: readonly number[]) => number[],
  reken: (g: number[]) => Promise<OptPunt | null>,
  doel: OptDoel | undefined,
  /** Deze combinaties komen eraan: ze mogen alvast rekenen. */
  alvast: (lijst: number[][]) => void,
  zetFase: (f: Fase) => void,
  /** Deze buitenste keuze kan niet meer winnen, welke wapening er ook in komt. */
  kansloos: (p: OptPunt) => boolean,
): Promise<void> {
  const binnen = dims.flatMap((d, k) => (d.binnen ? [k] : []));
  const buiten = dims.flatMap((d, k) => (d.binnen ? [] : [k]));
  type Vondst = { g: number[]; p: OptPunt };
  const bekend = new Map<string, Vondst>();
  const sleutel = (g: readonly number[]) => { const n = normaal(g); return buiten.map((k) => n[k]).join(","); };
  const beter = (a: OptPunt, b: OptPunt) => vergelijkPunten(a, b, doel) < 0;
  let beste: Vondst | undefined;
  /** De buitenste keuze van `g` met de beste wapening tot nu toe. */
  const samen = (g: readonly number[]) => g.map((x, k) => (dims[k].binnen ? (beste?.g ?? start)[k] : x));

  let fase: Fase = "start";
  const vraag = async (ruw: readonly number[]): Promise<Vondst | null> => {
    zetFase(fase);
    const k0 = sleutel(ruw);
    const al = bekend.get(k0);
    if (al) return al;
    let g = samen(ruw);
    let p = await reken(g);
    if (!p) return null;
    let teller = kansloos(p) ? blok.binnen : 1;
    zetFase("binnen");
    for (let verbeterd = true; verbeterd && teller < blok.binnen;) {
      verbeterd = false;
      for (const k of binnen) {
        for (const richting of [-1, 1]) {
          // In een richting die helpt, meteen verder.
          while (teller < blok.binnen) {
            const h = [...g];
            h[k] += richting;
            if (h[k] < 0 || h[k] >= dims[k].waarden.length) break;
            const q = await reken(h);
            if (!q) return null;
            teller++;
            if (!beter(q, p)) break;
            g = h;
            p = q;
            verbeterd = true;
          }
        }
      }
    }
    const v = { g, p };
    bekend.set(k0, v);
    if (!beste || beter(p, beste.p)) beste = v;
    return v;
  };
  /** Het budget is voor ontwerpen die echt rekenen. Wat vooraf al afvalt kost bijna niets, maar het houdt een keer op. */
  const vol = () => bekend.size >= 4 * blok.buiten || [...bekend.values()].filter((v) => !kansloos(v.p)).length >= blok.buiten;
  const reeks = async (lijst: number[][], stop?: (v: Vondst) => boolean): Promise<Vondst | null | undefined> => {
    for (let i = 0; i < lijst.length && !vol(); i++) {
      alvast(lijst.slice(i).filter((g) => !bekend.has(sleutel(g))).map(samen));
      const v = await vraag(lijst[i]);
      if (!v) return null;
      if (stop?.(v)) return v;
    }
    return undefined;
  };

  if (ruimteVan(buiten.map((k) => dims[k])) <= blok.buiten) {
    let alle: number[][] = [[...start]];
    for (const k of buiten) alle = alle.flatMap((g) => dims[k].waarden.map((_, i) => g.map((x, j) => (j === k ? i : x))));
    fase = "alles";
    await reeks([start, ...alle]);
    return;
  }
  const n = Math.max(1, Math.ceil(blok.buiten / 3) - 1);
  const gespreid = Array.from({ length: n }, () => [...start]);
  for (const k of buiten) {
    const volgorde = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(toeval() * (i + 1)));
      [volgorde[i], volgorde[j]] = [volgorde[j], volgorde[i]];
    }
    volgorde.forEach((v, i) => { gespreid[i][k] = Math.min(dims[k].waarden.length - 1, Math.floor(((v + 0.5) / n) * dims[k].waarden.length)); });
  }
  if ((await reeks([start], () => true)) === null) return;
  fase = "spreiden";
  if ((await reeks(gespreid)) === null) return;

  const verlaten = new Set<Vondst>();
  while (!vol()) {
    let hier = [...bekend.values()].filter((v) => !verlaten.has(v)).sort((a, b) => vergelijkPunten(a.p, b.p, doel))[0];
    if (!hier) return;
    for (let verder = true; verder && !vol();) {
      verder = false;
      const buur = (stappen: [number, number][]) => {
        const g = [...hier.g];
        for (const [k, s] of stappen) {
          g[k] += s;
          if (g[k] < 0 || g[k] >= dims[k].waarden.length) return [];
        }
        return bekend.has(sleutel(g)) ? [] : [g];
      };
      /** Een keuzelijst heeft geen buren: daar doet elke andere waarde mee. */
      const stappen = (k: number) => (dims[k].geordend && dims[k].waarden.length > 2 ? [-1, 1] : dims[k].waarden.map((_, i) => i - hier.g[k]).filter((s) => s !== 0));
      const een = buiten.flatMap((k) => stappen(k).flatMap((s) => buur([[k, s]])));
      const twee = () => buiten.flatMap((k, i) => buiten.slice(i + 1).flatMap((l) => stappen(k).flatMap((s) => stappen(l).flatMap((r) => buur([[k, s], [l, r]])))));
      verlaten.add(hier);
      for (const lijst of [een, twee]) {
        fase = lijst === een ? "richting" : "sprong";
        const v = await reeks(typeof lijst === "function" ? lijst() : lijst, (x) => beter(x.p, hier.p));
        if (v === null) return;
        if (v) {
          hier = v;
          verder = true;
          break;
        }
      }
    }
  }
}

/**
 * Patroonzoeken: vanaf het beste punt tot nu elke variabele een stap op en neer; is een
 * buur beter, dan verder vanaf die buur, anders de stap halveren tot één waarde. Zo verfijnt
 * het een kandidaat uit een breder zoekblok.
 */
async function patroon(
  blok: Extract<OptBlok, { soort: "patroon" }>,
  dims: readonly Dimensie[],
  start: number[],
  reken: (g: number[]) => Promise<OptPunt | null>,
  doel: OptDoel | undefined,
  gestopt: () => boolean,
): Promise<void> {
  let teller = 0;
  let huidig = [...start];
  let p = await reken(huidig);
  teller++;
  if (!p) return;
  let stap = Math.max(1, Math.floor(Math.max(...dims.map((d) => d.waarden.length)) / 4));
  while (teller < blok.max && !gestopt()) {
    let verbeterd = false;
    for (let k = 0; k < dims.length && teller < blok.max; k++) {
      for (const richting of [-1, 1]) {
        const g = [...huidig];
        const s = dims[k].geordend ? stap : 1;
        g[k] = Math.min(dims[k].waarden.length - 1, Math.max(0, g[k] + richting * s));
        if (g[k] === huidig[k]) continue;
        const q = await reken(g);
        teller++;
        if (!q) return;
        if (vergelijkPunten(q, p, doel) < 0) {
          huidig = g;
          p = q;
          verbeterd = true;
          break;
        }
        if (teller >= blok.max) break;
      }
    }
    // Bij de kleinste stap ook twee variabelen tegelijk: een optimum op de rand van wat
    // voldoet (dikker en verder uit elkaar) is met één variabele niet te bereiken.
    if (!verbeterd && stap === 1) {
      paren: for (let k = 0; k < dims.length; k++) {
        for (let l = k + 1; l < dims.length; l++) {
          for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
            if (teller >= blok.max) break paren;
            const g = [...huidig];
            g[k] = Math.min(dims[k].waarden.length - 1, Math.max(0, g[k] + a));
            g[l] = Math.min(dims[l].waarden.length - 1, Math.max(0, g[l] + b));
            if (g[k] === huidig[k] || g[l] === huidig[l]) continue;
            const q = await reken(g);
            teller++;
            if (!q) return;
            if (vergelijkPunten(q, p, doel) < 0) {
              huidig = g;
              p = q;
              verbeterd = true;
              break paren;
            }
          }
        }
      }
    }
    if (!verbeterd) {
      if (stap === 1) break;
      stap = Math.max(1, Math.floor(stap / 2));
    }
  }
}
