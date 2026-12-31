/**
 * Varianten doorrekenen en optimaliseren (docs/varianten.md).
 *
 * Een variant rekent langs dezelfde route als het blad zelf op papier en in de API
 * (mcp/rekenen.ts `rekenDoor`): dezelfde includes, de projectgegevens als scope, eerst
 * de bladen waarnaar verwezen wordt (`#1.R_paal`), en de uitkomst gelezen met
 * `leesResultaat` en `leesGetallen`. Er komt geen html uit: de tabel heeft alleen de
 * uitkomst nodig. De app rekent dit in een eigen worker (rekenen/variantWorker.ts).
 *
 * Optimaliseren zoekt per variant de kleinste waarde van één veld waarmee het blad
 * voldoet. Elke waarde die het kiest, is echt doorgerekend: er wordt niets
 * geïnterpoleerd, en een blad dat geen oordeel geeft, levert geen waarde op.
 *
 * Zuiver, zonder React of stores: scripts/check-varianten.mjs laadt dit in Node.
 */
import { evaluateMetScope, parse, type EvalOpties, type EvaluatedNode, type ParseOptions, type ToetsAntwoord, type ToetsVerzoek } from "@ifc-calc/core";
import { rekentaalIncludes, rekentaalIncludeStaat, rekentaalImageUrls } from "../templates/rekentaal-includes.ts";
import { leesGetallen, leesResultaat, metRefNamen, type Resultaat } from "../components/calc/bladLezen.ts";
import type { Invoerveld } from "../components/calc/bladVersie.ts";
import { rekenEenhedenDoor } from "../components/calc/canvasRekenen.ts";
import { heeftEenheden } from "../store/canvasBlad.ts";
import { MAX_ROOSTER, reeksWaarden, variantInvoer, type Variant, type Varianten, type Zoekbereik } from "../store/varianten.ts";
import { HEEFT_FEM_BLOK, metToetsingen, toetsHashes, verzamelVerzoeken } from "./toetsCache.ts";
import { onder as bladenOnder } from "../store/bladBoom.ts";
import { scopeMetVerwijzingen, verwezenBladen, type VerwijsBlad } from "./verwijzingen.ts";

/** Wat de tabel van één kolom laat zien. */
export interface VariantUitkomst {
  resultaat: Resultaat;
  /** Elke zichtbare uitkomst op naam, in de eenheid van het blad. */
  getallen: Record<string, number>;
  /** Elke zichtbare uitkomst zoals de uitwerking hem toont, met eenheid. */
  teksten: Record<string, string>;
  /** De eenheid van elke zichtbare uitkomst die er een heeft; een begroting per m² heeft "€/m²". */
  eenheden: Record<string, string>;
  /** Wat een uitkomst is, als het blad dat zelf zegt: de naam van een begroting. */
  labels: Record<string, string>;
  /** De invoervelden die in deze variant meedoen: niet in een tak van `#if` die niet gekozen is. */
  actief: string[];
  /**
   * Ondergrenzen die het blad zelf geeft, ook als ze verborgen zijn: `K_ogr` is nooit groter dan `K`.
   * Optimaliseren slaat er een combinatie mee over zonder het rekenmodel (rekenen/optimalisatie.ts).
   */
  ondergrenzen: Record<string, number>;
  /** Elke UC uit de rekentekst, ook die alleen in een tabel staat: zo weet optimaliseren welke toets tegenhoudt. */
  ucs: Record<string, number>;
  /** De `@toets`-blokken zonder antwoord; alleen in de modus vragen. */
  verzoeken: ToetsVerzoek[];
  /** De hashes van alle `@toets`-blokken, met of zonder antwoord. */
  toetsen: string[];
  /** Bij een groep: het oordeel van het blad zelf, en per kenmerk dat van elk blad eronder. */
  eigen?: Resultaat;
  delen?: Record<string, Resultaat>;
  /** De eerste regel met een fout; het blad rekent daarna wel verder, maar de uitkomst is niet te vertrouwen. */
  fout?: string;
}

