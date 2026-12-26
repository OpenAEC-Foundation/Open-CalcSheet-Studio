/**
 * Het energieblad (BENG volgens NTA 8800, maandmethode):
 *
 *   1  de rekenkern als gebouwd pakket (packages/energie/dist) op de drie referentieprojecten
 *      in packages/energie/referentie, met dezelfde toleranties en bekende afwijkingen als de
 *      pakkettests (referenceProjects.test.ts);
 *   2  een bestand van de losse energie-app lezen geeft hetzelfde model en dezelfde uitkomst;
 *   3  opslaan en heropenen in IFCX: het model komt verliesvrij terug en rekent hetzelfde, en
 *      een project zonder energieblad leest nog;
 *   4  zones uit een oppervlakteberekening: per object en functie, ontbrekende hoogte met de
 *      standaardhoogte, bestaande zones en eigen invoer blijven staan;
 *   5  de MCP-tools.
 *
 * Draaien:  node scripts/check-energie.mjs
 * Vereist gebouwde pakketten:  npm run build --workspace=@ifc-calc/core && npm run build --workspace=@openaec/energie
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";
import { JSDOM } from "jsdom";

const energie = await import("../packages/energie/dist/index.js");
const { calculateBENGMonthly, calculateEnergyLabel, calculateBENGLimits, deserializeProject, exportToEnergyExchange, importFromEnergyExchange } = energie;

let stappen = 0;
const ok = (tekst) => {
  stappen++;
  console.log(`  OK  ${tekst}`);
};

// ── 1. De referentieprojecten ───────────────────────────────────────────────
// Toleranties en bekende afwijkingen zoals in packages/energie/src/energy/__tests__/referenceProjects.test.ts.
const TOL = { beng1: 10, beng2: 35, beng3: 12 };
const AFWIJKING = {
  "2786": { beng1: "buiten", label: "anders" },
  "2467": { beng1: 12, oordeel: "anders" },
  "2522": { oordeel: "anders" },
};
const REFERENTIES = ["2786-referentiegebouw-c.oes.json", "2467-referentiewoning-a.oes.json", "2522-referentiewoning-b.oes.json"];
const lees = (bestand) => readFileSync(`packages/energie/referentie/${bestand}`, "utf8");
/** Zoals loadProjectFromJson in het pakket: de vorm met meta en project, opnieuw verpakt. */
const pakketModel = (tekst) => {
  const f = JSON.parse(tekst);
  return deserializeProject(JSON.stringify({ version: f.meta?.version ?? "1.0", type: "open-energy-studio", project: f.project }));
};

const uitkomsten = new Map();
for (const bestand of REFERENTIES) {
  const tekst = lees(bestand);
  const { meta } = JSON.parse(tekst);
  const ref = meta.referenceValues;
  const id = meta.projectNumber;
  const a = AFWIJKING[id] ?? {};
  const project = pakketModel(tekst);
  const u = calculateBENGMonthly(project);
  uitkomsten.set(id, { tekst, project, u });
  const d1 = Math.abs((u.beng1 - ref.beng1) / ref.beng1) * 100;
  const d2 = Math.abs((u.beng2 - ref.beng2) / ref.beng2) * 100;
  const d3 = Math.abs(u.beng3 - ref.beng3);
  if (a.beng1 === "buiten") assert(d1 > TOL.beng1, `${id}: BENG 1 hoort buiten de tolerantie te liggen (${d1.toFixed(1)} %)`);
  else assert(d1 <= (a.beng1 ?? TOL.beng1), `${id}: BENG 1 wijkt ${d1.toFixed(1)} % af`);
  assert(d2 <= TOL.beng2, `${id}: BENG 2 wijkt ${d2.toFixed(1)} % af`);
  assert(d3 <= TOL.beng3, `${id}: BENG 3 wijkt ${d3.toFixed(1)} pp af`);
  const label = calculateEnergyLabel(u.beng2, project.buildingFunction)?.label;
  if (a.label === "anders") assert.notEqual(label, ref.energyLabel, `${id}: label`);
  else assert.equal(label, ref.energyLabel, `${id}: label`);
  assert(Math.abs(u.beng1Limit - calculateBENGLimits(project.buildingFunction, u.formFactor).beng1) < 1e-6, `${id}: grenswaarde BENG 1`);
  assert.equal(u.toJuli.applicable, false, `${id}: TOjuli vrijgesteld`);
  assert.equal(u.toJuli.pass, true, `${id}: TOjuli voldoet`);
  const alles = u.beng1Pass && u.beng2Pass && u.beng3Pass;
  const refAlles = ref.beng1 <= ref.beng1Limit && ref.beng2 <= ref.beng2Limit && ref.beng3 >= ref.beng3Limit;
  if (a.oordeel === "anders") assert.notEqual(alles, refAlles, `${id}: oordeel`);
  else assert.equal(alles, refAlles, `${id}: oordeel`);
  assert.equal(u.monthly.length, 12);
  ok(`${id}: BENG 1 ${u.beng1.toFixed(1)} (ref ${ref.beng1}), BENG 2 ${u.beng2.toFixed(1)} (ref ${ref.beng2}), BENG 3 ${u.beng3.toFixed(1)} % (ref ${ref.beng3}), label ${label}`);
}

