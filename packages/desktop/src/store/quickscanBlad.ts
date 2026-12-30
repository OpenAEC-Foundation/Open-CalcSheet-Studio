/**
 * Een quickscan van de omgeving als blad: het werkgebied, de invoer van het thema, wat uit
 * de kaartdiensten is opgehaald en de eigen toelichting. Toetsen en vaststellen doet de
 * Rust-kern (`quickscan/`); hier staat alleen de invoer.
 *
 * Een quickscanblad is een gewoon exemplaar (store/projectStore.ts) met `templateId`
 * QUICKSCAN_BLAD, een lege `source` en geen invoer; de quickscan staat in `quickscan`.
 *
 * Puur: projectBestand.ts gebruikt dit bestand, en de controlescripts laden het in Node.
 */
import type {
  Bevraging, EigenBron, Euro, GebiedSoort, Habitat, Herkomst, Inzet, Machine, N2000Gebied, PlanStatus, Punt,
  QuickscanDocument, QuickscanThema, Rit, Stage, Stikstof, Voertuig, Werkgebied, ArcheoRegel, ArcheoZone, Archeologie, Bodem, Ecologie, EigenRegel, Oo,
} from "../requirements/typen.ts";

export const QUICKSCAN_BLAD = "quickscan";
export const THEMAS: readonly QuickscanThema[] = ["stikstof", "archeologie", "oo", "bodem", "ecologie"];

export function isQuickscanBlad(ex: { templateId?: string }): boolean {
  return ex.templateId === QUICKSCAN_BLAD;
}

export const STAGES: readonly Stage[] = ["V", "IV", "IIIB", "IIIA", "II", "onbekend", "elektrisch"];
export const VOERTUIGEN: readonly Voertuig[] = ["bestelbus", "lichte_vrachtauto", "middelzware_vrachtauto", "zware_vrachtauto"];
const EUROS: readonly Euro[] = ["gemiddeld", "euro6"];
const SOORTEN: readonly GebiedSoort[] = ["adres", "perceel", "eigen"];
const HERKOMSTEN: readonly Herkomst[] = ["bibliotheek", "regel", "ai", "gebruiker"];
const STATUSSEN: readonly PlanStatus[] = ["concept", "ter_beoordeling", "definitief", "ingediend"];

const tekst = (x: unknown) => (typeof x === "string" ? x : "");
const getal = (x: unknown, standaard = 0) => (typeof x === "number" && Number.isFinite(x) ? x : standaard);
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const lijst = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const uit = <T extends string>(l: readonly T[], x: unknown, standaard: T): T => (l.includes(x as T) ? (x as T) : standaard);
const punt = (x: unknown): Punt | null => (Array.isArray(x) && x.length >= 2 && typeof x[0] === "number" && typeof x[1] === "number" && Number.isFinite(x[0]) && Number.isFinite(x[1]) ? [x[0], x[1]] : null);
const punten = (x: unknown): Punt[] => lijst(x).map(punt).filter((p): p is Punt => p !== null);
const ringen = (x: unknown): Punt[][] => lijst(x).map(punten).filter((r) => r.length >= 3);
const optioneel = <T>(waarde: T | undefined, sleutel: string) => (waarde === undefined ? {} : { [sleutel]: waarde });

function leesWerkgebied(x: unknown): Werkgebied {
  const w = obj(x) ?? {};
  const midden = punt(w.midden);
  return { soort: uit(SOORTEN, w.soort, "adres"), omtrek: punten(w.omtrek), ...(midden ? { midden } : {}), straalM: getal(w.straalM), omschrijving: tekst(w.omschrijving) };
}

function leesMachine(x: unknown, i: number): Machine | null {
  const m = obj(x);
  if (!m || typeof m.naam !== "string") return null;
  return {
    id: tekst(m.id) || `m${i + 1}`, naam: m.naam, soort: tekst(m.soort) || "rupsgraafmachine", vermogenKw: getal(m.vermogenKw),
    ...optioneel(STAGES.includes(m.stage as Stage) ? (m.stage as Stage) : undefined, "stage"),
    aantal: getal(m.aantal, 1), urenPerDag: getal(m.urenPerDag), dagen: getal(m.dagen),
    ...optioneel(typeof m.draaiuren === "number" && Number.isFinite(m.draaiuren) ? m.draaiuren : undefined, "draaiuren"),
    fase: tekst(m.fase), herkomst: uit(HERKOMSTEN, m.herkomst, "gebruiker"), toelichting: tekst(m.toelichting),
  } as Machine;
}