/** Een blad dat onder het gevarieerde blad hangt en in elke variant meerekent. */
export interface OnderBlad {
  ref: string;
  naam: string;
  source: string;
  waarden: Record<string, string>;
}

export interface VariantOpties {
  /** Het kenmerk van het blad zelf en de bladen eronder (`groepVan`): die rekenen dan mee. */
  ref?: string;
  onder?: readonly OnderBlad[];
  evalOpties?: EvalOpties;
  parseOpties?: ParseOptions;
  /** De bladen waarnaar de tekst of de invoer verwijst (`verwezenBladen`). */
  verwijzingen?: readonly VerwijsBlad[];
  toetsModus?: "vragen" | "lezen";
  /** De taal van de uitvoer van een `@toets`-blok. */
  taal?: string;
}

function* knopen(lijst: readonly EvaluatedNode[]): Generator<EvaluatedNode> {
  for (const n of lijst) {
    yield n;
    if (n.type === "conditional-branch") yield* knopen(n.children);
  }
}

/** De invoervelden en de getoonde uitkomsten in een doorgerekend blad. */
function leesKnopen(nodes: readonly EvaluatedNode[]): Pick<VariantUitkomst, "actief" | "teksten" | "eenheden" | "labels" | "fout"> {
  const actief = new Set<string>();
  const eenheden: Record<string, string> = {};
  const labels: Record<string, string> = {};
  const teksten: Record<string, string> = {};
  let fout: string | undefined;
  for (const n of knopen(nodes)) {
    if (n.type === "input-prompt" || n.type === "select") actief.add(n.name);
    if (n.type === "assignment" || n.type === "var-display") {
      if (fout === undefined && String(n.result).startsWith("Error")) fout = String(n.result);
      const getoond = n.inStelsel ?? n;
      teksten[n.name] = String(getoond.result);
      const eenheid = /^-?[\d.,]+(?:e[+-]?\d+)?\s+(\S.*)$/i.exec(teksten[n.name])?.[1];
      if (eenheid && eenheid.length <= 12) eenheden[n.name] = eenheid;
    }
    // Een kostenblok: het totaal en de bedragen in euro, zoals de tabel van het blok ze toont.
    if (n.type === "kosten" && n.status === "klaar" && n.totaal) {
      teksten[n.totaal.scope] = `€ ${n.totaal.tekst}`;
      const per = /\bper\s+(m²|m2|m³|m3|m|stuk|paal|piece|pile)(?![\p{L}\p{N}])/iu.exec(n.naam)?.[1];
      const eenheid = per ? `€/${per.replace("2", "²").replace("3", "³")}` : "€";
      eenheden[n.totaal.scope] = eenheid;
      if (n.naam) labels[n.totaal.scope] = n.naam;
      for (const rij of n.rijen) {
        teksten[rij.scope] = `€ ${rij.bedragTekst}`;
        eenheden[rij.scope] = eenheid;
      }
    }
  }
  return { actief: [...actief], teksten, eenheden, labels, ...(fout !== undefined ? { fout } : {}) };
}

type InGroep = Parameters<typeof verwezenBladen>[2][number] & { ref?: string; ouder?: string; naam: string; source: string; waarden: Record<string, string> };

/**
 * Wat er bij een blad met deze invoer meerekent: de bladen eronder (store/bladBoom.ts), die hun
 * maten en krachten uit dit blad halen, en de bladen waarnaar ze verwijzen. Een vloer met een
 * paal en een ponstoets eronder voldoet pas als die ook voldoen. `isRekenblad` houdt bladen
 * zonder rekentekst (een pdf, een tekst) erbuiten.
 */