const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "http://localhost" });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
const server = await createServer({ root: "packages/desktop", configFile: false, server: { middlewareMode: true }, define: { __LIBRARY_DEV__: '""' } });

try {
  const blad = await server.ssrLoadModule("/src/store/energieBlad.ts");
  const { useProjectStore } = await server.ssrLoadModule("/src/store/projectStore.ts");
  const bestand = await server.ssrLoadModule("/src/store/projectBestand.ts");
  const st = () => useProjectStore.getState();

  // ── 2. Een bestand van de losse app ──────────────────────────────────────
  const { tekst: woningB, project: woningBPakket, u: woningBUitkomst } = uitkomsten.get("2522");
  const gelezen = blad.leesEnergieBestand(woningB);
  assert.deepEqual(calculateBENGMonthly(gelezen), woningBUitkomst);
  // Het bestand zoals de losse app het opslaat (serializeProject) leest ook.
  const opgeslagen = JSON.stringify(blad.energieVoorBestand(woningBPakket));
  assert.equal(JSON.parse(opgeslagen).type, "open-energy-studio");
  assert.deepEqual(JSON.parse(JSON.stringify(blad.leesEnergieBestand(opgeslagen))), JSON.parse(JSON.stringify(woningBPakket)));
  assert.throws(() => blad.leesEnergieBestand('{"type":"iets-anders","project":{}}'), /Invalid file format/);
  assert.equal(blad.leesEnergieModel({ geen: "model" }).zones.length, 0, "onleesbaar wordt een leeg model");
  // Een uitwisselingsbestand heen en terug houdt de zones.
  const zip = exportToEnergyExchange(gelezen, woningBUitkomst);
  assert.equal(importFromEnergyExchange(zip).project.zones.length, gelezen.zones.length);
  ok(`bestand van de losse app (.oes.json en het voorbeeldformaat) gelezen: ${gelezen.zones.length} zone(s), dezelfde uitkomst; uitwisselingsbestand heen en terug`);

  // ── 3. IFCX heen en terug ────────────────────────────────────────────────
  st().nieuwProject();
  const id = st().voegEnergieToe(undefined, gelezen);
  assert.equal(st().exemplaren.find((e) => e.id === id).naam, gelezen.name);
  const payload = () => ({ versie: 2, naam: "Energie", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel });
  const json = bestand.bouwProjectBestand(payload(), null);
  const knoop = JSON.parse(json).data.find((k) => k.attributes?.["openaec::calcsheet::blad::energie"]);
  assert.equal(knoop?.attributes["openaec::calcsheet::blad"].soort, "energie");
  assert.equal(knoop.attributes["openaec::calcsheet::blad::energie"].type, "open-energy-studio");
  assert("openaec::calcsheet::blad::energie" in (JSON.parse(json).schemas ?? {}), "het schema van het energieblad staat in het bestand");
  const terug = bestand.leesProjectBestand(json, "Energie.ifcx").exemplaren.find((e) => e.templateId === blad.ENERGIE_BLAD);
  assert.deepEqual(JSON.parse(JSON.stringify(terug.energie)), JSON.parse(JSON.stringify(gelezen)), "het model komt verliesvrij terug");
  assert.deepEqual(calculateBENGMonthly(terug.energie), woningBUitkomst, "en rekent hetzelfde");
  // Nog een keer: het tweede bestand is gelijk aan het eerste.
  st().nieuwProject();
  st().voegEnergieToe(terug.naam, terug.energie);
  const tweede = bestand.bouwProjectBestand(payload(), null);
  assert.deepEqual(JSON.parse(tweede).data.find((k) => k.attributes?.["openaec::calcsheet::blad::energie"]).attributes["openaec::calcsheet::blad::energie"], knoop.attributes["openaec::calcsheet::blad::energie"]);
  // Een project zonder energieblad leest nog.
  st().nieuwProject();
  st().voegOppervlakteToe();
  const zonder = bestand.leesProjectBestand(bestand.bouwProjectBestand(payload(), null), "Zonder.ifcx");
  assert(!zonder.exemplaren.some((e) => e.templateId === blad.ENERGIE_BLAD));
  // Een leeg blad: een leeg model, nog niet te berekenen of zonder eisen.
  st().nieuwProject();
  const leeg = st().voegEnergieToe();
  assert.equal(st().exemplaren.find((e) => e.id === leeg).energie.zones.length, 0);
  ok("IFCX: opslaan en heropenen geeft hetzelfde model en dezelfde BENG-uitkomst; een project zonder energieblad leest nog");

  // ── 4. Zones uit de oppervlakteberekening ────────────────────────────────
  const ruimte = (rid, object, functie, categorie, m2, hoogte, laag = 0) => ({
    id: rid, naam: rid, bouwlaag: "00", functie, object, categorie, oppervlakteM2: m2, laagM2: laag, bron: "handmatig", eigen: [], ...(hoogte ? { hoogteM: hoogte } : {}),
  });
  const opp = {
    ruimten: [
      ruimte("woon", "Woning 1", "woonfunctie", "verblijf", 30, 2.7),
      ruimte("slk", "Woning 1", "woonfunctie", "verblijf", 12, 2.7, 2),
      ruimte("hal", "Woning 1", "woonfunctie", "verkeer", 8, null),
      ruimte("balkon", "Woning 1", "woonfunctie", "buitenruimte", 6, 2.5),
      ruimte("kantoor", "Kantoor", "kantoorfunctie", "verblijf", 40, 3),
    ],
    bouwlagen: [],
    status: "concept",
    revisies: [],
  };
  const model = { ...blad.leegEnergieModel("Zones"), zones: [{ id: "z1", name: "Woning 1 · woonfunctie", floorArea: 1, volume: 1, height: 1, surfaces: [{ id: "s1", name: "Eigen gevel", type: "wall", area: 20, orientation: "S", constructionId: "", zoneId: "z1", windows: [] }], thermalBridges: [], airTightness: { qv10: 0.6 } }] };
  const voorstel = blad.zonesUitOppervlakte(opp, model);
  assert.equal(voorstel.voorstellen.length, 2);
  assert.equal(voorstel.zonderHoogte, 1);
  const woning = voorstel.voorstellen.find((v) => v.object === "Woning 1");
  assert.equal(woning.floorArea, 48, "GO: 30 + (12 - 2) + 8; het balkon telt niet");
  assert.equal(woning.volume, Math.round((30 * 2.7 + 12 * 2.7 + 8 * 2.6) * 100) / 100, "volume: oppervlakte × hoogte, de hal met 2,6 m");
  assert.equal(woning.bestaand, "z1");
  const metGo = blad.zonesUitOppervlakte(opp, model, { go: new Map([["woon", 29], ["slk", 9], ["hal", 8]]), standaardHoogteM: 2.4 });
  assert.equal(metGo.voorstellen.find((v) => v.object === "Woning 1").floorArea, 46, "met de GO van de oppervlakteberekening");
  assert.equal(metGo.voorstellen.find((v) => v.object === "Woning 1").volume, Math.round((30 * 2.7 + 12 * 2.7 + 8 * 2.4) * 100) / 100);
  const alleen = blad.pasZonesToe(model, voorstel.voorstellen);
  assert.deepEqual(alleen.toegevoegd, ["Kantoor · kantoorfunctie"]);
  assert.deepEqual(alleen.ongemoeid, ["Woning 1 · woonfunctie"]);
  assert.deepEqual(alleen.project.zones[0], model.zones[0], "de bestaande zone blijft zoals hij was");
  const bij = blad.pasZonesToe(model, voorstel.voorstellen, ["Woning 1 · woonfunctie"]);
  const z1 = bij.project.zones.find((z) => z.id === "z1");
  assert.equal(z1.floorArea, 48);
  assert.equal(z1.surfaces[0].name, "Eigen gevel", "bijwerken laat de vlakken staan");
  assert.equal(z1.airTightness.qv10, 0.6);
  ok("zones uit de oppervlakteberekening: per object en functie, GO en volume, ontbrekende hoogte met de standaard, bestaande zones alleen na bevestiging bijgewerkt");

  // ── 5. MCP ────────────────────────────────────────────────────────────────
  const { ENERGIETOOLS } = await server.ssrLoadModule("/src/mcp/tools/energie.ts");
  const { MCP_TOOLS } = await server.ssrLoadModule("/src/mcp/tools.ts");
  const { laadKern, kernApi } = await server.ssrLoadModule("/src/requirements/kern.ts");
  const namen = ["energy_create", "energy_read", "energy_set", "energy_calculate", "energy_zones_from_areas"];
  assert(namen.every((n) => MCP_TOOLS.some((t) => t.name === n)));
  st().nieuwProject();
  const oppBlad = st().voegOppervlakteToe();
  st().zetOppervlakte(oppBlad, opp);
  const ctx = {
    alleenLezen: false,
    gepauzeerd: false,
    server: { naam: "test", versie: "0", poort: 0 },
    omgeving: {
      stand: () => ({ ...st(), stappenTerug: 0, stappenVooruit: 0 }),
      requirements: {
        laad: laadKern,
        kern: kernApi,
        normpakket: () => undefined,
        voegEnergieToe: (n, m) => st().voegEnergieToe(n, m),
        zetEnergie: (i, m) => st().zetEnergie(i, m),
      },
    },
  };
  const tool = async (naam, args) => {
    const r = await ENERGIETOOLS.find((x) => x.name === naam).handler(args, ctx);
    if (!r.ok) throw new Error(`${naam}: ${JSON.stringify(r)}`);
    return r.data;
  };
  const nieuw = await tool("energy_create", { sheetName: "BENG woning", ...JSON.parse(JSON.stringify(gelezen)) });
  assert.equal(nieuw.beng.beng1.value, Math.round(woningBUitkomst.beng1 * 10) / 10);
  const gelezenMcp = await tool("energy_read", { id: nieuw.id });
  assert.equal(gelezenMcp.model.zones.length, gelezen.zones.length);
  const berekend = await tool("energy_calculate", { id: nieuw.id });
  assert.equal(berekend.monthlyKWh.length, 12);
  assert.equal(berekend.energyLabel, calculateEnergyLabel(woningBUitkomst.beng2, gelezen.buildingFunction)?.label);
  assert.equal(berekend.toJuli.applicable, false);
  const kantoor = await tool("energy_set", { id: nieuw.id, buildingFunction: "office", city: "Utrecht" });
  assert.equal(st().exemplaren.find((e) => e.id === nieuw.id).energie.buildingFunction, "office");
  assert.equal(st().exemplaren.find((e) => e.id === nieuw.id).energie.zones.length, gelezen.zones.length, "een deel zetten laat de rest staan");
  assert.notEqual(kantoor.beng.beng2.limit, nieuw.beng.beng2.limit, "andere functie, andere grenswaarde");
  const fout = await ENERGIETOOLS.find((x) => x.name === "energy_set").handler({ id: nieuw.id, buildingFunction: "kasteel" }, ctx);
  assert.equal(fout.code, "VALIDATION");
  const leegMcp = await tool("energy_create", {});
  const proef = await tool("energy_zones_from_areas", { id: leegMcp.id, dryRun: true });
  assert.equal(proef.proposal.length, 2);
  assert.equal(proef.warnings.length, 1, "een melding over de ontbrekende hoogte");
  assert.equal(st().exemplaren.find((e) => e.id === leegMcp.id).energie.zones.length, 0, "dryRun wijzigt niets");
  const zones = await tool("energy_zones_from_areas", { id: leegMcp.id, defaultHeightM: 2.5 });
  assert.equal(zones.added.length, 2);
  assert.equal(st().exemplaren.find((e) => e.id === leegMcp.id).energie.zones.find((z) => z.name.startsWith("Woning")).volume, Math.round((30 * 2.7 + 12 * 2.7 + 8 * 2.5) * 100) / 100);
  const nogmaals = await tool("energy_zones_from_areas", { id: leegMcp.id });
  assert.equal(nogmaals.added.length, 0);
  assert.equal(nogmaals.unchanged.length, 2, "een tweede keer voegt niets dubbel toe");
  ok("MCP: energieblad maken met een model, lezen, deels zetten, berekenen met BENG en label, zones uit de oppervlakteberekening");

  console.log(`Energieblad: ${stappen} controles geslaagd.`);
} finally {
  await server.close();
  dom.window.close();
}