function leesRit(x: unknown, i: number): Rit | null {
  const r = obj(x);
  if (!r || typeof r.naam !== "string") return null;
  return {
    id: tekst(r.id) || `t${i + 1}`, naam: r.naam, categorie: uit(VOERTUIGEN, r.categorie, "zware_vrachtauto"),
    ...optioneel(EUROS.includes(r.euro as Euro) ? (r.euro as Euro) : undefined, "euro"),
    bewegingen: getal(r.bewegingen),
    ...optioneel(typeof r.kmPerBeweging === "number" && Number.isFinite(r.kmPerBeweging) ? r.kmPerBeweging : undefined, "kmPerBeweging"),
    fase: tekst(r.fase), herkomst: uit(HERKOMSTEN, r.herkomst, "gebruiker"), toelichting: tekst(r.toelichting),
  } as Rit;
}

function leesEigen(x: unknown, i: number): EigenBron | null {
  const b = obj(x);
  if (!b || typeof b.naam !== "string") return null;
  return { id: tekst(b.id) || `e${i + 1}`, naam: b.naam, noxKg: getal(b.noxKg), nh3Kg: getal(b.nh3Kg), fase: tekst(b.fase), toelichting: tekst(b.toelichting) };
}

export function leesInzet(x: unknown): Inzet {
  const z = obj(x) ?? {};
  return {
    sjabloon: tekst(z.sjabloon),
    stage: uit(STAGES, z.stage, "onbekend"),
    euro: uit(EUROS, z.euro, "gemiddeld"),
    rijafstandKm: getal(z.rijafstandKm, 2),
    jaren: getal(z.jaren, 1),
    materieel: lijst(z.materieel).map(leesMachine).filter((m): m is Machine => m !== null),
    transport: lijst(z.transport).map(leesRit).filter((r): r is Rit => r !== null),
    eigen: lijst(z.eigen).map(leesEigen).filter((b): b is EigenBron => b !== null),
  };
}

function leesHabitat(x: unknown): Habitat | undefined {
  const h = obj(x);
  const p = punt(h?.punt);
  const pw = punt(h?.puntWerk);
  if (!h || !p || !pw || typeof h.code !== "string") return undefined;
  return {
    code: h.code, naam: tekst(h.naam), kdwMol: getal(h.kdwMol), klasse: tekst(h.klasse), afstandM: getal(h.afstandM), punt: p, puntWerk: pw,
    kartering: tekst(h.kartering), datum: tekst(h.datum), typen: lijst(h.typen).filter((t): t is string => typeof t === "string"), omtrek: ringen(h.omtrek),
  };
}

function leesGebied(x: unknown): N2000Gebied | null {
  const g = obj(x);
  const pw = punt(g?.puntWerk);
  const pg = punt(g?.puntGebied);
  if (!g || typeof g.nr !== "number" || !pw || !pg) return null;
  const habitat = leesHabitat(g.habitat);
  return {
    nr: g.nr, naam: tekst(g.naam), bescherming: tekst(g.bescherming), afstandM: getal(g.afstandM), puntWerk: pw, puntGebied: pg,
    ...optioneel(typeof g.gevoelig === "boolean" ? g.gevoelig : undefined, "gevoelig"),
    bevoegdGezag: tekst(g.bevoegdGezag), ...optioneel(habitat, "habitat"), habitatMelding: tekst(g.habitatMelding),
    ...optioneel(typeof g.achtergrondMol === "number" && Number.isFinite(g.achtergrondMol) ? g.achtergrondMol : undefined, "achtergrondMol"),
    omtrek: ringen(g.omtrek),
  } as N2000Gebied;
}

function leesStikstof(x: unknown): Stikstof {
  const s = obj(x) ?? {};
  const o = obj(s.officieel);
  return {
    ...(o ? { officieel: { datum: tekst(o.datum), versie: tekst(o.versie), regels: lijst(o.regels).map(obj).filter((r): r is Record<string, unknown> => !!r).map((r) => ({ naam: tekst(r.naam), noxKg: getal(r.noxKg), nh3Kg: getal(r.nh3Kg), depositie: getal(r.depositie) })) } } : {}),
    inzet: leesInzet(s.inzet), gebieden: lijst(s.gebieden).map(leesGebied).filter((g): g is N2000Gebied => g !== null), gebiedenOpgehaald: s.gebiedenOpgehaald === true };
}

