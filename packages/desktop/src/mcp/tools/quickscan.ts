/**
 * Tools voor de quickscans van de omgeving, met de thema's stikstof, archeologie, ontplofbare
 * oorlogsresten (oo), bodem en ecologie: een quickscan
 * aanmaken, het werkgebied zetten, de open kaartdiensten bevragen, het materieel, transport
 * en eigen bronnen invullen, de uitkomst lezen en de invoer voor de officiële berekening
 * ophalen. De rekenregels staan in de Rust-kern. Wat de assistent toevoegt of wijzigt,
 * krijgt herkomst `ai`.
 */
import type { McpContext, McpProjectStand, McpRequirements, McpToolDef, McpToolResultaat } from "../contracts.ts";
import type { Archeologie, Bodem, BodemWerk, Context, Ecologie, EcologieWerk, Oo, OoWerk, EigenBron, EigenRegel, Euro, GebiedSoort, Inzet, Machine, PlanStatus, Punt, QuickscanDocument, QuickscanThema, Rit, Stage, Voertuig } from "../../requirements/typen.ts";
import { STAGES, VOERTUIGEN, isQuickscanBlad, nieuweId } from "../../store/quickscanBlad.ts";
import { LEZEN, NIEUW, WIJZIGEN, fout, melding, objectSchema, ok, zoekBlad } from "./hulp.ts";

async function req(ctx: McpContext): Promise<McpRequirements | McpToolResultaat> {
  const r = ctx.omgeving.requirements;
  if (!r) return fout("NOT_AVAILABLE", "Quick scans are not available in this environment.");
  await r.laad();
  return r;
}
const isFout = (x: unknown): x is McpToolResultaat => !!x && typeof x === "object" && "ok" in (x as object) && !("laad" in (x as object));

function blad(ctx: McpContext, id: unknown): { id: string; doc: QuickscanDocument; naam: string } | McpToolResultaat {
  if (typeof id !== "string" || !id) return fout("VALIDATION", "Pass the id of a quick scan sheet (see requirements_context or sheets_list).");
  const b = zoekBlad(ctx.omgeving.stand(), id);
  if (!b) return fout("NOT_FOUND", `No sheet with id "${id}".`);
  if (!isQuickscanBlad(b) || !b.quickscan) return fout("VALIDATION", `Sheet "${b.naam}" is not a quick scan.`);
  return { id, doc: b.quickscan, naam: b.naam };
}

function context(r: McpRequirements, stand: McpProjectStand): Context {
  const gegevens = Object.fromEntries(Object.entries(stand.gegevens).filter((e): e is [string, string] => typeof e[1] === "string"));
  return { gegevens, feiten: r.model().feiten ?? null };
}

/** De uitkomst in het kort, zoals de assistent hem leest. */
function samenvatting(r: McpRequirements, stand: McpProjectStand, doc: QuickscanDocument) {
  const u = r.kern.quickscanToets(doc, context(r, stand));
  const s = u.stikstof;
  return {
    conclusion: u.conclusie,
    heading: u.kop,
    text: u.tekst,
    findings: u.bevindingen,
    advice: u.advies,
    warnings: u.meldingen,
    fetched: doc.opgehaald || null,
    ...(s
      ? {
          emission: { noxKg: s.emissie.noxKg, nh3Kg: s.emissie.nh3Kg, noxKgPerYear: s.emissie.noxKgJaar, nh3KgPerYear: s.emissie.nh3KgJaar, years: s.emissie.jaren, perPhase: s.emissie.perFase, dieselL: s.emissie.dieselL },
          sites: s.gebieden.map((g) => ({ nr: g.nr, name: g.naam, distanceM: Math.round(g.afstandM), sensitive: g.gevoelig ?? null, habitat: g.habitat || null, kdwMol: g.kdwMol ?? null, totalDepositionMol: g.achtergrondMol ?? null, exceedanceMol: g.overschrijdingMol ?? null, depositionCentral: g.depCentraal, depositionUpper: g.depBoven, verdict: g.oordeel, reason: g.reden })),
          threshold: s.grens,
        }
      : {}),
    ...(u.archeologie
      ? {
          disturbedM2: u.archeologie.verstoringM2,
          workAreaM2: u.archeologie.werkgebiedM2,
          zones: u.archeologie.zones.map((z) => ({ zone: z.id, name: z.naam, plan: z.plan, areaInZoneM2: z.oppM2, depthCm: z.diepteCm, limit: z.grens, result: z.uitkomst, verdict: z.oordeel, reason: z.uitleg, ownRule: z.eigenRegel })),
        }
      : {}),
    ...(u.ecologie
      ? {
          themes: u.ecologie.themas.map((t) => ({ kind: t.categorie, theme: t.thema, verdict: t.oordeel, finding: t.bevinding, measure: t.maatregel })),
          planning: u.ecologie.planning.map((p) => ({ group: p.naam, verdict: p.oordeel, sensitiveMonths: p.kwetsbaar, clashMonths: p.conflict, surveyMonths: p.onderzoekMaanden, surveyWeeks: p.doorloopWeken, visits: p.bezoeken })),
          earliestSurveyDone: u.ecologie.vroegst ?? null,
          answers: u.ecologie.antwoorden,
        }
      : {}),
    ...(u.bodem
      ? {
          soilClass: u.bodem.klasseTekst,
          safetyClass: u.bodem.crow,
          asbestos: u.bodem.asbest,
          tar: u.bodem.teer,
          groundwater: u.bodem.grondwater,
          excavatedM2: u.bodem.verstoringM2,
          volumeM3: u.bodem.volumeM3,
        }
      : {}),
    ...(u.oo
      ? {
          workAreaM2: u.oo.werkgebiedM2,
          parts: u.oo.delen.map((d) => ({ status: d.status, label: d.label, areaM2: d.m2, pct: d.pct, verdict: d.oordeel })),
          areas: u.oo.vlakken.map((v) => ({ area: v.id, source: v.bron, status: v.status, depth: v.diepte, verdict: v.oordeel, reason: v.uitleg, overlapM2: v.overlapM2 })),
        }
      : {}),
  };
}

