/**
 * Doorrekenen van het blad dat openstaat, in een worker in plaats van op de
 * UI-thread.
 *
 * De uitwerking en het parametrische beeld vragen allebei om de doorrekening
 * van hetzelfde blad met dezelfde invoer. Ze delen één berekening: gelijke
 * verzoeken hebben dezelfde sleutel. De worker rekent er één tegelijk; komen
 * er tijdens het rekenen nieuwe binnen (typen, lintknoppen), dan telt alleen
 * de laatste. Tot de nieuwe uitkomst er is, blijft de vorige van hetzelfde
 * blad staan, zodat het beeld niet leeg flitst.
 *
 * De afdruk rekent niet via dit pad: daar moet elk blad klaar zijn voordat er
 * papier uit komt (bladResultaat.ts, bladDoorrekenen.ts).
 */
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import i18next from "i18next";
import { setAngleMode, type AngleMode, type EvalOpties, type EvaluatedFemBeeld, type IncludeStaat, type ToetsVerzoek } from "@ifc-calc/core";
import { useProjectStore, type Exemplaar } from "../store/projectStore";
import { evalOptiesVan } from "../store/projectEenheden";
import { projectScope } from "../store/projectGegevens";
import { projectTekstVan } from "../store/projectBlad";
import type { BladUitkomst, Resultaat } from "../components/calc/bladLezen";
import type { CanvasUitwerking } from "../components/calc/canvasRekenen";
import type { BladInvoer } from "../components/calc/invoer/velden";
import { abonneerOpIncludes, rekentaalIncludes, rekentaalIncludeStaat, rekentaalIncludeVersie, rekentaalImageUrls } from "../templates/rekentaal-includes";
import { verwezenBladen, type VerwijsBlad } from "./verwijzingen";
import { globaleSleutel } from "./globalen";
import { HEEFT_FEM_BLOK, metToetsingen, toetsVersie, veranderdSinds } from "./toetsCache";
import { kenFemStudio, legToetsingenVast, useToetsVersie, vraagToetsingen } from "./femToetsing";
import { vraagFemBeelden } from "./femBeelden";
import { HEEFT_MODELTABEL, abonneerOpModel, modelSleutel } from "./modelCache";
import { zorgVoorModel } from "../model/modelVoorRekenen";

export interface RekenVerzoek {
  sleutel: string;
  /** Een blad dat niet openstaat (useGroepenDoorrekenen). */
  achtergrond?: boolean;
  /** Het id van het blad: daar worden de antwoorden van FEM Studio vastgelegd. */
  blad?: string;
  source: string;
  waarden: Record<string, string>;
  scope: Record<string, unknown>;
  naam: string;
  hoekmodus: string;
  /** De taal van de uitvoer: de taal van de app (templates/vertalingen.ts). */
  taal?: string;
  /** Het eenhedenstelsel en de eigen eenheden van het project (store/projectEenheden.ts). */
  evalOpties?: EvalOpties;
  /** De versie van de antwoorden in `evalOpties` (toetsCache.ts). */
  toetsV: number;
  includes: [string, string][];
  /** Waarom een `#include`-bestand er niet (vers) is, per sleutel (core: include.ts). */
  includeStaat?: [string, IncludeStaat][];
  imageUrls: [string, string][];
  /** De bladen waarnaar dit blad verwijst (#1.R_paal), om eerst door te rekenen (verwijzingen.ts). */
  verwijzingen?: VerwijsBlad[];
}

export interface RekenAntwoord {
  sleutel: string;
  html: string;
  /** Bij een canvas-blad: de uitwerking per eenheid (components/calc/canvasRekenen.ts). */
  eenheden?: CanvasUitwerking[];
  /** De @toets-blokken zonder antwoord (toetsBlok.ts); gaan naar FEM Studio. */
  verzoeken?: ToetsVerzoek[];
  /** De hashes van alle @toets-blokken, met of zonder antwoord. */
  toetsen?: string[];
  /** De `@fembeeld`-blokken met een gerekend model (core: femBeeldBlok.ts); de app haalt hun beelden op. */
  femBeelden?: EvaluatedFemBeeld[];
  /** De invoervelden die het blad nu toont, per kop (components/calc/invoer/velden.ts). */
  invoer?: BladInvoer;
  uitkomst: BladUitkomst | null;
}