function leesRegel(x: unknown): ArcheoRegel | undefined {
  const r = obj(x);
  if (!r) return undefined;
  const getallen = (l: unknown) => lijst(l).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  return {
    titel: tekst(r.titel),
    ...optioneel(typeof r.oppM2 === "number" ? r.oppM2 : undefined, "oppM2"),
    oppInclusief: r.oppInclusief === true,
    ...optioneel(typeof r.diepteCm === "number" ? r.diepteCm : undefined, "diepteCm"),
    heienGenoemd: r.heienGenoemd === true, verstoordeGrond: r.verstoordeGrond === true,
    oppervlakten: getallen(r.oppervlakten), diepten: getallen(r.diepten),
    citaten: lijst(r.citaten).filter((c): c is string => typeof c === "string"), zeker: r.zeker === true, opmerking: tekst(r.opmerking),
  } as ArcheoRegel;
}

export function leesEigenRegel(x: unknown): EigenRegel | undefined {
  const r = obj(x);
  if (!r) return undefined;
  return {
    ...optioneel(typeof r.oppM2 === "number" && Number.isFinite(r.oppM2) ? r.oppM2 : undefined, "oppM2"),
    oppInclusief: r.oppInclusief === true,
    ...optioneel(typeof r.diepteCm === "number" && Number.isFinite(r.diepteCm) ? r.diepteCm : undefined, "diepteCm"),
    logica: r.logica === "of" ? "of" : "en", altijd: r.altijd === true, toelichting: tekst(r.toelichting),
  } as EigenRegel;
}

function leesZone(x: unknown): ArcheoZone | null {
  const z = obj(x);
  if (!z || typeof z.id !== "string" || !z.id) return null;
  const regel = leesRegel(z.regel);
  const eigen = leesEigenRegel(z.eigen);
  return {
    id: z.id, naam: tekst(z.naam), soort: tekst(z.soort), planId: tekst(z.planId), planNaam: tekst(z.planNaam), planStatus: tekst(z.planStatus),
    regelUrl: tekst(z.regelUrl), overlapM2: getal(z.overlapM2), ...optioneel(regel, "regel"), regelFout: tekst(z.regelFout), ...optioneel(eigen, "eigen"), omtrek: ringen(z.omtrek),
  } as ArcheoZone;
}

function leesArcheologie(x: unknown): Archeologie {
  const a = obj(x) ?? {};
  const v = obj(a.verstoring) ?? {};
  const b = obj(a.beleid);
  const rij = <T>(l: unknown, f: (o: Record<string, unknown>) => T | null): T[] => lijst(l).map(obj).filter((o): o is Record<string, unknown> => o !== null).map(f).filter((o): o is T => o !== null);
  return {
    verstoring: {
      ...optioneel(typeof v.oppervlakteM2 === "number" && Number.isFinite(v.oppervlakteM2) ? v.oppervlakteM2 : undefined, "oppervlakteM2"),
      diepteCm: getal(v.diepteCm, 100),
      ...optioneel(typeof v.heien === "boolean" ? v.heien : undefined, "heien"),
      omschrijving: tekst(v.omschrijving),
    } as Archeologie["verstoring"],
    zones: lijst(a.zones).map(leesZone).filter((z): z is ArcheoZone => z !== null),
    zonesOpgehaald: a.zonesOpgehaald === true,
    plannen: lijst(a.plannen).filter((p): p is string => typeof p === "string"),
    terreinen: rij(a.terreinen, (t) => (typeof t.nummer === "string" ? { nummer: t.nummer, naam: tekst(t.naam), waarde: tekst(t.waarde), omschrijving: tekst(t.omschrijving), afstandM: getal(t.afstandM), omtrek: ringen(t.omtrek) } : null)),
    monumenten: rij(a.monumenten, (m) => (typeof m.nummer === "string" ? { nummer: m.nummer, url: tekst(m.url), afstandM: getal(m.afstandM), omtrek: ringen(m.omtrek) } : null)),
    onderzoeken: rij(a.onderzoeken, (o) => (typeof o.nummer === "string" ? { nummer: o.nummer, soort: tekst(o.soort), jaar: tekst(o.jaar), afstandM: getal(o.afstandM) } : null)),
    verwachting: tekst(a.verwachting),
    ...(b ? { beleid: { gemeente: tekst(b.gemeente), beleidUrl: tekst(b.beleidUrl), kaartUrl: tekst(b.kaartUrl), kaarten: lijst(b.kaarten).filter((k): k is string => typeof k === "string"), opmerking: tekst(b.opmerking) } } : {}),
  };
}

