/**
 * De open kaartdiensten van de quickscans. De kern heeft geen netwerk: hier worden de
 * diensten bevraagd en gaan de antwoorden naar de kern (`kernApi.stikstof*`), die afstanden
 * en oordelen bepaalt. Elke bevraging komt met bron, adres, datum en resultaat in het
 * document, zodat het rapport kan zeggen wat wanneer is opgehaald.
 *
 * Alle diensten leveren hun vlakken in RD (EPSG:28992) en staan bevraging vanuit de app toe.
 */
import { kernApi } from "../kern";
import type { Bevraging, OoVraag, Punt, QuickscanDocument } from "../typen";

export const DIENST = {
  natura2000: "https://service.pdok.nl/rvo/natura2000/wfs/v1_0",
  rivm: "https://data.rivm.nl/geo/dash/wfs",
  habitats: "https://geoservices.portaalnatuurenlandschap.nl/geoserver/IMNa_NDVH/wfs",
  depositie: "https://data.rivm.nl/geo/gcn/wms",
  percelen: "https://service.pdok.nl/kadaster/kadastralekaart/wfs/v5_0",
  plannen: "https://service.pdok.nl/kadaster/ruimtelijke-plannen/wms/v1_0",
  rce: "https://data.geo.cultureelerfgoed.nl/openbaar/wfs",
  wegwijzer: "https://services.rce.geovoorziening.nl/wfs",
  verwachting: "https://services.rce.geovoorziening.nl/ikaw/wms",
} as const;

/** De bronnen zoals ze in het rapport staan. */
export const BRON = {
  natura2000: "Natura 2000-begrenzing (RVO via PDOK)",
  rivm: "Natura 2000-gebieden met stikstofgevoelige natuur (RIVM)",
  habitats: "Habitattypenkaart (BIJ12)",
  depositie: "Totale stikstofdepositie 1 x 1 km (RIVM)",
  perceel: "Kadastrale kaart (Kadaster via PDOK)",
  plannen: "Ruimtelijke plannen (Kadaster via PDOK)",
  regels: "Regels van het bestemmingsplan",
  rce: "AMK, rijksmonumenten en onderzoeksmeldingen (RCE)",
  verwachting: "Verwachtingskaart en gemeentelijke wegwijzer (RCE)",
  ooGrenzen: "Gemeentegrenzen, bebouwde kom en BGT (PDOK)",
  ooKaarten: "Open kaarten van ontplofbare oorlogsresten (gemeenten)",
  ooEerder: "Open registers van eerder OO-onderzoek",
  bodemloket: "Bodemloket en publiekrechtelijke beperkingen",
  bodemProvincie: "Provinciale bodemlagen (Noord-Brabant)",
  bodemKaarten: "Bodemkwaliteitskaart, bodemkaart en grondwater",
  bodemBoringen: "Geotechnische boringen (BRO)",
  bodemOmgeving: "Spoor, wegen, verharding en panden (BGT, BAG)",
  ecoGebieden: "Natura 2000, Natuurnetwerk Nederland en ganzenrustgebieden",
  ecoProvincie: "Provinciale natuurlagen (Noord-Brabant)",
  ecoTerrein: "Water, groen, bomen en panden (BGT, BAG)",
  ecoWaarnemingen: "Open waarnemingen (GBIF)",
} as const;

const DEPOSITIELAAG = "depo_NTOT_2025";

export function vandaag(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Een kaart ophalen. De browser zegt bij een dienst die plat ligt alleen "Failed to fetch". */
async function kaartFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new Error("de kaartdienst is niet bereikbaar");
  }
}

/** Alleen de vlakken waar het punt echt in ligt; een dienst zoekt soms op de omhullende. */
function rondPunt(fc: unknown, [x, y]: Punt): unknown {
  const f = fc as { features?: { geometry?: { type?: string; coordinates?: unknown } }[] } | null;
  if (!f || !Array.isArray(f.features) || f.features.length < 2) return fc;
  const inRing = (ring: number[][]) => {
    let binnen = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [a, b] = [ring[i], ring[j]];
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) binnen = !binnen;
    }
    return binnen;
  };
  const raak = f.features.filter((v) => {
    const g = v.geometry;
    const vlakken = g?.type === "Polygon" ? [g.coordinates as number[][][]] : g?.type === "MultiPolygon" ? (g.coordinates as number[][][][]) : [];
    return vlakken.some((ringen) => ringen.length > 0 && inRing(ringen[0]) && !ringen.slice(1).some(inRing));
  });
  return raak.length ? { ...f, features: raak } : fc;
}