export interface Doorrekening {
  html: string;
  /** De `@fembeeld`-blokken met een gerekend model; femBeelden.ts haalt hun beelden op. */
  femBeelden?: EvaluatedFemBeeld[];
  eenheden?: CanvasUitwerking[];
  /** Ontbreekt als het blad niet doorrekende. */
  invoer?: BladInvoer;
  uitkomst: BladUitkomst | null;
}

/** Zoveel uitkomsten blijven bewaard, voor heen en weer wisselen tussen bladen. */
const BEWAARD = 12;

let hoekmodus: AngleMode = "deg";
let worker: Worker | null = null;
let bezig: RekenVerzoek | null = null;
let wachtend: RekenVerzoek | null = null;
/** Bladen die in lagen hangen en niet openstaan: pas aan de beurt als het open blad klaar is. */
let achterrij: RekenVerzoek[] = [];
/** Per blad de sleutel waarmee het op de achtergrond het laatst is gevraagd. */
const achtergrond = new Map<string, string>();
const uitkomsten = new Map<string, Doorrekening>();
/**
 * Per blad de antwoorden van FEM Studio die het gebruikt (hashes; null: niet bekend) en de versie
 * waarmee het rekende. Een antwoord voor een ander blad rekent dit blad dan niet opnieuw.
 */
const gebruikt = new Map<string, { hashes: readonly string[] | null; toetsV: number }>();
/** Per blad dat openstaat de versie van de antwoorden in zijn sleutel. */
const openVersie = new Map<string, number>();

/** De antwoorden waar een blad van afhangt: die van zichzelf en van de bladen waarnaar het verwijst. */
function hangtAfVan(id: string | undefined, source: string, verwijzingen: readonly VerwijsBlad[], alle: readonly Exemplaar[]): readonly string[] | null {
  const uit: string[] = [];
  for (const b of [{ id, source }, ...verwijzingen.map((v) => ({ id: v.project ? undefined : alle.find((e) => e.ref === v.ref)?.id, source: v.source }))]) {
    if (!HEEFT_FEM_BLOK.test(b.source)) continue;
    const hashes = b.id ? gebruikt.get(b.id)?.hashes : null;
    if (!hashes) return null;
    uit.push(...hashes);
  }
  return uit;
}
/**
 * De bladen die een scherm nu zelf doorrekent (useDoorrekening), met hoe vaak. Staat het
 * rapportvoorbeeld of de code open, dan is dat er geen, ook niet het gekozen blad.
 */
const opScherm = new Map<string, number>();
/** De laatst bekende uitkomst per blad, voor de UC in de projectboom. */
const perBlad = new Map<string, Resultaat>();
const luisteraars = new Set<() => void>();

function meld() {
  for (const l of luisteraars) l();
}

function deWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./rekenWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<RekenAntwoord>) => {
      const { sleutel, html, eenheden, uitkomst, verzoeken, toetsen, invoer, femBeelden } = e.data;
      const blad = bezig?.blad;
      if (bezig && blad) gebruikt.set(blad, { hashes: uitkomst ? toetsen ?? [] : null, toetsV: bezig.toetsV });
      if (verzoeken?.length) void vraagToetsingen(verzoeken);
      if (bezig?.achtergrond) {
        // Alleen de UC en het oordeel: de uitwerking zou die van het open blad uit de cache drukken.
        if (blad && uitkomst) perBlad.set(blad, uitkomst.resultaat);
        else if (blad) perBlad.delete(blad);
      } else uitkomsten.set(sleutel, { html, eenheden, uitkomst, invoer, ...(femBeelden?.length ? { femBeelden } : {}) });
      while (uitkomsten.size > BEWAARD) uitkomsten.delete(uitkomsten.keys().next().value!);
      bezig = null;
      const volgende = wachtend;
      wachtend = null;
      if (volgende && !uitkomsten.has(volgende.sleutel)) stuur(volgende);
      else if (achterrij.length) stuur(achterrij.shift()!);
      meld();
      // Na het tonen: de antwoorden bij het blad vastleggen geeft een nieuwe ronde.
      if (toetsen?.length) {
        kenFemStudio();
        if (blad) legToetsingenVast(blad, toetsen);
      }
      // De beelden die een @fembeeld-blok mist, nu het model gerekend is (femBeelden.ts).
      if (blad && femBeelden?.length) void vraagFemBeelden(blad, femBeelden);
    };
  }
  return worker;
}