const OO_STATUSSEN = ["verdacht", "vrijgegeven", "onverdacht", "niet_aangemerkt", "geen_data"] as const;

function leesOo(x: unknown): Oo {
  const o = obj(x) ?? {};
  const w = obj(o.werk) ?? {};
  const om = obj(o.omgeving) ?? {};
  const rij = <T>(l: unknown, f: (r: Record<string, unknown>) => T | null): T[] => lijst(l).map(obj).filter((r): r is Record<string, unknown> => r !== null).map(f).filter((r): r is T => r !== null);
  const optGetal = (v: unknown, naam: string) => optioneel(typeof v === "number" && Number.isFinite(v) ? v : undefined, naam);
  return {
    werk: { diepteCm: getal(w.diepteCm, 125), boring: w.boring === true, boordiepteCm: getal(w.boordiepteCm, 500), bestaandeKl: w.bestaandeKl === true, fundering: w.fundering === true },
    opgehaald: o.opgehaald === true,
    gemeenten: rij(o.gemeenten, (g) => (typeof g.naam === "string" ? { naam: g.naam, kaart: uit(["open", "gesloten", "geen"] as const, g.kaart, "geen"), toelichting: tekst(g.toelichting), url: tekst(g.url), fout: tekst(g.fout), aandeelPct: getal(g.aandeelPct) } : null)),
    vlakken: rij(o.vlakken, (v) => (typeof v.id === "string" ? { id: v.id, bron: tekst(v.bron), status: uit(OO_STATUSSEN, v.status, "verdacht"), laag: tekst(v.laag), ...optGetal(v.bovenM, "bovenM"), ...optGetal(v.onderM, "onderM"), omschrijving: tekst(v.omschrijving), overlapM2: getal(v.overlapM2), omtrek: ringen(v.omtrek) } as Oo["vlakken"][number] : null)),
    eerder: rij(o.eerder, (e) => (typeof e.bron === "string" ? { bron: e.bron, titel: tekst(e.titel), kenmerk: tekst(e.kenmerk), jaar: tekst(e.jaar), dekkingPct: getal(e.dekkingPct) } : null)),
    omgeving: { ...optGetal(om.komPct, "komPct"), kernen: lijst(om.kernen).filter((k): k is string => typeof k === "string"), ...optGetal(om.verhardPct, "verhardPct"), ...optGetal(om.pandPct, "pandPct") } as Oo["omgeving"],
    delen: rij(o.delen, (d) => ({ status: uit(OO_STATUSSEN, d.status, "geen_data"), m2: getal(d.m2) })),
  };
}

