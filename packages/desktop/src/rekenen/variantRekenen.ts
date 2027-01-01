/**
 * Varianten doorrekenen in de app: een eigen worker (variantWorker.ts) met een
 * wachtrij, en de uitkomsten op sleutel bewaard (docs/varianten.md).
 *
 * De tabel vraagt bij elke wijziging om de uitkomst van elke kolom. Gelijke verzoeken
 * hebben dezelfde sleutel; wat al uitgerekend is, komt uit de bewaarde uitkomsten, zodat
 * alleen de variant die veranderde opnieuw rekent. Wat de tabel van een blad niet meer
 * vraagt en nog wacht, vervalt. Optimaliseren (`rekenEenmalig`) gebruikt dezelfde rij,
 * maar zijn verzoeken vervallen niet.
 *
 * Een `@toets`-blok werkt zoals in de werkruimte: de worker geeft de verzoeken terug,
 * `vraagToetsingen` stuurt ze één keer naar FEM Studio, een nieuw antwoord verhoogt de
 * toetsversie (die in de sleutel zit) en de antwoorden worden bij het blad vastgelegd.
 */
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import i18next from "i18next";
import { PAAL_TOOL, type EvalOpties, type IncludeStaat, type ToetsAntwoord } from "@ifc-calc/core";
import { useProjectStore, type Exemplaar } from "../store/projectStore";
import { evalOptiesVan } from "../store/projectEenheden";
import { projectTekstVan } from "../store/projectBlad";
import type { Belastingen } from "../rapport/model";
import { projectScope, type ProjectGegevens } from "../store/projectGegevens";
import { variantInvoer } from "../store/varianten";
import { abonneerOpIncludes, rekentaalIncludes, rekentaalIncludeStaat, rekentaalIncludeVersie, rekentaalImageUrls } from "../templates/rekentaal-includes";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import type { VerwijsBlad } from "./verwijzingen";
import { HEEFT_FEM_BLOK, metToetsingen, toetsingenNu, toetsVersie } from "./toetsCache";
import { breekToetsingenAf, isOnderweg, kenFemStudio, legToetsingenVast, rondeVan, useToetsVersie, vraagToetsingen } from "./femToetsing";
import { hoekmodusNu } from "./doorrekening";
import { onder } from "../store/bladBoom";
import { isLosBlad } from "../store/spreadsheetBlad";
import { groepVan, toetsDeel, type OnderBlad, type VariantUitkomst } from "./varianten";

export interface VariantVerzoek {
  sleutel: string;
  source: string;
  waarden: Record<string, string>;
  scope: Record<string, unknown>;
  naam: string;
  hoekmodus: string;
  /** De antwoorden van FEM Studio gaan apart (`toetsBij`): zie `verstuur`. */
  evalOpties?: EvalOpties;
  /** De antwoorden die de worker nog niet had of die veranderd zijn, en wat er vervalt. */
  toetsBij?: Record<string, ToetsAntwoord>;
  toetsWeg?: string[];
  includes: [string, string][];
  /** Waarom een `#include`-bestand er niet (vers) is, per sleutel (core: include.ts). */
  includeStaat?: [string, IncludeStaat][];
  imageUrls: [string, string][];
  verwijzingen?: VerwijsBlad[];
  /** Het kenmerk van het blad en de bladen eronder, die meerekenen (`groepVan`). */
  ref?: string;
  onder?: OnderBlad[];
}

export interface VariantAntwoord {
  sleutel: string;
  uitkomst: VariantUitkomst | null;
  /** Het blad rekende helemaal niet door. */
  fout?: string;
}

/** Wat een kolom van de tabel toont. `uitkomst` ontbreekt: nog nooit doorgerekend. */
export interface Kolom {
  uitkomst?: VariantUitkomst | null;
  fout?: string;
  /** Er komt een nieuwere uitkomst; tot dan staat de vorige er. */
  bezig: boolean;
  /** Een model van deze kolom is nog bij Open FEM Studio: de uitkomst is nog niet af. */
  wacht?: boolean;
}

/** De sleutel van de kolom met het blad zelf. */
export const BLAD = "";

const BEWAARD = 300;
const bewaard = new Map<string, VariantAntwoord>();
interface InRij {
  v: VariantVerzoek;
  blad: string;
  /** Vervalt niet als de tabel hem niet meer vraagt (optimaliseren). */
  vast: boolean;
}
let wachtrij: InRij[] = [];
/**
 * De workers. Een blad in de tabel rekent in de eerste; zoekt optimaliseren op meer plekken
 * tegelijk, dan komen er bij, hoogstens drie en niet meer dan een kwart van de processor.
 */