function stuur(v: RekenVerzoek) {
  bezig = v;
  deWorker().postMessage(v);
}

function vraag(v: RekenVerzoek) {
  if (uitkomsten.has(v.sleutel) || bezig?.sleutel === v.sleutel) return;
  if (bezig) wachtend = v;
  else stuur(v);
}

/** De hoekmodus van nu, voor de worker van de varianten (variantRekenen.ts). */
export function hoekmodusNu(): AngleMode {
  return hoekmodus;
}

/**
 * Hoeken in graden, radialen of gon, voor de UI-thread én de worker. Een andere
 * stand maakt alle bewaarde uitkomsten ongeldig.
 */
export function zetHoekmodus(mode: AngleMode) {
  setAngleMode(mode);
  if (mode === hoekmodus) return;
  hoekmodus = mode;
  uitkomsten.clear();
  meld();
}

/**
 * Rekent de bladen die in lagen hangen (store/bladBoom.ts) op de achtergrond door zodra er iets
 * verandert, ook als ze niet openstaan: zo klopt de UC van een dakkapel met al zijn balken
 * zonder dat je elk blad opent. De verzoeken naar Open FEM Studio gaan dezelfde weg.
 */
export function useGroepenDoorrekenen(): void {
  const { exemplaren, gegevens, rapport, activeId } = useProjectStore();
  const toetsV = useToetsVersie();
  const taal = i18next.language ?? "";
  const actiefOpen = useSyncExternalStore(abonneer, () => opScherm.has(activeId), () => opScherm.has(activeId));
  useEffect(() => {
    const ouders = new Set(exemplaren.map((e) => e.ouder).filter(Boolean));
    // Een blad dat met Open FEM Studio rekent telt ook los mee: anders vraagt niemand nieuwe
    // antwoorden als de projectgegevens veranderen, en staat het zonder uitkomst in het rapport.
    const telt = (e: Exemplaar) => !!e.ouder || ouders.has(e.ref) || HEEFT_FEM_BLOK.test(e.source);
    if (!exemplaren.some(telt)) { achterrij = []; return; }
    const klok = setTimeout(() => {
      const scope = projectScope(gegevens);
      const project = projectTekstVan(gegevens, rapport.belastingen, rapport.taal, exemplaren);
      const basisOpties = { ...evalOptiesVan(gegevens), ...(project ? { project } : {}) };
      const { model: _model, ...evalOpties } = metToetsingen(basisOpties, "vragen", taal);
      const versie = toetsVersie();
      const nieuw: RekenVerzoek[] = [];
      for (const e of exemplaren) {
        if ((e.id === activeId && actiefOpen) || !e.source.trim() || !telt(e)) continue;
        const verwijzingen = verwezenBladen(e.source, e.waarden, exemplaren);
        const sleutel = [hoekmodus, taal, e.naam, JSON.stringify([basisOpties, scope, e.waarden, verwijzingen]), e.source].join("\u0000");
        if (achtergrond.get(e.id) === sleutel && !achterrij.some((v) => v.blad === e.id)) {
          // Al gerekend: alleen opnieuw als een antwoord veranderde dat dit blad gebruikt. Is het
          // nu aan de beurt, dan zijn die nog niet bekend en telt elk nieuw antwoord.
          const nu = bezig?.blad === e.id;
          const met = nu ? bezig!.toetsV : gebruikt.get(e.id)?.toetsV;
          if (met !== undefined && !veranderdSinds(met, nu ? null : hangtAfVan(e.id, e.source, verwijzingen, exemplaren))) continue;
        }
        achtergrond.set(e.id, sleutel);
        nieuw.push({
          sleutel, achtergrond: true, blad: e.id, source: e.source, waarden: e.waarden, scope, naam: e.naam, hoekmodus, taal, evalOpties, toetsV: versie,
          includes: [...rekentaalIncludes], includeStaat: [...rekentaalIncludeStaat], imageUrls: [...rekentaalImageUrls],
          ...(verwijzingen.length ? { verwijzingen } : {}),
        });
      }
      // Het open blad rekent zelf; wat het op de achtergrond gaf, telt daarna niet meer.
      if (actiefOpen) achtergrond.delete(activeId);
      achterrij = nieuw;
      if (!bezig && achterrij.length) stuur(achterrij.shift()!);
    }, 250);
    return () => clearTimeout(klok);
  }, [exemplaren, gegevens, rapport, activeId, actiefOpen, toetsV, taal]);
}