function leesBodem(x: unknown): Bodem {
  const b = obj(x) ?? {};
  const w = obj(b.werk) ?? {};
  const om = obj(b.omgeving) ?? {};
  const rij = <T>(l: unknown, f: (r: Record<string, unknown>) => T | null): T[] => lijst(l).map(obj).filter((r): r is Record<string, unknown> => r !== null).map(f).filter((r): r is T => r !== null);
  const optGetal = (v: unknown, naam: string) => optioneel(typeof v === "number" && Number.isFinite(v) ? v : undefined, naam);
  const lo = obj(b.bodemloket);
  const kk = obj(b.kwaliteitskaart);
  const be = obj(b.beleid);
  const bk = obj(b.bodemkaart);
  const gw = obj(b.grondwater);
  return {
    werk: { ...optGetal(w.oppervlakteM2, "oppervlakteM2"), diepteCm: getal(w.diepteCm, 100), afvoeren: w.afvoeren !== false } as Bodem["werk"],
    opgehaald: b.opgehaald === true,
    ...(lo ? { bodemloket: { bevoegdGezag: tekst(lo.bevoegdGezag), dekking: uit(["in_bodemloket", "eigen_website", "geen_gegevens"] as const, lo.dekking, "geen_gegevens"), website: tekst(lo.website) } } : {}),
    provinciaal: b.provinciaal === true,
    aanwijzingen: rij(b.aanwijzingen, (a) => (typeof a.id === "string" ? { id: a.id, bron: tekst(a.bron), soort: tekst(a.soort), code: tekst(a.code), tekst: tekst(a.tekst), score: getal(a.score), afstandM: getal(a.afstandM), omtrek: ringen(a.omtrek) } : null)),
    ...(kk ? { kwaliteitskaart: { klasse: tekst(kk.klasse), score: getal(kk.score), gemeente: tekst(kk.gemeente) } } : {}),
    ...(be ? { beleid: { gemeente: tekst(be.gemeente), bodembeleid: tekst(be.bodembeleid), pfas: tekst(be.pfas), nota: tekst(be.nota) } } : {}),
    ...(bk ? { bodemkaart: { naam: tekst(bk.naam), grondsoort: tekst(bk.grondsoort), afstandM: getal(bk.afstandM) } } : {}),
    ...(gw ? { grondwater: { ghgCm: getal(gw.ghgCm), afstandM: getal(gw.afstandM) } } : {}),
    boringen: rij(b.boringen, (x) => (typeof x.id === "string" ? {
      id: x.id, afstandM: getal(x.afstandM), datum: tekst(x.datum), verontreinigd: tekst(x.verontreinigd), ...optGetal(x.grondwaterM, "grondwaterM"),
      lagen: rij(x.lagen, (l) => ({ vanM: getal(l.vanM), totM: getal(l.totM), antropogeen: l.antropogeen === true, grond: tekst(l.grond), bijmenging: lijst(l.bijmenging).filter((s): s is string => typeof s === "string") })),
    } as Bodem["boringen"][number] : null)),
    omgeving: { ...optGetal(om.spoorM, "spoorM"), ...optGetal(om.drukkeWegM, "drukkeWegM"), panden: getal(om.panden), ...optGetal(om.mediaanBouwjaar, "mediaanBouwjaar"), pandenAsbestperiode: getal(om.pandenAsbestperiode), geslotenVerhardingM2: getal(om.geslotenVerhardingM2) } as Bodem["omgeving"],
  };
}

function leesEcologie(x: unknown): Ecologie {
  const e = obj(x) ?? {};
  const w = obj(e.werk) ?? {};
  const v = obj(w.vragen) ?? {};
  const n = obj(e.nnn) ?? {};
  const t = obj(e.terrein) ?? {};
  const pv = obj(e.provinciaal);
  const rij = <T>(l: unknown, f: (r: Record<string, unknown>) => T | null): T[] => lijst(l).map(obj).filter((r): r is Record<string, unknown> => r !== null).map(f).filter((r): r is T => r !== null);
  const woorden = (l: unknown) => lijst(l).filter((s): s is string => typeof s === "string");
  const vraag = (k: string, mag: string[]) => uit(mag as readonly string[], v[k], "onbekend");
  const jn = ["ja", "nee", "onbekend"];
  return {
    werk: {
      diepteCm: getal(w.diepteCm, 100), invloedM: getal(w.invloedM, 50),
      vragen: { water: vraag("water", jn), bomen: vraag("bomen", [...jn, "kappen", "snoeien"]), verlichting: vraag("verlichting", jn), bemaling: vraag("bemaling", jn), ruigte: vraag("ruigte", jn), gebouwen: vraag("gebouwen", jn) },
    },
    opgehaald: e.opgehaald === true,
    natura2000: rij(e.natura2000, (g) => (typeof g.naam === "string" ? { naam: g.naam, afstandM: getal(g.afstandM), omtrek: ringen(g.omtrek) } : null)),
    nnn: { raakt: n.raakt === true, ...optioneel(typeof n.afstandM === "number" ? n.afstandM : undefined, "afstandM"), natuurM2: getal(n.natuurM2), omtrek: ringen(n.omtrek) } as Ecologie["nnn"],
    ganzen: e.ganzen === true,
    ...(Array.isArray(e.nietBevraagd) && e.nietBevraagd.length ? { nietBevraagd: e.nietBevraagd.map((x) => tekst(x)) } : {}),
    terrein: {
      groenM2: getal(t.groenM2), bosM2: getal(t.bosM2), ruigteM2: getal(t.ruigteM2), schraalM2: getal(t.schraalM2), graslandAgrarischM2: getal(t.graslandAgrarischM2), braakM2: getal(t.braakM2), bosNabij: t.bosNabij === true,
      waterM2: getal(t.waterM2), oeverM2: getal(t.oeverM2), waterNabij: t.waterNabij === true, bruggen: getal(t.bruggen), bomen: ringen([t.bomen])[0] ?? [], panden: getal(t.panden), pandenOud: getal(t.pandenOud),
    },
    ...(pv ? { provinciaal: { geraakt: woorden(pv.geraakt), stedelijk: pv.stedelijk === true, agrarisch: woorden(pv.agrarisch), beheertypen: woorden(pv.beheertypen) } } : {}),
    waarnemingen: rij(e.waarnemingen, (x) => (typeof x.soort === "string" ? { soort: x.soort, groep: tekst(x.groep), regime: tekst(x.regime), nabij: getal(x.nabij), gridvak: getal(x.gridvak) } : null)),
    gridvakken: getal(e.gridvakken),
  };
}