const kortInzet = (i: Inzet) => ({
  template: i.sjabloon, defaultStage: i.stage, defaultEuro: i.euro, distanceKmPerMovement: i.rijafstandKm, years: i.jaren,
  equipment: i.materieel.map((m) => ({ item: m.id, name: m.naam, kind: m.soort, powerKw: m.vermogenKw, stage: m.stage ?? null, count: m.aantal, hoursPerDay: m.urenPerDag, days: m.dagen, runningHours: m.draaiuren ?? null, phase: m.fase, origin: m.herkomst, note: m.toelichting })),
  transport: i.transport.map((t) => ({ item: t.id, name: t.naam, vehicle: t.categorie, euro: t.euro ?? null, movements: t.bewegingen, kmPerMovement: t.kmPerBeweging ?? null, phase: t.fase, origin: t.herkomst, note: t.toelichting })),
  ownSources: i.eigen.map((b) => ({ item: b.id, name: b.naam, noxKg: b.noxKg, nh3Kg: b.nh3Kg, phase: b.fase, note: b.toelichting })),
});

const getal = (x: unknown): number | undefined => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : undefined);
const punt = (x: unknown): Punt | undefined => (Array.isArray(x) && x.length >= 2 && typeof x[0] === "number" && typeof x[1] === "number" ? [x[0], x[1]] : undefined);

/** Het werk en de opgehaalde gegevens van een quickscan ontplofbare oorlogsresten. */
const kortOo = (o: Oo) => ({
  work: { depthCm: o.werk.diepteCm, drilling: o.werk.boring, drillDepthCm: o.werk.boordiepteCm, existingCables: o.werk.bestaandeKl, foundations: o.werk.fundering },
  fetched: o.opgehaald,
  municipalities: o.gemeenten.map((g) => ({ name: g.naam, map: g.kaart, note: g.toelichting, error: g.fout || null, sharePct: g.aandeelPct })),
  areas: o.vlakken.map((v) => ({ area: v.id, source: v.bron, status: v.status, layer: v.laag, topM: v.bovenM ?? null, bottomM: v.onderM ?? null, description: v.omschrijving, overlapM2: v.overlapM2 })),
  earlierResearch: o.eerder,
  surroundings: { builtUpPct: o.omgeving.komPct ?? null, cores: o.omgeving.kernen, pavedPct: o.omgeving.verhardPct ?? null, buildingsPct: o.omgeving.pandPct ?? null },
});

/** Het werk, de vragenlijst en de opgehaalde gegevens van een ecologische quickscan. */
const kortEcologie = (e: Ecologie) => ({
  work: { depthCm: e.werk.diepteCm, influenceM: e.werk.invloedM, questions: e.werk.vragen },
  fetched: e.opgehaald,
  natura2000: e.natura2000.map((n) => ({ name: n.naam, distanceM: n.afstandM })),
  natureNetwork: { touches: e.nnn.raakt, distanceM: e.nnn.afstandM ?? null, natureInWorkAreaM2: e.nnn.natuurM2 },
  geese: e.ganzen,
  terrain: { ...e.terrein, bomen: undefined, trees: e.terrein.bomen.length },
  provincial: e.provinciaal ?? null,
  observations: e.waarnemingen.map((w) => ({ species: w.soort, group: w.groep, regime: w.regime, within250m: w.nabij, inGridCell: w.gridvak })),
});

/** De ontgraving en de opgehaalde gegevens van een bodem-quickscan. */
const kortBodem = (b: Bodem) => ({
  excavation: { areaM2: b.werk.oppervlakteM2 ?? null, depthCm: b.werk.diepteCm, removed: b.werk.afvoeren },
  fetched: b.opgehaald,
  soilDesk: b.bodemloket ?? null,
  provincialLayers: b.provinciaal,
  indications: b.aanwijzingen.map((a) => ({ indication: a.id, source: a.bron, kind: a.soort, code: a.code, text: a.tekst, score: a.score, distanceM: a.afstandM })),
  qualityMap: b.kwaliteitskaart ?? null,
  policy: b.beleid ?? null,
  soilMap: b.bodemkaart ?? null,
  groundwater: b.grondwater ?? null,
  boreholes: b.boringen.map((x) => ({ id: x.id, distanceM: x.afstandM, date: x.datum, groundwaterM: x.grondwaterM ?? null, contaminated: x.verontreinigd || null, layers: x.lagen })),
  surroundings: b.omgeving,
});

