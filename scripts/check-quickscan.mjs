/**
 * De quickscans van de omgeving. Stikstof: de kern als WebAssembly (nieuw, werkgebied,
 * gebieden, habitat, toets, sjabloon, CSV). Archeologie: zones uit de plankaart, de
 * regeltekst lezen, toetsen, een eigen regel en de gegevens van het Rijk. Voor beide: opslaan
 * en heropenen in IFCX en de MCP-tools, zonder netwerk: de antwoorden van de kaartdiensten
 * zijn hier nagemaakt.
 *
 * Draaien:  node scripts/check-quickscan.mjs   (na npm run build --workspace=@ifc-calc/core)
 */
import assert from "node:assert/strict";
import { createServer } from "vite";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "http://localhost" });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
const server = await createServer({ root: "packages/desktop", configFile: false, server: { middlewareMode: true }, define: { __LIBRARY_DEV__: '""' } });
let stappen = 0;
const ok = (tekst) => {
  stappen++;
  console.log(`  OK  ${tekst}`);
};

const vierkant = (x, y, h) => [[[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h], [x - h, y - h]]];
const MIDDEN = [136000, 455000];
const natura2000 = {
  features: [
    { properties: { nr: 70, naamN2K: "Heide dichtbij", beschermin: "HR" }, geometry: { type: "Polygon", coordinates: vierkant(MIDDEN[0] + 1525, MIDDEN[1], 1000) } },
    { properties: { nr: 71, naamN2K: "Water verder", beschermin: "VR" }, geometry: { type: "MultiPolygon", coordinates: [vierkant(MIDDEN[0], MIDDEN[1] - 9025, 1000)] } },
  ],
};
const rivm = { features: [70, 71].map((nr) => ({ properties: { natura2000_area_id: nr, contains_sensitive_nature: nr === 70 ? "yes" : "no", authority_name: "Provincie Utrecht" } })) };
const habitats = { features: [{ properties: { gebied_nr: 70, habitat_types: "H2310 Stuifzandheiden met struikhei, 100%", package_versie: "T0", veldsituatie_datum: "2020-06-30Z" }, geometry: { type: "Polygon", coordinates: vierkant(MIDDEN[0] + 700, MIDDEN[1], 50) } }] };

// Een artikelpagina zoals een plan hem publiceert, en de plankaart rond het werkgebied.
const ARTIKEL = `<html><body><h1>Kom Dorp: Artikel 27 Waarde - Archeologie historische kern</h1>
<ul><li>27.1 Bestemmingsomschrijving</li><li>27.2 Bouwregels</li><li>27.3 Omgevingsvergunning voor het uitvoeren van een werk, geen bouwwerk zijnde, of van werkzaamheden</li></ul>
<h2>27.1 Bestemmingsomschrijving</h2><p>Mede bestemd voor de bescherming van archeologische waarden.</p>
<h2>27.2 Bouwregels</h2><p>Op deze gronden mogen geen bouwwerken worden gebouwd, met uitzondering van:</p>
<ul><li>a. een bouwwerk dat zonder graafwerkzaamheden op een diepte van meer dan 60 cm onder maaiveld en zonder heiwerkzaamheden kan worden geplaatst;</li>
<li>b. een bouwwerk met een oppervlakte tot ten hoogste 30 m<sup>2</sup>.</li></ul>
<h2>27.3 Omgevingsvergunning voor het uitvoeren van een werk, geen bouwwerk zijnde, of van werkzaamheden</h2>
<p>Het is verboden zonder of in afwijking van een omgevingsvergunning grondwerkzaamheden dieper dan 60 cm uit te voeren.</p></body></html>`;
const veld = (x0, y0, x1, y1) => ({ type: "Polygon", coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });
const plankaart = [
  { id: "dubbelbestemming.1", properties: { identificatie: "DB1", naam: "Waarde - Archeologie historische kern", plangebied: "PLAN1", historisch: 0, planstatus: "vastgesteld", verwijzingnaartekst: "https://voorbeeld.nl/r_2.27.html" }, geometry: veld(MIDDEN[0] - 100, MIDDEN[1] - 100, MIDDEN[0] + 100, MIDDEN[1] + 100) },
  { id: "dubbelbestemming.2", properties: { identificatie: "DB2", naam: "Waarde - Archeologie oud", plangebied: "OUD", historisch: 1 }, geometry: veld(MIDDEN[0] - 100, MIDDEN[1] - 100, MIDDEN[0] + 100, MIDDEN[1] + 100) },
  { id: "dubbelbestemming.3", properties: { identificatie: "DB3", naam: "Leiding - Gas", plangebied: "PLAN1", historisch: 0 }, geometry: veld(MIDDEN[0] - 100, MIDDEN[1] - 100, MIDDEN[0] + 100, MIDDEN[1] + 100) },
  { id: "bestemmingsplangebied.9", properties: { identificatie: "PLAN1", naam: "Kom Dorp", planstatus: "vastgesteld", historisch: 0 }, geometry: veld(MIDDEN[0] - 900, MIDDEN[1] - 900, MIDDEN[0] + 900, MIDDEN[1] + 900) },
];
const amk = { features: [{ properties: { monumentnummer: 1234, toponiem: "OUDE KERN", kwaliteitswaarde: "hoge archeologische waarde", txt_label: "Stadskern (Middeleeuwen laat)" }, geometry: veld(MIDDEN[0] + 20, MIDDEN[1] - 50, MIDDEN[0] + 80, MIDDEN[1] + 50) }] };

