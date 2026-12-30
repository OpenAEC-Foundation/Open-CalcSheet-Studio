/**
 * De Requirements-kern: crates/ors-core als WebAssembly (crate ors-wasm).
 *
 * De regels voor plannen, de feiten uit een IFC-model en de bouwplaatsanalyse staan
 * één keer in Rust. De app, de MCP-tools en de controlescripts roepen dezelfde kern
 * aan via één JSON-ingang. `node scripts/sync-requirements.mjs` bouwt de module en
 * schrijft hem als base64 naar orsKernWasm.ts.
 *
 * Laden is asynchroon (`laadKern`); daarna zijn alle aanroepen synchroon.
 */
import { create } from "zustand";
import type {
  Analyse,
  Beantwoord,
  BibliotheekKop,
  Bouwlaag,
  Bouwplaats,
  Context,
  Feiten,
  Herkomst,
  IfcElement,
  Meetregels,
  NormOnderwerp,
  NormPakket,
  OppervlakteDocument,
  OppervlakteUitkomst,
  RuimteVoorstel,
  Melding,
  ObjectSoort,
  PlanBibliotheek,
  PlanDocument,
  PlanStatus,
  BblDocument,
  BblToets,
  BestekIndeling,
  BestekStaat,
  BestekVoorstel,
  DossierOverzicht,
  OpleverBibliotheek,
  OpleverDossier,
  PveDocument,
  PveSjabloon,
  PveSjabloonKop,
  PveToets,
  Revisie,
  Vraag,
  Bevraging,
  GebiedSoort,
  Punt,
  QuickscanDocument,
  QuickscanThema,
  QuickscanUitkomst,
  StikstofCatalogus,
  StikstofVerwachting,
  StikstofVoorbeelden,
  Bepaling,
  Product,
  Schrijfstand,
  EigenRegel,
  OoVraag,
  OoWerk,
  BodemWerk,
  EcologieWerk,
} from "./typen.ts";

interface Kern {
  geheugen: WebAssembly.Memory;
  alloc: (n: number) => number;
  vrij: (p: number, n: number) => void;
  roep: (p: number, n: number) => bigint;
}

let kern: Kern | null = null;
let laden: Promise<void> | null = null;

/** Of de kern klaar is; schermen wachten hierop. */
export const useKern = create<{ klaar: boolean; fout: string }>(() => ({ klaar: false, fout: "" }));

function bytesUitBase64(b64: string): Uint8Array {
  if (typeof atob === "function") {
    const s = atob(b64);
    const uit = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) uit[i] = s.charCodeAt(i);
    return uit;
  }
  return new Uint8Array((globalThis as unknown as { Buffer: { from(s: string, e: string): Uint8Array } }).Buffer.from(b64, "base64"));
}

export function laadKern(): Promise<void> {
  if (kern) return Promise.resolve();
  laden ??= (async () => {
    try {
      const { ORS_KERN_WASM } = await import("./orsKernWasm.ts");
      const bytes = bytesUitBase64(ORS_KERN_WASM);
      const { instance } = await WebAssembly.instantiate(bytes as BufferSource, {});
      const e = instance.exports as Record<string, unknown>;
      kern = {
        geheugen: e.memory as WebAssembly.Memory,
        alloc: e.ors_alloc as Kern["alloc"],
        vrij: e.ors_vrij as Kern["vrij"],
        roep: e.ors_roep as Kern["roep"],
      };
      useKern.setState({ klaar: true, fout: "" });
    } catch (err) {
      laden = null;
      useKern.setState({ klaar: false, fout: (err as Error).message });
      throw err;
    }
  })();
  return laden;
}

export function kernGeladen(): boolean {
  return kern !== null;
}

/** Eén aanroep van de kern. Gooit de fout van de kern als Error. */
export function roep<T>(actie: string, args: Record<string, unknown> = {}): T {
  if (!kern) throw new Error("De Requirements-kern is nog niet geladen.");
  const invoer = new TextEncoder().encode(JSON.stringify({ actie, ...args }));
  const p = kern.alloc(invoer.length);
  new Uint8Array(kern.geheugen.buffer, p, invoer.length).set(invoer);
  const r = BigInt.asUintN(64, BigInt(kern.roep(p, invoer.length)));
  kern.vrij(p, invoer.length);
  const adres = Number(r >> 32n);
  const lengte = Number(r & 0xffffffffn);
  const tekst = new TextDecoder().decode(new Uint8Array(kern.geheugen.buffer, adres, lengte).slice());
  kern.vrij(adres, lengte);
  const antwoord = JSON.parse(tekst) as { ok?: T; fout?: string };
  if (antwoord.fout !== undefined) throw new Error(antwoord.fout);
  return antwoord.ok as T;
}