/** De invoer en de opgehaalde gegevens van een archeologische toets, zoals de assistent ze leest. */
const kortArcheologie = (a: Archeologie) => ({
  disturbance: { areaM2: a.verstoring.oppervlakteM2 ?? null, depthCm: a.verstoring.diepteCm, piling: a.verstoring.heien ?? null, note: a.verstoring.omschrijving },
  plans: a.plannen,
  zonesFetched: a.zonesOpgehaald,
  zoneRules: a.zones.map((z) => ({
    zone: z.id, name: z.naam, kind: z.soort, plan: z.planNaam, planStatus: z.planStatus, areaInZoneM2: z.overlapM2, ruleUrl: z.regelUrl,
    machineRule: z.regel ? { article: z.regel.titel, areaM2: z.regel.oppM2 ?? null, areaInclusive: z.regel.oppInclusief, depthCm: z.regel.diepteCm ?? null, pilingMentioned: z.regel.heienGenoemd, disturbedGroundException: z.regel.verstoordeGrond, certain: z.regel.zeker, quotes: z.regel.citaten, remark: z.regel.opmerking } : null,
    ruleError: z.regelFout || null,
    ownRule: z.eigen ?? null,
  })),
  knownSites: a.terreinen.map((t) => ({ number: t.nummer, name: t.naam, value: t.waarde, description: t.omschrijving, distanceM: t.afstandM })),
  nationalMonuments: a.monumenten.map((m) => ({ number: m.nummer, url: m.url })),
  earlierResearch: a.onderzoeken.map((o) => ({ report: o.nummer, kind: o.soort, year: o.jaar, distanceM: o.afstandM })),
  expectation: a.verwachting || null,
  municipalPolicy: a.beleid ?? null,
});

function nieuwDocument(r: McpRequirements, stand: McpProjectStand, thema: QuickscanThema): QuickscanDocument {
  return r.kern.quickscanNieuw(thema, context(r, stand));
}

const invoerVan = (d: QuickscanDocument) => (d.stikstof ? kortInzet(d.stikstof.inzet) : d.archeologie ? kortArcheologie(d.archeologie) : d.oo ? kortOo(d.oo) : d.bodem ? kortBodem(d.bodem) : d.ecologie ? kortEcologie(d.ecologie) : null);

