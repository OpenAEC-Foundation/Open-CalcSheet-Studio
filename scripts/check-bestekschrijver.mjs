/**
 * De bestekschrijver: de kern als WebAssembly (bepalingen, producten, voorstellen uit het
 * model en de regelgeving, schrijfstand), opslaan en heropenen in IFCX en de MCP-tools.
 *
 * Draaien:  node scripts/check-bestekschrijver.mjs   (na npm run build --workspace=@ifc-calc/core)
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

const el = (gid, klasse, materialen = [], eigenschappen = {}) => ({ globalId: gid, klasse, naam: "", min: [0, 0, 0], max: [1, 1, 3], materialen, eigenschappen });
const model = [
  el("W1", "IfcWall", ["Baksteen rood-bruin", "Spouwisolatie PIR", "Kalkzandsteen"], { IsExternal: "ja", FireRating: "60" }),
  el("W2", "IfcWall", ["Baksteen rood-bruin", "Spouwisolatie PIR", "Kalkzandsteen"], { IsExternal: "ja", FireRating: "60" }),
  { ...el("K1", "IfcWindow", ["Aluminium"], { ThermalTransmittance: "1.4" }), typeNaam: "Kozijn K1 aluminium" },
  { ...el("K2", "IfcWindow", ["Aluminium"], { ThermalTransmittance: "1.4" }), typeNaam: "Kozijn K1 aluminium" },
  el("V1", "IfcSlab", ["Beton C30/37"], { FireRating: "REI 90" }),
];

try {
  const { laadKern, kernApi } = await server.ssrLoadModule("/src/requirements/kern.ts");
  const { useProjectStore } = await server.ssrLoadModule("/src/store/projectStore.ts");
  const bestand = await server.ssrLoadModule("/src/store/projectBestand.ts");
  const { leesPlanDocument, PLAN_BLAD } = await server.ssrLoadModule("/src/store/planBlad.ts");
  await laadKern();
  await new Promise((r) => setTimeout(r, 50));
  const ctx = { gegevens: { project_naam: "Kade 3", bestaande_bouw: "nee" } };

  // ── Kern ─────────────────────────────────────────────────────────────
  let plan = kernApi.samenstellen("bestek", ctx);
  const ja = ["p-metselwerk", "p-kozijnen-kunststof-metaal", "p-vloeren", "p-dakisolatie"];
  plan = { ...plan, componenten: plan.componenten.map((c) => ({ ...c, toepassing: ja.includes(c.id) ? "ja" : "nee" })) };
  const alle = kernApi.bestekBepalingen();
  assert(alle.length >= 15 && alle.every((b) => b.tekst && ["omschrijving", "materialen", "uitvoering", "oplevering"].includes(b.regel)));
  const bijGevel = kernApi.bestekBepalingen(plan, "p-metselwerk").map((b) => b.id);
  assert(bijGevel.includes("monsters") && !bijGevel.includes("inregelen"));
  ok(`${alle.length} aanvullende bepalingen; bij het metselwerk ${bijGevel.length}, zonder inregelen van installaties`);

  let s = kernApi.bestekSchrijfstand(plan, ctx, model);
  assert.equal(s.telling.paragrafen, 4);
  assert(s.paragrafen.every((p) => p.stand === "leeg"));
  const voorstel = (c, v) => s.voorstellen.find((x) => x.component === c && x.veld === v)?.waarde;
  assert.equal(voorstel("p-metselwerk", "steen"), "rood-bruin", "het woord Baksteen staat al voor het veld");
  assert.equal(voorstel("p-metselwerk", "rc_gevel"), "4,7");
  assert.equal(voorstel("p-kozijnen-kunststof-metaal", "kozijnmateriaal"), "aluminium");
  assert.equal(voorstel("p-kozijnen-kunststof-metaal", "aantal_kozijnen"), "2");
  assert.equal(voorstel("p-vloeren", "betonsterkte"), "C30/37");
  assert.equal(voorstel("p-vloeren", "brandwerendheid"), "90");
  assert.equal(voorstel("p-dakisolatie", "rc_dak"), "6,3");
  ok(`schrijfstand: vier lege paragrafen en ${s.voorstellen.length} voorstellen uit model en regelgeving`);

  const uit = kernApi.bestekVoorstellenOvernemen(plan, ctx, model);
  assert.equal(uit.overgenomen, s.voorstellen.length);
  plan = uit.plan;
  plan = kernApi.bestekBepalingZet(plan, "p-metselwerk", "garantie", true, { onderdeel: "het gevelmetselwerk", jaren: "10" });
  plan = kernApi.bestekBepalingZet(plan, "p-metselwerk", "monsters", true, { onderdeel: "de gevelsteen" });
  plan = kernApi.bestekProductZet(plan, "p-metselwerk", { id: "", onderdeel: "gevelsteen", fabrikaat: "Steenfabriek A", type: "Rood bezand", eigenschappen: "waalformaat", gelijkwaardig: true });
  const tekst = kernApi.teksten(plan, ctx).find((t) => t.id === "p-metselwerk").tekst;
  assert.match(tekst, /Materialen: .*Gevelsteen: fabrikaat Steenfabriek A, type Rood bezand, waalformaat, of gelijkwaardig\./);
  assert.match(tekst, /Oplevering: .*Op het gevelmetselwerk geeft de aannemer 10 jaar garantie/);
  assert.match(tekst, /\[Aantal monsters\]/, "een leeg veld van een bepaling blijft zichtbaar");
  s = kernApi.bestekSchrijfstand(plan, ctx, model);
  const metselwerk = s.paragrafen.find((p) => p.component === "p-metselwerk");
  assert.equal(metselwerk.stand, "deels");
  assert(metselwerk.open.some((o) => o.soort === "bepaling" && o.bepaling === "monsters"));
  plan = kernApi.bestekBepalingZet(plan, "p-metselwerk", "monsters", true, { aantal: "" });
  assert.throws(() => kernApi.bestekBepalingZet(plan, "p-metselwerk", "inregelen", true), /hoort niet bij/);
  ok("voorstellen overgenomen; bepalingen en een product staan in de tekst achter hun regel; lege plekken blijven open");

  // ── Opslaan en heropenen ─────────────────────────────────────────────
  const st = () => useProjectStore.getState();
  st().nieuwProject();
  const id = st().voegPlanToe("bestek");
  st().zetPlan(id, plan);
  const tekstBestand = bestand.bouwProjectBestand({ versie: 2, naam: "Bestek", gegevens: st().gegevens, exemplaren: st().exemplaren, rapport: st().rapport, bouwmodel: st().bouwmodel }, null);
  const terug = bestand.leesProjectBestand(tekstBestand, "Bestek.ifcx").exemplaren.find((e) => e.templateId === PLAN_BLAD).plan;
  const c = terug.componenten.find((x) => x.id === "p-metselwerk");
  assert.equal(c.bepalingen.length, 2);
  assert.equal(c.producten[0].fabrikaat, "Steenfabriek A");
  assert.equal(kernApi.teksten(terug, ctx).find((t) => t.id === "p-metselwerk").tekst, tekst.replace("[Aantal monsters]", "[Aantal monsters]"));
  assert.equal(leesPlanDocument({ ...plan, componenten: [{ id: "x", bepalingen: [{ geen: 1 }, { id: "kleur", waarden: { kleur: 7, ok: "ja" } }], producten: [{ id: "p1", fabrikaat: 3 }] }] }).componenten[0].bepalingen[0].waarden.ok, "ja");
  ok("opslaan en heropenen in IFCX: bepalingen en producten blijven, de tekst is gelijk; onleesbare delen vallen weg");

  // ── MCP ───────────────────────────────────────────────────────────────
  const { BESTEKSCHRIJVERTOOLS } = await server.ssrLoadModule("/src/mcp/tools/bestekschrijver.ts");
  const mcpCtx = {
    alleenLezen: false,
    gepauzeerd: false,
    server: { naam: "test", versie: "0", poort: 0 },
    omgeving: {
      stand: () => ({ ...st(), gegevens: ctx.gegevens, stappenTerug: 0, stappenVooruit: 0 }),
      requirements: { laad: laadKern, kern: kernApi, model: () => st().bouwmodel, elementen: () => model, zetPlan: (i, p) => st().zetPlan(i, p) },
    },
  };
  const tool = async (naam, args) => {
    const r = await BESTEKSCHRIJVERTOOLS.find((t) => t.name === naam).handler(args, mcpCtx);
    if (!r.ok) throw new Error(`${naam}: ${JSON.stringify(r)}`);
    return r.data ?? r;
  };
  const stand = await tool("specification_writer_status", { id, openOnly: true });
  assert(stand.paragraphs.some((p) => p.paragraph === "p-metselwerk" && p.open.some((o) => o.clause === "monsters" && o.question)));
  await tool("specification_clause_set", { id, paragraph: "p-metselwerk", clause: "monsters", values: { aantal: "3" } });
  await tool("specification_product_set", { id, paragraph: "p-kozijnen-kunststof-metaal", part: "kozijnen", manufacturer: "Profiel B", type: "Serie 75", properties: "Uw ≤ 1,4 W/m²K" });
  const lijst = await tool("specification_clauses", { id, paragraph: "p-metselwerk" });
  assert(lijst.clauses.find((x) => x.id === "monsters").on);
  const na = st().exemplaren.find((e) => e.id === id).plan;
  assert.equal(na.componenten.find((x) => x.id === "p-metselwerk").herkomst, "ai");
  assert.equal(na.componenten.find((x) => x.id === "p-kozijnen-kunststof-metaal").producten[0].type, "Serie 75");
  const fout = await BESTEKSCHRIJVERTOOLS.find((t) => t.name === "specification_clause_set").handler({ id, paragraph: "p-metselwerk", clause: "bestaat-niet" }, mcpCtx);
  assert.equal(fout.ok, false);
  const toegepast = await tool("specification_proposals_apply", { id });
  assert.equal(toegepast.applied, 0, "alles was al overgenomen");
  ok("MCP: stand met vragen, bepaling en product zetten als voorstel, bepalingen lezen, voorstellen overnemen");

  console.log(`Bestekschrijver: ${stappen} controles geslaagd.`);
} finally {
  await server.close();
  dom.window.close();
}