export function groepVan<T extends InGroep>(
  ex: T,
  waarden: Record<string, string>,
  bladen: readonly T[],
  isRekenblad: (b: T) => boolean = () => true,
): Pick<VariantOpties, "ref" | "onder" | "verwijzingen"> {
  const eigen = ex.ref ? bladen.find((b) => b.ref === ex.ref) : undefined;
  const delen = eigen ? bladenOnder(bladen, eigen).filter((b) => b.ref && b.source.trim() && isRekenblad(b)) : [];
  if (!delen.length) return { verwijzingen: verwezenBladen(ex.source, waarden, bladen) };
  const nu = bladen.map((b) => (b === eigen ? { ...b, source: ex.source, waarden } : b));
  const verwijzingen = new Map<string, VerwijsBlad>();
  for (const b of [{ source: ex.source, waarden }, ...delen]) {
    for (const v of verwezenBladen(b.source, b.waarden, nu)) {
      const al = verwijzingen.get(v.ref);
      verwijzingen.set(v.ref, al?.cellen && v.cellen ? { ...v, cellen: { ...al.cellen, ...v.cellen } } : al?.cellen ? al : v);
    }
  }
  return {
    ref: eigen!.ref,
    onder: delen.map((b) => ({ ref: b.ref!, naam: b.naam, source: b.source, waarden: b.waarden })),
    verwijzingen: [...verwijzingen.values()],
  };
}

const IN_ONDERDEEL = /^([A-Za-z0-9_]+)\.(.+)$/;

/** De naam van een uitkomst op het scherm: `3.UC_max` van een blad eronder wordt "Funderingspaal · UC_max". */
export function groepNaam(naam: string, bladen: readonly { ref?: string; naam: string }[], toon: (naam: string) => string): string {
  const m = IN_ONDERDEEL.exec(naam);
  const blad = m && bladen.find((b) => b.ref === m[1]);
  return blad ? `${blad.naam} · ${m![2]}` : toon(naam);
}

/**
 * De uitkomst van een blad met die van de bladen eronder erbij: hun uitkomsten op `ref.naam`, de
 * hoogste UC, en alleen "voldoet" als elk onderdeel dat een oordeel geeft voldoet. Een onderdeel
 * dat bij deze keuzes vervalt, telt niet mee en heeft UC 0.
 */
function voegOnderToe(top: VariantUitkomst, delen: { ref: string; naam: string; u: VariantUitkomst }[]): VariantUitkomst {
  const uit: VariantUitkomst = { ...top, getallen: { ...top.getallen }, teksten: { ...top.teksten }, eenheden: { ...top.eenheden }, verzoeken: [...top.verzoeken], toetsen: [...top.toetsen], eigen: top.resultaat, delen: Object.fromEntries(delen.map((d) => [d.ref, d.u.resultaat])) };
  const oordelen = [top.resultaat];
  for (const { ref, naam, u } of delen) {
    for (const [k, w] of Object.entries(u.getallen)) uit.getallen[`${ref}.${k}`] = w;
    for (const [k, w] of Object.entries(u.teksten)) uit.teksten[`${ref}.${k}`] = w;
    for (const [k, w] of Object.entries(u.eenheden)) uit.eenheden[`${ref}.${k}`] = w;
    const uc = u.resultaat.vervalt ? 0 : u.resultaat.uc;
    if (uc !== null) uit.getallen[`${ref}.UC_max`] = uc;
    uit.verzoeken.push(...u.verzoeken);
    uit.toetsen.push(...u.toetsen);
    if (u.fout !== undefined && uit.fout === undefined) uit.fout = `${naam}: ${u.fout}`;
    if (!u.resultaat.vervalt) oordelen.push(u.resultaat);
  }
  const ucs = oordelen.map((r) => r.uc).filter((x): x is number => x !== null);
  const nietGetoetst = oordelen.some((r) => r.nietGetoetst);
  const voldoet = oordelen.some((r) => r.voldoet === false) ? false : nietGetoetst ? null : oordelen.some((r) => r.voldoet) ? true : null;
  const { nietGetoetst: _n, ...rest } = top.resultaat;
  uit.resultaat = { ...rest, uc: ucs.length ? Math.max(...ucs) : null, voldoet, ...(nietGetoetst && voldoet === null ? { nietGetoetst: true } : {}) };
  return uit;
}

