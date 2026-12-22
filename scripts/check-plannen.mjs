/**
 * Plannen, model en bouwplaats: de Rust-kern als WebAssembly, samenstellen, vragen,
 * statusregels, de bouwplaatsanalyse en opslaan/heropenen in IFCX.
 *
 * Draaien:  node scripts/check-plannen.mjs   (na npm run build --workspace=@ifc-calc/core)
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
try {
  const { laadKern, kernApi } = await server.ssrLoadModule("/src/requirements/kern.ts");
  const { useProjectStore } = await server.ssrLoadModule("/src/store/projectStore.ts");
  const bestand = await server.ssrLoadModule("/src/store/projectBestand.ts");
  const { PLAN_BLAD } = await server.ssrLoadModule("/src/store/planBlad.ts");
  await laadKern();
  await new Promise((r) => setTimeout(r, 50));

  // ── Kern ────────────────────────────────────────────────────────────────
  const bibs = kernApi.bibliotheken();
  assert.deepEqual(bibs.map((b) => b.id).sort(), ["bestek", "blvc", "vg"]);
  assert(bibs.every((b) => b.componenten >= 30));
  assert.equal(kernApi.bvz(20), 4);
  assert.equal(kernApi.bvz(21), 5);
  assert.equal(kernApi.bvz(301), null);
  ok("kern laadt; drie bibliotheken; tabel 1 klopt");

  const leeg = { gegevens: {} };
  const blvc = kernApi.samenstellen("blvc", leeg);
  assert(blvc.componenten.length >= 50);
  // Onderdelen die alleen op het water gelden.
  const water = blvc.componenten.filter((c) => c.wanneer.length > 0 && c.wanneer.every((w) => w.gegeven === "op_water" && String(w.is) === "ja"));
  assert(water.length > 0 && water.every((c) => c.toepassing === "onbekend"), "zonder gegevens: water onbekend");
  const vragen = kernApi.vragen(blvc, leeg);
  assert(vragen.some((v) => v.id === "gegeven:op_water"));
  ok(`BLVC-plan: ${blvc.componenten.length} onderdelen, ${vragen.length} vragen zonder gegevens`);

  // Een antwoord zet het projectgegeven en beoordeelt de waterregels opnieuw.
  const antwoord = kernApi.beantwoord(blvc, leeg, "gegeven:op_water", "ja");
  assert.equal(antwoord.gegevens.op_water, "ja");
  assert(antwoord.plan.componenten.filter((c) => water.some((w) => w.id === c.id)).every((c) => c.toepassing === "ja"));
  assert.throws(() => kernApi.zetStatus(antwoord.plan, "definitief", { gegevens: antwoord.gegevens }), /kan nog niet definitief/);
  ok("antwoord op een vraag werkt door; definitief geweigerd met open punten");

  // Feiten uit IFC-elementen en V&G-regels.
  const el = (klasse, typeEnum, z0, z1) => ({ globalId: `${klasse}-${z1}`, klasse, typeEnum, naam: "", min: [0, 0, z0], max: [20, 12, z1] });
  const feiten = kernApi.feiten([el("IfcWall", null, 0, 9), el("IfcSlab", "ROOF", 9, 9.3), el("IfcPile", null, -15, -0.5)], [{ naam: "BG", peil: 0 }, { naam: "1", peil: 3 }, { naam: "2", peil: 6 }]);
  assert.equal(feiten.hoogte_m, 9.3);
  assert.equal(feiten.bouwlagen, 3);
  assert.equal(feiten.kelder, false);
  const vg = kernApi.samenstellen("vg", { gegevens: { op_water: "nee", sloop: "nee", bestaande_bouw: "nee" }, feiten });
  assert(vg.componenten.some((c) => c.risico && c.toepassing === "ja"), "met model: risico's van toepassing");
  assert(vg.componenten.filter((c) => c.wanneer.some((w) => w.gegeven === "op_water" && String(w.is) === "ja")).every((c) => c.toepassing === "nee"));
  ok(`V&G-plan met model: ${vg.componenten.filter((c) => c.toepassing === "ja").length} van ${vg.componenten.length} van toepassing`);

  // Bouwplaats.
  const bouwplaats = {
    objecten: [
      { id: "hek", soort: "hekwerk", naam: "Hek", x: 0, y: 0, z: 0, rotatie: 0, fase: "", eigenschappen: {}, punten: [[-10, -10], [30, -10], [30, 22], [-10, 22]] },
      { id: "kraan", soort: "torenkraan", naam: "TK1", x: 25, y: 18, z: 0, rotatie: 0, fase: "ruwbouw", eigenschappen: { giek_m: 40, hoogte_m: 30 }, punten: [] },
    ],
  };
  const analyse = kernApi.analyseer(bouwplaats, feiten);
  assert.equal(analyse.bvzM, 3, "9,3 m rondt af naar de rij van 12 m");
  assert(analyse.bvzContour.length > 8);
  assert(analyse.meldingen.some((m) => m.tekst.includes("zwenkbegrenzing")), "draaicirkel buiten het hek");
  assert.equal(analyse.kranen[0].hijsgebiedM, 14.667, "8 + 5 + 5/3, op de millimeter");
  ok(`bouwplaats: BVZ ${analyse.bvzM} m, ${analyse.meldingen.length} meldingen`);

  // ── Store, opslaan en heropenen ─────────────────────────────────────────
  const s = useProjectStore.getState();
  s.nieuwProject();
  const id = s.voegPlanToe("blvc");
  const plan = kernApi.samenstellen("blvc", leeg);
  const eigen = { ...plan, componenten: plan.componenten.map((c, i) => (i === 0 ? { ...c, uitwerking: "Eigen tekst die blijft.", status: "gecontroleerd", herkomst: "gebruiker" } : c)) };
  s.zetPlan(id, eigen);
  s.zetBouwmodel({ ...useProjectStore.getState().bouwmodel, feiten, bouwplaats: { ...bouwplaats, bouwhoogteM: 9.5 } });
  const stand = useProjectStore.getState();
  const tekst = bestand.bouwProjectBestand({ versie: 2, naam: "Plannen", gegevens: stand.gegevens, exemplaren: stand.exemplaren, rapport: stand.rapport, bouwmodel: stand.bouwmodel }, null);
  const doc = JSON.parse(tekst);
  const object = doc.data.find((k) => k.attributes?.["openaec::calcsheet::bouwplaats::object"]?.soort === "torenkraan");
  assert.equal(object.attributes["bsi::ifc::class"].code, "IfcTransportElement");
  assert(doc.data.some((k) => k.attributes?.["openaec::calcsheet::blad"]?.soort === "plan"));
  const terug = bestand.leesProjectBestand(tekst, "Plannen.ifcx");
  const planTerug = terug.exemplaren.find((e) => e.templateId === PLAN_BLAD).plan;
  assert.equal(planTerug.componenten[0].uitwerking, "Eigen tekst die blijft.");
  assert.equal(planTerug.componenten[0].status, "gecontroleerd");
  assert.equal(planTerug.componenten.length, plan.componenten.length);
  assert.equal(terug.bouwmodel.bouwplaats.objecten.length, 2);
  assert.deepEqual(terug.bouwmodel.bouwplaats.objecten.find((o) => o.id === "kraan").eigenschappen, { giek_m: 40, hoogte_m: 30 });
  assert.equal(terug.bouwmodel.bouwplaats.bouwhoogteM, 9.5);
  assert.equal(terug.bouwmodel.feiten.hoogte_m, 9.3);
  ok("plan met eigen tekst en bouwplaats overleven opslaan en heropenen in IFCX");

  // Opnieuw samenstellen laat het eigen werk staan.
  const opnieuw = kernApi.samenstellen("blvc", { gegevens: { op_water: "ja" } }, planTerug);
  assert.equal(opnieuw.componenten[0].uitwerking, "Eigen tekst die blijft.");
  ok("opnieuw samenstellen bewaart eigen tekst");

  // Een oud bestand zonder model en zonder planbladen.
  const oud = JSON.parse(tekst);
  oud.data = oud.data.filter((k) => !k.attributes?.["openaec::calcsheet::bouwplaats"] &&!k.attributes?.["openaec::calcsheet::bouwplaats::object"] && k.attributes?.["openaec::calcsheet::blad"]?.soort !== "plan");
  const oudTerug = bestand.leesProjectBestand(JSON.stringify(oud), "oud.ifcx");
  assert.equal(oudTerug.bouwmodel, undefined);
  useProjectStore.getState().laadProject(oudTerug);
  assert.equal(useProjectStore.getState().bouwmodel.bouwplaats.objecten.length, 0);
  ok("oud bestand zonder model opent met een leeg model");

  // Een beschadigd planattribuut wordt nooit iets dat definitief oogt.
  const kapot = JSON.parse(tekst);
  const planKnoop = kapot.data.find((k) => k.attributes?.["openaec::calcsheet::blad::plan"]);
  planKnoop.attributes["openaec::calcsheet::blad::plan"] = { bibliotheek: "vg", status: "definitief", componenten: "geen lijst" };
  const kapotTerug = bestand.leesProjectBestand(JSON.stringify(kapot), "kapot.ifcx");
  const kapotPlan = kapotTerug.exemplaren.find((e) => e.templateId === PLAN_BLAD).plan;
  assert.equal(kapotPlan.status, "concept");
  assert.equal(kapotPlan.componenten.length, 0);
  ok("beschadigd plan laadt als leeg concept");

  // ── MCP-tools op dezelfde store en kern ────────────────────────────────
  const { PLANTOOLS } = await server.ssrLoadModule("/src/mcp/tools/plannen.ts");
  const tool = (naam) => PLANTOOLS.find((t) => t.name === naam);
  useProjectStore.getState().nieuwProject();
  const st = () => useProjectStore.getState();
  const mcpCtx = {
    alleenLezen: false,
    gepauzeerd: false,
    server: { naam: "test", versie: "0", poort: 0 },
    omgeving: {
      stand: () => ({ ...st(), stappenTerug: 0, stappenVooruit: 0 }),
      requirements: {
        laad: laadKern,
        kern: kernApi,
        model: () => st().bouwmodel,
        zetBouwmodel: (m) => st().zetBouwmodel(m),
        zetGegevens: (g) => st().zetGegevens(g),
        voegPlanToe: (b, n) => st().voegPlanToe(b, n),
        zetPlan: (id, p) => st().zetPlan(id, p),
        elementen: () => [],
        voegOppervlakteToe: (n) => st().voegOppervlakteToe(n),
        zetOppervlakte: (id, d) => st().zetOppervlakte(id, d),
        ruimten: () => [],
        vloeren: () => [],
        normpakket: () => undefined,
        normpakketten: () => kernApi.normpakketten(),
        normkeuze: () => st().normpakketten.keuze,
        kiesNormpakket: (o, p) => st().kiesNormpakket(o, p),
        bewaarNormpakket: async () => {},
      },
    },
  };
  const roepTool = (naam, args) => tool(naam).handler(args, mcpCtx);
  const erp = await roepTool("requirements_project_set", { erpnextProject: { data: { name: "PROJ-0042", project_name: "Waterkavel 2", customer: "Opdrachtgever B.V." } }, values: { gemeente: "Amsterdam", op_water: "nee" } });
  assert(erp.ok, JSON.stringify(erp));
  assert.equal(st().gegevens.project_nummer, "PROJ-0042");
  assert.equal(st().gegevens.gemeente, "Amsterdam");
  const gemaakt = await roepTool("plan_create", { library: "vg" });
  assert(gemaakt.ok && gemaakt.data.plan.components > 30, JSON.stringify(gemaakt).slice(0, 300));
  const planId = gemaakt.data.plan.id;
  const gelezen = await roepTool("plan_read", { id: planId, applicableOnly: true });
  const metVeld = gelezen.data.components.find((c) => c.fields.length > 0);
  const veld = metVeld.fields[0].id;
  const gezet = await roepTool("plan_component_set", { id: planId, component: metVeld.id, values: { [veld]: "AI-waarde" } });
  assert(gezet.ok, JSON.stringify(gezet));
  const naAi = st().exemplaren.find((e) => e.id === planId).plan.componenten.find((c) => c.id === metVeld.id);
  assert.equal(naAi.herkomst, "ai");
  assert.equal(naAi.waarden[veld], "AI-waarde");
  assert(["voorstel", "concept"].includes(naAi.status));
  assert.equal(tool("plan_component_set").inputSchema.properties.status.enum.includes("gecontroleerd"), false, "de AI kan niet controleren");
  const def = await roepTool("plan_status_set", { id: planId, status: "definitief" });
  assert.equal(def.ok, false);
  assert.equal(def.code, "CONFLICT");
  const kraan = await roepTool("site_object_set", { kind: "torenkraan", name: "TK1", x: 10, y: 5, properties: { giek_m: 35, hoogte_m: 28 } });
  assert(kraan.ok && kraan.data.analysis.kranen.length === 1, JSON.stringify(kraan).slice(0, 300));
  const fout = await roepTool("site_object_set", { kind: "torenkraan", properties: { bestaat_niet: 1 } });
  assert.equal(fout.ok, false);
  const hoogte = await roepTool("site_settings_set", { buildingHeight: 21, contour: [[0, 0], [20, 0], [20, 12], [0, 12]] });
  assert.equal(hoogte.data.analysis.bvzM, 5);
  const ctxTool = await roepTool("requirements_context", {});
  assert.equal(ctxTool.data.plans.length, 1);
  assert.equal(ctxTool.data.site.objects.length, 1);
  ok("MCP: ERPNext-gegevens, plan maken, AI-invulling als voorstel, definitief geweigerd, kraan en hoogte zetten");

  // ── Oppervlakteberekening ──────────────────────────────────────────────
  const vierkant = (x, y, b, d) => [[[x, y], [x + b, y], [x + b, y + d]], [[x, y], [x + b, y + d], [x, y + d]]];
  const ifcRuimte = (gid, naam, laag, x, b, d, extra = {}) => ({ globalId: gid, naam, omschrijving: "", soort: "", bouwlaag: laag, zone: "Woning A", oppervlakteGeometrie: b * d, nettoQto: null, brutoQto: null, hoogte: 2.6, vlak: vierkant(x, 0, b, d), buiten: false, ...extra });
  const modelRuimten = [
    ifcRuimte("A", "Woonkamer", "00 begane grond", 0, 7, 5, { nettoQto: 34.5 }),
    ifcRuimte("B", "Hal", "00 begane grond", 7, 3, 5),
    ifcRuimte("C", "Slaapkamer 1", "01 verdieping", 0, 4, 5),
    ifcRuimte("D", "Vide boven hal", "01 verdieping", 7, 3, 5),
    ifcRuimte("E", "R12", "01 verdieping", 10, 2, 3, { buiten: true }),
  ];
  const vloeren = [{ bouwlaag: "00 begane grond", oppervlakte: 70.56 }];
  const lagenModel = [{ naam: "00 begane grond", peil: 0 }, { naam: "01 verdieping", peil: 2.8 }];
  const leegOpp = { ruimten: [], bouwlagen: [], status: "concept", revisies: [] };
  const oppDoc = kernApi.oppervlakteImporteer(leegOpp, modelRuimten, vloeren, lagenModel);
  assert.equal(oppDoc.ruimten.length, 5);
  assert.deepEqual(oppDoc.ruimten.map((r) => r.categorie), ["verblijf", "verkeer", "verblijf", "vide", "buitenruimte"]);
  assert.equal(oppDoc.ruimten[0].oppervlakteM2, 34.5, "Qto gaat voor de vorm");
  const oppUit = kernApi.oppervlakteBereken(oppDoc);
  // GO: 34,5 + 15 + 20; de vide (15 m2) en de buitenruimte (6 m2) tellen niet mee.
  assert.equal(oppUit.totaal.goM2, 69.5);
  assert.equal(oppUit.totaal.buitenruimteM2, 6);
  assert.equal(oppUit.perBouwlaag[0].bvoM2, 70.56);
  assert.equal(oppUit.perBouwlaag[1].bvoM2, null, "BVO van de verdieping is niet bekend en wordt niet geschat");
  assert.equal(oppUit.totaal.bvoM2, null);
  assert.equal(oppUit.perObject[0].bagM2, 70);
  assert.throws(() => kernApi.oppervlakteZetStatus(oppDoc, "definitief"), /BVO ontbreekt/);
  ok(`oppervlakte: GO ${oppUit.totaal.goM2} m², vide en buitenruimte apart, BVO niet geschat, vaststellen geweigerd`);

  // Opslaan en heropenen met een eigen aanpassing.
  st().nieuwProject();
  const oppId = st().voegOppervlakteToe();
  const eigenOpp = { ...oppDoc, ruimten: oppDoc.ruimten.map((r) => (r.globalId === "B" ? { ...r, categorie: "functioneel", eigen: ["categorie"] } : r)) };
  st().zetOppervlakte(oppId, eigenOpp);
  const oppTekst = bestand.bouwProjectBestand({ versie: 2, naam: "Opp", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel }, null);
  const oppTerug = bestand.leesProjectBestand(oppTekst, "Opp.ifcx").exemplaren.find((e) => e.templateId === "oppervlakte").oppervlakte;
  assert.equal(oppTerug.ruimten.length, 5);
  assert.equal(oppTerug.ruimten.find((r) => r.globalId === "B").categorie, "functioneel");
  assert.equal(oppTerug.ruimten[0].vlak.length, 2, "de vloer voor de tekening gaat mee");
  const opnieuwOpp = kernApi.oppervlakteImporteer(oppTerug, modelRuimten.slice(0, 4), vloeren, lagenModel);
  assert.equal(opnieuwOpp.ruimten.find((r) => r.globalId === "B").categorie, "functioneel", "eigen keuze blijft bij een nieuwe import");
  assert.equal(opnieuwOpp.ruimten.find((r) => r.globalId === "E").vervallen, true);
  ok("oppervlakte: opslaan en heropenen in IFCX, eigen keuze blijft bij een nieuwe import");

  // MCP.
  mcpCtx.omgeving.requirements.ruimten = () => modelRuimten;
  mcpCtx.omgeving.requirements.vloeren = () => vloeren;
  const { OPPERVLAKTETOOLS } = await server.ssrLoadModule("/src/mcp/tools/oppervlakte.ts");
  const oppTool = (naam, args) => OPPERVLAKTETOOLS.find((t) => t.name === naam).handler(args, mcpCtx);
  const nieuw = await oppTool("areas_create", { name: "Oppervlakten woning" });
  assert(nieuw.ok && nieuw.data.spaces === 5, JSON.stringify(nieuw).slice(0, 200));
  const bvoZet = await oppTool("areas_storey_set", { id: nieuw.data.id, storey: "01 verdieping", grossM2: 68 });
  assert.equal(bvoZet.data.total.bvoM2, 138.56);
  const ruimteZet = await oppTool("areas_space_set", { id: nieuw.data.id, name: "Berging", storey: "01 verdieping", category: "functioneel", areaM2: 4 });
  assert.equal(ruimteZet.data.total.goM2, 73.5);
  const gelezenOpp = await oppTool("areas_read", { id: nieuw.data.id });
  assert(gelezenOpp.data.spaces.every((s) => !("vlak" in s)), "de tekening blijft uit het antwoord");
  ok("MCP: oppervlakteberekening maken, BVO en ruimte zetten, lezen");

  // ── Normenbibliotheek ──────────────────────────────────────────────────
  const { readFileSync } = await import("node:fs");
  const { pakketVoor } = await server.ssrLoadModule("/src/store/normpakketten.ts");
  const ingebouwd = kernApi.normpakketten();
  assert.deepEqual(ingebouwd.map((p) => p.onderwerp).sort(), ["bbl", "bbl-ruimten", "bouwveiligheid", "oppervlakte"]);
  assert(ingebouwd.every((p) => p.ingebouwd && p.licentie === "openbaar"));
  const sjabloon = readFileSync("docs/voorbeelden/normpakket-oppervlakte.toml", "utf8");
  const eigenPakket = kernApi.normpakketLees(sjabloon.replace("waarde = 4.0", "waarde = 20.0"));
  assert.equal(eigenPakket.licentie, "eigen_licentie");
  assert.throws(() => kernApi.normpakketLees(sjabloon.replace('id = "vide_grens_m2"', 'id = "x"')), /vide_grens_m2/);
  ok("normen: vier ingebouwde pakketten, het sjabloon leest, een onvolledig pakket wordt geweigerd");

  // Een eigen pakket in het project: de vide van 15 m2 telt dan mee.
  st().nieuwProject();
  st().kiesNormpakket("oppervlakte", eigenPakket);
  assert.equal(st().normpakketten.keuze.oppervlakte, "mijn-meetregels");
  assert.equal(st().normpakketten.pakketten.length, 1);
  const normTekst = bestand.bouwProjectBestand({ versie: 2, naam: "Normen", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel, normpakketten: st().normpakketten }, null);
  assert(JSON.parse(normTekst).data.some((k) => k.attributes?.["openaec::calcsheet::normpakketten"]), "de keuze staat op de projectknoop");
  const normTerug = bestand.leesProjectBestand(normTekst, "Normen.ifcx");
  // Op een andere computer zonder het eigen pakket: de kopie in het project geldt.
  const gevonden = pakketVoor(normTerug.normpakketten, "oppervlakte", [], ingebouwd);
  assert.equal(gevonden.id, "mijn-meetregels");
  const metEigen = kernApi.oppervlakteBereken(oppDoc, { oppervlakte: gevonden });
  assert.equal(metEigen.totaal.goM2, 84.5, "met een videgrens van 20 m2 telt de vide van 15 m2 mee");
  assert.match(metEigen.bron, /eigen normpakket/);
  st().kiesNormpakket("oppervlakte", null);
  assert.equal(st().normpakketten.pakketten.length, 0, "een kopie die niet meer gekozen is, verdwijnt");
  ok("normen: eigen pakket kiezen, als kopie opslaan en heropenen, ermee rekenen, terug naar ingebouwd");

  // MCP.
  Object.assign(mcpCtx.omgeving.requirements, {
    normpakket: (o) => pakketVoor(st().normpakketten, o, [eigenPakket], ingebouwd),
    normpakketten: () => [...ingebouwd, eigenPakket],
    normkeuze: () => st().normpakketten.keuze,
    kiesNormpakket: (o, p) => st().kiesNormpakket(o, p),
    bewaarNormpakket: async () => {},
  });
  const { NORMTOOLS } = await server.ssrLoadModule("/src/mcp/tools/normen.ts");
  const normTool = (naam, args) => NORMTOOLS.find((t) => t.name === naam).handler(args, mcpCtx);
  const lijst = await normTool("norms_list", {});
  assert.equal(lijst.data.packages.length, 5);
  const gezetNorm = await normTool("norms_set", { topic: "oppervlakte", package: "mijn-meetregels" });
  assert(gezetNorm.ok, JSON.stringify(gezetNorm));
  assert.equal(st().normpakketten.keuze.oppervlakte, "mijn-meetregels");
  const verkeerd = await normTool("norms_set", { topic: "oppervlakte", package: "landelijke-richtlijn-bouwveiligheid" });
  assert.equal(verkeerd.ok, false, "een pakket van een ander onderwerp past niet");
  const ingelezen = await normTool("norms_import", { text: "id = 'x'" });
  assert.equal(ingelezen.ok, false);
  ok("MCP: normen tonen, kiezen en een onvolledig pakket weigeren");

  // ── Programma van eisen ────────────────────────────────────────────────
  const { PVE_BLAD, nieuweRuimteEis } = await server.ssrLoadModule("/src/store/pveBlad.ts");
  assert.deepEqual(kernApi.pveSjablonen().map((x) => x.id), ["woning", "appartement", "kantoor"]);
  const woning = kernApi.pveSamenstellen("woning");
  assert(woning.eisen.every((e) => e.status === "voorstel" && e.herkomst === "bibliotheek"));
  // Getoetst aan de ruimten uit het model: woonkamer 34,5 m², hal, één slaapkamer, vide, buitenruimte.
  const pveUit = kernApi.pveToets(woning, oppDoc);
  const eisVan = (u, id) => u.eisen.find((e) => e.id === id);
  const deelVan = (u, id, soort) => eisVan(u, id).delen.find((d) => d.soort === soort);
  assert.equal(deelVan(pveUit, "woonkamer", "totaal").oordeel, "voldoet");
  assert.equal(deelVan(pveUit, "woonkamer", "hoogte").oordeel, "voldoet");
  assert.equal(deelVan(pveUit, "slaapkamers", "aantal").oordeel, "voldoet_niet", "één slaapkamer, drie gevraagd");
  assert.equal(eisVan(pveUit, "hal").aantal, 1);
  assert.deepEqual(pveUit.nietIngedeeld.map((r) => r.naam), ["R12"], "de vide hoort niet bij het programma, de buitenruimte wel maar heeft geen eis");
  assert.equal(kernApi.pveToets(woning, null).telling.voldoet, 0, "zonder ontwerp voldoet niets");
  // In 3D: woonkamer (A) en slaapkamer (C) voldoen, de hal (B) heeft geen ruimtelijke eis,
  // de buitenruimte (E) hoort bij geen eis en de vide (D) krijgt geen kleur.
  const { kleurenVoor, tellingVoor, KLEUR_3D } = await server.ssrLoadModule("/src/requirements/pve/pve3d.ts");
  const kleuren3d = kleurenVoor(pveUit);
  assert.equal(kleuren3d.get("A"), KLEUR_3D.voldoet);
  assert.equal(kleuren3d.get("C"), KLEUR_3D.voldoet);
  assert.equal(kleuren3d.get("B"), KLEUR_3D.niet_van_toepassing);
  assert.equal(kleuren3d.get("E"), KLEUR_3D.geen_eis);
  assert.equal(kleuren3d.has("D"), false);
  assert.deepEqual([...kleurenVoor(pveUit, "01 verdieping").keys()].sort(), ["C", "E"]);
  assert.equal(tellingVoor(pveUit).voldoet, 2);
  const kleinPve = { ...woning, eisen: woning.eisen.map((e) => (e.id === "slaapkamers" ? { ...e, oppervlakte: { min: 25 } } : e)) };
  assert.equal(kleurenVoor(kernApi.pveToets(kleinPve, oppDoc)).get("C"), KLEUR_3D.voldoet_niet);
  ok(`PvE: drie sjablonen; woning getoetst aan het model: ${pveUit.telling.voldoet} voldoen, ${pveUit.telling.voldoetNiet} voldoen niet, ${pveUit.telling.nietTeBepalen} niet te bepalen; in 3D ${kleuren3d.size} ruimten gekleurd`);

  // Opslaan en heropenen, met een eigen eis en een vaste koppeling.
  st().nieuwProject();
  const oppBlad = st().voegOppervlakteToe();
  st().zetOppervlakte(oppBlad, oppDoc);
  const pveBlad = st().voegPveToe(undefined, woning);
  const terras = { ...nieuweRuimteEis("Terras"), ruimten: ["r-E"], oppervlakte: { min: 8 }, status: "gecontroleerd" };
  st().zetPve(pveBlad, { ...woning, margePct: 5, oppervlakte: oppBlad, eisen: [...woning.eisen, terras] });
  const pveTekst = bestand.bouwProjectBestand({ versie: 2, naam: "PvE", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel }, null);
  assert(JSON.parse(pveTekst).data.some((k) => k.attributes?.["openaec::calcsheet::blad::pve"] && k.attributes?.["openaec::calcsheet::blad"]?.soort === "pve"));
  const pveProject = bestand.leesProjectBestand(pveTekst, "PvE.ifcx");
  const pveTerug = pveProject.exemplaren.find((e) => e.templateId === PVE_BLAD).pve;
  assert.equal(pveTerug.margePct, 5);
  assert.equal(pveTerug.eisen.at(-1).naam, "Terras");
  assert.equal(pveTerug.eisen.at(-1).status, "gecontroleerd");
  const oppNaOpenen = pveProject.exemplaren.find((e) => e.id === pveTerug.oppervlakte).oppervlakte;
  const terrasUit = eisVan(kernApi.pveToets(pveTerug, oppNaOpenen), terras.id);
  assert.equal(terrasUit.ruimten[0].vast, true);
  assert.equal(terrasUit.oordeel, "voldoet_niet", "6 m² is minder dan 8 m², ook met 5% marge");
  assert.deepEqual(kernApi.pveToets(pveTerug, oppNaOpenen).nietIngedeeld, []);
  ok("PvE: eigen eis, koppeling en marge overleven opslaan en heropenen in IFCX");

  // MCP.
  Object.assign(mcpCtx.omgeving.requirements, { voegPveToe: (n, d) => st().voegPveToe(n, d), zetPve: (id, d) => st().zetPve(id, d) });
  const { PVETOOLS } = await server.ssrLoadModule("/src/mcp/tools/pve.ts");
  const pveTool = (naam, args) => PVETOOLS.find((t) => t.name === naam).handler(args, mcpCtx);
  st().nieuwProject();
  st().zetOppervlakte(st().voegOppervlakteToe(), oppDoc);
  const pveNieuw = await pveTool("program_create", { template: "woning", name: "PvE woning" });
  assert(pveNieuw.ok && pveNieuw.data.checkedAgainstSpaces === 5, JSON.stringify(pveNieuw).slice(0, 300));
  const pveId = pveNieuw.data.id;
  const slaap = await pveTool("program_requirement_set", { id: pveId, requirement: "slaapkamers", count: { min: 1 }, areaM2: { min: 12, max: null } });
  assert(slaap.ok, JSON.stringify(slaap));
  assert.equal(slaap.data.check.delen.find((d) => d.soort === "aantal").oordeel, "voldoet");
  assert.equal(slaap.data.check.delen.find((d) => d.soort === "oppervlakte").oordeel, "voldoet");
  const slaapEis = st().exemplaren.find((e) => e.id === pveId).pve.eisen.find((e) => e.id === "slaapkamers");
  assert.equal(slaapEis.herkomst, "ai");
  assert.equal(slaapEis.status, "voorstel");
  const buiten = await pveTool("program_requirement_set", { id: pveId, name: "Terras", category: "buitenruimte", count: { min: 1 }, areaM2: { min: 8 } });
  assert.equal(buiten.data.check.oordeel, "voldoet_niet");
  const algemeen = await pveTool("program_quality_set", { id: pveId, theme: "Duurzaamheid", text: "Zonnepanelen op het zuiddak.", verification: "oplevering" });
  assert(algemeen.ok, JSON.stringify(algemeen));
  assert.equal(st().exemplaren.find((e) => e.id === pveId).pve.algemeen.at(-1).herkomst, "ai");
  const weg = await pveTool("program_remove", { id: pveId, requirement: buiten.data.requirement });
  assert(weg.ok && weg.data.unassignedSpaces.length === 1);
  const pveDef = await pveTool("program_status_set", { id: pveId, status: "definitief" });
  assert.equal(pveDef.code, "CONFLICT");
  const ctxPve = await roepTool("requirements_context", {});
  assert.equal(ctxPve.data.designBriefs.length, 1);
  assert.equal(ctxPve.data.programTemplates.length, 3);
  ok("MCP: PvE uit sjabloon, eis en algemene eis als voorstel, toetsing gelezen, vaststellen geweigerd");

  // ── Opleverdossier ──────────────────────────────────────────────────────
  const { OPLEVER_BLAD } = await server.ssrLoadModule("/src/store/opleverBlad.ts");
  const bestekPlan = kernApi.samenstellen("bestek", { gegevens: { op_water: "nee", sloop: "nee", bestaande_bouw: "nee" } });
  const dossier = kernApi.opleverSamenstellen({ context: { gegevens: { wkb_gevolgklasse: "1", sloop: "nee", op_water: "nee" }, feiten }, bestek: bestekPlan, pve: woning, elementen: [el("IfcPile", null, -15, -0.5)] });
  const stukVan = (d, id) => d.stukken.find((s) => s.id === id);
  assert.equal(stukVan(dossier, "verklaring-kwaliteitsborger").toepassing, "ja");
  assert.equal(stukVan(dossier, "paalregistratie").toepassing, "ja", "het model heeft palen");
  assert.equal(stukVan(dossier, "paalregistratie").koppelingen.length, 1);
  assert.equal(stukVan(dossier, "consumentendossier").toepassing, "onbekend");
  assert(dossier.stukken.some((s) => s.id.startsWith("bestek-") && s.toepassing === "ja"), "stukken uit het bestek");
  assert.equal(stukVan(dossier, "pve-woning-oplevering").toepassing, "ja", "eis uit het programma van eisen");
  const dosOverzicht = kernApi.opleverOverzicht(dossier);
  assert(dosOverzicht.telling.stukken > 30 && dosOverzicht.telling.gecontroleerd === 0);
  assert(kernApi.opleverVragen(dossier, { gegevens: {} }).some((v) => v.id === "gegeven:opdrachtgever_consument"));
  assert.throws(() => kernApi.opleverZetStatus(dossier, "definitief"), /nog niet worden vastgesteld/);
  ok(`opleverdossier: ${dosOverzicht.telling.stukken} stukken uit bibliotheek, bestek en programma van eisen; vragen en vaststellen geweigerd`);

  // Opslaan en heropenen, met werk van de gebruiker; opnieuw samenstellen laat het staan.
  st().nieuwProject();
  const dosId = st().voegOpleveringToe(undefined, dossier);
  const metWerk = { ...dossier, opleverdatum: "2026-12-18", stukken: dossier.stukken.map((s) => (s.id === "elektra-keuring" ? { ...s, status: "gecontroleerd", uitslag: "met_voorbehoud", bewijs: [{ naam: "Keuring.pdf", verwijzing: "K-2026-114" }] } : s)) };
  st().zetOplevering(dosId, metWerk);
  const dosTekst = bestand.bouwProjectBestand({ versie: 2, naam: "Oplevering", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel }, null);
  assert(JSON.parse(dosTekst).data.some((k) => k.attributes?.["openaec::calcsheet::blad::oplevering"] && k.attributes?.["openaec::calcsheet::blad"]?.soort === "oplevering"));
  const dosTerug = bestand.leesProjectBestand(dosTekst, "Oplevering.ifcx").exemplaren.find((e) => e.templateId === OPLEVER_BLAD).oplevering;
  assert.equal(dosTerug.opleverdatum, "2026-12-18");
  assert.equal(stukVan(dosTerug, "elektra-keuring").uitslag, "met_voorbehoud");
  const dosOpnieuw = kernApi.opleverSamenstellen({ context: { gegevens: { wkb_gevolgklasse: "2" } }, bestaand: dosTerug });
  assert.equal(stukVan(dosOpnieuw, "elektra-keuring").status, "gecontroleerd");
  assert.equal(stukVan(dosOpnieuw, "elektra-keuring").bewijs[0].verwijzing, "K-2026-114");
  assert.equal(stukVan(dosOpnieuw, "verklaring-kwaliteitsborger").toepassing, "nee", "gevolgklasse 2: geen kwaliteitsborger");
  assert(kernApi.opleverOverzicht(dosOpnieuw).meldingen.some((m) => m.tekst.includes("met voorbehoud")));
  ok("opleverdossier: status, uitslag en bewijs overleven opslaan, heropenen en opnieuw samenstellen");

  // MCP.
  Object.assign(mcpCtx.omgeving.requirements, { voegOpleveringToe: (n, d) => st().voegOpleveringToe(n, d), zetOplevering: (id, d) => st().zetOplevering(id, d), elementen: () => [] });
  const { OPLEVERTOOLS } = await server.ssrLoadModule("/src/mcp/tools/oplevering.ts");
  const dosTool = (naam, args) => OPLEVERTOOLS.find((t) => t.name === naam).handler(args, mcpCtx);
  st().nieuwProject();
  const dosNieuw = await dosTool("handover_create", {});
  assert(dosNieuw.ok && dosNieuw.data.items > 20, JSON.stringify(dosNieuw).slice(0, 300));
  const dosMcpId = dosNieuw.data.id;
  const gezetStuk = await dosTool("handover_item_set", { id: dosMcpId, item: "elektra-keuring", status: "ontvangen", result: "goedgekeurd", evidence: "D:/dossier/keuring-elektra.pdf" });
  assert(gezetStuk.ok, JSON.stringify(gezetStuk));
  assert.equal(gezetStuk.data.item.evidence[0].naam, "keuring-elektra.pdf");
  assert.equal(tool("plan_create").inputSchema.properties.status, undefined);
  assert.equal(OPLEVERTOOLS.find((t) => t.name === "handover_item_set").inputSchema.properties.status.enum.includes("gecontroleerd"), false, "de assistent controleert niet");
  const eigenStuk = await dosTool("handover_item_set", { id: dosMcpId, title: "Verslag waterdichtheid kelder", part: "fundering", kind: "meting" });
  assert(eigenStuk.ok && eigenStuk.data.item.own === true && eigenStuk.data.item.origin === "ai", JSON.stringify(eigenStuk).slice(0, 300));
  st().zetGegevens({ opdrachtgever_consument: "ja" });
  const dosHer = await dosTool("handover_recompose", { id: dosMcpId });
  assert(dosHer.ok);
  const naHer = st().exemplaren.find((e) => e.id === dosMcpId).oplevering;
  assert.equal(stukVan(naHer, "consumentendossier").toepassing, "ja");
  assert.equal(stukVan(naHer, "elektra-keuring").uitslag, "goedgekeurd");
  assert(naHer.stukken.some((s) => s.titel === "Verslag waterdichtheid kelder"));
  const dosOpen = await dosTool("handover_read", { id: dosMcpId, openOnly: true });
  assert(dosOpen.data.items.every((s) => s.status !== "gecontroleerd" && s.applies !== "nee"));
  assert.equal((await dosTool("handover_status_set", { id: dosMcpId, status: "definitief" })).code, "CONFLICT");
  assert.equal((await roepTool("requirements_context", {})).data.handoverFiles.length, 1);
  ok("MCP: opleverdossier maken, stuk bijwerken en toevoegen, opnieuw samenstellen na een antwoord, vaststellen geweigerd");

  // ── Bestekstool ────────────────────────────────────────────────────────
  const modelEl = (gid, klasse, maten) => ({ globalId: gid, klasse, naam: "", min: [0, 0, -15], max: [1, 1, 6], ...(maten ? { hoeveelheden: maten } : {}) });
  const bestekModel = [modelEl("P1", "IfcPile", { lengte: 15, volume: 1.35 }), modelEl("P2", "IfcPile", { lengte: 14.5, volume: 1.3 }), modelEl("W1", "IfcWall", { oppervlakte: 22.4 })];
  const bestekFeiten = kernApi.feiten(bestekModel, []);
  const bestekCtx = { gegevens: { op_water: "nee", sloop: "nee", bestaande_bouw: "nee", project_naam: "Kade 3" }, feiten: bestekFeiten };
  const bestekDoc = kernApi.samenstellen("bestek", bestekCtx);
  const indeling = kernApi.bestekIndeling(bestekDoc);
  const palenNr = indeling.paragrafen.find((p) => p.component === "p-funderingspalen")?.nummer;
  assert.match(palenNr ?? "", /^\d\d\.\d\d$/, "funderingspalen genummerd");
  const staatB = kernApi.bestekHoeveelheden(bestekDoc, bestekModel);
  const palenPost = staatB.posten.find((p) => p.component === "p-funderingspalen" && p.klasse === "IfcPile");
  assert.deepEqual([palenPost.aantal, palenPost.lengteM, palenPost.volumeM3], [2, 29.5, 2.65]);
  assert(kernApi.bestekVoorstellen(bestekDoc, bestekModel).some((v) => v.veld === "aantal_palen" && v.waarde === "2"));
  const bestekMd = kernApi.bestekMarkdown(bestekDoc, bestekCtx, bestekModel, "Bestek Kade 3");
  assert(bestekMd.startsWith("# Bestek Kade 3") && bestekMd.includes(`### ${palenNr} Funderingspalen`) && bestekMd.includes("## Staat van hoeveelheden"));
  ok(`bestek: ${indeling.paragrafen.length} genummerde paragrafen, staat van hoeveelheden uit het model, aantallen als voorstel, als Markdown`);

  // MCP.
  Object.assign(mcpCtx.omgeving.requirements, { elementen: () => bestekModel, voegMarkdownToe: (n, tekst) => st().voegMarkdownToe(n, { bestandsnaam: "", tekst }) });
  const { BESTEKTOOLS } = await server.ssrLoadModule("/src/mcp/tools/bestek.ts");
  const bestekTool = (naam, args) => BESTEKTOOLS.find((t) => t.name === naam).handler(args, mcpCtx);
  st().nieuwProject();
  st().zetBouwmodel({ ...st().bouwmodel, feiten: bestekFeiten });
  const bestekId = st().voegPlanToe("bestek");
  st().zetPlan(bestekId, bestekDoc);
  const opzet = await bestekTool("specification_outline", { id: bestekId });
  assert(opzet.ok && opzet.data.quantities.some((p) => p.klasse === "IfcPile") && opzet.data.countProposals.length > 0, JSON.stringify(opzet).slice(0, 300));
  const aantallen = await bestekTool("specification_counts_apply", { id: bestekId });
  assert(aantallen.ok && aantallen.data.applied.length > 0);
  const palenNa = st().exemplaren.find((e) => e.id === bestekId).plan.componenten.find((c) => c.id === "p-funderingspalen");
  assert.equal(palenNa.waarden.aantal_palen, "2");
  assert.equal(palenNa.herkomst, "ai");
  const mdBlad = await bestekTool("specification_export_markdown", { id: bestekId });
  assert(mdBlad.ok && st().exemplaren.some((e) => e.id === mdBlad.data.sheet && e.md?.tekst?.includes("Funderingspalen")), JSON.stringify(mdBlad).slice(0, 200));
  assert.equal((await bestekTool("specification_outline", { id: st().exemplaren[0].id === bestekId ? mdBlad.data.sheet : st().exemplaren[0].id })).ok, false, "alleen een bestek");
  ok("MCP: bestek-indeling en staat lezen, aantallen uit het model invullen, als Markdown-blad");

  // Het lint per module: alleen de eigenaar maakt het leeg.
  const { useModuleLint } = await server.ssrLoadModule("/src/store/moduleLint.ts");
  useModuleLint.getState().zet("a", "Bestek", [{ label: "Uitvoer", knoppen: [] }]);
  useModuleLint.getState().zet("b", "Opleverdossier", []);
  useModuleLint.getState().wis("a");
  assert.equal(useModuleLint.getState().titel, "Opleverdossier", "de vorige module wist het lint van de nieuwe niet");
  useModuleLint.getState().wis("b");
  assert.equal(useModuleLint.getState().eigenaar, null);
  ok("lint per module: aanmelden en wissen per eigenaar");

  console.log(`Plannen, bestek, oppervlakten, normen, programma van eisen en opleverdossier: ${stappen} controles geslaagd.`);
} finally {
  await server.close();
  dom.window.close();
}