/** JSON ophalen met een tijdslimiet en een paar herhalingen bij een tijdelijke fout. */
export async function haalJson(url: string, tijd = 90_000, pogingen = 2): Promise<unknown> {
  let laatste: unknown = null;
  for (let i = 0; i < pogingen; i++) {
    const stop = new AbortController();
    const klok = setTimeout(() => stop.abort(), tijd);
    try {
      const r = await kaartFetch(url, { signal: stop.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      laatste = e;
    } finally {
      clearTimeout(klok);
    }
  }
  const e = laatste as Error;
  throw new Error(e?.name === "AbortError" ? "geen antwoord binnen de tijd" : e?.message || String(e));
}

function wfs(basis: string, laag: string, kader: [number, number, number, number], extra = ""): string {
  const [a, b, c, d] = kader.map((x) => Math.round(x));
  return `${basis}?service=WFS&version=2.0.0&request=GetFeature&typeNames=${laag}&outputFormat=application/json&count=3000&srsName=EPSG:28992&bbox=${a},${b},${c},${d},urn:ogc:def:crs:EPSG::28992${extra}`;
}

function kaderVan(punten: Punt[], marge: number): [number, number, number, number] {
  const xs = punten.map((p) => p[0]);
  const ys = punten.map((p) => p[1]);
  return [Math.min(...xs) - marge, Math.min(...ys) - marge, Math.max(...xs) + marge, Math.max(...ys) + marge];
}

const aantal = (fc: unknown) => (Array.isArray((fc as { features?: unknown[] })?.features) ? (fc as { features: unknown[] }).features.length : 0);

/** Een bevraging vastleggen; een eerdere van dezelfde bron vervalt. */
export function metBevraging(doc: QuickscanDocument, b: Bevraging): QuickscanDocument {
  return { ...doc, bevragingen: [...doc.bevragingen.filter((x) => x.bron !== b.bron), b] };
}

export type Voortgang = (stap: string) => void;

/**
 * Alles voor de stikstof-quickscan ophalen: de Natura 2000-gebieden binnen 25 km, per gebied
 * of het stikstofgevoelige natuur bevat, het dichtstbijzijnde gevoelige habitat en de totale
 * depositie daar. Een mislukte bevraging staat in het document; de rest gaat door.
 */
export async function haalStikstof(start: QuickscanDocument, voortgang: Voortgang = () => {}): Promise<QuickscanDocument> {
  if (!start.werkgebied.omtrek.length) throw new Error("Er is nog geen werkgebied.");
  const datum = vandaag();
  const kader = kaderVan(start.werkgebied.omtrek, 25_000);

  voortgang(BRON.natura2000);
  const n2kUrl = wfs(DIENST.natura2000, "natura2000:natura2000", kader);
  const n2k = await haalJson(n2kUrl, 120_000);

  voortgang(BRON.rivm);
  const rivmUrl = `${DIENST.rivm}?service=WFS&version=2.0.0&request=GetFeature&typeNames=dash:n2k_areas&outputFormat=application/json&propertyName=natura2000_area_id,natura2000_area_name,authority_name,contains_sensitive_nature`;
  let rivm: unknown = null;
  let rivmFout = "";
  try {
    rivm = await haalJson(rivmUrl, 60_000);
  } catch (e) {
    rivmFout = `${(e as Error).message}; alle gebieden zijn als stikstofgevoelig behandeld`;
  }
  let doc = kernApi.stikstofGebieden(start, n2k, rivm, [
    { bron: BRON.natura2000, url: n2kUrl, datum, gelukt: true, aantal: aantal(n2k), melding: "" },
    { bron: BRON.rivm, url: rivmUrl, datum, gelukt: !rivmFout, aantal: aantal(rivm), melding: rivmFout },
  ]);

  // Per gevoelig gebied in de buurt het dichtstbijzijnde habitat, eerst dichtbij en dan ruimer.
  const fouten: string[] = [];
  let vlakken = 0;
  for (const { nr, punt } of kernApi.stikstofHabitatNodig(doc)) {
    voortgang(`${BRON.habitats}: ${doc.stikstof?.gebieden.find((g) => g.nr === nr)?.naam ?? nr}`);
    for (const [straal, laatste] of [[1500, false], [4000, true]] as const) {
      try {
        const fc = await haalJson(wfs(DIENST.habitats, "IMNa_NDVH:ndvh_habitat_tc_all", [punt[0] - straal, punt[1] - straal, punt[0] + straal, punt[1] + straal]), 120_000);
        vlakken += aantal(fc);
        doc = kernApi.stikstofHabitat(doc, nr, fc, laatste);
        if (doc.stikstof?.gebieden.find((g) => g.nr === nr)?.habitat) break;
      } catch (e) {
        fouten.push(`gebied ${nr}: ${(e as Error).message}`);
        doc = { ...doc, stikstof: doc.stikstof && { ...doc.stikstof, gebieden: doc.stikstof.gebieden.map((g) => (g.nr === nr ? { ...g, habitatMelding: "habitattypenkaart niet bereikbaar" } : g)) } };
        break;
      }
    }
  }
  doc = metBevraging(doc, { bron: BRON.habitats, url: `${DIENST.habitats} (IMNa_NDVH:ndvh_habitat_tc_all)`, datum, gelukt: fouten.length === 0, aantal: vlakken, melding: fouten.join("; ") });

  // De totale depositie op elk gevonden habitat, voor de overschrijding van de KDW.
  const dfouten: string[] = [];
  let waarden = 0;
  for (const g of doc.stikstof?.gebieden.filter((x) => x.habitat) ?? []) {
    voortgang(`${BRON.depositie}: ${g.naam}`);
    const [x, y] = g.habitat!.punt;
    const url = `${DIENST.depositie}?service=WMS&version=1.3.0&request=GetFeatureInfo&layers=${DEPOSITIELAAG}&query_layers=${DEPOSITIELAAG}&crs=EPSG:28992&bbox=${x - 500},${y - 500},${x + 500},${y + 500}&width=11&height=11&i=5&j=5&info_format=application/json`;
    try {
      const fc = (await haalJson(url, 60_000)) as { features?: { properties?: Record<string, unknown> }[] };
      const v = Number(fc.features?.[0]?.properties?.[DEPOSITIELAAG]);
      doc = kernApi.stikstofAchtergrond(doc, g.nr, Number.isFinite(v) ? v : null);
      if (Number.isFinite(v)) waarden++;
    } catch (e) {
      dfouten.push(`${g.naam}: ${(e as Error).message}`);
    }
  }
  doc = metBevraging(doc, { bron: BRON.depositie, url: `${DIENST.depositie} (${DEPOSITIELAAG})`, datum, gelukt: dfouten.length === 0, aantal: waarden, melding: dfouten.join("; ") });
  return { ...doc, opgehaald: datum };
}

/** Een pagina als tekst, ook als hij in windows-1252 is geschreven (oudere planteksten). */
export async function haalTekst(url: string, tijd = 60_000): Promise<string> {
  const stop = new AbortController();
  const klok = setTimeout(() => stop.abort(), tijd);
  try {
    const r = await kaartFetch(url, { signal: stop.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const bytes = await r.arrayBuffer();
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return new TextDecoder("windows-1252").decode(bytes);
    }
  } catch (e) {
    throw new Error((e as Error)?.name === "AbortError" ? "geen antwoord binnen de tijd" : (e as Error)?.message || String(e));
  } finally {
    clearTimeout(klok);
  }
}

const PLANLAGEN = "dubbelbestemming,enkelbestemming,gebiedsaanduiding,bestemmingsplangebied";

/**
 * Alles voor de archeologische toets ophalen: de archeologische zones uit de ruimtelijke
 * plannen (op een rooster van punten in het werkgebied), per zone het artikel waar hij naar
 * verwijst, en van het Rijk de AMK-terreinen, de archeologische rijksmonumenten, eerdere
 * onderzoeksmeldingen, de verwachtingskaart en de wegwijzer naar het gemeentelijk beleid.
 */
export async function haalArcheologie(start: QuickscanDocument, voortgang: Voortgang = () => {}): Promise<QuickscanDocument> {
  if (!start.werkgebied.omtrek.length) throw new Error("Er is nog geen werkgebied.");
  const datum = vandaag();

  voortgang(BRON.plannen);
  const punten = kernApi.archeologiePunten(start);
  const features: unknown[] = [];
  let mislukt = 0;
  // Zes tegelijk: de dienst is snel, maar een groot perceel vraagt tientallen punten.
  for (let i = 0; i < punten.length; i += 6) {
    const deel = await Promise.all(
      punten.slice(i, i + 6).map(async ([x, y]) => {
        const url = `${DIENST.plannen}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=${PLANLAGEN}&QUERY_LAYERS=${PLANLAGEN}&CRS=EPSG:28992&BBOX=${x - 2},${y - 2},${x + 2},${y + 2}&WIDTH=5&HEIGHT=5&I=2&J=2&INFO_FORMAT=application/json&STYLES=&FEATURE_COUNT=60`;
        try {
          return ((await haalJson(url, 60_000)) as { features?: unknown[] }).features ?? [];
        } catch {
          mislukt++;
          return [];
        }
      }),
    );
    for (const lijst of deel) features.push(...lijst);
  }
  if (mislukt === punten.length) throw new Error("de plankaart gaf geen antwoord");
  let doc = kernApi.archeologieZones(start, features, [
    { bron: BRON.plannen, url: `${DIENST.plannen} (${PLANLAGEN})`, datum, gelukt: mislukt === 0, aantal: features.length, melding: mislukt ? `${mislukt} van ${punten.length} punten gaven geen antwoord` : `${punten.length} punten bevraagd` },
  ]);

  // Per zone het artikel uit de regels van het plan.
  const regelFouten: string[] = [];
  let gelezen = 0;
  for (const z of doc.archeologie?.zones ?? []) {
    if (!z.regelUrl) {
      doc = kernApi.archeologieRegel(doc, z.id, null, "het plan verwijst niet naar een regeltekst");
      continue;
    }
    voortgang(`${BRON.regels}: ${z.naam}`);
    try {
      doc = kernApi.archeologieRegel(doc, z.id, await haalTekst(z.regelUrl.split("#")[0]));
      gelezen++;
    } catch (e) {
      regelFouten.push(`${z.naam}: ${(e as Error).message}`);
      doc = kernApi.archeologieRegel(doc, z.id, null, `de regeltekst is niet op te halen (${(e as Error).message})`);
    }
  }
  if (doc.archeologie?.zones.length) {
    doc = metBevraging(doc, { bron: BRON.regels, url: "https://ruimtelijkeplannen.nl/documents/…", datum, gelukt: regelFouten.length === 0, aantal: gelezen, melding: regelFouten.join("; ") });
  }

  // De gegevens van het Rijk rond het werkgebied.
  voortgang(BRON.rce);
  const kader = kaderVan(start.werkgebied.omtrek, 150);
  const midden = start.werkgebied.midden ?? start.werkgebied.omtrek[0];
  const rijk: Record<string, unknown> = {};
  const rijkFouten: string[] = [];
  let rijkAantal = 0;
  const lagen: [string, string][] = [["amk", "openbaar:Archeologische_Monumentenkaart_2014"], ["monumenten", "openbaar:rijksmonumentcontouren"], ["meldingen", "openbaar:archeologische_onderzoeksmeldingen_openbaar_rd"]];
  await Promise.all(
    lagen.map(async ([naam, laag]) => {
      try {
        rijk[naam] = await haalJson(wfs(DIENST.rce, laag, kader), 60_000);
        rijkAantal += aantal(rijk[naam]);
      } catch (e) {
        rijkFouten.push(`${naam}: ${(e as Error).message}`);
      }
    }),
  );
  let verwachting: number | null = null;
  const wegwijzer: Record<string, unknown> = {};
  const overigFouten: string[] = [];
  voortgang(BRON.verwachting);
  try {
    const [x, y] = midden;
    const laag = "ikaw:IKAW3Indicatievekaartarcheologischewaarden2008";
    const fc = (await haalJson(`${DIENST.verwachting}?service=WMS&version=1.1.1&request=GetFeatureInfo&layers=${laag}&query_layers=${laag}&srs=EPSG:28992&bbox=${x - 500},${y - 500},${x + 500},${y + 500}&width=101&height=101&x=50&y=50&info_format=application/json&styles=`, 45_000)) as { features?: { properties?: Record<string, unknown> }[] };
    const v = Number(fc.features?.[0]?.properties?.PALETTE_INDEX);
    verwachting = Number.isFinite(v) ? v : null;
  } catch (e) {
    overigFouten.push(`verwachtingskaart: ${(e as Error).message}`);
  }
  for (const [naam, laag] of [["informatie", "gemeentelijke_archeologische_informatie"], ["kaarten", "gemeentelijke_archeologische_kaarten"]] as const) {
    try {
      wegwijzer[naam] = rondPunt(await haalJson(wfs(DIENST.wegwijzer, `waardekaartveelvoud:${laag}`, [midden[0] - 1, midden[1] - 1, midden[0] + 1, midden[1] + 1]), 45_000), midden);
    } catch (e) {
      overigFouten.push(`wegwijzer: ${(e as Error).message}`);
    }
  }
  doc = kernApi.archeologieRijk(doc, { ...rijk, verwachting, ...wegwijzer });
  doc = metBevraging(doc, { bron: BRON.rce, url: `${DIENST.rce} (AMK 2014, rijksmonumentcontouren, onderzoeksmeldingen)`, datum, gelukt: rijkFouten.length === 0, aantal: rijkAantal, melding: rijkFouten.join("; ") });
  doc = metBevraging(doc, { bron: BRON.verwachting, url: `${DIENST.verwachting}; ${DIENST.wegwijzer}`, datum, gelukt: overigFouten.length === 0, aantal: (verwachting !== null ? 1 : 0) + aantal(wegwijzer.informatie) + aantal(wegwijzer.kaarten), melding: overigFouten.join("; ") });
  return { ...doc, opgehaald: datum };
}

/**
 * Alles voor de quickscan ontplofbare oorlogsresten ophalen. De kern bepaalt welke diensten:
 * eerst de gemeentegrenzen, de bebouwde kom, de BGT, de registers van eerder onderzoek en de
 * regionale kaarten; daarna de open kaarten van de gemeenten op het werkgebied.
 */
export async function haalOo(start: QuickscanDocument, voortgang: Voortgang = () => {}): Promise<QuickscanDocument> {
  if (!start.werkgebied.omtrek.length) throw new Error("Er is nog geen werkgebied.");
  const datum = vandaag();
  const antwoorden: { sleutel: string; bron: string; url: string; data: unknown; fout?: string }[] = [];
  const vraag = async (lijst: OoVraag[]) => {
    for (let i = 0; i < lijst.length; i += 6) {
      await Promise.all(
        lijst.slice(i, i + 6).map(async (v) => {
          voortgang(v.bron);
          try {
            antwoorden.push({ ...v, data: await haalJson(v.url, 90_000) });
          } catch (e) {
            antwoorden.push({ ...v, data: null, fout: (e as Error).message });
          }
        }),
      );
    }
  };
  await vraag(kernApi.ooVragen(start));
  const grenzen = antwoorden.find((a) => a.sleutel === "gemeenten");
  if (!grenzen || grenzen.fout) throw new Error(`de gemeentegrenzen gaven geen antwoord${grenzen?.fout ? ` (${grenzen.fout})` : ""}`);
  const gemeenten = kernApi.ooGemeenten(start, grenzen.data);
  await vraag(kernApi.ooVragen(start, gemeenten));

  const groep = (f: (a: (typeof antwoorden)[number]) => boolean, bron: string, url: string): Bevraging => {
    const deel = antwoorden.filter(f);
    const mislukt = deel.filter((a) => a.fout);
    const n = deel.reduce((t, a) => t + (Array.isArray((a.data as { features?: unknown[] })?.features) ? (a.data as { features: unknown[] }).features.length : Array.isArray((a.data as { results?: unknown[] })?.results) ? (a.data as { results: unknown[] }).results.length : 0), 0);
    return { bron, url, datum, gelukt: mislukt.length === 0, aantal: n, melding: mislukt.map((a) => `${a.bron}: ${a.fout}`).join("; ") };
  };
  const kaarten = antwoorden.filter((a) => a.sleutel.startsWith("kaart:"));
  const bevragingen: Bevraging[] = [
    groep((a) => ["gemeenten", "kernen"].includes(a.sleutel) || a.sleutel.startsWith("bgt:"), BRON.ooGrenzen, "api.pdok.nl (gemeentegebied, BGT); service.pdok.nl (CBS-kernen 2021)"),
    groep((a) => a.sleutel.startsWith("kaart:"), BRON.ooKaarten, kaarten.length ? [...new Set(kaarten.map((a) => a.bron.replace(/ \(.*\)$/, "")))].join(", ") : `geen open kaart voor ${gemeenten.join(", ") || "deze plek"}`),
    groep((a) => a.sleutel.startsWith("eerder:"), BRON.ooEerder, antwoorden.filter((a) => a.sleutel.startsWith("eerder:")).map((a) => a.bron).join(", ")),
  ];
  const doc = kernApi.ooVerwerk(start, antwoorden.map(({ sleutel, data, fout }) => ({ sleutel, data, ...(fout ? { fout } : {}) })), bevragingen);
  return { ...doc, opgehaald: datum };
}

type Opgehaald = { sleutel: string; bron: string; url: string; data: unknown; fout?: string };

/** De vragen van de kern stellen, zes tegelijk; een mislukte vraag gaat met zijn fout mee. */
async function vraagAlles(lijst: OoVraag[], voortgang: Voortgang): Promise<Opgehaald[]> {
  const uit: Opgehaald[] = [];
  for (let i = 0; i < lijst.length; i += 6) {
    await Promise.all(
      lijst.slice(i, i + 6).map(async (v) => {
        voortgang(v.bron);
        try {
          uit.push({ ...v, data: v.tekst || v.body ? await haalAntwoord(v) : await haalJson(v.url, 90_000) });
        } catch (e) {
          uit.push({ ...v, data: null, fout: (e as Error).message });
        }
      }),
    );
  }
  return uit;
}

/** Een vraag met een POST-body of een antwoord als tekst. */
async function haalAntwoord(v: OoVraag): Promise<unknown> {
  const stop = new AbortController();
  const klok = setTimeout(() => stop.abort(), 90_000);
  try {
    const r = await kaartFetch(v.url, v.body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: v.body, signal: stop.signal } : { signal: stop.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return v.tekst ? await r.text() : await r.json();
  } catch (e) {
    throw new Error((e as Error)?.name === "AbortError" ? "geen antwoord binnen de tijd" : (e as Error)?.message || String(e));
  } finally {
    clearTimeout(klok);
  }
}

const aantalIn = (d: unknown): number =>
  typeof d === "string" ? (d.match(/<gml:featureMember>|<BHR_GT_C |<(?:\w+:)?layer>/g) ?? []).length : Array.isArray((d as { features?: unknown[] })?.features) ? (d as { features: unknown[] }).features.length : Array.isArray((d as { results?: unknown[] })?.results) && (d as { results: unknown[] }).results.length ? (d as { results: unknown[] }).results.length : Number((d as { count?: number })?.count) || 0;

/** Een bevraging per groep van sleutels. */
function groepeer(antwoorden: Opgehaald[], datum: string, f: (a: Opgehaald) => boolean, bron: string, url: string): Bevraging {
  const deel = antwoorden.filter(f);
  const mislukt = deel.filter((a) => a.fout);
  return { bron, url, datum, gelukt: mislukt.length === 0, aantal: deel.reduce((t, a) => t + aantalIn(a.data), 0), melding: mislukt.map((a) => `${a.bron}: ${a.fout}`).join("; ") };
}

/**
 * Alles voor de bodem-quickscan ophalen. De kern bepaalt welke diensten: het Bodemloket, de
 * publiekrechtelijke beperkingen, de provinciale lagen, de bodemkwaliteitskaart, bodemkaart en
 * grondwater, de BRO-boringen (eerst zoeken, dan per boring), en BGT en BAG.
 */
export async function haalBodem(start: QuickscanDocument, voortgang: Voortgang = () => {}): Promise<QuickscanDocument> {
  if (!start.werkgebied.omtrek.length) throw new Error("Er is nog geen werkgebied.");
  const datum = vandaag();
  const antwoorden = await vraagAlles(kernApi.bodemVragen(start, datum), voortgang);
  const zoek = antwoorden.find((a) => a.sleutel === "bro:zoek");
  if (zoek && !zoek.fout && typeof zoek.data === "string") antwoorden.push(...(await vraagAlles(kernApi.bodemVragen(start, datum, zoek.data), voortgang)));
  const bevragingen: Bevraging[] = [
    groepeer(antwoorden, datum, (a) => a.sleutel.startsWith("bodemloket") || a.sleutel === "wkpb", BRON.bodemloket, "gis.gdngeoservices.nl (Bodemloket); api.pdok.nl (Wkpb)"),
    groepeer(antwoorden, datum, (a) => a.sleutel.startsWith("brabant:"), BRON.bodemProvincie, "geoportaal.brabant.nl (Bodem)"),
    groepeer(antwoorden, datum, (a) => a.sleutel.startsWith("bbk:") || a.sleutel.startsWith("bodemkaart:") || a.sleutel.startsWith("grondwater:"), BRON.bodemKaarten, "bodemloket.nl (bodemkwaliteitskaarten); service.pdok.nl (BRO-bodemkaart, grondwaterspiegeldiepte)"),
    groepeer(antwoorden, datum, (a) => a.sleutel.startsWith("bro:"), BRON.bodemBoringen, "publiek.broservices.nl (BHR-GT)"),
    groepeer(antwoorden, datum, (a) => a.sleutel.startsWith("bgt:") || a.sleutel === "bag", BRON.bodemOmgeving, "api.pdok.nl (BGT wegdeel en spoor, BAG pand)"),
  ];
  const doc = kernApi.bodemVerwerk(start, antwoorden.map(({ sleutel, data, fout }) => ({ sleutel, data, ...(fout ? { fout } : {}) })), bevragingen);
  return { ...doc, opgehaald: datum };
}

/**
 * Alles voor de ecologische quickscan ophalen: Natura 2000, NNN en ganzenrustgebieden, de
 * provinciale natuurlagen, water, groen, bomen en panden, en de open waarnemingen.
 */
export async function haalEcologie(start: QuickscanDocument, voortgang: Voortgang = () => {}): Promise<QuickscanDocument> {
  if (!start.werkgebied.omtrek.length) throw new Error("Er is nog geen werkgebied.");
  const datum = vandaag();
  const antwoorden = await vraagAlles(kernApi.ecologieVragen(start, datum), voortgang);
  const bevragingen: Bevraging[] = [
    groepeer(antwoorden, datum, (a) => ["n2000", "nnn", "ganzen"].includes(a.sleutel), BRON.ecoGebieden, "service.pdok.nl (Natura 2000); ogc-geoservices.bij12.nl (NNN, ganzenrustgebieden)"),
    groepeer(antwoorden, datum, (a) => a.sleutel.startsWith("brabant:"), BRON.ecoProvincie, "geoportaal.brabant.nl (Omgevingswet, Natuur)"),
    groepeer(antwoorden, datum, (a) => a.sleutel.startsWith("bgt:") || a.sleutel === "bag", BRON.ecoTerrein, "api.pdok.nl (BGT, BAG)"),
    groepeer(antwoorden, datum, (a) => a.sleutel.startsWith("gbif:"), BRON.ecoWaarnemingen, "api.gbif.org (occurrence/search)"),
  ];
  const doc = kernApi.ecologieVerwerk(start, antwoorden.map(({ sleutel, data, fout }) => ({ sleutel, data, ...(fout ? { fout } : {}) })), bevragingen);
  return { ...doc, opgehaald: datum };
}

/** De gegevens van het thema van de quickscan ophalen. */
export function haalQuickscan(doc: QuickscanDocument, voortgang: Voortgang = () => {}): Promise<QuickscanDocument> {
  if (doc.thema === "oo") return haalOo(doc, voortgang);
  if (doc.thema === "bodem") return haalBodem(doc, voortgang);
  if (doc.thema === "ecologie") return haalEcologie(doc, voortgang);
  return doc.thema === "archeologie" ? haalArcheologie(doc, voortgang) : haalStikstof(doc, voortgang);
}

/** Het kadastrale perceel op een punt: de omtrek in RD en de aanduiding. */
export async function haalPerceel(punt: Punt): Promise<{ omtrek: Punt[]; aanduiding: string; url: string } | null> {
  const [x, y] = punt;
  const url = wfs(DIENST.percelen, "kadastralekaart:Perceel", [x - 1, y - 1, x + 1, y + 1]);
  const fc = (await haalJson(url, 30_000)) as { features?: { geometry?: { type: string; coordinates: unknown }; properties?: Record<string, unknown> }[] };
  const f = fc.features?.find((x) => x.geometry?.type === "Polygon");
  if (!f?.geometry) return null;
  const ring = ((f.geometry.coordinates as number[][][])[0] ?? []).map((p) => [p[0], p[1]] as Punt);
  const p = f.properties ?? {};
  const aanduiding = [p.kadastraleGemeenteWaarde, p.sectie, p.perceelnummer].filter((v) => v !== undefined && v !== "").join(" ");
  return ring.length >= 3 ? { omtrek: ring, aanduiding, url } : null;
}