/**
 * Rekent een tekst door met de invoer van een variant. Een regel met een fout staat in
 * `fout`; werpt alleen als het blad helemaal niet doorrekent, net als `rekenDoor`.
 */
export function rekenVariant(
  source: string,
  waarden: Record<string, string>,
  scope: Record<string, unknown>,
  naam: string,
  opties: VariantOpties = {},
): VariantUitkomst {
  const parseOpties = opties.parseOpties ?? { includes: rekentaalIncludes, includeStaat: rekentaalIncludeStaat, imageUrls: rekentaalImageUrls };
  // Opties met een toetsmodus hebben hun antwoorden al bij zich: zo rekent de worker, die
  // geen eigen cache heeft (variantRekenen.ts). Anders de antwoorden van deze cache.
  const evalOpties = opties.evalOpties?.toetsModus
    ? opties.evalOpties
    : metToetsingen(opties.evalOpties ?? {}, opties.toetsModus ?? "lezen", opties.taal);
  // Wat al doorgerekend is: de bladen eronder rekenen het blad erboven niet nog eens.
  const klaar = new Map<string, Record<string, unknown> | null>();
  const reken = (b: { ref?: string; naam: string; source: string; waarden: Record<string, string> }) =>
    rekenEen(b, scope, opties, parseOpties, evalOpties, klaar);
  const top = reken({ ref: opties.ref, naam, source, waarden });
  if (!opties.onder?.length) return top;
  return voegOnderToe(top, opties.onder.map((b) => ({ ref: b.ref, naam: b.naam, u: reken(b) })));
}

/** De getallen in de rekenkern waarvan de naam op `_ogr` eindigt. */
function leesOndergrenzen(scope: Record<string, unknown>): Record<string, number> {
  const uit: Record<string, number> = {};
  for (const [naam, w] of Object.entries(scope)) if (naam.endsWith("_ogr") && typeof w === "number" && Number.isFinite(w)) uit[naam] = w;
  return uit;
}
const leesUcs = (scope: Record<string, unknown>): Record<string, number> =>
  Object.fromEntries(Object.entries(scope).filter((x): x is [string, number] => x[0].startsWith("UC_") && !x[0].endsWith("_ogr") && typeof x[1] === "number" && Number.isFinite(x[1])));

/**
 * De ontlede tekst van de laatste bladen. Varianten en optimaliseren rekenen dezelfde tekst honderden
 * keren met andere invoer; ontleden kost bij een groot blad evenveel als rekenen. Een gewijzigd
 * `#include`-bestand geeft een andere tekst terug, dus met includes telt de bewaarde niet.
 */