function leesBevraging(x: unknown): Bevraging | null {
  const b = obj(x);
  if (!b || typeof b.bron !== "string") return null;
  return { bron: b.bron, url: tekst(b.url), datum: tekst(b.datum), gelukt: b.gelukt === true, aantal: getal(b.aantal), melding: tekst(b.melding) };
}

/** De quickscan uit een bestand of de opgeslagen staat; onleesbaar wordt een lege stikstof-quickscan. */
export function leesQuickscan(x: unknown): QuickscanDocument {
  const d = obj(x);
  if (!d) return leegQuickscan("stikstof");
  const thema = uit(THEMAS, d.thema, "stikstof");
  return {
    thema,
    werkgebied: leesWerkgebied(d.werkgebied),
    uitvoering: tekst(d.uitvoering),
    ...(thema === "stikstof" && d.stikstof ? { stikstof: leesStikstof(d.stikstof) } : {}),
    ...(thema === "archeologie" && d.archeologie ? { archeologie: leesArcheologie(d.archeologie) } : {}),
    ...(thema === "oo" && d.oo ? { oo: leesOo(d.oo) } : {}),
    ...(thema === "bodem" && d.bodem ? { bodem: leesBodem(d.bodem) } : {}),
    ...(thema === "ecologie" && d.ecologie ? { ecologie: leesEcologie(d.ecologie) } : {}),
    bevragingen: lijst(d.bevragingen).map(leesBevraging).filter((b): b is Bevraging => b !== null),
    opgehaald: tekst(d.opgehaald),
    toelichting: tekst(d.toelichting),
    status: uit(STATUSSEN, d.status, "concept"),
    revisies: Array.isArray(d.revisies) ? (d.revisies as QuickscanDocument["revisies"]) : [],
  };
}

/** Een lege quickscan; de editor vult hem bij openen met het werkgebied en de standaardinvoer. */
export function leegQuickscan(thema: QuickscanThema): QuickscanDocument {
  return { thema, werkgebied: { soort: "adres", omtrek: [], straalM: 0, omschrijving: "" }, uitvoering: "", bevragingen: [], opgehaald: "", toelichting: "", status: "concept", revisies: [] };
}

/** Of de editor de quickscan nog moet samenstellen (nieuw blad zonder invoer). */
export function moetSamenstellen(d: QuickscanDocument): boolean {
  return d.thema === "archeologie" ? !d.archeologie : d.thema === "oo" ? !d.oo : d.thema === "bodem" ? !d.bodem : d.thema === "ecologie" ? !d.ecologie : !d.stikstof;
}

/** De standaardnaam van een quickscanblad. */
export function quickscanNaam(thema: QuickscanThema): string {
  return { stikstof: "Stikstof-quickscan", archeologie: "Archeologische toets", oo: "Quickscan ontplofbare oorlogsresten", bodem: "Bodem-quickscan", ecologie: "Ecologische quickscan" }[thema];
}

/** Een nieuwe eigen regel. */
export function nieuweId(voorvoegsel: string): string {
  return `${voorvoegsel}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}