try {
  const { laadKern, kernApi } = await server.ssrLoadModule("/src/requirements/kern.ts");
  const { useProjectStore } = await server.ssrLoadModule("/src/store/projectStore.ts");
  const bestand = await server.ssrLoadModule("/src/store/projectBestand.ts");
  const { QUICKSCAN_BLAD, leesQuickscan, moetSamenstellen } = await server.ssrLoadModule("/src/store/quickscanBlad.ts");
  await laadKern();
  await new Promise((r) => setTimeout(r, 50));
  const context = { gegevens: { rd_x: String(MIDDEN[0]), rd_y: String(MIDDEN[1]), locatie: "Teststraat 1, Utrecht", provincie: "Utrecht", sloop: "nee" } };

  // ── Kern ─────────────────────────────────────────────────────────────
  const cat = kernApi.stikstofCatalogus();
  assert(cat.machinesoorten.includes("mobiele kraan") && cat.machinesoorten.includes("betonpompvoertuig") && cat.machinesoorten.includes("heimachine/funderingsmachine"));
  assert.deepEqual(cat.sjablonen.map((s) => s.id), ["nieuwbouw", "groot", "verbouw"]);
  assert.equal(cat.grens, 0.005);
  ok(`catalogus: ${cat.machinesoorten.length} machinesoorten, drie sjablonen, toetswaarde 0,005`);

  let doc = kernApi.quickscanNieuw("stikstof", context);
  assert.equal(doc.werkgebied.soort, "adres");
  assert.equal(doc.werkgebied.omtrek.length, 24);
  assert.deepEqual(doc.werkgebied.midden, MIDDEN);
  assert.equal(doc.stikstof.inzet.sjabloon, "nieuwbouw");
  assert(!doc.stikstof.inzet.materieel.some((m) => m.fase === "sloop"), "sloop = nee: geen sloopmaterieel");
  assert(doc.stikstof.inzet.materieel.some((m) => m.fase === "fundering" && m.toelichting.includes("Aanname")), "paalfundering onbekend: heistelling als aanname");
  let u = kernApi.quickscanToets(doc, context);
  assert.equal(u.conclusie, "onbekend");
  assert(u.stikstof.emissie.noxKg > 50 && u.stikstof.emissie.materieel.every((m) => m.bekend));
  assert.throws(() => kernApi.quickscanZetStatus(doc, "definitief"), /nog niet worden vastgesteld/);
  ok(`nieuw: cirkel om het adres, nieuwbouwsjabloon met ${u.stikstof.emissie.noxKg.toFixed(0)} kg NOx; nog niet op te halen of vast te stellen`);

  doc = kernApi.stikstofGebieden(doc, natura2000, rivm, [{ bron: "Natura 2000", url: "x", datum: "2026-11-10", gelukt: true, aantal: 2, melding: "" }]);
  assert.deepEqual(doc.stikstof.gebieden.map((g) => g.nr), [70, 71]);
  assert(Math.abs(doc.stikstof.gebieden[0].afstandM - 500) < 1);
  assert.equal(doc.stikstof.gebieden[1].gevoelig, false);
  assert.deepEqual(kernApi.stikstofHabitatNodig(doc).map((x) => x.nr), [70], "alleen het gevoelige gebied");
  doc = kernApi.stikstofHabitat(doc, 70, habitats, false);
  assert.equal(doc.stikstof.gebieden[0].habitat.code, "H2310");
  const kdw = doc.stikstof.gebieden[0].habitat.kdwMol;
  doc = kernApi.stikstofAchtergrond(doc, 70, kdw + 300);
  doc = { ...doc, opgehaald: "2026-11-10" };
  u = kernApi.quickscanToets(doc, context);
  assert.equal(u.conclusie, "vergunning", "groot werk op 625 m van gevoelig habitat met overschrijding");
  assert.equal(u.stikstof.gebieden.find((g) => g.nr === 71).oordeel, "geen");
  assert(u.advies.some((a) => a.includes("Gedeputeerde Staten van Utrecht")));
  assert(u.kader.length >= 5 && u.beperkingen.some((b) => b.onderwerp === "Officiële depositieberekening"));
  ok("gebieden, habitat en achtergrond: vergunning bij het gevoelige gebied, geen bij het andere; advies en kader");

  // Schoon en klein materieel: alleen een elektrische kraan en weinig transport.
  const schoon = { ...doc, stikstof: { ...doc.stikstof, inzet: { ...doc.stikstof.inzet, materieel: doc.stikstof.inzet.materieel.map((m) => ({ ...m, stage: "elektrisch" })), transport: [] } } };
  assert.notEqual(kernApi.quickscanToets(schoon, context).conclusie, "vergunning");
  ok("elektrisch materieel zonder transport: geen vergunning meer");

  const csv = kernApi.stikstofInvoer(doc);
  assert(csv.startsWith("bron;soort;fase"));
  assert.equal(csv.trim().split("\n").length, 1 + doc.stikstof.inzet.materieel.length + doc.stikstof.inzet.transport.length);
  ok("invoer voor de officiële berekening als CSV");

  const eigen = { ...doc, stikstof: { ...doc.stikstof, inzet: { ...doc.stikstof.inzet, materieel: [...doc.stikstof.inzet.materieel, { id: "eigen-1", naam: "Eigen boorstelling", soort: "mobiele boorinstallatie", vermogenKw: 90, aantal: 1, urenPerDag: 4, dagen: 3, fase: "fundering", herkomst: "gebruiker", toelichting: "" }] } } };
  const gewisseld = kernApi.stikstofSjabloon(eigen, "verbouw", context);
  assert.equal(gewisseld.stikstof.inzet.sjabloon, "verbouw");
  assert(gewisseld.stikstof.inzet.materieel.some((m) => m.id === "eigen-1"), "eigen regel blijft");
  assert.equal(gewisseld.stikstof.gebieden.length, 2, "opgehaalde gebieden blijven");
  ok("ander sjabloon: bibliotheekregels wisselen, eigen regels en gebieden blijven");

  const verplaatst = kernApi.quickscanWerkgebied(doc, { soort: "eigen", omtrek: [[136000, 455000], [136050, 455000], [136050, 455040], [136000, 455040]], omschrijving: "bouwplaats" });
  assert.equal(verplaatst.opgehaald, "");
  assert.equal(verplaatst.stikstof.gebiedenOpgehaald, false);
  assert.throws(() => kernApi.quickscanWerkgebied(doc, { soort: "eigen", omtrek: [[1, 2], [3, 4]] }), /drie hoekpunten/);
  ok("een ander werkgebied maakt het opgehaalde ongeldig; een ongeldige omtrek wordt geweigerd");

  // ── Opslaan en heropenen ─────────────────────────────────────────────
  const st = () => useProjectStore.getState();
  st().nieuwProject();
  st().zetGegevens(context.gegevens);
  const leeg = st().voegQuickscanToe("stikstof");
  assert(moetSamenstellen(st().exemplaren.find((e) => e.id === leeg).quickscan), "een nieuw blad wordt bij openen samengesteld");
  const id = st().voegQuickscanToe("stikstof", undefined, { ...doc, toelichting: "Afgestemd met de provincie." });
  const tekst = bestand.bouwProjectBestand({ versie: 2, naam: "Stikstof", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel }, null);
  const knoop = JSON.parse(tekst).data.find((k) => k.attributes?.["openaec::calcsheet::blad::quickscan"]?.toelichting);
  assert.equal(knoop.attributes["openaec::calcsheet::blad"].soort, "quickscan");
  const terug = bestand.leesProjectBestand(tekst, "Stikstof.ifcx").exemplaren.find((e) => e.templateId === QUICKSCAN_BLAD && e.quickscan.toelichting);
  assert.equal(terug.quickscan.toelichting, "Afgestemd met de provincie.");
  assert.equal(terug.quickscan.stikstof.gebieden[0].habitat.code, "H2310");
  assert.deepEqual(kernApi.quickscanToets(terug.quickscan, context).conclusie, "vergunning");
  assert.equal(leesQuickscan({ thema: "onzin", werkgebied: 7 }).thema, "stikstof", "onleesbaar wordt een lege quickscan");
  ok("opslaan en heropenen in IFCX: werkgebied, gebieden, habitat en toelichting blijven; de toets geeft hetzelfde");

  // ── MCP ───────────────────────────────────────────────────────────────
  const { QUICKSCANTOOLS } = await server.ssrLoadModule("/src/mcp/tools/quickscan.ts");
  const ctx = {
    alleenLezen: false,
    gepauzeerd: false,
    server: { naam: "test", versie: "0", poort: 0 },
    omgeving: {
      stand: () => ({ ...st(), stappenTerug: 0, stappenVooruit: 0 }),
      requirements: {
        laad: laadKern,
        kern: kernApi,
        model: () => st().bouwmodel,
        voegQuickscanToe: (t, n, d) => st().voegQuickscanToe(t, n, d),
        zetQuickscan: (i, d) => st().zetQuickscan(i, d),
        // Ophalen zonder netwerk: dezelfde stappen met de nagemaakte antwoorden.
        quickscanOphalen: async (d) => {
          if (d.thema === "archeologie") {
            let a = kernApi.archeologieZones(d, plankaart, []);
            a = kernApi.archeologieRegel(a, "DB1", ARTIKEL);
            return { ...kernApi.archeologieRijk(a, { amk, verwachting: 4 }), opgehaald: "2026-11-17" };
          }
          let x = kernApi.stikstofGebieden(d, natura2000, rivm, []);
          x = kernApi.stikstofHabitat(x, 70, habitats, true);
          return { ...x, opgehaald: "2026-11-10" };
        },
        perceel: async () => ({ omtrek: [[136000, 455000], [136030, 455000], [136030, 455030], [136000, 455030]], aanduiding: "UTR00 A 123" }),
      },
    },
  };
  const tool = async (naam, args) => {
    const r = await QUICKSCANTOOLS.find((t) => t.name === naam).handler(args, ctx);
    if (!r.ok) throw new Error(`${naam}: ${JSON.stringify(r)}`);
    return r.data ?? r;
  };
  const nieuw = await tool("quickscan_create", { fetch: true });
  const qid = nieuw.id ?? nieuw.data?.id;
  assert(qid, JSON.stringify(nieuw).slice(0, 200));
  const gelezen = await tool("quickscan_read", { id: qid });
  const g = gelezen.data ?? gelezen;
  assert.equal(g.fetched, "2026-11-10");
  assert.equal(g.sites.length, 2);
  await tool("quickscan_area_set", { id: qid, kind: "perceel" });
  assert.equal(st().exemplaren.find((e) => e.id === qid).quickscan.werkgebied.omschrijving, "perceel UTR00 A 123");
  await tool("quickscan_fetch", { id: qid });
  await tool("nitrogen_item_set", { id: qid, list: "equipment", name: "Telescoopkraan", kind: "mobiele kraan", powerKw: 250, stage: "V", hoursPerDay: 5, days: 10, phase: "ruwbouw" });
  await tool("nitrogen_item_set", { id: qid, list: "own", name: "Verkeer gebruiksfase", noxKg: 12, nh3Kg: 0.4, phase: "gebruiksfase" });
  const na = st().exemplaren.find((e) => e.id === qid).quickscan;
  assert(na.stikstof.inzet.materieel.some((m) => m.naam === "Telescoopkraan" && m.herkomst === "ai"));
  assert.equal(na.stikstof.inzet.eigen.length, 1);
  const fout = await QUICKSCANTOOLS.find((t) => t.name === "nitrogen_item_set").handler({ id: qid, list: "equipment", kind: "ruimteschip" }, ctx);
  assert.equal(fout.ok, false);
  await tool("nitrogen_settings_set", { id: qid, years: 2, note: "Planning van de aannemer volgt." });
  assert.equal(st().exemplaren.find((e) => e.id === qid).quickscan.toelichting, "Planning van de aannemer volgt.");
  const export_ = await tool("nitrogen_input_export", { id: qid });
  assert((export_.csv ?? export_.data?.csv).includes("Telescoopkraan"));
  ok("MCP: aanmaken met ophalen, lezen, perceel als werkgebied, regels toevoegen, instellingen en de CSV");

  // ── Archeologische toets ─────────────────────────────────────────────
  let arch = kernApi.quickscanNieuw("archeologie", { gegevens: { ...context.gegevens, paalfundering: "nee" } });
  assert.equal(arch.archeologie.verstoring.diepteCm, 100);
  assert.equal(arch.archeologie.verstoring.heien, false);
  arch = kernApi.quickscanWerkgebied(arch, { soort: "perceel", omtrek: [[MIDDEN[0] - 10, MIDDEN[1] - 10], [MIDDEN[0] + 10, MIDDEN[1] - 10], [MIDDEN[0] + 10, MIDDEN[1] + 10], [MIDDEN[0] - 10, MIDDEN[1] + 10]], omschrijving: "perceel A 1" });
  const vraagpunten = kernApi.archeologiePunten(arch);
  assert(vraagpunten.length >= 1 && vraagpunten.length <= 30);
  assert.equal(kernApi.quickscanToets(arch, context).conclusie, "onbekend");
  arch = kernApi.archeologieZones(arch, plankaart, [{ bron: "Ruimtelijke plannen", url: "x", datum: "2026-11-17", gelukt: true, aantal: plankaart.length, melding: "" }]);
  assert.deepEqual(arch.archeologie.zones.map((z) => z.id), ["DB1"], "het historische plan en de leidingzone vallen af");
  assert(Math.abs(arch.archeologie.zones[0].overlapM2 - 400) < 8);
  assert.equal(arch.archeologie.zones[0].planNaam, "Kom Dorp");
  assert.equal(kernApi.quickscanToets(arch, context).archeologie.zones[0].uitkomst, "nalezen", "nog geen regel gelezen");
  arch = kernApi.archeologieRegel(arch, "DB1", ARTIKEL);
  const regel = arch.archeologie.zones[0].regel;
  assert.deepEqual([regel.oppM2, regel.oppInclusief, regel.diepteCm, regel.heienGenoemd, regel.zeker], [30, false, 60, true, true]);
  arch = { ...arch, opgehaald: "2026-11-17" };
  let ua = kernApi.quickscanToets(arch, context);
  assert.equal(ua.conclusie, "onderzoek");
  assert.equal(ua.kop, "Archeologisch onderzoek nodig");
  ok("archeologie: zone uit de plankaart, regeltekst gelezen (30 m², 60 cm, heiwerk), 100 cm diep vraagt onderzoek");

  const ondiep = { ...arch, archeologie: { ...arch.archeologie, verstoring: { ...arch.archeologie.verstoring, diepteCm: 50 } } };
  assert.equal(kernApi.quickscanToets(ondiep, context).kop, "Vrijgesteld van archeologisch onderzoek");
  const streng = kernApi.archeologieEigenRegel(ondiep, "DB1", { oppInclusief: false, logica: "en", altijd: true, toelichting: "Artikel 27 nagelezen" });
  ua = kernApi.quickscanToets(streng, context);
  assert.equal(ua.conclusie, "onderzoek");
  assert(ua.archeologie.zones[0].eigenRegel);
  assert.equal(kernApi.quickscanToets(kernApi.archeologieEigenRegel(streng, "DB1", null), context).conclusie, "geen", "zonder eigen regel geldt de machinale lezing weer");
  const bijAmk = kernApi.archeologieRijk(ondiep, { amk, verwachting: 4 });
  ua = kernApi.quickscanToets(bijAmk, context);
  assert.equal(ua.conclusie, "aandacht");
  assert.equal(bijAmk.archeologie.verwachting, "hoge trefkans");
  kernApi.quickscanZetStatus(bijAmk, "definitief");
  ok("archeologie: ondiep is vrijgesteld, een eigen regel gaat voor, een AMK-terrein is een aandachtspunt, vaststellen kan");

  const archId = st().voegQuickscanToe("archeologie", undefined, { ...streng, toelichting: "Besproken met de gemeente." });
  const archTekst = bestand.bouwProjectBestand({ versie: 2, naam: "Archeologie", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel }, null);
  const archTerug = bestand.leesProjectBestand(archTekst, "Archeologie.ifcx").exemplaren.find((e) => e.id === archId).quickscan;
  assert.equal(archTerug.thema, "archeologie");
  assert.equal(archTerug.archeologie.zones[0].eigen.altijd, true);
  assert.equal(archTerug.archeologie.zones[0].regel.citaten.length, arch.archeologie.zones[0].regel.citaten.length);
  assert.equal(kernApi.quickscanToets(archTerug, context).conclusie, "onderzoek");
  ok("archeologie: opslaan en heropenen in IFCX houdt de zones, de gelezen en de eigen regel");

  const nieuwArch = await tool("quickscan_create", { theme: "archeologie", fetch: true });
  assert.equal(nieuwArch.theme, "archeologie");
  assert.equal(nieuwArch.inputs.zoneRules[0].machineRule.areaM2, 30);
  await tool("archaeology_disturbance_set", { id: nieuwArch.id, areaM2: 20, depthCm: 80, piling: false, note: "Uitbouw op staal" });
  let gelezenArch = await tool("quickscan_read", { id: nieuwArch.id });
  assert.equal(gelezenArch.zones.find((z) => z.zone === "DB1").result, "vrijgesteld", "20 m² blijft binnen 30 m²");
  await tool("archaeology_rule_set", { id: nieuwArch.id, zone: "DB1", areaM2: 10, depthCm: 40, note: "Artikel 27 nagelezen" });
  gelezenArch = await tool("quickscan_read", { id: nieuwArch.id });
  assert.equal(gelezenArch.conclusion, "onderzoek");
  assert.equal(gelezenArch.inputs.zoneRules[0].ownRule.oppM2, 10);
  await tool("archaeology_rule_set", { id: nieuwArch.id, zone: "DB1", clear: true });
  assert.equal(st().exemplaren.find((e) => e.id === nieuwArch.id).quickscan.archeologie.zones[0].eigen, undefined);
  const geenZone = await QUICKSCANTOOLS.find((x) => x.name === "archaeology_rule_set").handler({ id: nieuwArch.id, zone: "bestaat-niet" }, ctx);
  assert.equal(geenZone.ok, false);
  ok("MCP archeologie: aanmaken met ophalen, de verstoring zetten, een eigen regel vastleggen en weer laten vervallen");

  // ── Ontplofbare oorlogsresten (OO) ───────────────────────────────────
  let oo = kernApi.quickscanNieuw("oo", context);
  assert.deepEqual([oo.oo.werk.diepteCm, oo.oo.werk.boring, oo.oo.opgehaald], [125, false, false]);
  oo = kernApi.quickscanWerkgebied(oo, { soort: "perceel", omtrek: [[MIDDEN[0] - 10, MIDDEN[1] - 10], [MIDDEN[0] + 10, MIDDEN[1] - 10], [MIDDEN[0] + 10, MIDDEN[1] + 10], [MIDDEN[0] - 10, MIDDEN[1] + 10]], omschrijving: "werkvak" });
  const basisVragen = kernApi.ooVragen(oo);
  assert(basisVragen.some((v) => v.sleutel === "gemeenten") && basisVragen.every((v) => !v.bron.includes("Breda")));
  const rechthoek = (x0, y0, x1, y1) => ({ type: "Polygon", coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });
  const grenzen = { type: "FeatureCollection", features: [{ type: "Feature", properties: { naam: "Breda" }, geometry: rechthoek(MIDDEN[0] - 5000, MIDDEN[1] - 5000, MIDDEN[0] + 5000, MIDDEN[1] + 5000) }] };
  assert.deepEqual(kernApi.ooGemeenten(oo, grenzen), ["Breda"]);
  const bredaVragen = kernApi.ooVragen(oo, ["Breda"]);
  assert.equal(bredaVragen.length, 6);
  const verdachtVlak = { type: "FeatureCollection", features: [{ type: "Feature", properties: { MIN_DIEP_MV: 0, MAX_DIEP_MV: 3, CATEGORIE: "Afwerpmunitie", LABEL: "1944-10-15" }, geometry: rechthoek(MIDDEN[0] - 50, MIDDEN[1] - 50, MIDDEN[0], MIDDEN[1] + 50) }] };
  const ooAntwoorden = [{ sleutel: "gemeenten", data: grenzen }, { sleutel: bredaVragen[0].sleutel, data: verdachtVlak }];
  oo = { ...kernApi.ooVerwerk(oo, ooAntwoorden, [{ bron: "OO-kaart Breda", url: "x", datum: "2026-11-17", gelukt: true, aantal: 1, melding: "" }]), opgehaald: "2026-11-17" };
  let uo = kernApi.quickscanToets(oo, context);
  assert.equal(uo.conclusie, "onderzoek");
  assert.equal(uo.kop, "Verdacht gebied: vervolgonderzoek nodig");
  assert.deepEqual(uo.oo.delen.map((d) => d.status).sort(), ["niet_aangemerkt", "verdacht"]);
  assert(oo.oo.vlakken[0].omschrijving.includes("1944-10-15"), "de datum staat in de omschrijving");
  const dieper = kernApi.ooWerk(oo, { ...oo.oo.werk, diepteCm: 125 });
  assert.equal(kernApi.quickscanToets({ ...dieper, oo: { ...dieper.oo, vlakken: dieper.oo.vlakken.map((v) => ({ ...v, bovenM: 2 })) } }, context).conclusie, "aandacht", "een verdachte laag onder de werkdiepte telt niet");
  ok("OO: vragen in twee stappen, gemeente met open kaart, verdacht vlak met diepte, verdachte laag onder de werkdiepte");

  const geenKaart = kernApi.ooVerwerk(kernApi.quickscanWerkgebied(kernApi.quickscanNieuw("oo", context), { soort: "eigen", omtrek: oo.werkgebied.omtrek, omschrijving: "werkvak" }), [{ sleutel: "gemeenten", data: { type: "FeatureCollection", features: [{ ...grenzen.features[0], properties: { naam: "Oosterhout" } }] } }], []);
  const ug = kernApi.quickscanToets(geenKaart, context);
  assert.equal(ug.conclusie, "onbekend");
  assert(ug.advies[0].includes("Oosterhout"));
  ok("OO: een gemeente zonder open kaart is onbekend en niet onverdacht");

  const ooId = st().voegQuickscanToe("oo", undefined, { ...oo, toelichting: "Vooronderzoek opgevraagd." });
  const ooTekst = bestand.bouwProjectBestand({ versie: 2, naam: "OO", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel }, null);
  const ooTerug = bestand.leesProjectBestand(ooTekst, "OO.ifcx").exemplaren.find((e) => e.id === ooId).quickscan;
  assert.equal(ooTerug.thema, "oo");
  assert.equal(ooTerug.oo.vlakken.length, 1);
  assert.equal(ooTerug.oo.vlakken[0].onderM, 3);
  assert.equal(kernApi.quickscanToets(ooTerug, context).conclusie, "onderzoek");
  ok("OO: opslaan en heropenen in IFCX houdt het werk, de gemeenten en de vlakken");

  const ophalenEerder = ctx.omgeving.requirements.quickscanOphalen;
  ctx.omgeving.requirements.quickscanOphalen = async (d) => (d.thema === "oo" ? { ...kernApi.ooVerwerk(d, ooAntwoorden, []), opgehaald: "2026-11-17" } : ophalenEerder(d));
  const nieuwOo = await tool("quickscan_create", { theme: "oo", fetch: true });
  assert.equal(nieuwOo.theme, "oo");
  await tool("quickscan_area_set", { id: nieuwOo.id, kind: "eigen", outline: oo.werkgebied.omtrek });
  await tool("quickscan_fetch", { id: nieuwOo.id });
  await tool("oo_work_set", { id: nieuwOo.id, depthCm: 80, drilling: true, drillDepthCm: 600, existingCables: true });
  const gelezenOo = await tool("quickscan_read", { id: nieuwOo.id });
  assert.equal(gelezenOo.inputs.work.drillDepthCm, 600);
  assert.equal(gelezenOo.conclusion, "onderzoek");
  assert(gelezenOo.areas.some((v) => v.status === "verdacht"));
  assert(gelezenOo.advice.some((a) => a.includes("boorlijn")));
  ok("MCP OO: aanmaken, werkgebied, ophalen, het werk met een boring zetten en de uitkomst lezen");

  // ── Bodem ────────────────────────────────────────────────────────────
  let bodem = kernApi.quickscanNieuw("bodem", context);
  assert.deepEqual([bodem.bodem.werk.diepteCm, bodem.bodem.werk.afvoeren, bodem.bodem.opgehaald], [100, true, false]);
  bodem = kernApi.quickscanWerkgebied(bodem, { soort: "eigen", omtrek: oo.werkgebied.omtrek, omschrijving: "bouwkavel" });
  const bodemVragen = kernApi.bodemVragen(bodem, "2026-11-17");
  const broZoek = bodemVragen.find((v) => v.sleutel === "bro:zoek");
  assert(broZoek.body.includes("2026-11-17") && broZoek.tekst, "de zoekvraag naar boringen is een POST met tekst als antwoord");
  assert(bodemVragen.some((v) => v.sleutel === "bbk:ontgraving" && v.tekst));
  const zoekXml = `<r><BHR_GT_C gml:id="a"><brocom:broId>BHR1</brocom:broId><brocom:deregistered>nee</brocom:deregistered><brocom:deliveredLocation srsName="x" srsDimension="2" gml:id="b"><gml:pos>${MIDDEN[0] + 3} ${MIDDEN[1]}</gml:pos></brocom:deliveredLocation></BHR_GT_C></r>`;
  assert.deepEqual(kernApi.bodemVragen(bodem, "2026-11-17", zoekXml).map((v) => v.sleutel), ["bro:BHR1"]);
  const boringXml = `<x:layer><x:upperBoundary uom="m">0.00</x:upperBoundary><x:lowerBoundary uom="m">0.50</x:lowerBoundary><x:anthropogenic>ja</x:anthropogenic><x:geotechnicalSoilName>zand</x:geotechnicalSoilName><x:dispersedInhomogeneity>puin</x:dispersedInhomogeneity></x:layer>`;
  const bodemAntwoorden = [
    { sleutel: "bodemloket", data: { type: "FeatureCollection", features: [{ type: "Feature", properties: { STATUS_OORD: "Niet ernstig" }, geometry: rechthoek(MIDDEN[0] + 11, MIDDEN[1] - 5, MIDDEN[0] + 20, MIDDEN[1] + 5) }] } },
    { sleutel: "bodemloket:dekking", data: { features: [] } },
    { sleutel: "bodemloket:gezag", data: { features: [{ attributes: { AUTHORITY_NM: "Omgevingsdienst" } }] } },
    { sleutel: "grondwater:0", data: { type: "FeatureCollection", features: [{ type: "Feature", properties: { value_list: "300" }, geometry: null }] } },
  ];
  bodem = { ...kernApi.bodemVerwerk(bodem, bodemAntwoorden, [{ bron: "Bodemloket", url: "x", datum: "2026-11-17", gelukt: true, aantal: 1, melding: "" }]), opgehaald: "2026-11-17" };
  let ub = kernApi.quickscanToets(bodem, context);
  assert.equal(ub.conclusie, "aandacht");
  assert.equal(ub.kop, "Licht verontreinigd verwacht");
  assert.equal(ub.bodem.crow, "basishygiëne");
  assert(ub.advies.some((a) => a.includes("informatieplicht")));
  const metBoring = { ...kernApi.bodemVerwerk(bodem, [...bodemAntwoorden, { sleutel: "bro:zoek", data: zoekXml }, { sleutel: "bro:BHR1", data: boringXml }], []), opgehaald: "2026-11-17" };
  ub = kernApi.quickscanToets(metBoring, context);
  assert.equal(ub.conclusie, "onderzoek");
  assert(ub.bodem.asbest.startsWith("verdacht"));
  assert(ub.advies.some((a) => a.includes("NEN 5707")));
  ok("bodem: vragen in twee stappen, Bodemloket licht verontreinigd met basishygiëne, een boring met puin maakt het verdacht met asbest");

  const bodemId = st().voegQuickscanToe("bodem", undefined, metBoring);
  const bodemTekst = bestand.bouwProjectBestand({ versie: 2, naam: "Bodem", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel }, null);
  const bodemTerug = bestand.leesProjectBestand(bodemTekst, "Bodem.ifcx").exemplaren.find((e) => e.id === bodemId).quickscan;
  assert.equal(bodemTerug.thema, "bodem");
  assert.equal(bodemTerug.bodem.boringen[0].lagen[0].bijmenging[0], "puin");
  assert.equal(kernApi.quickscanToets(bodemTerug, context).conclusie, "onderzoek");
  ok("bodem: opslaan en heropenen in IFCX houdt de aanwijzingen en de boringen");

  ctx.omgeving.requirements.quickscanOphalen = async (d) => (d.thema === "bodem" ? { ...kernApi.bodemVerwerk(d, bodemAntwoorden, []), opgehaald: "2026-11-17" } : d.thema === "oo" ? { ...kernApi.ooVerwerk(d, ooAntwoorden, []), opgehaald: "2026-11-17" } : ophalenEerder(d));
  const nieuwBodem = await tool("quickscan_create", { theme: "bodem" });
  await tool("quickscan_area_set", { id: nieuwBodem.id, kind: "eigen", outline: oo.werkgebied.omtrek });
  await tool("quickscan_fetch", { id: nieuwBodem.id });
  await tool("soil_work_set", { id: nieuwBodem.id, areaM2: 15, depthCm: 60, removed: false });
  const gelezenBodem = await tool("quickscan_read", { id: nieuwBodem.id });
  assert.equal(gelezenBodem.inputs.excavation.depthCm, 60);
  assert.equal(gelezenBodem.volumeM3, 9);
  assert.equal(gelezenBodem.soilClass, "licht verontreinigd");
  ok("MCP bodem: aanmaken, werkgebied, ophalen, de ontgraving zetten en de uitkomst lezen");

  // ── Ecologie ─────────────────────────────────────────────────────────
  let eco = kernApi.quickscanNieuw("ecologie", context);
  assert.deepEqual([eco.ecologie.werk.invloedM, eco.ecologie.werk.vragen.gebouwen, eco.ecologie.opgehaald], [50, "onbekend", false]);
  eco = { ...kernApi.quickscanWerkgebied(eco, { soort: "eigen", omtrek: oo.werkgebied.omtrek, omschrijving: "kavel" }), uitvoering: "april tot juni 2027" };
  const ecoVragen = kernApi.ecologieVragen(eco, "2026-11-17");
  assert(ecoVragen.some((v) => v.sleutel === "gbif:nabij" && v.url.includes("taxonKey=")));
  assert(ecoVragen.some((v) => v.sleutel.startsWith("gbif:vak:")));
  eco = kernApi.ecologieWerk(eco, { ...eco.ecologie.werk, vragen: { ...eco.ecologie.werk.vragen, gebouwen: "ja" } });
  assert.throws(() => kernApi.ecologieWerk(eco, { ...eco.ecologie.werk, vragen: { ...eco.ecologie.werk.vragen, water: "misschien" } }));
  const ecoAntwoorden = [{ sleutel: "bag", data: { type: "FeatureCollection", features: [{ type: "Feature", properties: { bouwjaar: 1935 }, geometry: rechthoek(MIDDEN[0] - 8, MIDDEN[1] - 8, MIDDEN[0] + 8, MIDDEN[1] + 8) }] } }];
  eco = { ...kernApi.ecologieVerwerk(eco, ecoAntwoorden, []), opgehaald: "2026-11-17" };
  let ue = kernApi.quickscanToets(eco, context);
  assert.equal(ue.conclusie, "onderzoek");
  assert.equal(ue.kop, "Nader ecologisch onderzoek nodig");
  assert.equal(ue.ecologie.themas.find((t) => t.thema === "Vleermuizen").oordeel, "onderzoek");
  const vleermuisPlan = ue.ecologie.planning.find((p) => p.groep === "vleermuizen");
  assert.deepEqual(vleermuisPlan.conflict, [4, 5, 6]);
  assert.equal(ue.ecologie.vroegst, "oktober 2027");
  ok("ecologie: vragen met waarnemingen, de vragenlijst wordt gecontroleerd, sloop vraagt vleermuisonderzoek met botsende maanden en een vroegste datum");

  const ecoId = st().voegQuickscanToe("ecologie", undefined, eco);
  const ecoTekst = bestand.bouwProjectBestand({ versie: 2, naam: "Ecologie", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel }, null);
  const ecoTerug = bestand.leesProjectBestand(ecoTekst, "Ecologie.ifcx").exemplaren.find((e) => e.id === ecoId).quickscan;
  assert.equal(ecoTerug.thema, "ecologie");
  assert.equal(ecoTerug.ecologie.werk.vragen.gebouwen, "ja");
  assert.equal(ecoTerug.ecologie.terrein.panden, 1);
  assert.equal(kernApi.quickscanToets(ecoTerug, context).conclusie, "onderzoek");
  ok("ecologie: opslaan en heropenen in IFCX houdt de vragenlijst en het terrein");

  const ophalenNu = ctx.omgeving.requirements.quickscanOphalen;
  ctx.omgeving.requirements.quickscanOphalen = async (d) => (d.thema === "ecologie" ? { ...kernApi.ecologieVerwerk(d, ecoAntwoorden, []), opgehaald: "2026-11-17" } : ophalenNu(d));
  const nieuwEco = await tool("quickscan_create", { theme: "ecologie" });
  await tool("quickscan_area_set", { id: nieuwEco.id, kind: "eigen", outline: oo.werkgebied.omtrek, period: "mei 2027" });
  await tool("ecology_work_set", { id: nieuwEco.id, buildings: "ja", trees: "kappen" });
  await tool("quickscan_fetch", { id: nieuwEco.id });
  const gelezenEco = await tool("quickscan_read", { id: nieuwEco.id });
  assert.equal(gelezenEco.inputs.work.questions.bomen, "kappen");
  assert.equal(gelezenEco.conclusion, "onderzoek");
  assert(gelezenEco.planning.some((p) => p.group === "Vleermuizen" && p.clashMonths.includes(5)));
  const foutEco = await QUICKSCANTOOLS.find((x) => x.name === "ecology_work_set").handler({ id: nieuwBodem.id, buildings: "ja" }, ctx);
  assert.equal(foutEco.ok, false, "alleen bij een ecologische quickscan");
  ok("MCP ecologie: aanmaken, werkgebied met periode, de vragenlijst zetten, ophalen en de planning lezen");

  console.log(`Quickscans (stikstof, archeologie, OO, bodem en ecologie): ${stappen} controles geslaagd.`);
} finally {
  await server.close();
  dom.window.close();
}