/** De uitkomsten van meer bladen tegelijk, op volgorde van `ids`; null zolang een blad niet is gerekend. */
export function useBladResultaten(ids: readonly string[]): (Resultaat | null)[] {
  const vorige = useRef<(Resultaat | null)[]>([]);
  const lees = () => {
    const nu = ids.map((id) => perBlad.get(id) ?? null);
    if (nu.length !== vorige.current.length || nu.some((r, i) => r !== vorige.current[i])) vorige.current = nu;
    return vorige.current;
  };
  return useSyncExternalStore(abonneer, lees, lees);
}

function abonneer(l: () => void) {
  luisteraars.add(l);
  return () => {
    luisteraars.delete(l);
  };
}

/**
 * De UC en het oordeel van een blad, zodra het in deze sessie is doorgerekend;
 * tot dan null. Rekent zelf niets: de projectboom laat alleen zien wat de
 * werkruimte al uitrekende.
 */
export function useBladResultaat(blad: string): Resultaat | null {
  return useSyncExternalStore(abonneer, () => perBlad.get(blad) ?? null, () => perBlad.get(blad) ?? null);
}

/**
 * De doorrekening van een blad, met `bezig` zolang de uitkomst voor deze
 * invoer er nog niet is. `blad` (het id) bepaalt of de vorige uitkomst mag
 * blijven staan: alleen van hetzelfde blad, nooit van een ander.
 */
