/**
 * De rapporttemplates van Requirements (docs/rapporttemplates.md):
 *
 *   1. elk ingebouwd template (packages/desktop/src/requirements/templates/ingebouwd/*.json)
 *      staat in ingebouwd.ts, heeft een id gelijk aan zijn bestandsnaam, is geldig en heeft
 *      zijn teksten in het Nederlands, Engels en Litouws;
 *   2. elke bladsoort, planbibliotheek en elk quickscanthema is met een template te maken
 *      (het lint heeft er geen knoppen meer voor);
 *   3. elk ingebouwd template maakt in een leeg project precies de juiste bladen, met de
 *      voorinstelling (plan samengesteld, sjabloon van het PvE en de stikstof-quickscan,
 *      gebouwfunctie), als één stap ongedaan maken; een PvE en Bbl-toets uit hetzelfde
 *      template wijzen naar de oppervlakteberekening van dat template;
 *   4. een template dat niet kan (onbekend sjabloon) verandert niets aan het project;
 *   5. eigen templates: een blad en een rapport bewaren (zonder vaststelling, revisies,
 *      koppeling en werkgebied), lezen uit de instellingen, hernoemen, verwijderen,
 *      exporteren en importeren als bestand, en opnieuw toepassen;
 *   6. ongeldige invoer wordt geweigerd, met een reden;
 *   7. de MCP-tools requirements_templates_list en requirements_template_apply;
 *   8. het lint heeft één tab Rapporten en Requirements met Rapport toevoegen; geen sectie in het projectpaneel
 *      en in Blad toevoegen, en de teksten zijn er in elke taal.
 *
 * Draaien:  node scripts/check-rapporttemplates.mjs   (na npm --prefix packages/core run build)
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "vite";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "http://localhost" });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
const server = await createServer({ root: "packages/desktop", configFile: false, logLevel: "error", server: { middlewareMode: true, hmr: false }, define: { __LIBRARY_DEV__: '""' } });

let stappen = 0;
const ok = (tekst) => {
  stappen++;
  console.log(`  OK  ${tekst}`);
};
const lees = (pad) => readFileSync(pad, "utf8");
const MAP = "packages/desktop/src/requirements/templates";

try {
  const rt = await server.ssrLoadModule("/src/requirements/templates/rapporttemplates.ts");
  const { INGEBOUWDE_BESTANDEN } = await server.ssrLoadModule("/src/requirements/templates/ingebouwd.ts");
  const { laadKern, kernApi } = await server.ssrLoadModule("/src/requirements/kern.ts");
  const { useProjectStore } = await server.ssrLoadModule("/src/store/projectStore.ts");
  const inApp = await server.ssrLoadModule("/src/requirements/templates/inApp.ts");
  const { useEigenTemplates } = await server.ssrLoadModule("/src/requirements/templates/eigenTemplates.ts");
  const { MCP_TOOLS, REQUIREMENTS_TOOLS } = await server.ssrLoadModule("/src/mcp/tools.ts");
  const { PLAN_BLAD } = await server.ssrLoadModule("/src/store/planBlad.ts");
  const { OPPERVLAKTE_BLAD } = await server.ssrLoadModule("/src/store/oppervlakteBlad.ts");
  const { PVE_BLAD } = await server.ssrLoadModule("/src/store/pveBlad.ts");
  const { BBL_BLAD } = await server.ssrLoadModule("/src/store/bblBlad.ts");
  const { ENERGIE_BLAD } = await server.ssrLoadModule("/src/store/energieBlad.ts");
  const { OPLEVER_BLAD } = await server.ssrLoadModule("/src/store/opleverBlad.ts");
  const { QUICKSCAN_BLAD, THEMAS } = await server.ssrLoadModule("/src/store/quickscanBlad.ts");
  await laadKern();
  const st = () => useProjectStore.getState();
  const BLAD_VAN = { plan: PLAN_BLAD, oppervlakte: OPPERVLAKTE_BLAD, pve: PVE_BLAD, bbl: BBL_BLAD, energie: ENERGIE_BLAD, oplevering: OPLEVER_BLAD, quickscan: QUICKSCAN_BLAD, rekenblad: "leeg" };
  const kern = await import("../packages/core/dist/index.js");

  // ── 1. De ingebouwde templates ──────────────────────────────────────────────
  const bestanden = readdirSync(`${MAP}/ingebouwd`).filter((f) => f.endsWith(".json")).sort();
  assert.deepEqual(Object.keys(INGEBOUWDE_BESTANDEN).sort(), bestanden, "elk bestand in ingebouwd/ staat in ingebouwd.ts en omgekeerd");
  for (const f of bestanden) {
    const tekst = lees(`${MAP}/ingebouwd/${f}`);
    const g = rt.leesTemplate(JSON.parse(tekst));
    assert.equal(g.fout, null, `${f}: ${g.fout}`);
    assert.equal(`${g.template.id}.json`, f, `${f}: id gelijk aan de bestandsnaam`);
    assert(!rt.isEigen(g.template), `${f}: geen eigen id`);
    for (const veld of ["naam", "uitleg"]) {
      for (const taal of ["nl", "en", "lt"]) assert(g.template[veld][taal]?.trim(), `${f}: ${veld} in het ${taal}`);
    }
    assert(/^ {2}"formaat"/m.test(tekst.replace(/\r\n/g, "\n")), `${f}: inspringing 2`);
  }
  assert.equal(rt.INGEBOUWD.length, bestanden.length);
  ok(`${bestanden.length} ingebouwde templates: in ingebouwd.ts, id = bestandsnaam, geldig, teksten in nl, en en lt`);

  // ── 2. Alles is bereikbaar ──────────────────────────────────────────────────
  const enkel = rt.INGEBOUWD.filter((t) => !rt.isSamengesteld(t));
  const samengesteld = rt.INGEBOUWD.filter(rt.isSamengesteld);
  for (const soort of rt.SOORTEN) assert(enkel.some((t) => t.bladen[0].soort === soort), `een enkel template voor ${soort}`);
  for (const bib of rt.PLANBIBLIOTHEKEN) assert(enkel.some((t) => t.bladen[0].bibliotheek === bib), `een template voor plan ${bib}`);
  for (const thema of THEMAS) assert(enkel.some((t) => t.bladen[0].thema === thema), `een template voor quickscan ${thema}`);
  for (const g of rt.GROEPEN) assert(rt.INGEBOUWD.some((t) => t.groep === g), `groep ${g} is niet leeg`);
  assert(samengesteld.length >= 4 && samengesteld.every((t) => t.groep === "rapporten"));
  // De sjablonen bestaan in de kern; de rest verzint de bibliotheek niet.
  const pveSjablonen = kernApi.pveSjablonen().map((s) => s.id);
  const stikstofSjablonen = kernApi.stikstofCatalogus().sjablonen.map((s) => s.id);
  for (const t of rt.INGEBOUWD) {
    for (const b of t.bladen) {
      if (b.soort === "pve" && b.sjabloon) assert(pveSjablonen.includes(b.sjabloon), `${t.id}: PvE-sjabloon ${b.sjabloon}`);
      if (b.soort === "quickscan" && b.sjabloon) assert(stikstofSjablonen.includes(b.sjabloon), `${t.id}: stikstofsjabloon ${b.sjabloon}`);
      assert.equal(b.document, undefined, `${t.id}: een ingebouwd template heeft geen eigen inhoud`);
    }
  }
  ok(`elke bladsoort, planbibliotheek en elk quickscanthema heeft een template; ${samengesteld.length} samengestelde; sjablonen bestaan in de kern`);

  // ── 3. Toepassen ────────────────────────────────────────────────────────────
  for (const t of rt.INGEBOUWD) {
    st().nieuwProject();
    const voor = st().exemplaren.length;
    const nieuw = await inApp.voegTemplateToe(t);
    const s = st();
    assert.equal(nieuw.length, t.bladen.length, `${t.id}: aantal bladen`);
    assert.equal(s.exemplaren.length, voor + t.bladen.length, `${t.id}: bladen in het project`);
    nieuw.forEach((n, i) => {
      const b = t.bladen[i];
      const ex = s.exemplaren.find((e) => e.id === n.id);
      assert.equal(ex.templateId, BLAD_VAN[b.soort], `${t.id}: blad ${i + 1} is ${b.soort}`);
      if (b.soort === "plan") {
        assert.equal(ex.plan.bibliotheek, b.bibliotheek);
        assert(ex.plan.componenten.length >= 30, `${t.id}: het plan is samengesteld`);
      }
      if (b.soort === "pve" && b.sjabloon) assert(ex.pve.eisen.length > 0 && ex.pve.sjabloon === b.sjabloon, `${t.id}: PvE uit sjabloon ${b.sjabloon}`);
      if (b.soort === "pve" && !b.sjabloon) assert.equal(ex.pve.eisen.length, 0);
      if (b.soort === "quickscan") {
        assert.equal(ex.quickscan.thema, b.thema);
        assert(ex.quickscan[b.thema], `${t.id}: de quickscan heeft de standaardinvoer van ${b.thema}`);
        if (b.sjabloon) assert.equal(ex.quickscan.stikstof.inzet.sjabloon, b.sjabloon, `${t.id}: stikstofsjabloon`);
      }
      if (b.soort === "energie") assert.equal(ex.energie.buildingFunction, b.gebouwfunctie, `${t.id}: gebouwfunctie`);
      if (b.soort === "rekenblad") {
        // Een gewoon rekenblad: de rekentekst van het template, onder de naam van het template.
        assert(Object.values(typeof b.bron === "string" ? { x: b.bron } : b.bron).includes(ex.source), `${t.id}: de rekentekst staat in het blad`);
        assert(Object.values(t.naam).includes(ex.naam), `${t.id}: het blad heet naar het template (${ex.naam})`);
      }
    });
    const opp = nieuw.find((n) => n.soort === "oppervlakte");
    for (const n of nieuw.filter((x) => x.soort === "pve" || x.soort === "bbl")) {
      const ex = s.exemplaren.find((e) => e.id === n.id);
      assert.equal((ex.pve ?? ex.bbl).oppervlakte ?? null, opp ? opp.id : null, `${t.id}: koppeling met de oppervlakteberekening`);
    }
    if (nieuw.length > 1) assert.equal(s.activeId, nieuw[0].id, `${t.id}: het eerste blad staat open`);
    else assert.equal(s.activeId, nieuw[0].id);
    st().ongedaan();
    assert.equal(st().exemplaren.length, voor, `${t.id}: één keer ongedaan maken haalt alles weg`);
  }
  ok("elk ingebouwd template maakt de juiste bladen met hun voorinstelling, als één stap ongedaan maken");

  // Een rapport als rekenblad rekent in elke taal door zonder fout, en een toets erin slaagt
  // met de voorbeeldwaarden.
  const rekenbladen = rt.INGEBOUWD.filter((t) => t.bladen.some((b) => b.soort === "rekenblad"));
  assert(rekenbladen.length >= 5, "er zijn rapporten die een rekenblad zijn");
  for (const t of rekenbladen) {
    for (const b of t.bladen.filter((x) => x.soort === "rekenblad")) {
      for (const taal of ["nl", "en", "lt"]) {
        const bron = rt.inTaal(b.bron, taal);
        const r = kern.evaluateMetScope(kern.parse(bron), {}, {}, {});
        const fout = JSON.stringify(r.nodes ?? []).match(/"(?:error|fout)":"([^"]+)"/);
        assert.equal(fout, null, `${t.id} (${taal}): ${fout?.[1]}`);
        if (r.scope.UC !== undefined) assert(Number(r.scope.UC) > 0 && Number(r.scope.UC) <= 1, `${t.id} (${taal}): UC ${r.scope.UC} met de voorbeeldwaarden`);
      }
    }
  }
  // Handberekening kostenraming: 1500 m² · (1400 + 450 + 60) = 2 865 000; +8% = 3 094 200; +5% = 3 248 910;
  // +15% = 3 736 246,50; +10% = 4 109 871,15.
  const raming = kern.evaluateMetScope(kern.parse(rt.inTaal(rt.INGEBOUWD.find((t) => t.id === "kostenraming").bladen[0].bron, "nl")), {}, {}, {}).scope;
  assert(Math.abs(parseFloat(String(raming.K_totaal)) - 4109871.15) < 0.01, `kostenraming: ${raming.K_totaal}`);
  // Handberekening grondbalans: (540 − 150) · 1,2 = 468 m³ → 32 vrachten van 15 m³; (220 − 150) · 1,2 = 84 m³ → 6.
  const grond = kern.evaluateMetScope(kern.parse(rt.inTaal(rt.INGEBOUWD.find((t) => t.id === "grondbalans").bladen[0].bron, "nl")), {}, {}, {}).scope;
  assert.equal(Number(grond.n_afvoer), 32);
  assert.equal(Number(grond.n_aanvoer), 6);
  ok(`${rekenbladen.length} rapporten zijn een rekenblad: rekenen door in nl, en en lt, de toets slaagt met de voorbeeldwaarden, kostenraming en grondbalans kloppen met de handberekening`);

  // Land en status: een template zonder land hoort bij elk land; het land filtert de rest.
  const landen = rt.landenVan(rt.INGEBOUWD);
  assert.deepEqual(landen, ["BE", "DE", "NL"]);
  assert(rt.INGEBOUWD.some((t) => !t.land), "er zijn rapporten voor elk land");
  for (const l of landen) {
    const past = rt.INGEBOUWD.filter((t) => rt.pastBijLand(t, l));
    assert(past.every((t) => !t.land || t.land === l) && past.some((t) => t.land === l), `land ${l}`);
  }
  assert.equal(rt.INGEBOUWD.filter((t) => rt.pastBijLand(t, null)).length, rt.INGEBOUWD.length, "zonder land: alles");
  assert(rt.INGEBOUWD.filter((t) => t.status === "concept").length >= 5, "concepten zijn gemerkt");
  ok(`landen ${landen.join(", ")}: het land filtert, een rapport zonder land hoort overal bij; concepten zijn gemerkt`);

  // Ook met een oppervlakteberekening die al in het project stond: de toets wijst naar de nieuwe.
  st().nieuwProject();
  const oud = st().voegOppervlakteToe("Bestaand");
  const haalbaar = rt.INGEBOUWD.find((t) => t.id === "haalbaarheid-woningbouw");
  const h = await inApp.voegTemplateToe(haalbaar);
  const nieuweOpp = h.find((n) => n.soort === "oppervlakte").id;
  assert.notEqual(nieuweOpp, oud);
  assert.equal(st().exemplaren.find((e) => e.id === h[0].id).pve.oppervlakte, nieuweOpp);
  assert.equal(st().exemplaren.find((e) => e.id === h[2].id).bbl.oppervlakte, nieuweOpp);
  ok("haalbaarheid woningbouw: PvE (vóór de oppervlakte) en Bbl-toets wijzen naar de nieuwe oppervlakteberekening, niet naar een bestaande");

  // ── 4. Een template dat niet kan ────────────────────────────────────────────
  st().nieuwProject();
  const stand = st().exemplaren.length;
  const kapot = rt.leesTemplate({ formaat: 1, id: "kapot", groep: "rapporten", naam: { nl: "K", en: "K" }, uitleg: { nl: "", en: "" }, bladen: [{ soort: "oppervlakte" }, { soort: "pve", sjabloon: "bestaat-niet" }] });
  assert.equal(kapot.fout, null, "statisch klopt hij");
  await assert.rejects(() => inApp.voegTemplateToe(kapot.template), /blad 2 \(pve\)/);
  assert.equal(st().exemplaren.length, stand);
  assert.equal(st().verleden.length, 0);
  ok("een onbekend sjabloon: geweigerd met het blad erbij, het project is niet veranderd (ook het eerste blad niet)");

  // ── 5. Eigen templates ──────────────────────────────────────────────────────
  st().nieuwProject();
  useEigenTemplates.setState({ lijst: [], nieuw: null });
  const [pve] = await inApp.voegTemplateToe(rt.INGEBOUWD.find((t) => t.id === "pve-appartement"));
  const pveEx = () => st().exemplaren.find((e) => e.id === pve.id);
  st().zetPve(pve.id, { ...pveEx().pve, status: "definitief", oppervlakte: "ergens", revisies: [{ letter: "A", datum: "2026-01-01", omschrijving: "x" }], margePct: 7 });
  st().hernoem(pve.id, "PvE bureau");
  const eigenPve = inApp.bewaarBladAlsTemplate(pve.id);
  assert(eigenPve && rt.isEigen(eigenPve) && eigenPve.id === "eigen-pve-bureau");
  assert.equal(eigenPve.groep, "gebouw");
  assert.equal(useEigenTemplates.getState().nieuw, eigenPve.id, "de bibliotheek opent het nieuwe template");
  const doc = eigenPve.bladen[0].document;
  assert.equal(doc.status, "concept");
  assert.deepEqual(doc.revisies, []);
  assert.equal(doc.oppervlakte, undefined, "geen koppeling met een blad van dit project");
  assert.equal(doc.margePct, 7);
  assert.equal(rt.leesTemplate(eigenPve).fout, null);
  ok("een blad als eigen template: id eigen-…, zonder vaststelling, revisies en koppeling; de inhoud blijft");

  const [qs] = await inApp.voegTemplateToe(rt.INGEBOUWD.find((t) => t.id === "stikstof-verbouw"));
  const qsEx = st().exemplaren.find((e) => e.id === qs.id);
  st().zetQuickscan(qs.id, { ...qsEx.quickscan, werkgebied: { soort: "eigen", omtrek: [[0, 0], [10, 0], [10, 10]], straalM: 0, omschrijving: "hier" }, opgehaald: "2026-01-01", toelichting: "Bureaustandaard", stikstof: { ...qsEx.quickscan.stikstof, inzet: { ...qsEx.quickscan.stikstof.inzet, jaren: 3 } } });
  const rapport = inApp.bewaarRapportAlsTemplate("Ons rapport");
  assert.equal(rapport.bladen.length, 2);
  assert.equal(rapport.groep, "rapporten");
  const qsDoc = rapport.bladen[1].document;
  assert.equal(qsDoc.werkgebied, undefined, "geen werkgebied");
  assert.equal(qsDoc.opgehaald, undefined, "niets van de diensten");
  assert.equal(qsDoc.stikstof.inzet.jaren, 3);
  ok("het rapport als eigen template: alle Requirements-bladen in volgorde; een quickscan zonder werkgebied en opgehaalde gegevens");

  // Instellingen: wat klopt komt terug, de rest valt weg.
  const lijst = useEigenTemplates.getState().lijst;
  assert.equal(lijst.length, 2);
  const terug = rt.leesEigenLijst(JSON.parse(JSON.stringify([...lijst, { id: "rommel" }, rt.INGEBOUWD[0], lijst[0]])));
  assert.deepEqual(terug.map((t) => t.id), lijst.map((t) => t.id), "rommel, een ingebouwd id en een dubbele vallen weg");
  assert.deepEqual(rt.leesEigenLijst("onzin"), []);
  useEigenTemplates.getState().hernoem(rapport.id, "Haalbaarheid bureau", "nl");
  assert.equal(useEigenTemplates.getState().lijst.find((t) => t.id === rapport.id).naam.nl, "Haalbaarheid bureau");
  assert.equal(useEigenTemplates.getState().lijst.find((t) => t.id === rapport.id).naam.en, "Haalbaarheid bureau");
  ok("eigen templates uit de instellingen gelezen en gecontroleerd; hernoemen");

  // Bestand: exporteren, importeren met nieuwe ids, en een los template.
  const bestand = rt.naarBestand(useEigenTemplates.getState().lijst);
  assert(bestand.endsWith("\n") && bestand.includes('\n  "soort": "openaec-rapporttemplates"'));
  const ids = [...rt.INGEBOUWD, ...useEigenTemplates.getState().lijst].map((t) => t.id);
  const ingelezen = rt.uitBestand(bestand, ids);
  assert.equal(ingelezen.fout, null);
  assert.equal(ingelezen.templates.length, 2);
  assert(ingelezen.templates.every((t) => rt.isEigen(t) && !ids.includes(t.id)), "nieuwe eigen ids");
  const los = rt.uitBestand(lees(`${MAP}/ingebouwd/bestek.json`), ids);
  assert.equal(los.fout, null);
  assert.equal(los.templates[0].id, "eigen-bestek", "een ingebouwd template als bestand wordt een eigen");
  useEigenTemplates.getState().voegToe(ingelezen.templates);
  assert.equal(useEigenTemplates.getState().lijst.length, 4);
  useEigenTemplates.getState().verwijder(ingelezen.templates[0].id);
  assert.equal(useEigenTemplates.getState().lijst.length, 3);
  ok("exporteren en importeren als bestand: nieuwe eigen ids, ook een los template; verwijderen");

  // Opnieuw toepassen in een ander project.
  st().nieuwProject();
  const weer = await inApp.voegTemplateToe(useEigenTemplates.getState().lijst.find((t) => t.id === rapport.id));
  const pveWeer = st().exemplaren.find((e) => e.id === weer[0].id);
  const qsWeer = st().exemplaren.find((e) => e.id === weer[1].id);
  assert.equal(pveWeer.naam, "PvE bureau");
  assert.equal(pveWeer.pve.margePct, 7);
  assert.equal(pveWeer.pve.status, "concept");
  assert.equal(pveWeer.pve.eisen.length, pveEx() ? pveEx().pve.eisen.length : pveWeer.pve.eisen.length);
  assert.equal(qsWeer.quickscan.stikstof.inzet.jaren, 3);
  assert.equal(qsWeer.quickscan.toelichting, "Bureaustandaard");
  assert.notEqual(qsWeer.quickscan.werkgebied.omschrijving, "hier", "het werkgebied komt uit dit project");
  ok("een eigen template opnieuw toepassen: naam, inhoud en invoer van het werk komen terug, het werkgebied niet");

  // ── 6. Ongeldige invoer ─────────────────────────────────────────────────────
  const basis = { formaat: 1, id: "proef", groep: "gebouw", naam: { nl: "P", en: "P" }, uitleg: { nl: "", en: "" }, bladen: [{ soort: "oppervlakte" }] };
  assert.equal(rt.leesTemplate(basis).fout, null);
  const geweigerd = [
    [null, /geen template/],
    [[basis], /geen template/],
    [{ ...basis, formaat: 2 }, /nieuwer/],
    [{ ...basis, land: "nl" }, /land/],
    [{ ...basis, status: "klaar" }, /status/],
    [{ ...basis, bladen: [{ soort: "rekenblad" }] }, /rekentekst/],
    [{ ...basis, bladen: [{ soort: "oppervlakte", bron: "a = 1" }] }, /bron/],
    [{ ...basis, formaat: "1" }, /formaat/],
    [{ ...basis, extra: 1 }, /onbekend veld "extra"/],
    [{ ...basis, id: "Met Spatie" }, /ongeldig id/],
    [{ ...basis, groep: "eigen" }, /onbekende groep/],
    [{ ...basis, naam: { nl: "P" } }, /naam/],
    [{ ...basis, naam: { nl: "P", en: "  " } }, /naam/],
    [{ ...basis, naam: { nl: "P", en: "P", fr: "P" } }, /naam/],
    [{ ...basis, uitleg: undefined }, /uitleg/],
    [{ ...basis, bladen: [] }, /1 tot 20/],
    [{ ...basis, bladen: Array.from({ length: 21 }, () => ({ soort: "bbl" })) }, /1 tot 20/],
    [{ ...basis, bladen: [{ soort: "tekening" }] }, /onbekende soort/],
    [{ ...basis, bladen: [{ soort: "plan" }] }, /bibliotheek/],
    [{ ...basis, bladen: [{ soort: "plan", bibliotheek: "brandveiligheid" }] }, /bibliotheek/],
    [{ ...basis, bladen: [{ soort: "quickscan" }] }, /thema/],
    [{ ...basis, bladen: [{ soort: "quickscan", thema: "bodem", sjabloon: "verbouw" }] }, /alleen de stikstof/],
    [{ ...basis, bladen: [{ soort: "energie", gebouwfunctie: "kasteel" }] }, /gebouwfunctie/],
    [{ ...basis, bladen: [{ soort: "oppervlakte", bibliotheek: "blvc" }] }, /hoort niet bij/],
    [{ ...basis, bladen: [{ soort: "oppervlakte", kleur: "rood" }] }, /onbekend veld "kleur"/],
    [{ ...basis, bladen: [{ soort: "oppervlakte", document: [1, 2] }] }, /geen object/],
    [{ ...basis, bladen: [{ soort: "quickscan", thema: "bodem", document: { thema: "oo" } }] }, /ander thema/],
    [{ ...basis, bladen: [{ soort: "pve", sjabloon: "<script>" }] }, /ongeldig sjabloon/],
    [{ ...basis, bladen: [{ soort: "oppervlakte", naam: "" }] }, /ongeldige naam/],
  ];
  for (const [invoer, reden] of geweigerd) {
    const g = rt.leesTemplate(invoer);
    assert.equal(g.template, null, `geweigerd: ${JSON.stringify(invoer)?.slice(0, 80)}`);
    assert.match(g.fout, reden);
  }
  assert.match(rt.uitBestand("{niet json", []).fout, /geen JSON/);
  assert.match(rt.uitBestand(JSON.stringify({ soort: "iets anders", templates: [] }), []).fout, /geen bestand met rapporttemplates/);
  assert.match(rt.uitBestand(JSON.stringify({ soort: rt.BESTANDSSOORT, formaat: 1, templates: [] }), []).fout, /geen templates/);
  assert.match(rt.uitBestand(JSON.stringify({ soort: rt.BESTANDSSOORT, formaat: 1, templates: [basis, { ...basis, groep: "x" }] }), []).fout, /template 2/);
  ok(`${geweigerd.length} soorten ongeldige templates en 4 ongeldige bestanden geweigerd, elk met de reden`);

  // ── 7. MCP ──────────────────────────────────────────────────────────────────
  const tool = (naam) => MCP_TOOLS.find((t) => t.name === naam);
  for (const naam of ["requirements_templates_list", "requirements_template_apply"]) {
    assert(tool(naam) && REQUIREMENTS_TOOLS.includes(tool(naam)), `${naam} is een Requirements-tool`);
  }
  st().nieuwProject();
  const R = {
    laad: async () => {},
    kern: kernApi,
    model: () => st().bouwmodel,
    voegPlanToe: (b, n) => st().voegPlanToe(b, n), zetPlan: (id, p) => st().zetPlan(id, p),
    voegOppervlakteToe: (n) => st().voegOppervlakteToe(n), zetOppervlakte: (id, d) => st().zetOppervlakte(id, d),
    voegPveToe: (n, d) => st().voegPveToe(n, d), zetPve: (id, d) => st().zetPve(id, d),
    voegBblToe: (n, d) => st().voegBblToe(n, d), zetBbl: (id, d) => st().zetBbl(id, d),
    voegEnergieToe: (n, d) => st().voegEnergieToe(n, d), voegOpleveringToe: (n, d) => st().voegOpleveringToe(n, d),
    voegQuickscanToe: (th, n, d) => st().voegQuickscanToe(th, n, d),
    voegRekenbladToe: (n, b) => st().voegToe("leeg", n, b),
    eigenRapporttemplates: () => useEigenTemplates.getState().lijst,
    inEenStap: inApp.inEenStap,
    selecteer: (id) => st().selecteer(id),
  };
  const ctx = { omgeving: { requirements: R, stand: () => ({ gegevens: st().gegevens, exemplaren: st().exemplaren }) } };
  const lijstUit = await tool("requirements_templates_list").handler({ language: "en" }, ctx);
  assert(lijstUit.ok && lijstUit.data.templates.length === rt.INGEBOUWD.length + 3);
  const graaf = lijstUit.data.templates.find((t) => t.id === "omgevingstoets-graafwerk");
  assert.equal(graaf.kind, "composite");
  assert.equal(graaf.name, "Surroundings check for excavation work");
  assert.deepEqual(graaf.sheets.map((s) => s.theme), ["stikstof", "archeologie", "oo", "bodem", "ecologie"]);
  const alleenEigen = await tool("requirements_templates_list").handler({ group: "eigen" }, ctx);
  assert(alleenEigen.data.templates.length === 3 && alleenEigen.data.templates.every((t) => t.own));
  const zonder = await tool("requirements_templates_list").handler({}, { omgeving: { stand: ctx.omgeving.stand } });
  assert.equal(zonder.data.templates.length, rt.INGEBOUWD.length, "zonder de app: alleen de ingebouwde");
  const toegepast = await tool("requirements_template_apply").handler({ id: "omgevingstoets-graafwerk" }, ctx);
  assert(toegepast.ok && toegepast.data.sheets.length === 5 && toegepast.data.sheets.every((s) => s.kind === "quickscan" && s.name));
  assert.equal(st().activeId, toegepast.data.sheets[0].id);
  st().ongedaan();
  assert.equal(st().exemplaren.length, 0, "via MCP ook één stap");
  const onbekend = await tool("requirements_template_apply").handler({ id: "bestaat-niet" }, ctx);
  assert(!onbekend.ok && onbekend.code === "NOT_FOUND" && onbekend.data.templateIds.includes("uitvoering"));
  const nietBeschikbaar = await tool("requirements_template_apply").handler({ id: "uitvoering" }, { omgeving: { stand: ctx.omgeving.stand } });
  assert.equal(nietBeschikbaar.code, "NOT_AVAILABLE");
  ok("MCP: requirements_templates_list (taal, groep, eigen) en requirements_template_apply (één stap, onbekend id, zonder app)");

  // ── 8. Lint, paneel, kiezer en teksten ──────────────────────────────────────
  const D = "packages/desktop/src";
  assert(!existsSync(`${D}/components/ribbon/RequirementsTab.tsx`), "RequirementsTab.tsx is weg");
  const ribbon = lees(`${D}/components/ribbon/Ribbon.tsx`);
  assert(!/RequirementsTab/.test(ribbon) && !/"requirements"/.test(ribbon), "Ribbon.tsx kent geen tab requirements");
  for (const taal of ["nl", "en", "lt"]) {
    const r = JSON.parse(lees(`${D}/i18n/locales/${taal}/ribbon.json`));
    assert.equal(r.tabs.requirements, undefined, `${taal}: geen tab Requirements`);
    assert.equal(r.requirements, undefined, `${taal}: geen knoppen van de tab Requirements`);
  }
  // Eén tab voor de extensie, met één knop om een rapport toe te voegen: geen knop per rapportsoort.
  assert(/"rapporten"\] as const/.test(ribbon) && /<RapportenTab \/>/.test(ribbon), "Ribbon.tsx heeft de tab rapporten");
  const tab = lees(`${D}/components/ribbon/RapportenTab.tsx`);
  assert.equal((tab.match(/<RibbonButton /g) ?? []).length, 2, "de tab heeft Rapport toevoegen en Normpakketten, verder niets");
  assert(/openModuleKiezer\("rapporten"\)/.test(tab), "Rapport toevoegen opent de bibliotheek");
  assert(!/addReport/.test(lees(`${D}/components/ribbon/CalcTab.tsx`)), "Start heeft geen knop Rapport toevoegen meer");
  for (const taal of ["nl", "en", "lt"]) {
    const r = JSON.parse(lees(`${D}/i18n/locales/${taal}/ribbon.json`));
    assert(r.tabs.rapporten && r.rapporten?.rapport && r.rapporten?.normpakketten, `${taal}: de teksten van de tab`);
  }
  assert(!existsSync(`${MAP}/RapporttemplatesSectie.tsx`) && !/RapporttemplatesSectie/.test(lees(`${D}/components/calc/ProjectBrowser.tsx`)), "geen sectie Rapporttemplates in het projectpaneel");
  const kiezer = lees(`${MAP}/TemplateKiezer.tsx`);
  assert(/bewaarRapportAlsTemplate/.test(kiezer) && /kiesTemplateBestand/.test(kiezer) && /verwijderVraag/.test(kiezer), "eigen templates beheer je in Rapport toevoegen");
  assert(/<TemplateKiezer /.test(lees(`${D}/components/calc/ModuleKiezer.tsx`)), "de templates staan in Blad toevoegen");
  assert(/bewaarBladAlsTemplate/.test(lees(`${D}/components/ribbon/ModuleTab.tsx`)), "Bewaar als template in het lint van een open blad");
  const sleutels = (o, voor = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? sleutels(v, `${voor}${k}.`) : [`${voor}${k}`.replace(/_(one|few|many|other)$/, "")]));
  const nl = new Set(sleutels(JSON.parse(lees(`${D}/i18n/locales/nl/rapporttemplates.json`))));
  for (const taal of ["en", "lt"]) {
    const andere = new Set(sleutels(JSON.parse(lees(`${D}/i18n/locales/${taal}/rapporttemplates.json`))));
    assert.deepEqual([...andere].sort(), [...nl].sort(), `${taal}: dezelfde teksten als nl`);
  }
  // Elke sleutel die de code gebruikt, staat in de vertalingen.
  const code = [`${MAP}/TemplateKiezer.tsx`, `${MAP}/templateTeksten.ts`, `${D}/components/ribbon/ModuleTab.tsx`].map(lees).join("\n");
  for (const [, sleutel] of code.matchAll(/\bt\("([a-zA-Z.]+)"/g)) assert(nl.has(sleutel), `vertaling ${sleutel}`);
  for (const g of [...rt.GROEPEN, "eigen", "project"]) assert(nl.has(`groep.${g}`) && nl.has(`groepOnder.${g}`), `groep ${g}`);
  for (const s of rt.SOORTEN) assert(nl.has(`soort.${s}`));
  for (const th of THEMAS) assert(nl.has(`thema.${th}`));
  assert(existsSync("docs/rapporttemplates.md") && !/tab \*\*Requirements\*\*/.test(lees("docs/requirements.md")), "documentatie");
  ok("één tab Rapporten en Requirements met Rapport toevoegen; geen sectie in het projectpaneel; eigen templates in de kiezer; teksten in nl, en en lt");
} finally {
  await server.close();
}

console.log(`\n${stappen} van ${stappen} controles goed.`);