interface Plek {
  worker: Worker | null;
  bezig: InRij | null;
  /** De antwoorden van FEM Studio die deze worker al heeft. */
  heeft: Map<string, ToetsAntwoord>;
}
/** De groep van de aanroepen van optimaliseren bij FEM Studio. */
const OPTIMALISEREN = "optimaliseren";
/** Stopt wat optimaliseren nog bij FEM Studio heeft lopen; die berekeningen geven geen uitkomst. */
export const breekRekenenAf = () => breekToetsingenAf(OPTIMALISEREN);
export const MAX_WORKERS = Math.max(1, Math.min(3, Math.floor((globalThis.navigator?.hardwareConcurrency ?? 4) / 4)));
const plekken: Plek[] = Array.from({ length: MAX_WORKERS }, () => ({ worker: null, bezig: null, heeft: new Map() }));
const wachters = new Map<string, ((a: VariantAntwoord) => void)[]>();
let versie = 0;
const luisteraars = new Set<() => void>();

function meld() {
  versie++;
  for (const l of luisteraars) l();
}

function abonneer(l: () => void) {
  luisteraars.add(l);
  return () => {
    luisteraars.delete(l);
  };
}

function deWorker(p: Plek): Worker {
  if (!p.worker) {
    p.heeft = new Map();
    const worker = new Worker(new URL("./variantWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<VariantAntwoord>) => klaar(p, e.data);
    // Valt de worker zelf om, dan krijgt het verzoek van nu een fout in plaats van geen
    // antwoord: anders wacht optimaliseren eeuwig. Een nieuwe worker neemt het daarna over.
    worker.onerror = (e: ErrorEvent) => {
      e.preventDefault();
      worker.terminate();
      p.worker = null;
      if (p.bezig) klaar(p, { sleutel: p.bezig.v.sleutel, uitkomst: null, fout: e.message || "worker" });
    };
    p.worker = worker;
  }
  return p.worker;
}

function klaar(p: Plek, a: VariantAntwoord) {
  const was = p.bezig;
  p.bezig = null;
  bewaard.set(a.sleutel, a);
  while (bewaard.size > BEWAARD) bewaard.delete(bewaard.keys().next().value!);
  for (const w of wachters.get(a.sleutel) ?? []) w(a);
  wachters.delete(a.sleutel);
  // Optimaliseren vraagt zelf, en alleen als de combinatie niet al op haar ondergrens afvalt.
  if (a.uitkomst?.verzoeken.length && !was?.vast) void vraagToetsingen(a.uitkomst.verzoeken);
  pomp();
  meld();
  // Na het tonen: de antwoorden bij het blad vastleggen, net als de werkruimte. Niet bij
  // optimaliseren: het blad kreeg dan de antwoorden van elke combinatie erbij, en het hele
  // project rekende bij elke stap opnieuw. Wie een combinatie overneemt, legt ze alsnog vast.
  if (was && !was.vast && a.uitkomst?.toetsen.length) {
    kenFemStudio();
    legToetsingenVast(was.blad, a.uitkomst.toetsen);
  }
}

function pomp() {
  for (const p of plekken) {
    if (p.bezig) continue;
    if (!wachtrij.length) return;
    // Alleen optimaliseren gebruikt meer dan één worker: de tabel hoeft er geen bij te starten.
    const i = p === plekken[0] ? 0 : wachtrij.findIndex((r) => r.vast);
    if (i < 0) return;
    p.bezig = wachtrij.splice(i, 1)[0];
    verstuur(p, p.bezig.v);
  }
}

/**
 * De worker houdt de antwoorden van FEM Studio zelf vast; mee gaat alleen wat nieuw of
 * veranderd is. Alles meesturen werd bij optimaliseren met elke combinatie trager.
 */
function verstuur(p: Plek, v: VariantVerzoek) {
  const w = deWorker(p);
  const nu = toetsingenNu();
  const toetsBij: Record<string, ToetsAntwoord> = {};
  for (const [hash, a] of Object.entries(nu)) if (p.heeft.get(hash) !== a) toetsBij[hash] = a;
  const toetsWeg = [...p.heeft.keys()].filter((hash) => !(hash in nu));
  p.heeft = new Map(Object.entries(nu));
  w.postMessage({ ...v, evalOpties: { ...v.evalOpties, toetsingen: {} }, toetsBij, toetsWeg } satisfies VariantVerzoek);
}

function zetInRij(lijst: readonly VariantVerzoek[], blad: string, vast: boolean) {
  for (const v of lijst) {
    if (bewaard.has(v.sleutel) || plekken.some((p) => p.bezig?.v.sleutel === v.sleutel)) continue;
    const al = wachtrij.find((r) => r.v.sleutel === v.sleutel);
    if (al) al.vast ||= vast;
    else wachtrij.push({ v, blad, vast });
  }
  pomp();
}

/** De tabel van een blad vraagt deze kolommen: wat er van dat blad nog wacht en niet meer gevraagd wordt, vervalt. */
function vraagVoorTabel(blad: string, lijst: readonly VariantVerzoek[]) {
  const nodig = new Set(lijst.map((v) => v.sleutel));
  wachtrij = wachtrij.filter((r) => r.vast || r.blad !== blad || nodig.has(r.v.sleutel));
  zetInRij(lijst, blad, false);
}

function vraagEen(v: VariantVerzoek, blad: string): Promise<VariantAntwoord> {
  const al = bewaard.get(v.sleutel);
  if (al) return Promise.resolve(al);
  return new Promise((ok) => {
    wachters.set(v.sleutel, [...(wachters.get(v.sleutel) ?? []), ok]);
    zetInRij([v], blad, true);
  });
}

interface Omgeving {
  gegevens: ProjectGegevens;
  exemplaren: readonly Exemplaar[];
  taal: string;
  /** Hoofdstuk 5 van het rapport: de belastingen die elk blad kent. */
  belastingen: Belastingen;
  rapportTaal: string;
}

/**
 * Het verzoek voor één kolom: het blad met deze invoer. `toets` is het deel van de
 * sleutel dat van de antwoorden van FEM Studio afhangt (`toetsDeel`): zo rekent bij een
 * nieuw antwoord alleen de kolom opnieuw die het gebruikt.
 */
function verzoekVoor(ex: Exemplaar, waarden: Record<string, string>, omg: Omgeving, toets: string): VariantVerzoek {
  const project = projectTekstVan(omg.gegevens, omg.belastingen, omg.rapportTaal, omg.exemplaren);
  const basis = { ...evalOptiesVan(omg.gegevens), ...(project ? { project } : {}) };
  const scope = projectScope(omg.gegevens);
  const groep = groepVan(ex, waarden, omg.exemplaren, (b) => !isLosBlad(b));
  const verwijzingen = [...(groep.verwijzingen ?? [])];
  const hoek = hoekmodusNu();
  const sleutel = [
    hoek, omg.taal, JSON.stringify(basis), toets, ex.naam, JSON.stringify(scope),
    JSON.stringify(waarden), ex.source, verwijzingen.length ? JSON.stringify(verwijzingen) : "", groep.onder ? JSON.stringify(groep.onder) : "",
    // De `#include`-bestanden van het project (templates/rekentaal-includes.ts).
    `i${rekentaalIncludeVersie()}`,
  ].join("\u0000");
  return {
    sleutel,
    source: ex.source,
    waarden,
    scope,
    naam: ex.naam,
    hoekmodus: hoek,
    evalOpties: metToetsingen(basis, "vragen", omg.taal),
    includes: [...rekentaalIncludes],
    includeStaat: [...rekentaalIncludeStaat],
    imageUrls: [...rekentaalImageUrls],
    ...(verwijzingen.length ? { verwijzingen } : {}),
    ...(groep.onder ? { ref: groep.ref, onder: [...groep.onder] } : {}),
  };
}

export interface VariantenUitkomst {
  blad: Kolom;
  perVariant: Map<string, Kolom>;
  klaar: number;
  totaal: number;
}

/**
 * De uitkomsten van het blad en zijn varianten, voor de tabel. Rekent vanzelf bij
 * elke wijziging, met een korte wachttijd tijdens het typen. Tot een nieuwe uitkomst
 * er is, blijft de vorige van die kolom staan.
 */
export function useVariantUitkomsten(ex: Exemplaar): VariantenUitkomst {
  const gegevens = useProjectStore((s) => s.gegevens);
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const belastingen = useProjectStore((s) => s.rapport.belastingen);
  const rapportTaal = useProjectStore((s) => s.rapport.taal);
  const toetsV = useToetsVersie();
  const includeV = useSyncExternalStore(abonneerOpIncludes, rekentaalIncludeVersie);
  const taal = i18next.language ?? "";
  const stil = useDebouncedValue(ex, 250);
  const vorige = useRef(new Map<string, VariantAntwoord>());
  const verzoeken = useMemo(() => {
    const omg = { gegevens, exemplaren, taal, belastingen, rapportTaal };
    const vs = stil.varianten;
    // Alleen bij een blad met @toets: per kolom de antwoorden die zijn vorige uitkomst gebruikte.
    // De bladen eronder rekenen mee, dus ook hun blokken tellen.
    const eigen = exemplaren.find((e) => e.id === stil.id);
    const bron = [stil.source, ...(eigen ? onder(exemplaren, eigen).map((b) => b.source) : [])].join("\n");
    const antwoorden = HEEFT_FEM_BLOK.test(bron) ? toetsingenNu() : {};
    const toets = (id: string) => toetsDeel(bron, vorige.current.get(id)?.uitkomst?.toetsen, antwoorden);
    return [
      { id: BLAD, v: verzoekVoor(stil, stil.waarden, omg, toets(BLAD)) },
      ...(vs?.lijst ?? []).map((v) => ({ id: v.id, v: verzoekVoor(stil, variantInvoer(stil.waarden, v, vs!.velden), omg, toets(v.id)) })),
    ];
    // toetsV: een nieuw antwoord van FEM Studio; welke kolom opnieuw rekent, beslist toetsDeel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stil, gegevens, exemplaren, taal, toetsV, belastingen, rapportTaal, includeV]);
  useEffect(() => {
    if (stil.source.trim()) vraagVoorTabel(stil.id, verzoeken.map((x) => x.v));
  }, [verzoeken, stil]);
  useSyncExternalStore(abonneer, () => versie);

  const perVariant = new Map<string, Kolom>();
  let klaar = 0;
  // De kolommen van nu: ook een variant die net is toegevoegd en nog in de wachttijd zit.
  const ids = [BLAD, ...(ex.varianten?.lijst ?? []).map((v) => v.id)];
  for (const id of ids) {
    const sleutel = verzoeken.find((x) => x.id === id)?.v.sleutel;
    const a = sleutel ? bewaard.get(sleutel) : undefined;
    if (a) vorige.current.set(id, a);
    const toon = a ?? vorige.current.get(id);
    // Doorgerekend, maar een model is nog bij Open FEM Studio: dan is deze kolom nog niet klaar.
    const wacht = !!a?.uitkomst?.verzoeken.some((v) => isOnderweg(v.hash));
    const kolom: Kolom = { bezig: !a || wacht, ...(wacht ? { wacht } : {}), ...(toon ? { uitkomst: toon.uitkomst } : {}), ...(toon?.fout ? { fout: toon.fout } : {}) };
    if (a && !wacht) klaar++;
    perVariant.set(id, kolom);
  }
  const blad = perVariant.get(BLAD)!;
  perVariant.delete(BLAD);
  return { blad, perVariant, klaar, totaal: ids.length };
}

const MAX_RONDES = 10;

/**
 * Het blad met deze invoer, voor optimaliseren: via dezelfde rij, en met de antwoorden
 * van FEM Studio. Een `@toets`-blok zonder antwoord wacht op FEM Studio en rekent dan
 * opnieuw, hoogstens tien rondes. Het blad weg of niet door te rekenen: null.
 *
 * Zolang er nog antwoorden ontbreken, zegt `stop` bij de ondergrenzen van het blad of het
 * wachten nog zin heeft; zo niet, dan komt het blad terug met `afgevallen`. De paalkern
 * rekent in de app zelf en gaat voor: zijn antwoord maakt de ondergrens scherper.
 *
 * `bladen` in plaats van die van het project: zo rekent maten kiezen (matenKiezen.ts) met
 * maten van andere onderdelen die nog niet in het project staan.
 */
export async function rekenEenmalig(
  exId: string,
  waarden: Record<string, string>,
  stop?: (ondergrenzen: Record<string, number>) => boolean,
  bladen?: readonly Exemplaar[],
): Promise<(VariantUitkomst & { afgevallen?: boolean }) | null> {
  let eerste: Record<string, number> = {};
  const begin = rondeVan(OPTIMALISEREN);
  for (let ronde = 0; ronde < MAX_RONDES; ronde++) {
    const { exemplaren: open, gegevens } = useProjectStore.getState();
    const exemplaren = bladen ?? open;
    const ex = exemplaren.find((e) => e.id === exId);
    if (!ex) return null;
    const { belastingen, taal: rapportTaal } = useProjectStore.getState().rapport;
    const omg = { gegevens, exemplaren, taal: i18next.language ?? "", belastingen, rapportTaal };
    // Eén verzoek per ronde: na een antwoord van FEM Studio een nieuwe ronde.
    const a = await vraagEen(verzoekVoor(ex, waarden, omg, `t${toetsVersie()}`), ex.id);
    if (!a.uitkomst?.verzoeken.length) return a.uitkomst && { ...a.uitkomst, ondergrenzen: { ...a.uitkomst.ondergrenzen, ...eerste } };
    if (Object.keys(a.uitkomst.ondergrenzen).length) eerste = a.uitkomst.ondergrenzen;
    if (stop?.(eerste)) return { ...a.uitkomst, ondergrenzen: eerste, afgevallen: true };
    const paal = stop ? a.uitkomst.verzoeken.filter((v) => v.tool === PAAL_TOOL) : [];
    await vraagToetsingen(paal.length ? paal : a.uitkomst.verzoeken, OPTIMALISEREN);
    if (rondeVan(OPTIMALISEREN) !== begin) return null;
  }
  return null;
}