export const QUICKSCANTOOLS: McpToolDef[] = [
  {
    name: "quickscan_create",
    kind: "mutate",
    description:
      "Add a quick scan sheet of the surroundings. Theme stikstof (nitrogen, the default): the NOx and NH3 emissions of equipment and transport during construction (TNO emission factors), the Natura 2000 sites within 25 km with nitrogen-sensitive habitats, an indicative deposition and whether the official deposition calculation or a Natura 2000 permit is likely needed; the equipment starts from a standard template (nieuwbouw, groot or verbouw, chosen from the project data). Theme archeologie (archaeology): whether the work lies in an archaeological zone of the zoning plan and the ground disturbance (area and depth, see archaeology_disturbance_set) exceeds the limits in its rules, with national archaeological monuments, known sites (AMK), earlier research and the municipal policy. Theme oo (unexploded ordnance from the Second World War): whether the work area lies in an area the municipality marks as suspect on its open ordnance map, and whether the work depth (see oo_work_set) reaches the suspect layer; where no open map exists the status is unknown, not clear. Theme bodem (soil): the expected environmental quality of the excavated soil (clean, slightly contaminated, suspect or unknown) from the national soil desk, cadastral restrictions, provincial layers, the soil quality map, boreholes, groundwater, railway and road verges, paving and building years, with the safety class (CROW 400), asbestos, tar, the volume and the notification duty (see soil_work_set). Theme ecologie (flora and fauna): area protection (Natura 2000 within 10 km, the national nature network, provincial layers in Noord-Brabant) and species protection per group (breeding birds, nests, bats, amphibians, reptiles, badger and others) from the terrain, a questionnaire about the work (see ecology_work_set) and open observations, with the sensitive months, clashes with the construction period and the earliest date surveys can be done. The work area starts as a circle of 25 m around the project address (rd_x, rd_y in the project data). Pass fetch: true to query the open map services right away (takes up to a minute).",
    inputSchema: objectSchema({ theme: { type: "string", enum: ["stikstof", "archeologie", "oo", "bodem", "ecologie"] }, name: { type: "string" }, fetch: { type: "boolean" } }),
    annotations: NIEUW,
    rest: [{ method: "POST", path: "/requirements/quickscan" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const stand = ctx.omgeving.stand();
      const thema: QuickscanThema = args.theme === "archeologie" ? "archeologie" : args.theme === "oo" ? "oo" : args.theme === "bodem" ? "bodem" : args.theme === "ecologie" ? "ecologie" : "stikstof";
      let doc = nieuwDocument(r, stand, thema);
      const id = r.voegQuickscanToe(thema, typeof args.name === "string" && args.name ? args.name : undefined, doc);
      if (args.fetch === true && doc.werkgebied.omtrek.length) {
        try {
          doc = await r.quickscanOphalen(doc);
          r.zetQuickscan(id, doc);
        } catch (e) {
          return ok({ id, theme: thema, fetchError: melding(e), inputs: invoerVan(doc), ...samenvatting(r, ctx.omgeving.stand(), doc) });
        }
      }
      return ok({ id, theme: thema, workArea: doc.werkgebied.omschrijving || null, hasWorkArea: doc.werkgebied.omtrek.length > 0, inputs: invoerVan(doc), ...samenvatting(r, ctx.omgeving.stand(), doc) });
    },
  },
  {
    name: "quickscan_read",
    kind: "read",
    description:
      "A quick scan: the work area (RD coordinates), the period, the inputs (equipment, transport, own sources), the conclusion (geen, aandacht, onbekend, onderzoek, vergunning), the findings per Natura 2000 site with distance, habitat, KDW, total deposition and indicative deposition, the advice, the queried sources with date and result, and the user's own note.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/quickscan/{id}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const d = b.doc;
      return ok({
        id: b.id, name: b.naam, theme: d.thema, status: d.status, period: d.uitvoering, note: d.toelichting,
        workArea: { kind: d.werkgebied.soort, description: d.werkgebied.omschrijving, centre: d.werkgebied.midden ?? null, radiusM: d.werkgebied.straalM, outline: d.werkgebied.omtrek },
        inputs: invoerVan(d),
        sources: d.bevragingen,
        ...samenvatting(r, ctx.omgeving.stand(), d),
      });
    },
  },
  {
    name: "quickscan_area_set",
    kind: "mutate",
    description:
      "Set the work area of a quick scan: kind adres (a circle of radiusM around centre, or around the project address when centre is omitted), perceel (the cadastral parcel at centre or at the project address, fetched from the cadastral map) or eigen (outline: at least three [x, y] points in RD, EPSG:28992, metres). A new work area clears what was fetched; call quickscan_fetch afterwards. period sets the construction period as text.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      kind: { type: "string", enum: ["adres", "perceel", "eigen"] },
      centre: { type: "array", items: { type: "number" }, description: "[x, y] in RD" },
      radiusM: { type: "number", minimum: 1 },
      outline: { type: "array", items: { type: "array", items: { type: "number" } }, description: "[[x, y], ...] in RD" },
      description: { type: "string" },
      period: { type: "string" },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/quickscan/{id}/area" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const stand = ctx.omgeving.stand();
      let doc: QuickscanDocument = typeof args.period === "string" ? { ...b.doc, uitvoering: args.period } : b.doc;
      const adres = punt([Number(String(stand.gegevens.rd_x ?? "").replace(",", ".")), Number(String(stand.gegevens.rd_y ?? "").replace(",", "."))]);
      const midden = punt(args.centre) ?? (adres && adres[0] > 0 && adres[1] > 0 ? adres : undefined);
      try {
        if (args.kind === "adres") {
          if (!midden) return fout("VALIDATION", "Pass centre, or set the project address first (requirements_project_set with locatie, rd_x and rd_y).");
          doc = r.kern.quickscanWerkgebied(doc, { soort: "adres", midden, straal: getal(args.radiusM) ?? 25, omschrijving: typeof args.description === "string" ? args.description : String(stand.gegevens.locatie ?? "") });
        } else if (args.kind === "perceel") {
          if (!midden) return fout("VALIDATION", "Pass centre, or set the project address first.");
          const p = await r.perceel(midden);
          if (!p) return fout("NOT_FOUND", "No cadastral parcel at that point.");
          doc = r.kern.quickscanWerkgebied(doc, { soort: "perceel", omtrek: p.omtrek, omschrijving: `perceel ${p.aanduiding}` });
        } else if (args.kind === "eigen") {
          const omtrek = Array.isArray(args.outline) ? args.outline.map(punt).filter((p): p is Punt => !!p) : [];
          doc = r.kern.quickscanWerkgebied(doc, { soort: "eigen" as GebiedSoort, omtrek, omschrijving: typeof args.description === "string" ? args.description : "eigen werkgebied" });
        }
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
      r.zetQuickscan(b.id, doc);
      return ok({ workArea: doc.werkgebied, cleared: !doc.opgehaald });
    },
  },
  {
    name: "quickscan_fetch",
    kind: "mutate",
    description:
      "Query the open map services for a quick scan and store the answers with source and date. For stikstof: the Natura 2000 boundaries (RVO via PDOK), which sites contain nitrogen-sensitive nature (RIVM), the nearest sensitive habitat type (BIJ12 habitat map) and the total deposition there (RIVM, 1 x 1 km). For archeologie: the archaeological zones of the zoning plans on the work area (PDOK), the article each zone refers to (read for its area and depth limits), and from the national heritage agency the known sites (AMK), archaeological national monuments, earlier research, the expectation map and the municipal policy links. For oo: the municipal boundaries, the open ordnance maps of the municipalities on the work area (suspect, released and clear areas with their depth), open registers of earlier ordnance research, the built-up area and the paving. For bodem: the national soil desk (locations, coverage, competent authority), cadastral soil restrictions, the provincial soil layers of Noord-Brabant, the soil quality map and policy, the soil map and groundwater model, boreholes from the national subsurface register, railway, roads, paving and building years. For ecologie: Natura 2000, the national nature network, goose areas, the provincial nature layers, water, greenery, trees and buildings, and open observations of protected species (precise within 250 m and per grid cell). Takes up to a minute. A failed query is recorded and the rest continues. Returns the conclusion.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "POST", path: "/requirements/quickscan/{id}/fetch" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      if (!b.doc.werkgebied.omtrek.length) return fout("VALIDATION", "The quick scan has no work area yet; use quickscan_area_set.");
      try {
        const doc = await r.quickscanOphalen(b.doc);
        r.zetQuickscan(b.id, doc);
        return ok({ sources: doc.bevragingen.map((x) => ({ source: x.bron, ok: x.gelukt, results: x.aantal, message: x.melding })), ...samenvatting(r, ctx.omgeving.stand(), doc) });
      } catch (e) {
        return fout("NOT_AVAILABLE", `Fetching failed: ${melding(e)}`);
      }
    },
  },
  {
    name: "nitrogen_item_set",
    kind: "mutate",
    description:
      "Change or add an input line of a nitrogen quick scan. list equipment: name, kind (a TNO machine kind, see nitrogen_catalog), powerKw, stage (V, IV, IIIB, IIIA, II, onbekend, elektrisch; omit for the default), count, hoursPerDay, days or runningHours (total per machine), phase. list transport: name, vehicle (bestelbus, lichte_vrachtauto, middelzware_vrachtauto, zware_vrachtauto), movements (there and back count as two), kmPerMovement (until the traffic merges into regular traffic; omit for the default), euro (gemiddeld, euro6), phase. list own: a source with emissions determined elsewhere, e.g. traffic or installations in the use phase: name, noxKg, nh3Kg (over the whole period), phase. Pass item to change an existing line, omit it to add one. Use what the contractor's planning says; lines from the template are estimates.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      list: { type: "string", enum: ["equipment", "transport", "own"] },
      item: { type: "string" },
      name: { type: "string" },
      kind: { type: "string" },
      powerKw: { type: "number", minimum: 0 },
      stage: { type: ["string", "null"], enum: [...STAGES, null] },
      count: { type: "number", minimum: 0 },
      hoursPerDay: { type: "number", minimum: 0 },
      days: { type: "number", minimum: 0 },
      runningHours: { type: ["number", "null"], minimum: 0 },
      vehicle: { type: "string", enum: [...VOERTUIGEN] },
      movements: { type: "number", minimum: 0 },
      kmPerMovement: { type: ["number", "null"], minimum: 0 },
      euro: { type: ["string", "null"], enum: ["gemiddeld", "euro6", null] },
      noxKg: { type: "number", minimum: 0 },
      nh3Kg: { type: "number", minimum: 0 },
      phase: { type: "string" },
      note: { type: "string" },
    }, ["id", "list"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/quickscan/{id}/items" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const s = b.doc.stikstof;
      if (!s) return fout("VALIDATION", "This quick scan has no nitrogen inputs.");
      const inzet: Inzet = structuredClone(s.inzet);
      const item = typeof args.item === "string" && args.item ? args.item : null;
      const tekst = (x: unknown, oud: string) => (typeof x === "string" ? x : oud);
      if (args.list === "equipment") {
        const oud = item ? inzet.materieel.find((m) => m.id === item) : undefined;
        if (item && !oud) return fout("NOT_FOUND", `No equipment line "${item}".`);
        const kinds = r.kern.stikstofCatalogus().machinesoorten;
        if (typeof args.kind === "string" && !kinds.includes(args.kind)) return fout("VALIDATION", `Unknown machine kind "${args.kind}". Kinds: ${kinds.join(", ")}.`);
        const m: Machine = { ...(oud ?? { id: nieuweId("m"), naam: "Machine", soort: "rupsgraafmachine", vermogenKw: 100, aantal: 1, urenPerDag: 6, dagen: 5, fase: "", toelichting: "" }), herkomst: "ai" };
        m.naam = tekst(args.name, m.naam);
        m.soort = typeof args.kind === "string" ? args.kind : m.soort;
        m.vermogenKw = getal(args.powerKw) ?? m.vermogenKw;
        if (args.stage === null) delete m.stage;
        else if (STAGES.includes(args.stage as Stage)) m.stage = args.stage as Stage;
        m.aantal = getal(args.count) ?? m.aantal;
        m.urenPerDag = getal(args.hoursPerDay) ?? m.urenPerDag;
        m.dagen = getal(args.days) ?? m.dagen;
        if (args.runningHours === null) delete m.draaiuren;
        else if (getal(args.runningHours) !== undefined) m.draaiuren = getal(args.runningHours);
        m.fase = tekst(args.phase, m.fase);
        m.toelichting = tekst(args.note, m.toelichting);
        inzet.materieel = oud ? inzet.materieel.map((x) => (x.id === m.id ? m : x)) : [...inzet.materieel, m];
      } else if (args.list === "transport") {
        const oud = item ? inzet.transport.find((t) => t.id === item) : undefined;
        if (item && !oud) return fout("NOT_FOUND", `No transport line "${item}".`);
        const t: Rit = { ...(oud ?? { id: nieuweId("t"), naam: "Transport", categorie: "zware_vrachtauto", bewegingen: 10, fase: "", toelichting: "" }), herkomst: "ai" };
        t.naam = tekst(args.name, t.naam);
        if (VOERTUIGEN.includes(args.vehicle as Voertuig)) t.categorie = args.vehicle as Voertuig;
        t.bewegingen = getal(args.movements) ?? t.bewegingen;
        if (args.kmPerMovement === null) delete t.kmPerBeweging;
        else if (getal(args.kmPerMovement) !== undefined) t.kmPerBeweging = getal(args.kmPerMovement);
        if (args.euro === null) delete t.euro;
        else if (args.euro === "gemiddeld" || args.euro === "euro6") t.euro = args.euro as Euro;
        t.fase = tekst(args.phase, t.fase);
        t.toelichting = tekst(args.note, t.toelichting);
        inzet.transport = oud ? inzet.transport.map((x) => (x.id === t.id ? t : x)) : [...inzet.transport, t];
      } else {
        const oud = item ? inzet.eigen.find((x) => x.id === item) : undefined;
        if (item && !oud) return fout("NOT_FOUND", `No own source "${item}".`);
        const e: EigenBron = { ...(oud ?? { id: nieuweId("e"), naam: "Eigen bron", noxKg: 0, nh3Kg: 0, fase: "", toelichting: "" }) };
        e.naam = tekst(args.name, e.naam);
        e.noxKg = getal(args.noxKg) ?? e.noxKg;
        e.nh3Kg = getal(args.nh3Kg) ?? e.nh3Kg;
        e.fase = tekst(args.phase, e.fase);
        e.toelichting = tekst(args.note, e.toelichting);
        inzet.eigen = oud ? inzet.eigen.map((x) => (x.id === e.id ? e : x)) : [...inzet.eigen, e];
      }
      const doc: QuickscanDocument = { ...b.doc, stikstof: { ...s, inzet } };
      r.zetQuickscan(b.id, doc);
      return ok({ inputs: kortInzet(inzet), ...samenvatting(r, ctx.omgeving.stand(), doc) });
    },
  },
  {
    name: "nitrogen_item_remove",
    kind: "mutate",
    description: "Remove an input line (equipment, transport or own source) from a nitrogen quick scan by its item id.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, item: { type: "string", minLength: 1 } }, ["id", "item"]),
    annotations: WIJZIGEN,
    rest: [{ method: "DELETE", path: "/requirements/quickscan/{id}/items/{item}" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const s = b.doc.stikstof;
      if (!s) return fout("VALIDATION", "This quick scan has no nitrogen inputs.");
      const weg = (x: { id: string }) => x.id !== args.item;
      const inzet: Inzet = { ...s.inzet, materieel: s.inzet.materieel.filter(weg), transport: s.inzet.transport.filter(weg), eigen: s.inzet.eigen.filter(weg) };
      if (inzet.materieel.length + inzet.transport.length + inzet.eigen.length === s.inzet.materieel.length + s.inzet.transport.length + s.inzet.eigen.length) return fout("NOT_FOUND", `No input line "${String(args.item)}".`);
      const doc: QuickscanDocument = { ...b.doc, stikstof: { ...s, inzet } };
      r.zetQuickscan(b.id, doc);
      return ok({ inputs: kortInzet(inzet), ...samenvatting(r, ctx.omgeving.stand(), doc) });
    },
  },
  {
    name: "nitrogen_settings_set",
    kind: "mutate",
    description:
      "Settings of a nitrogen quick scan: template (replace the template lines with another template: nieuwbouw, groot, verbouw; own and changed lines stay), defaultStage for equipment without its own stage, defaultEuro for transport (gemiddeld, euro6), distanceKmPerMovement (default 2 km), years the construction spans (the emission is spread evenly; below one year it all counts in one year), and note: the user's own text under the conclusion.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      template: { type: "string" },
      defaultStage: { type: "string", enum: [...STAGES] },
      defaultEuro: { type: "string", enum: ["gemiddeld", "euro6"] },
      distanceKmPerMovement: { type: "number", minimum: 0 },
      years: { type: "number", minimum: 1 },
      note: { type: "string" },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/quickscan/{id}/settings" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const stand = ctx.omgeving.stand();
      let doc = b.doc;
      try {
        if (typeof args.template === "string" && args.template) doc = r.kern.stikstofSjabloon(doc, args.template, context(r, stand));
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
      const s = doc.stikstof;
      if (s) {
        const inzet: Inzet = { ...s.inzet };
        if (STAGES.includes(args.defaultStage as Stage)) inzet.stage = args.defaultStage as Stage;
        if (args.defaultEuro === "gemiddeld" || args.defaultEuro === "euro6") inzet.euro = args.defaultEuro;
        inzet.rijafstandKm = getal(args.distanceKmPerMovement) ?? inzet.rijafstandKm;
        inzet.jaren = Math.max(1, getal(args.years) ?? inzet.jaren);
        doc = { ...doc, stikstof: { ...s, inzet } };
      }
      if (typeof args.note === "string") doc = { ...doc, toelichting: args.note };
      r.zetQuickscan(b.id, doc);
      return ok({ inputs: doc.stikstof ? kortInzet(doc.stikstof.inzet) : null, ...samenvatting(r, stand, doc) });
    },
  },
  {
    name: "nitrogen_catalog",
    kind: "read",
    description: "The machine kinds of the TNO emission factor table, the vehicle classes, stages and equipment templates of the nitrogen quick scan, with the threshold (0,005 mol/ha/yr), the safety factor on the upper bound and the 25 km search radius.",
    inputSchema: objectSchema({}),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/quickscan/nitrogen/catalog" }],
    handler: async (_args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      return ok({ ...r.kern.stikstofCatalogus() });
    },
  },
  {
    name: "nitrogen_input_export",
    kind: "read",
    description: "The input for the official deposition calculation as CSV (semicolon separated, decimal comma): one line per source with the yearly NOx and NH3 emission and its location (centre of the work area in RD).",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/quickscan/{id}/nitrogen-input" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      return ok({ csv: r.kern.stikstofInvoer(b.doc) });
    },
  },
  {
    name: "nitrogen_examples",
    kind: "read",
    description: "Realistic assumptions for a nitrogen quick scan: published construction-phase calculations per kind of project, with NOx, NH3, machine hours and source. With kind and size (dwellings, m2, km, as given per kind) it also returns what is usual for that size; with id it compares the emissions of that sheet.",
    inputSchema: objectSchema({ kind: { type: "string" }, size: { type: "number", minimum: 0 }, id: { type: "string" } }),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/quickscan/nitrogen/examples" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const bib = r.kern.stikstofVoorbeelden();
      if (typeof args.kind !== "string" || !args.kind) return ok({ ...bib });
      const examples = bib.voorbeelden.filter((v) => v.soort === args.kind);
      const size = getal(args.size);
      if (size === undefined) return ok({ kinds: bib.soorten, examples });
      let nox: number | undefined;
      if (typeof args.id === "string" && args.id) {
        const b = blad(ctx, args.id);
        if (isFout(b)) return b;
        nox = r.kern.quickscanToets(b.doc, context(r, ctx.omgeving.stand())).stikstof?.emissie.noxKg;
      }
      try {
        return ok({ expected: r.kern.stikstofVerwachting(args.kind, size, nox), examples });
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
    },
  },
  {
    name: "nitrogen_example_apply",
    kind: "mutate",
    description: "Replace the library equipment and transport of a nitrogen quick scan by those of a published example (see nitrogen_examples), scaled to size when given. Own and edited rows stay.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, example: { type: "string", minLength: 1 }, size: { type: "number", minimum: 0 } }, ["id", "example"]),
    annotations: WIJZIGEN,
    rest: [{ method: "POST", path: "/requirements/quickscan/{id}/nitrogen-example" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      try {
        const doc = r.kern.stikstofUitVoorbeeld(b.doc, String(args.example), getal(args.size));
        r.zetQuickscan(b.id, doc);
        return ok({ inputs: doc.stikstof ? kortInzet(doc.stikstof.inzet) : null, ...samenvatting(r, ctx.omgeving.stand(), doc) });
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
    },
  },
  {
    name: "nitrogen_ifc_export",
    kind: "read",
    description: "The nitrogen quick scan as IFC4 (STEP text) in RD New (EPSG:28992): the work area, every machine and transport as an object whose height is its NOx emission, and the direction of each Natura 2000 area, with all assumptions as properties.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 } }, ["id"]),
    annotations: LEZEN,
    rest: [{ method: "GET", path: "/requirements/quickscan/{id}/nitrogen-ifc" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const stand = ctx.omgeving.stand();
      try {
        return ok({ ifc: r.kern.stikstofIfc(b.doc, stand.exemplaren.find((e) => e.id === b.id)?.naam ?? "", context(r, stand)) });
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
    },
  },
  {
    name: "archaeology_disturbance_set",
    kind: "mutate",
    description:
      "Set the ground disturbance of an archaeology check: areaM2 (the disturbed area; null means the whole work area), depthCm below ground level (the deepest of foundation, basement or excavation), piling (true, false or null for unknown) and a note. The check compares these with the limits in the rules of each archaeological zone. Use what the design or the user says; do not guess a depth.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      areaM2: { type: ["number", "null"], minimum: 0 },
      depthCm: { type: "number", minimum: 0 },
      piling: { type: ["boolean", "null"] },
      note: { type: "string" },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/quickscan/{id}/disturbance" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const a = b.doc.archeologie;
      if (!a) return fout("VALIDATION", "This quick scan is not an archaeology check.");
      const v = { ...a.verstoring };
      if (args.areaM2 === null) delete v.oppervlakteM2;
      else if (getal(args.areaM2) !== undefined) v.oppervlakteM2 = getal(args.areaM2);
      v.diepteCm = getal(args.depthCm) ?? v.diepteCm;
      if (args.piling === null) delete v.heien;
      else if (typeof args.piling === "boolean") v.heien = args.piling;
      if (typeof args.note === "string") v.omschrijving = args.note;
      const doc: QuickscanDocument = { ...b.doc, archeologie: { ...a, verstoring: v } };
      r.zetQuickscan(b.id, doc);
      return ok({ disturbance: v, ...samenvatting(r, ctx.omgeving.stand(), doc) });
    },
  },
  {
    name: "ecology_work_set",
    kind: "mutate",
    description:
      "Set the work and the questionnaire of an ecological quick scan: depthCm (excavation depth; from 150 cm dewatering is assumed when not answered), influenceM (zone around the work area where species can be disturbed, default 50) and the answers water (work in or at water or banks), trees (nee, snoeien = prune, kappen = fell), lighting (night work or lighting), dewatering, rough (fallow land or rough vegetation) and buildings (demolition or work on buildings or structures): ja, nee or onbekend. An unknown answer is derived from the map or assumed; felling is never assumed. Use what the design or the user says.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      depthCm: { type: "number", minimum: 0 },
      influenceM: { type: "number", minimum: 1 },
      water: { type: "string", enum: ["ja", "nee", "onbekend"] },
      trees: { type: "string", enum: ["ja", "nee", "onbekend", "kappen", "snoeien"] },
      lighting: { type: "string", enum: ["ja", "nee", "onbekend"] },
      dewatering: { type: "string", enum: ["ja", "nee", "onbekend"] },
      rough: { type: "string", enum: ["ja", "nee", "onbekend"] },
      buildings: { type: "string", enum: ["ja", "nee", "onbekend"] },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/quickscan/{id}/ecology" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const e = b.doc.ecologie;
      if (!e) return fout("VALIDATION", "This quick scan is not an ecological quick scan.");
      const tekst = (x: unknown, oud: string) => (typeof x === "string" ? x : oud);
      const v = e.werk.vragen;
      const werk: EcologieWerk = {
        diepteCm: getal(args.depthCm) ?? e.werk.diepteCm,
        invloedM: getal(args.influenceM) ?? e.werk.invloedM,
        vragen: { water: tekst(args.water, v.water), bomen: tekst(args.trees, v.bomen), verlichting: tekst(args.lighting, v.verlichting), bemaling: tekst(args.dewatering, v.bemaling), ruigte: tekst(args.rough, v.ruigte), gebouwen: tekst(args.buildings, v.gebouwen) },
      };
      try {
        const doc = r.kern.ecologieWerk(b.doc, werk);
        r.zetQuickscan(b.id, doc);
        return ok({ work: kortEcologie(doc.ecologie!).work, ...samenvatting(r, ctx.omgeving.stand(), doc) });
      } catch (e2) {
        return fout("VALIDATION", melding(e2));
      }
    },
  },
  {
    name: "soil_work_set",
    kind: "mutate",
    description:
      "Set the excavation of a soil quick scan: areaM2 (null means the whole work area), depthCm below ground level, and removed (true: the soil leaves the site and needs a batch inspection; false: it goes back into the same excavation). The volume decides whether the national rules for excavation apply (above 25 m³). Use what the design or the user says; do not guess a depth.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      areaM2: { type: ["number", "null"], minimum: 0 },
      depthCm: { type: "number", minimum: 0 },
      removed: { type: "boolean" },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/quickscan/{id}/excavation" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const bo = b.doc.bodem;
      if (!bo) return fout("VALIDATION", "This quick scan is not a soil quick scan.");
      const werk: BodemWerk = { diepteCm: getal(args.depthCm) ?? bo.werk.diepteCm, afvoeren: typeof args.removed === "boolean" ? args.removed : bo.werk.afvoeren };
      const opp = args.areaM2 === null ? undefined : getal(args.areaM2) ?? bo.werk.oppervlakteM2;
      if (opp !== undefined) werk.oppervlakteM2 = opp;
      try {
        const doc = r.kern.bodemWerk(b.doc, werk);
        r.zetQuickscan(b.id, doc);
        return ok({ excavation: kortBodem(doc.bodem!).excavation, ...samenvatting(r, ctx.omgeving.stand(), doc) });
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
    },
  },
  {
    name: "oo_work_set",
    kind: "mutate",
    description:
      "Set the work of an unexploded ordnance quick scan: depthCm (the deepest excavation below ground level), drilling (a horizontal drilling is part of the work) with drillDepthCm, existingCables (the work is in the trench of existing cables and pipes) and foundations (within existing foundations). A suspect layer only counts when the work or the drilling reaches it. Use what the design or the user says; do not guess a depth.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      depthCm: { type: "number", minimum: 0 },
      drilling: { type: "boolean" },
      drillDepthCm: { type: "number", minimum: 0 },
      existingCables: { type: "boolean" },
      foundations: { type: "boolean" },
    }, ["id"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/quickscan/{id}/work" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const o = b.doc.oo;
      if (!o) return fout("VALIDATION", "This quick scan is not an unexploded ordnance quick scan.");
      const werk: OoWerk = {
        diepteCm: getal(args.depthCm) ?? o.werk.diepteCm,
        boring: typeof args.drilling === "boolean" ? args.drilling : o.werk.boring,
        boordiepteCm: getal(args.drillDepthCm) ?? o.werk.boordiepteCm,
        bestaandeKl: typeof args.existingCables === "boolean" ? args.existingCables : o.werk.bestaandeKl,
        fundering: typeof args.foundations === "boolean" ? args.foundations : o.werk.fundering,
      };
      try {
        const doc = r.kern.ooWerk(b.doc, werk);
        r.zetQuickscan(b.id, doc);
        return ok({ work: kortOo(doc.oo!).work, ...samenvatting(r, ctx.omgeving.stand(), doc) });
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
    },
  },
  {
    name: "archaeology_rule_set",
    kind: "mutate",
    description:
      "Record the limits of an archaeological zone as read by a person from the plan rules (zone id from quickscan_read). It overrides the machine reading. areaM2 and depthCm are the limits above which research is required; areaInclusive means the duty starts at the area limit itself (vanaf) instead of above it; logic en (both limits exceeded, the usual reading) or of (either); always: every ground disturbance requires research; note: where it says so, e.g. the article number. Pass clear: true to go back to the machine reading. Only use limits you have actually read in the article (link in regelUrl); never invent them.",
    inputSchema: objectSchema({
      id: { type: "string", minLength: 1 },
      zone: { type: "string", minLength: 1 },
      areaM2: { type: ["number", "null"], minimum: 0 },
      areaInclusive: { type: "boolean" },
      depthCm: { type: ["number", "null"], minimum: 0 },
      logic: { type: "string", enum: ["en", "of"] },
      always: { type: "boolean" },
      note: { type: "string" },
      clear: { type: "boolean" },
    }, ["id", "zone"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/quickscan/{id}/rule" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      const zone = b.doc.archeologie?.zones.find((z) => z.id === args.zone);
      if (!zone) return fout("NOT_FOUND", `No zone "${String(args.zone)}" in this archaeology check.`);
      let regel: EigenRegel | null = null;
      if (args.clear !== true) {
        const oud = zone.eigen;
        regel = { oppInclusief: typeof args.areaInclusive === "boolean" ? args.areaInclusive : oud?.oppInclusief ?? false, logica: args.logic === "of" ? "of" : args.logic === "en" ? "en" : oud?.logica ?? "en", altijd: typeof args.always === "boolean" ? args.always : oud?.altijd ?? false, toelichting: typeof args.note === "string" ? args.note : oud?.toelichting ?? "" };
        const opp = args.areaM2 === null ? undefined : getal(args.areaM2) ?? oud?.oppM2;
        const diepte = args.depthCm === null ? undefined : getal(args.depthCm) ?? oud?.diepteCm;
        if (opp !== undefined) regel.oppM2 = opp;
        if (diepte !== undefined) regel.diepteCm = diepte;
      }
      try {
        const doc = r.kern.archeologieEigenRegel(b.doc, zone.id, regel);
        r.zetQuickscan(b.id, doc);
        return ok({ zone: zone.id, ownRule: regel, ...samenvatting(r, ctx.omgeving.stand(), doc) });
      } catch (e) {
        return fout("VALIDATION", melding(e));
      }
    },
  },
  {
    name: "quickscan_status_set",
    kind: "mutate",
    description: "Set the status of a quick scan. Definitief and ingediend are refused while there is no work area, the data has not been fetched, a query failed or inputs are missing; only set them when the user asks.",
    inputSchema: objectSchema({ id: { type: "string", minLength: 1 }, status: { type: "string", enum: ["concept", "ter_beoordeling", "definitief", "ingediend"] } }, ["id", "status"]),
    annotations: WIJZIGEN,
    rest: [{ method: "PATCH", path: "/requirements/quickscan/{id}/status" }],
    handler: async (args, ctx) => {
      const r = await req(ctx);
      if (isFout(r)) return r;
      const b = blad(ctx, args.id);
      if (isFout(b)) return b;
      try {
        const doc = r.kern.quickscanZetStatus(b.doc, args.status as PlanStatus);
        r.zetQuickscan(b.id, doc);
        return ok({ status: doc.status });
      } catch (e) {
        return fout("CONFLICT", melding(e));
      }
    },
  },
];