let soorten: ObjectSoort[] | null = null;
const bibliotheekCache = new Map<string, PlanBibliotheek>();

export const kernApi = {
  bibliotheken: () => roep<BibliotheekKop[]>("bibliotheken"),
  bibliotheek: (id: string) => {
    let b = bibliotheekCache.get(id);
    if (!b) {
      b = roep<PlanBibliotheek>("bibliotheek", { id });
      bibliotheekCache.set(id, b);
    }
    return b;
  },
  objectsoorten: () => (soorten ??= roep<ObjectSoort[]>("objectsoorten")),
  feiten: (elementen: IfcElement[], bouwlagen: Bouwlaag[]) => roep<Feiten>("feiten", { elementen, bouwlagen }),
  samenstellen: (bibliotheek: string, context: Context, bestaand?: PlanDocument) =>
    roep<PlanDocument>("samenstellen", { bibliotheek, context: schoon(context), ...(bestaand ? { bestaand } : {}) }),
  vragen: (plan: PlanDocument, context: Context) => roep<Vraag[]>("vragen", { plan, context: schoon(context) }),
  controleer: (plan: PlanDocument) => roep<Melding[]>("controleer", { plan }),
  zetStatus: (plan: PlanDocument, status: PlanStatus, context: Context, revisie?: Revisie) =>
    roep<PlanDocument>("zetStatus", { plan, status, context: schoon(context), ...(revisie ? { revisie } : {}) }),
  keurGoed: (plan: PlanDocument, ids?: string[]) => roep<PlanDocument>("keurGoed", { plan, ...(ids ? { ids } : {}) }),
  teksten: (plan: PlanDocument, context: Context) => roep<{ id: string; tekst: string }[]>("teksten", { plan, context: schoon(context) }),
  beantwoord: (plan: PlanDocument, context: Context, vraagId: string, antwoord: string, door: Herkomst = "gebruiker") =>
    roep<Beantwoord>("beantwoord", { plan, context: schoon(context), vraagId, antwoord, door }),
  analyseer: (bouwplaats: Bouwplaats, feiten?: Feiten | null, pakket?: NormPakket | null) =>
    roep<Analyse>("analyseer", { bouwplaats, ...(feiten ? { feiten } : {}), ...(pakket ? { pakket } : {}) }),
  bvz: (hoogte: number) => roep<number | null>("bvz", { hoogte }),
  erpnext: (project: unknown) => roep<Record<string, string>>("erpnext", { project }),
  oppervlakteBereken: (document: OppervlakteDocument, normen: { oppervlakte?: NormPakket | null; bbl?: NormPakket | null } = {}) =>
    roep<OppervlakteUitkomst>("oppervlakteBereken", { document, ...(normen.oppervlakte ? { pakket: normen.oppervlakte } : {}), ...(normen.bbl ? { bbl: normen.bbl } : {}) }),
  oppervlakteImporteer: (document: OppervlakteDocument, ruimten: unknown[], vloeren: { bouwlaag: string; oppervlakte: number }[], bouwlagen: Bouwlaag[]) =>
    roep<OppervlakteDocument>("oppervlakteImporteer", { document, ruimten, vloeren, bouwlagen }),
  ruimteVoorstel: (naam: string, omschrijving = "", soort = "") => roep<RuimteVoorstel>("ruimteVoorstel", { naam, omschrijving, soort }),
  meetregels: () => roep<Meetregels>("meetregels"),
  oppervlakteZetStatus: (document: OppervlakteDocument, status: PlanStatus, pakket?: NormPakket | null) =>
    roep<OppervlakteDocument>("oppervlakteZetStatus", { document, status, ...(pakket ? { pakket } : {}) }),
  normpakketten: () => roep<NormPakket[]>("normpakketten"),
  normonderwerpen: () => roep<NormOnderwerp[]>("normonderwerpen"),
  /** Een eigen normpakket (TOML of JSON) lezen en controleren; gooit met de reden. */
  normpakketLees: (tekst: string) => roep<NormPakket>("normpakketLees", { tekst }),
  pveSjablonen: () => roep<PveSjabloonKop[]>("pveSjablonen"),
  pveSjabloon: (id: string) => roep<PveSjabloon>("pveSjabloon", { id }),
  /** Een programma uit een sjabloon; met `bestaand` komen alleen ontbrekende eisen erbij. */
  pveSamenstellen: (sjabloon: string, bestaand?: PveDocument) => roep<PveDocument>("pveSamenstellen", { sjabloon, ...(bestaand ? { bestaand } : {}) }),
  pveToets: (document: PveDocument, oppervlakte?: OppervlakteDocument | null) =>
    roep<PveToets>("pveToets", { document, ...(oppervlakte ? { oppervlakte } : {}) }),
  pveKeurGoed: (document: PveDocument, ids?: string[]) => roep<PveDocument>("pveKeurGoed", { document, ...(ids ? { ids } : {}) }),
  pveZetStatus: (document: PveDocument, status: PlanStatus) => roep<PveDocument>("pveZetStatus", { document, status }),
  /** De Bbl-toets op ruimten aan een oppervlakteberekening, met het normpakket `bbl-ruimten` van het project. */
  bblToets: (document: BblDocument, oppervlakte?: OppervlakteDocument | null, pakket?: NormPakket | null) =>
    roep<BblToets>("bblToets", { document, ...(oppervlakte ? { oppervlakte } : {}), ...(pakket ? { pakket } : {}) }),
  bblZetStatus: (document: BblDocument, status: PlanStatus, oppervlakte?: OppervlakteDocument | null, pakket?: NormPakket | null, revisie?: Revisie) =>
    roep<BblDocument>("bblZetStatus", { document, status, ...(oppervlakte ? { oppervlakte } : {}), ...(pakket ? { pakket } : {}), ...(revisie ? { revisie } : {}) }),
  bestekIndeling: (plan: PlanDocument) => roep<BestekIndeling>("bestekIndeling", { plan }),
  bestekHoeveelheden: (plan: PlanDocument, elementen: IfcElement[]) => roep<BestekStaat>("bestekHoeveelheden", { plan, elementen }),
  bestekVoorstellen: (plan: PlanDocument, elementen: IfcElement[]) => roep<BestekVoorstel[]>("bestekVoorstellen", { plan, elementen }),
  /** Het bestek als Markdown, met de staat van hoeveelheden als er elementen zijn. */
  bestekMarkdown: (plan: PlanDocument, context: Context, elementen: IfcElement[], titel = "") =>
    roep<string>("bestekMarkdown", { plan, context: schoon(context), elementen, titel }),
  opleverBibliotheek: () => roep<OpleverBibliotheek>("opleverBibliotheek"),
  /** Een opleverdossier uit de bibliotheek, het bestek en het programma van eisen; met `bestaand` blijft het werk staan. */
  opleverSamenstellen: (bronnen: { context: Context; bestek?: PlanDocument | null; pve?: PveDocument | null; elementen?: IfcElement[]; bestaand?: OpleverDossier | null }) =>
    roep<OpleverDossier>("opleverSamenstellen", {
      context: schoon(bronnen.context),
      ...(bronnen.bestek ? { bestek: bronnen.bestek } : {}),
      ...(bronnen.pve ? { pve: bronnen.pve } : {}),
      ...(bronnen.elementen?.length ? { elementen: bronnen.elementen } : {}),
      ...(bronnen.bestaand ? { bestaand: bronnen.bestaand } : {}),
    }),
  opleverOverzicht: (document: OpleverDossier) => roep<DossierOverzicht>("opleverOverzicht", { document }),
  opleverVragen: (document: OpleverDossier, context: Context) => roep<Vraag[]>("opleverVragen", { document, context: schoon(context) }),
  opleverZetStatus: (document: OpleverDossier, status: PlanStatus) => roep<OpleverDossier>("opleverZetStatus", { document, status }),
  /** Een nieuwe quickscan: het werkgebied uit het adres en de standaardinvoer van het thema. */
  quickscanNieuw: (thema: QuickscanThema, context: Context) => roep<QuickscanDocument>("quickscanNieuw", { thema, context: schoon(context) }),
  quickscanToets: (document: QuickscanDocument, context: Context) => roep<QuickscanUitkomst>("quickscanToets", { document, context: schoon(context) }),
  quickscanZetStatus: (document: QuickscanDocument, status: PlanStatus) => roep<QuickscanDocument>("quickscanZetStatus", { document, status }),
  /** Een cirkel om `midden` (soort adres), of een vlak met `omtrek` (perceel of eigen). Een ander werkgebied wist wat is opgehaald. */
  quickscanWerkgebied: (document: QuickscanDocument, gebied: { soort: GebiedSoort; omtrek?: Punt[]; midden?: Punt; straal?: number; omschrijving?: string }) =>
    roep<QuickscanDocument>("quickscanWerkgebied", { document, ...gebied }),
  stikstofCatalogus: () => roep<StikstofCatalogus>("stikstofCatalogus"),
  /** Een ander sjabloon: de regels uit de bibliotheek wisselen, eigen regels blijven. */
  stikstofSjabloon: (document: QuickscanDocument, sjabloon: string, context: Context) =>
    roep<QuickscanDocument>("stikstofSjabloon", { document, sjabloon, context: schoon(context) }),
  stikstofGebieden: (document: QuickscanDocument, natura2000: unknown, rivm: unknown, bevragingen: Bevraging[]) =>
    roep<QuickscanDocument>("stikstofGebieden", { document, natura2000, rivm: rivm ?? null, bevragingen }),
  stikstofHabitatNodig: (document: QuickscanDocument) => roep<{ nr: number; punt: Punt }[]>("stikstofHabitatNodig", { document }),
  stikstofHabitat: (document: QuickscanDocument, nr: number, habitats: unknown, laatste: boolean) =>
    roep<QuickscanDocument>("stikstofHabitat", { document, nr, habitats, laatste }),
  stikstofAchtergrond: (document: QuickscanDocument, nr: number, mol: number | null) => roep<QuickscanDocument>("stikstofAchtergrond", { document, nr, mol }),
  /** De aanvullende bepalingen van de bestekschrijver; met een paragraaf alleen die erbij passen. */
  bestekBepalingen: (plan?: PlanDocument, component?: string) => roep<Bepaling[]>("bestekBepalingen", { ...(plan ? { plan } : {}), ...(component ? { component } : {}) }),
  bestekBepalingZet: (plan: PlanDocument, component: string, bepaling: string, aan: boolean, waarden: Record<string, string> = {}, door: Herkomst = "gebruiker") =>
    roep<PlanDocument>("bestekBepalingZet", { plan, component, bepaling, aan, waarden, door }),
  /** Een product toevoegen of wijzigen (zelfde id), of met `weg` verwijderen. */
  bestekProductZet: (plan: PlanDocument, component: string, product: Product | null, weg: string | null = null, door: Herkomst = "gebruiker") =>
    roep<PlanDocument>("bestekProductZet", { plan, component, ...(product ? { product } : {}), ...(weg ? { weg } : {}), door }),
  bestekSchrijfstand: (plan: PlanDocument, context: Context, elementen: IfcElement[]) => roep<Schrijfstand>("bestekSchrijfstand", { plan, context: schoon(context), elementen }),
  /** Voorstellen overnemen in lege velden: alle, of alleen `component:veld` uit `kies`. */
  bestekVoorstellenOvernemen: (plan: PlanDocument, context: Context, elementen: IfcElement[], kies?: string[], door: Herkomst = "gebruiker") =>
    roep<{ plan: PlanDocument; overgenomen: number }>("bestekVoorstellenOvernemen", { plan, context: schoon(context), elementen, ...(kies ? { kies } : {}), door }),
  /** De punten in het werkgebied waar de plankaart wordt bevraagd (archeologische toets). */
  /** De bevragingen voor OO: zonder gemeenten de grenzen en de achtergrond, met gemeenten hun open kaarten. */
  ooVragen: (document: QuickscanDocument, gemeenten: string[] = []) => roep<OoVraag[]>("ooVragen", { document, gemeenten }),
  /** De gemeenten op het werkgebied uit het antwoord op de vraag "gemeenten". */
  ooGemeenten: (document: QuickscanDocument, data: unknown) => roep<string[]>("ooGemeenten", { document, data }),
  /** Alle antwoorden verwerken tot gemeenten, vlakken, eerder onderzoek en achtergrond. */
  ooVerwerk: (document: QuickscanDocument, antwoorden: { sleutel: string; data: unknown; fout?: string }[], bevragingen: Bevraging[]) =>
    roep<QuickscanDocument>("ooVerwerk", { document, antwoorden: antwoorden.map((a) => ({ sleutel: a.sleutel, data: a.data ?? null, ...(a.fout ? { fout: a.fout } : {}) })), bevragingen }),
  ooWerk: (document: QuickscanDocument, werk: OoWerk) => roep<QuickscanDocument>("ooWerk", { document, werk }),
  /** De bevragingen voor de bodem-quickscan; met `zoek` (het antwoord op de BRO-zoekvraag) de boringen zelf. */
  bodemVragen: (document: QuickscanDocument, datum: string, zoek?: string) => roep<OoVraag[]>("bodemVragen", { document, datum, ...(zoek !== undefined ? { zoek } : {}) }),
  bodemVerwerk: (document: QuickscanDocument, antwoorden: { sleutel: string; data: unknown; fout?: string }[], bevragingen: Bevraging[]) =>
    roep<QuickscanDocument>("bodemVerwerk", { document, antwoorden: antwoorden.map((a) => ({ sleutel: a.sleutel, data: a.data ?? null, ...(a.fout ? { fout: a.fout } : {}) })), bevragingen }),
  bodemWerk: (document: QuickscanDocument, werk: BodemWerk) => roep<QuickscanDocument>("bodemWerk", { document, werk }),
  /** De bevragingen voor de ecologische quickscan; `datum` bepaalt het laatste jaar van de waarnemingen. */
  ecologieVragen: (document: QuickscanDocument, datum: string) => roep<OoVraag[]>("ecologieVragen", { document, datum }),
  ecologieVerwerk: (document: QuickscanDocument, antwoorden: { sleutel: string; data: unknown; fout?: string }[], bevragingen: Bevraging[]) =>
    roep<QuickscanDocument>("ecologieVerwerk", { document, antwoorden: antwoorden.map((a) => ({ sleutel: a.sleutel, data: a.data ?? null, ...(a.fout ? { fout: a.fout } : {}) })), bevragingen }),
  ecologieWerk: (document: QuickscanDocument, werk: EcologieWerk) => roep<QuickscanDocument>("ecologieWerk", { document, werk }),
  archeologiePunten: (document: QuickscanDocument) => roep<Punt[]>("archeologiePunten", { document }),
  /** De objecten van de plankaart verwerken tot archeologische zones; een eigen regel blijft bij zijn zone. */
  archeologieZones: (document: QuickscanDocument, features: unknown[], bevragingen: Bevraging[]) =>
    roep<QuickscanDocument>("archeologieZones", { document, features: { features }, bevragingen }),
  /** De regeltekst van een zone lezen (`html`), of vastleggen waarom dat niet lukte (`fout`). */
  archeologieRegel: (document: QuickscanDocument, zone: string, html: string | null, fout = "") =>
    roep<QuickscanDocument>("archeologieRegel", { document, zone, ...(html !== null ? { html } : { fout }) }),
  /** Een zelf nagelezen regel bij een zone; null laat hem vervallen. */
  archeologieEigenRegel: (document: QuickscanDocument, zone: string, regel: EigenRegel | null) =>
    roep<QuickscanDocument>("archeologieEigenRegel", { document, zone, ...(regel ? { regel } : {}) }),
  archeologieRijk: (document: QuickscanDocument, gegevens: { amk?: unknown; monumenten?: unknown; meldingen?: unknown; verwachting?: number | null; informatie?: unknown; kaarten?: unknown }) =>
    roep<QuickscanDocument>("archeologieRijk", { document, amk: gegevens.amk ?? null, monumenten: gegevens.monumenten ?? null, meldingen: gegevens.meldingen ?? null, ...(typeof gegevens.verwachting === "number" ? { verwachting: gegevens.verwachting } : {}), informatie: gegevens.informatie ?? null, kaarten: gegevens.kaarten ?? null }),
  /** De invoer voor de officiële depositieberekening als CSV (puntkomma, decimale komma). */
  stikstofInvoer: (document: QuickscanDocument) => roep<string>("stikstofInvoer", { document }),
  stikstofVoorbeelden: () => roep<StikstofVoorbeelden>("stikstofVoorbeelden"),
  stikstofVerwachting: (soort: string, omvang: number, noxKg?: number) => roep<StikstofVerwachting>("stikstofVerwachting", { soort, omvang, noxKg: noxKg ?? null }),
  stikstofUitVoorbeeld: (document: QuickscanDocument, voorbeeld: string, omvang?: number) =>
    roep<QuickscanDocument>("stikstofUitVoorbeeld", { document, voorbeeld, omvang: omvang ?? null }),
  stikstofIfc: (document: QuickscanDocument, naam: string, context: Context) => roep<string>("stikstofIfc", { document, naam, context: schoon(context) }),
};

/** Alleen tekstwaarden in de gegevens: de kern verwacht strings. */
function schoon(c: Context): Context {
  return {
    gegevens: Object.fromEntries(Object.entries(c.gegevens ?? {}).filter((e): e is [string, string] => typeof e[1] === "string")),
    ...(c.feiten ? { feiten: c.feiten } : {}),
  };
}