const ontleed = new Map<string, ReturnType<typeof parse>>();
function leesTekst(source: string, parseOpties: ParseOptions): ReturnType<typeof parse> {
  if (/^\s*#include\b/mu.test(source) || source.includes("<img")) return parse(source, parseOpties);
  const al = ontleed.get(source);
  if (al) return al;
  const nieuw = parse(source, parseOpties);
  ontleed.set(source, nieuw);
  if (ontleed.size > 12) ontleed.delete(ontleed.keys().next().value!);
  return nieuw;
}

function rekenEen(
  { ref, naam, source, waarden }: { ref?: string; naam: string; source: string; waarden: Record<string, string> },
  scope: Record<string, unknown>,
  opties: VariantOpties,
  parseOpties: ParseOptions,
  evalOpties: EvalOpties,
  klaar: Map<string, Record<string, unknown> | null>,
): VariantUitkomst {
  const metRefs = opties.verwijzingen?.length
    ? scopeMetVerwijzingen(source, waarden, scope, opties.verwijzingen, parseOpties, evalOpties, klaar)
    : scope;
  // Een canvas-blad langs dezelfde route als op het scherm: per eenheid.
  let nodes: EvaluatedNode[];
  let ondergrenzen: Record<string, number> = {};
  let ucs: Record<string, number> = {};
  if (heeftEenheden(source)) nodes = rekenEenhedenDoor(source, waarden, metRefs, parseOpties, evalOpties).flatMap((u) => u.nodes);
  else {
    const uit = evaluateMetScope(leesTekst(source, parseOpties), waarden, metRefs, evalOpties);
    nodes = uit.nodes;
    ondergrenzen = leesOndergrenzen(uit.scope);
    ucs = leesUcs(uit.scope);
    if (ref !== undefined) klaar.set(ref, uit.scope);
  }
  return {
    resultaat: leesResultaat(nodes, naam),
    getallen: metRefNamen(leesGetallen(nodes), source),
    ...leesKnopen(nodes),
    ondergrenzen,
    ucs,
    verzoeken: verzamelVerzoeken(nodes),
    toetsen: toetsHashes(nodes),
  };
}

/**
 * Het oordeel van een kolom, voor het scherm en papier. Een regel met een fout is nooit
 * "voldoet": de uitkomst is dan niet te vertrouwen, en de veilige kant is niet getoetst.
 */
export function oordeelVan(u: Pick<VariantUitkomst, "resultaat" | "fout"> | null | undefined): "voldoet" | "voldoetNiet" | "nietGetoetst" | "geen" {
  const r = u?.resultaat;
  if (!r) return "geen";
  if (r.nietGetoetst) return "nietGetoetst";
  if (r.voldoet === true) return u.fout ? "nietGetoetst" : "voldoet";
  if (r.voldoet === false) return "voldoetNiet";
  return "geen";
}

/**
 * Voldoet een uitkomst bij deze grens? Alleen als het blad zelf "voldoet" zegt en
 * niet "niet getoetst", en de maatgevende UC hoogstens de grens is. Geeft het blad
 * geen UC, dan alleen bij een grens van 1 of hoger: een strengere grens is dan niet
 * te controleren.
 */
export function voldoetAan(r: Pick<Resultaat, "uc" | "voldoet" | "nietGetoetst">, grens: number): boolean {
  if (r.voldoet !== true || r.nietGetoetst) return false;
  return r.uc === null ? grens >= 1 : r.uc <= grens;
}

const getal = (t: string | undefined) => (t === undefined ? NaN : Number(t.trim().replace(",", ".")));

/**
 * De waarden die optimaliseren probeert, van klein naar groot. Bij een getal de reeks
 * van–tot–stap in de eenheid van het veld, hoogstens `max` waarden; bij een keuzelijst de
 * keuzes van `van` tot en met `tot` in de volgorde van het blad, of met `keuzes` precies
 * die keuzes, ook in de volgorde van het blad. Geen bruikbaar bereik: niets.
 */
export function kandidaten(veld: Invoerveld, zoek: Pick<Zoekbereik, "van" | "tot" | "stap" | "keuzes">, max?: number): string[] {
  if (veld.soort === "keuze") {
    if (zoek.keuzes) return veld.keuzes.filter((k) => zoek.keuzes!.includes(k.value)).map((k) => k.value);
    const i = veld.keuzes.findIndex((k) => k.value === zoek.van);
    const j = veld.keuzes.findIndex((k) => k.value === zoek.tot);
    if (i < 0 || j < 0) return [];
    return veld.keuzes.slice(Math.min(i, j), Math.max(i, j) + 1).map((k) => k.value);
  }
  const [van, tot] = [getal(zoek.van), getal(zoek.tot)];
  return reeksWaarden(Math.min(van, tot), Math.max(van, tot), getal(zoek.stap), max).map(String);
}

/** Het aantal waarden van een getal van–tot–stap, ook boven het maximum van `kandidaten`. */
export function aantalKandidaten(veld: Invoerveld, zoek: Pick<Zoekbereik, "van" | "tot" | "stap" | "keuzes">): number {
  if (veld.soort === "keuze") return kandidaten(veld, zoek).length;
  const [van, tot, stap] = [getal(zoek.van), getal(zoek.tot), getal(zoek.stap)];
  if (![van, tot, stap].every(Number.isFinite) || stap <= 0) return 0;
  return Math.floor(Math.abs(tot - van) / stap + 1e-9) + 1;
}

export type ZoekUitkomst = { waarde: string } | { geen: true } | { afgebroken: true };

/**
 * De kleinste kandidaat waarmee het blad voldoet: de kandidaten op volgorde, en
 * stoppen bij de eerste die `voldoetAan`. `beoordeel` rekent het blad door met die
 * waarde; `null` (een fout) telt als niet voldoen. `afbreken` wordt vóór elke poging
 * gevraagd.
 */
export async function zoekKleinste(
  lijst: readonly string[],
  beoordeel: (waarde: string) => Promise<Resultaat | null>,
  grens: number,
  afbreken: () => boolean = () => false,
): Promise<ZoekUitkomst> {
  for (const waarde of lijst) {
    if (afbreken()) return { afgebroken: true };
    const r = await beoordeel(waarde);
    if (r && voldoetAan(r, grens)) return { waarde };
  }
  return { geen: true };
}

/**
 * De combinaties die optimaliseren op een doel probeert: elke waarde van het eerste veld,
 * en met een tweede veld elke waarde daarvan erbij. Het eerste veld loopt het langzaamst,
 * beide van klein naar groot. Hoogstens `max` combinaties.
 */
export function rooster(
  eerste: { veld: string; waarden: readonly string[] },
  tweede?: { veld: string; waarden: readonly string[] },
  max = MAX_ROOSTER,
): Record<string, string>[] {
  const uit: Record<string, string>[] = [];
  for (const a of eerste.waarden) {
    if (!tweede) uit.push({ [eerste.veld]: a });
    else for (const b of tweede.waarden) uit.push({ [eerste.veld]: a, [tweede.veld]: b });
  }
  return uit.slice(0, max);
}

export type LaagsteUitkomst =
  | { waarden: Record<string, string>; doel: number }
  | { geen: true }
  | { geenDoel: true }
  | { afgebroken: true };

/**
 * De combinatie waarmee het blad voldoet en het doel het laagst is. Anders dan
 * `zoekKleinste` rekent dit elke combinatie door: de goedkoopste hoeft niet de kleinste
 * te zijn. Bij een gelijk doel wint de eerste, dus de kleinste waarden. `beoordeel` geeft
 * het oordeel en de getallen van het blad; `null` (een fout) telt als niet voldoen. Niets
 * voldoet: `geen`. Er voldoet wel iets, maar het doel is daar geen eindig getal: `geenDoel`.
 */
export async function zoekLaagste(
  lijst: readonly Record<string, string>[],
  beoordeel: (waarden: Record<string, string>) => Promise<{ resultaat: Resultaat; getallen: Record<string, number> } | null>,
  grens: number,
  doel: string,
  afbreken: () => boolean = () => false,
): Promise<LaagsteUitkomst> {
  let beste: { waarden: Record<string, string>; doel: number } | null = null;
  let voldeed = false;
  for (const waarden of lijst) {
    if (afbreken()) return { afgebroken: true };
    const u = await beoordeel(waarden);
    if (!u || !voldoetAan(u.resultaat, grens)) continue;
    voldeed = true;
    const d = u.getallen[doel];
    if (typeof d === "number" && Number.isFinite(d) && (beste === null || d < beste.doel)) beste = { waarden, doel: d };
  }
  return beste ?? (voldeed ? { geenDoel: true } : { geen: true });
}

/** Twee invoerwaarden zijn gelijk als de tekst gelijk is, of als het hetzelfde getal is (3,0 en 3). */
function zelfdeInvoer(a: string, b: string): boolean {
  if (a.trim() === b.trim()) return true;
  const [x, y] = [getal(a), getal(b)];
  return Number.isFinite(x) && Number.isFinite(y) && x === y;
}

/** Een tabel op papier: `null` is de kolom met het blad, `rijen` zijn veldnamen. */
export interface PapierTabel {
  kolommen: (Variant | null)[];
  rijen: string[];
}

/**
 * De tabellen voor op papier: beknopt, met alleen de velden waarin minstens één variant
 * van het blad verschilt, in de volgorde van de tabel op het scherm. Elke tabel begint
 * met de kolom Blad, gevolgd door hoogstens `perTabel` varianten. Een veld dat het blad
 * niet (meer) heeft, valt weg.
 */
export function papierTabellen(
  velden: readonly Invoerveld[],
  vs: Varianten,
  blad: Record<string, string>,
  perTabel: number,
): PapierTabel[] {
  if (vs.lijst.length === 0) return [];
  const rijen = vs.velden.filter((naam) => {
    const veld = velden.find((v) => v.naam === naam);
    if (!veld) return false;
    const vanBlad = blad[naam] !== undefined && blad[naam].trim() !== "" ? blad[naam] : veld.beginwaarde;
    return vs.lijst.some((v) => {
      const eigen = v.waarden[naam];
      return eigen !== undefined && eigen.trim() !== "" && !zelfdeInvoer(eigen, vanBlad);
    });
  });
  const uit: PapierTabel[] = [];
  for (let i = 0; i < vs.lijst.length; i += Math.max(1, perTabel)) {
    uit.push({ kolommen: [null, ...vs.lijst.slice(i, i + Math.max(1, perTabel))], rijen });
  }
  return uit;
}

/**
 * Het deel van de sleutel van een kolom dat van de antwoorden van FEM Studio afhangt:
 * alleen de antwoorden voor de blokken die de vorige uitkomst van die kolom had
 * (`hashes`). Zo rekent bij een nieuw antwoord alleen de kolom opnieuw die het gebruikt,
 * niet de hele tabel. Zonder `@toets`, `@fem` of `@kern` in de tekst leeg; nog niet doorgerekend: "?".
 */
export function toetsDeel(source: string, hashes: readonly string[] | undefined, antwoorden: Record<string, ToetsAntwoord>): string {
  if (!HEEFT_FEM_BLOK.test(source)) return "";
  if (!hashes) return "?";
  return JSON.stringify(hashes.map((h) => {
    const a = antwoorden[h];
    return [h, !a ? "-" : a.ok ? `${a.datum ?? "ok"}${a.waarschuwing ? "!" : ""}` : `x${a.melding}`];
  }));
}

/**
 * De hashes van de `@toets`-blokken die de varianten van een blad gebruiken, voor
 * het opslaan (`gebruikteToetsingen`): zonder vallen hun vastgelegde antwoorden weg.
 * Alleen bij een blad met een `@toets`-blok en varianten; een variant die niet
 * doorrekent, levert niets.
 */
export function variantToetsHashes(
  ex: { source: string; waarden: Record<string, string>; varianten?: Varianten },
  scope: Record<string, unknown>,
): string[] {
  if (!ex.varianten?.lijst.length || !HEEFT_FEM_BLOK.test(ex.source)) return [];
  const uit = new Set<string>();
  for (const v of ex.varianten.lijst) {
    try {
      const invoer = variantInvoer(ex.waarden, v, ex.varianten.velden);
      for (const h of rekenVariant(ex.source, invoer, scope, "", { toetsModus: "lezen" }).toetsen) uit.add(h);
    } catch {
      // Een variant die niet doorrekent, heeft geen blokken om te bewaren.
    }
  }
  return [...uit];
}