export function useDoorrekening(
  blad: string | undefined,
  source: string,
  waarden: Record<string, string>,
  scope: Record<string, unknown>,
  naam: string,
): { doorrekening: Doorrekening | null; bezig: boolean } {
  // Elke render opnieuw: de hoekmodus is geen React-toestand, en een wissel
  // ervan moet een nieuwe sleutel geven (zetHoekmodus meldt de wissel). Zo ook de
  // taal: de uitvoer volgt de app, en wie deze hook gebruikt, tekent bij een
  // taalwissel opnieuw (useTranslation in de uitwerking en in het beeld).
  const taal = i18next.language ?? "";
  // Het eenhedenstelsel van het project: een wissel geeft een nieuwe sleutel.
  const gegevens = useProjectStore((s) => s.gegevens);
  // De belastingen uit hoofdstuk 5 en de eigen elementen van de projectgegevens rekenen vóór
  // het blad; de worker kent het project niet en krijgt die tekst dus mee.
  const belastingen = useProjectStore((s) => s.rapport.belastingen);
  const rapportTaal = useProjectStore((s) => s.rapport.taal);
  // De bladen voor hun `#global`: een wijziging in zo'n blad geeft de andere bladen een
  // nieuwe projecttekst. Alleen dat deel telt (globaleSleutel), niet elke toetsaanslag.
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const globaal = useMemo(() => globaleSleutel(exemplaren), [exemplaren]);
  const basisOpties = useMemo(() => {
    const project = projectTekstVan(gegevens, belastingen, rapportTaal, useProjectStore.getState().exemplaren);
    return { ...evalOptiesVan(gegevens), ...(project ? { project } : {}) };
  }, [gegevens, belastingen, rapportTaal, globaal]);
  // De antwoorden van FEM Studio staan niet in de sleutel (ze zijn groot), hun versie wel.
  const toetsV = useToetsVersie();
  // Een blad met een tabel uit het model rekent met de gelezen modellen: die worden dan gelezen,
  // en een ander model geeft een nieuwe sleutel. Een blad zonder tabel krijgt het model niet mee:
  // de opties gaan naar de worker, en het model is groot.
  const metModel = HEEFT_MODELTABEL.test(source);
  const heeftModellen = useProjectStore((s) => s.modellen.length > 0);
  const modelV = useSyncExternalStore(abonneerOpModel, modelSleutel, modelSleutel);
  useEffect(() => {
    if (metModel && heeftModellen) zorgVoorModel();
  }, [metModel, heeftModellen]);
  const evalOpties = useMemo(() => {
    const { model, ...zonder } = metToetsingen(basisOpties, "vragen", taal);
    return metModel && model ? { ...zonder, model } : zonder;
    // modelV: een ander model geeft andere opties
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basisOpties, toetsV, taal, metModel, modelV]);
  // De bladen waarnaar dit blad verwijst gaan mee, en horen in de sleutel: verandert
  // de invoer van blad 1, dan rekent een blad met #1.R_paal opnieuw.
  const verwijzingen = useMemo(() => verwezenBladen(source, waarden, exemplaren), [source, waarden, exemplaren]);
  // Alleen een antwoord dat dit blad gebruikt, maakt zijn doorrekening verouderd.
  let versie = blad ? openVersie.get(blad) : undefined;
  if (versie === undefined || veranderdSinds(versie, hangtAfVan(blad, source, verwijzingen, exemplaren))) versie = toetsV;
  if (blad) openVersie.set(blad, versie);
  const optiesSleutel = JSON.stringify(basisOpties) + "|t" + versie + (metModel ? "|m" + modelV : "");
  const verwijsSleutel = verwijzingen.length ? JSON.stringify(verwijzingen) : "";
  // De `#include`-bestanden van het project (templates/rekentaal-includes.ts): een nieuwe
  // lezing of een andere stand geeft een nieuwe sleutel.
  const includeV = useSyncExternalStore(abonneerOpIncludes, rekentaalIncludeVersie, rekentaalIncludeVersie);
  const includeSleutel = /^[ \t]*#include\s/m.test(source) || verwijzingen.length ? `i${includeV}` : "";
  const sleutel = [hoekmodus, taal, optiesSleutel, naam, JSON.stringify(scope), JSON.stringify(waarden), source, verwijsSleutel, includeSleutel].join("\u0000");
  const hier = useSyncExternalStore(abonneer, () => uitkomsten.get(sleutel) ?? null, () => uitkomsten.get(sleutel) ?? null);

  useEffect(() => {
    if (!source.trim()) return;
    vraag({
      sleutel, blad, source, waarden, scope, naam, hoekmodus, taal, evalOpties, toetsV,
      includes: [...rekentaalIncludes], includeStaat: [...rekentaalIncludeStaat], imageUrls: [...rekentaalImageUrls],
      ...(verwijzingen.length ? { verwijzingen } : {}),
    });
    // verwijzingen zit in de sleutel
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleutel, blad, source, waarden, scope, naam, taal, evalOpties]);

  const rekentHier = !!blad && !!source.trim();
  useEffect(() => {
    if (!blad || !rekentHier) return;
    opScherm.set(blad, (opScherm.get(blad) ?? 0) + 1);
    meld();
    return () => {
      const over = (opScherm.get(blad) ?? 1) - 1;
      if (over > 0) opScherm.set(blad, over);
      else opScherm.delete(blad);
      meld();
    };
  }, [blad, rekentHier]);

  const resultaat = hier?.uitkomst?.resultaat;
  useEffect(() => {
    if (!blad || !resultaat || perBlad.get(blad) === resultaat) return;
    perBlad.set(blad, resultaat);
    meld();
  }, [blad, resultaat]);

  const vorige = useRef<{ blad: string | undefined; d: Doorrekening } | null>(null);
  if (hier) vorige.current = { blad, d: hier };
  const terugval = vorige.current && vorige.current.blad === blad ? vorige.current.d : null;
  return { doorrekening: hier ?? terugval, bezig: !hier };
}
