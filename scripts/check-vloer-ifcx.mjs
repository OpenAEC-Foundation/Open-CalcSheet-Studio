/**
 * Controle van "Voeg geometrie toe aan IFC" bij de bedrijfsvloer op palen: het IFC-stuk
 * dat een blad levert (packages/core/src/ifcxStuk.ts, vloerOpPalenIfcx.ts) en de weg
 * daarvan naar de IFC van het project (store/projectIfcx.ts, ifcx/step.ts).
 *
 * Het blad zegt met `@ifcx vloer-op-palen ifc=ja` welke geometrie het levert; de
 * schakelaar `ifc_geometrie` in het blad zet dat blok aan. Dit script bewaakt:
 *   1. het blok: de schakelaar uit geeft niets, aan geeft een document; ifc=nee,
 *      beeld=nee, een #hide-stuk, een onbekende bron;
 *   2. de specificatie: elk document geldig IFCX, op elke combinatie van ponskop,
 *      stroken en heftruck, met en zonder antwoorden van FEM Studio;
 *   3. het raster en de maten zonder FEM-antwoorden: het aantal palen op hun plaats,
 *      de plaat met haar maat en dikte, ponskoppen en stroken onder de vloer, de netten
 *      met het aantal staven op hun hoogte, de belastingen als set, en "niet gerekend";
 *   4. met de vastgelegde antwoorden (scripts/fixtures/fem/vloer-op-palen-ifc.json.gz,
 *      opnieuw te maken met --schrijf en een geïnstalleerde FEM Studio): de UC per
 *      toets en het oordeel, de krachtsverdeling, de paalreacties per paal en per
 *      soort, de bijleg boven met de lengte uit het blad;
 *   5. de IFC van het project: het stuk staat onder de bouwlaag en verwijst naar zijn
 *      blad, de STEP heeft de plaat, de palen, de netten (IfcReinforcingMesh met hun
 *      maten) en de bijleg, en de sets OCSS_Belastingen, OCSS_Toetsen, … met hun
 *      waarden; vaste GlobalId's; het projectbestand houdt de schakelaar; de
 *      MCP-tool export_ifc schrijft hetzelfde;
 *   6. de taal: in het Engels Engelse namen;
 *   7. onzin tijdens het typen: geen fouten, en een grens aan het aantal staven.
 *
 * Draaien:  node scripts/check-vloer-ifcx.mjs [--schrijf]
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  alsAntwoord, bouwProjectStep, evaluate, evaluateMetScope, leesIfcx, parse, render,
  staafPlaatsen, vloerOpPalenIfcxDocument, vloerOpPalenInvoerUitScope, VLOER_IFCX_SCHEMAS, VLOER_MAX_STAVEN,
} from "../packages/core/dist/index.js";
import { afwijkingen, STANDAARD } from "./lib/ifcx-specificatie.mjs";

const cache = await import("../packages/desktop/src/rekenen/toetsCache.ts");
const { rekentaalIncludes, rekentaalIncludeStaat, rekentaalImageUrls } = await import("../packages/desktop/src/templates/rekentaal-includes.ts");
const { projectIfcx, bladenVoorIfc, projectStep } = await import("../packages/desktop/src/store/projectIfcx.ts");
const { bouwProjectBestand, leesProjectBestand } = await import("../packages/desktop/src/store/projectBestand.ts");
const { vertaalBron } = await import("../packages/desktop/src/components/calc/uitvoerTaal.ts");
const { vloerOpPalenEn } = await import("../packages/desktop/src/templates/vloer-op-palen.en.ts");

const hier = dirname(fileURLToPath(import.meta.url));
const VLOER = readFileSync(join(hier, "../packages/desktop/src/templates/vloer-op-palen.cpd"), "utf8").replace(/\r\n/g, "\n");
const SCOPE = { CC: 2, RC: 2, K_FI: 1, DesignLife: 50, rekenwijze: 1 };
const FIXTURE = join(hier, "fixtures/fem/vloer-op-palen-ifc.json.gz");
const PARSE = { includes: rekentaalIncludes, includeStaat: rekentaalIncludeStaat, imageUrls: rekentaalImageUrls };

/** Het geval met vastgelegde antwoorden: het kleinste model (3 × 3 velden), een vlakke plaat zonder heftruck. */
const MET_FEM = { n_v: "3", ifc_geometrie: "1", h: "250", betonklasse: "30", "ø_bb": "12", rcd_bron: "0" };

// ── Vastleggen met FEM Studio ────────────────────────────────────────────────
if (process.argv.includes("--schrijf")) {
  const { vindFemServer, startFemServer } = await import("./lib/fem-server.mjs");
  const pad = vindFemServer();
  if (!pad) {
    console.log("Geen FEM Studio gevonden: zet OCSS_FEM_SERVER of installeer Open FEM Studio.");
    process.exit(1);
  }
  const fem = await startFemServer(pad, "check-vloer-ifcx");
  try {
    const t0 = Date.now();
    const toetsingen = await fem.rekenTot((antwoorden) =>
      cache.verzamelVerzoeken(evaluate(parse(VLOER, PARSE), MET_FEM, SCOPE, { toetsModus: "vragen", toetsingen: antwoorden })));
    writeFileSync(FIXTURE, gzipSync(JSON.stringify({ versie: fem.herkomst.versie, waarden: MET_FEM, toetsingen }) + "\n", { level: 9 }));
    console.log(`FEM Studio ${fem.herkomst.versie}: ${Object.keys(toetsingen).length} antwoorden in ${((Date.now() - t0) / 1000).toFixed(1)} s, naar ${FIXTURE}`);
  } finally {
    fem.stop();
  }
  process.exit(0);
}

let fouten = 0;
let getest = 0;
const waar = (wat, ok, detail = "") => {
  getest++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : ` -> ${detail}`}`);
};
const dichtbij = (a, b, tol = 2e-6) => Math.abs(a - b) <= tol;
const vlak = (ns) => ns.flatMap((n) => [n, ...(n.children ? vlak(n.children) : [])]);
const klasse = (els, k) => els.filter((e) => e.klasse === k);
const metNaam = (els, voorvoegsel) => els.filter((e) => e.naam.startsWith(voorvoegsel));
const midden = (e, k) => (e.grenzen.min[k] + e.grenzen.max[k]) / 2;
const maat = (e, k) => e.grenzen.max[k] - e.grenzen.min[k];
const kopie = (x) => JSON.parse(JSON.stringify(x));

const fixture = existsSync(FIXTURE) ? JSON.parse(gunzipSync(readFileSync(FIXTURE))) : null;
const antwoorden = fixture ? Object.fromEntries(Object.entries(fixture.toetsingen).map(([h, v]) => [h, alsAntwoord(v)])) : {};

/** Rekent het blad door; geeft de knopen, het blok `@ifcx` en de scope. */
function reken(waarden, { metFem = false, bron = VLOER } = {}) {
  const opties = metFem ? { toetsingen: antwoorden, toetsModus: "lezen" } : {};
  const { nodes, scope } = evaluateMetScope(parse(bron, PARSE), waarden, SCOPE, opties);
  return { nodes, scope, blok: vlak(nodes).find((n) => n.type === "ifcx") ?? null };
}
const getal = (v, eenheid) => (typeof v === "number" ? v : v?.toNumber?.(eenheid));

// ── 1. Het blok en de schakelaar ─────────────────────────────────────────────
console.log("\n1. De schakelaar en het blok @ifcx");
{
  waar("de schakelaar staat standaard uit: geen blok", reken({}).blok === null);
  const { blok } = reken({ ifc_geometrie: "1" });
  waar("aan: het blok levert een document voor de IFC", !!blok?.document && blok.ifc === true && blok.beeld === true && blok.meldingen.length === 0, JSON.stringify(blok?.meldingen));
  waar("het beeld staat alleen op het scherm (#pre)", blok?.scherm === true);
  const html = render([blok]);
  waar("de uitwerking toont het beeld uit hetzelfde document", /class="calc-ifcx[^"]*alleen-scherm[^"]*" data-ifcx=/.test(html) && html.includes("calc-ifcx-beeld"));

  // Het blok in een eigen tekst: zo neemt een andere module het over.
  const kort = (regel) => `${VLOER}\n${regel}\n`;
  const zonderIfc = reken({}, { bron: kort("@ifcx vloer-op-palen") }).blok;
  waar("zonder ifc= alleen een beeld, niet in de IFC", !!zonderIfc?.document && zonderIfc.ifc === false);
  const nee = reken({}, { bron: kort("@ifcx vloer-op-palen ifc=nee") }).blok;
  waar("ifc=nee: niet in de IFC", nee?.ifc === false);
  const formule = reken({ L_x: "4.2" }, { bron: kort("@ifcx vloer-op-palen ifc={{L_x > 4 m}}") }).blok;
  waar("ifc={{…}} rekent met het blad", formule?.ifc === true);
  const geenBeeld = reken({}, { bron: kort("@ifcx vloer-op-palen ifc=ja beeld=nee") }).blok;
  waar("beeld=nee: wel het document, geen beeld", !!geenBeeld?.document && geenBeeld.ifc && geenBeeld.beeld === false && !render([geenBeeld]).includes("calc-ifcx"));
  const verborgen = reken({}, { bron: kort("#hide\n@ifcx vloer-op-palen ifc=ja\n#show") }).blok;
  waar("in een #hide-stuk: alleen het IFC-stuk", !!verborgen?.document && verborgen.beeld === false);
  const verborgenZonder = reken({}, { bron: kort("#hide\n@ifcx vloer-op-palen\n#show") }).blok;
  waar("in een #hide-stuk zonder ifc=: niets", verborgenZonder === null);
  const onbekend = reken({}, { bron: kort("@ifcx kolom ifc=ja") }).blok;
  waar("een onbekende bron is een melding met de bekende", !onbekend?.document && /onbekende bron "kolom" \(bekend: balklaag, vloer-op-palen\)/.test(onbekend?.meldingen[0] ?? ""), onbekend?.meldingen[0]);
  const leeg = reken({}, { bron: '"Leeg\n@ifcx vloer-op-palen ifc=ja\n' }).blok;
  waar("een blad zonder vloer: een melding, geen document", !leeg?.document && /geen vloer op een paalraster/.test(leeg?.meldingen[0] ?? ""), leeg?.meldingen[0]);
  const optie = reken({}, { bron: kort("@ifcx vloer-op-palen ifc=ja kleur=rood") }).blok;
  waar("een onbekende optie is een melding", optie?.meldingen.some((m) => /onbekende optie "kleur=rood"/.test(m)));
}

// ── 2. Geldig IFCX ───────────────────────────────────────────────────────────
console.log("\n2. Geldig IFCX");
const GEVALLEN = {
  "vlakke plaat": {},
  "ponskoppen": { ponskop: "1" },
  "stroken in x": { stroken: "1" },
  "stroken in x en y met ponskoppen": { ponskop: "1", stroken: "3", t_s: "300" },
  "heftruck FL 3, vijf velden": { heftruck: "3", n_v: "5", L_x: "4.2", L_y: "3" },
};
for (const [naam, w] of Object.entries(GEVALLEN)) {
  const { blok } = reken({ ...w, ifc_geometrie: "1" });
  const a = afwijkingen(kopie(blok.document));
  waar(`${naam}: volgens de specificatie`, a.length === 0, a.slice(0, 3).join(" | "));
  const uit = leesIfcx(kopie(blok.document));
  waar(`${naam}: de lezer heeft geen meldingen`, uit.meldingen.length === 0, uit.meldingen.join(" | "));
  const eigen = new Set(blok.document.data.flatMap((k) => Object.keys(k.attributes ?? {})).filter((x) => !STANDAARD[x]));
  waar(`${naam}: wat de standaard niet kent, staat onder openaec::calcsheet:: met een schema`, [...eigen].every((x) => x.startsWith("openaec::calcsheet::") && VLOER_IFCX_SCHEMAS[x]), [...eigen].join(" "));
}
if (fixture) {
  const { blok } = reken({ ...MET_FEM, ...fixture.waarden }, { metFem: true });
  const a = afwijkingen(kopie(blok.document));
  waar("met de antwoorden van FEM Studio: volgens de specificatie", a.length === 0, a.slice(0, 3).join(" | "));
}

// ── 3. Raster, maten en belastingen, zonder FEM-antwoorden ───────────────────
console.log("\n3. Het raster en de maten, zonder FEM-antwoorden");
{
  const w = { h: "260", betonklasse: "30", "ø_bb": "12", rcd_bron: "0", ponskop: "1", stroken: "1", heftruck: "3", L_x: "4.2", L_y: "3.6", n_v: "4", a_r: "0.4", t_k: "450", b_k: "1100", t_s: "380", b_s: "900", L_paal: "16" };
  const { blok, scope } = reken({ ...w, ifc_geometrie: "1" });
  const els = leesIfcx(kopie(blok.document)).elementen;
  const nr = 4, Lx = 4.2, Ly = 3.6, ar = 0.4, h = 0.26;
  const Bx = nr * Lx + 2 * ar, By = nr * Ly + 2 * ar;

  const plaat = els.find((e) => e.naam === "Vloerplaat");
  waar("één vloerplaat (IfcSlab) over het hele model, met de dikte uit het blad", plaat?.klasse === "IfcSlab"
    && dichtbij(maat(plaat, 0), Bx, 1e-5) && dichtbij(maat(plaat, 1), By, 1e-5) && dichtbij(maat(plaat, 2), h, 1e-5)
    && dichtbij(plaat.grenzen.max[2], 0) && dichtbij(plaat.attributen["bsi::ifc::prop::Depth"], h)
    && dichtbij(plaat.attributen["bsi::ifc::prop::Length"], Bx) && dichtbij(plaat.attributen["bsi::ifc::prop::Width"], By),
    plaat ? `${maat(plaat, 0)} × ${maat(plaat, 1)} × ${maat(plaat, 2)}` : "geen");
  waar("het beton met zijn sterkteklasse", plaat?.attributen["bsi::ifc-mat::prop::StrengthClass"] === "C30/37" && plaat?.attributen["bsi::ifc::material"]?.code === "CONCRETE");

  const palen = klasse(els, "IfcPile");
  waar(`${(nr + 1) ** 2} palen (IfcPile)`, palen.length === (nr + 1) ** 2, String(palen.length));
  const plekken = new Set(palen.map((p) => `${(midden(p, 0) - ar) / Lx}|${(midden(p, 1) - ar) / Ly}`).map((s) => s.split("|").map((x) => Math.round(Number(x) * 1e4) / 1e4).join("|")));
  const verwacht = new Set(Array.from({ length: nr + 1 }, (_, j) => Array.from({ length: nr + 1 }, (_, i) => `${i}|${j}`)).flat());
  waar("elke paal op het raster: a_r + i·L_x, a_r + j·L_y", plekken.size === verwacht.size && [...verwacht].every((p) => plekken.has(p)), [...plekken].slice(0, 6).join(" "));
  waar("Ø d_kop en de paallengte uit de begroting", palen.every((p) => dichtbij(maat(p, 0), 0.4, 1e-3) && dichtbij(p.attributen["openaec::calcsheet::calc::diameter"], 0.4) && dichtbij(maat(p, 2), 16, 1e-5)));
  waar("de paal begint onder de ponskop", palen.every((p) => dichtbij(p.grenzen.max[2], -0.45, 1e-6)));
  const soorten = palen.map((p) => p.attributen["openaec::calcsheet::set::Paal"]?.soort);
  waar("4 hoekpalen, 12 randpalen en 9 binnenpalen", soorten.filter((s) => s === "hoekpaal").length === 4 && soorten.filter((s) => s === "randpaal").length === 12 && soorten.filter((s) => s === "binnenpaal").length === 9);
  waar("zonder antwoord geen paalreactie, wel de veer", palen.every((p) => p.attributen["openaec::calcsheet::set::Paal"].R_d === undefined && p.attributen["openaec::calcsheet::set::Paal"].k_paal?.waarde === 150));

  const koppen = metNaam(els, "Ponskop");
  waar("een ponskop per paal, onder de vloer tot t_kd", koppen.length === (nr + 1) ** 2 && koppen.every((k) => k.klasse === "IfcSlab" && dichtbij(k.grenzen.max[2], -h, 1e-6) && dichtbij(k.grenzen.min[2], -0.45, 1e-6)));
  const binnenKop = koppen.find((k) => dichtbij(midden(k, 0), ar + 2 * Lx, 1e-5) && dichtbij(midden(k, 1), ar + 2 * Ly, 1e-5));
  waar("een binnenkop is b_k × b_k", binnenKop && dichtbij(maat(binnenKop, 0), 1.1, 1e-5) && dichtbij(maat(binnenKop, 1), 1.1, 1e-5));
  const hoekKop = koppen.find((k) => k.grenzen.min[0] < 1e-9 && k.grenzen.min[1] < 1e-9);
  waar("een hoekkop stopt aan de vloerrand", hoekKop && dichtbij(maat(hoekKop, 0), ar + 0.55, 1e-5) && dichtbij(maat(hoekKop, 1), ar + 0.55, 1e-5));

  const stroken = metNaam(els, "Strook");
  waar("een strook per paalrij in x, over de hele vloer, onder de vloer tot t_sd", stroken.length === nr + 1
    && stroken.every((s) => dichtbij(maat(s, 0), Bx, 1e-5) && dichtbij(s.grenzen.max[2], -h, 1e-6) && dichtbij(s.grenzen.min[2], -0.38, 1e-6)));
  waar("een strook is b_s breed, aan de rand tot de vloerrand", stroken.filter((s) => dichtbij(maat(s, 1), 0.9, 1e-5)).length === nr - 1
    && stroken.filter((s) => dichtbij(maat(s, 1), ar + 0.45, 1e-5)).length === 2, stroken.map((s) => maat(s, 1).toFixed(3)).join(" "));

  const netten = klasse(els, "IfcReinforcingMesh");
  const onder = netten.find((n) => n.naam === "Net onder");
  const boven = netten.find((n) => n.naam === "Net boven");
  const c = 0.03;
  const telNet = (d, s) => staafPlaatsen(30 + d / 2, Bx * 1000 - 30 - d / 2, s).length + staafPlaatsen(30 + d / 2, By * 1000 - 30 - d / 2, s).length;
  waar("twee netten (IfcReinforcingMesh)", netten.length === 2 && !!onder && !!boven);
  waar("het net onder: Ø12-150, alle staven, op de dekking boven de onderkant", onder?.attributen["openaec::calcsheet::calc::aantalStaven"] === telNet(12, 150)
    && dichtbij(onder.grenzen.min[2], -h + c, 1e-6) && dichtbij(onder.grenzen.max[2], -h + c + 0.024, 1e-6)
    && dichtbij(onder.attributen["openaec::calcsheet::calc::diameter"], 0.012) && dichtbij(onder.attributen["openaec::calcsheet::calc::hartOpHart"], 0.15), onder ? JSON.stringify(onder.grenzen) : "");
  // Boven liggen net en bijleg in dezelfde twee lagen: het hart zoals d bij de pons in het blad, met de dikste staaf (Ø12) op de dekking.
  waar("het net boven: Ø10-150, in de lagen onder de dekking tot de bovenkant", boven?.attributen["openaec::calcsheet::calc::aantalStaven"] === telNet(10, 150)
    && dichtbij(boven.grenzen.max[2], -c - 0.006 + 0.005, 1e-6) && dichtbij(boven.grenzen.min[2], -c - 0.018 - 0.005, 1e-6), boven ? JSON.stringify(boven.grenzen) : "");
  waar("een net ligt binnen de dekking", netten.every((n) => dichtbij(n.grenzen.min[0], c, 1e-6) && dichtbij(n.grenzen.max[0], Bx - c, 1e-6) && dichtbij(n.grenzen.min[1], c, 1e-6) && dichtbij(n.grenzen.max[1], By - c, 1e-6)));
  const bijlegOnder = metNaam(els, "Bijleg onder");
  waar("bijleg onder in elke strook, Ø16, onder in de strook", bijlegOnder.length === nr + 1 && bijlegOnder.every((b) => b.klasse === "IfcReinforcingBar" && dichtbij(b.grenzen.min[2], -0.38 + c, 1e-6) && dichtbij(b.attributen["openaec::calcsheet::calc::diameter"], 0.016)));
  waar("zonder antwoord geen bijleg boven: de lengte volgt uit de krachtsverdeling", metNaam(els, "Bijleg boven").length === 0
    && /nog niet gerekend/.test(els.length && blok.document.data.find((k) => k.attributes?.["bsi::ifc::class"]?.code === "IfcElementAssembly")?.attributes["bsi::ifc::prop::Description"]));

  const lasten = plaat.attributen["openaec::calcsheet::set::Belastingen"];
  waar("de belastingen als set: g_afw en q_k uit de invoer", lasten?.g_afw?.waarde === 0.5 && lasten.q_k?.waarde === 20 && lasten.q_k.eenheid === "kN / m^2" && /opslag/.test(lasten.q_k.omschrijving));
  waar("de heftruck met zijn wiellast uit het blad", lasten?.heftruck === "FL 3" && dichtbij(lasten.Q_wk?.waarde, getal(scope.Q_wk, "kN"), 1e-3) && dichtbij(lasten.Q_wk.waarde, 63, 1e-9), JSON.stringify(lasten?.Q_wk));
  waar("de belastingfactoren", lasten?.γ_Gd?.waarde === 1.35 && lasten?.γ_Q?.waarde === 1.5);
  const toetsen = plaat.attributen["openaec::calcsheet::set::Toetsen"];
  waar("de toetsen: niet gerekend, zonder UC", toetsen?.oordeel === "niet gerekend" && Object.keys(toetsen).length === 1, JSON.stringify(toetsen));
  waar("geen krachtsverdeling en geen paalreacties zonder antwoord", !plaat.attributen["openaec::calcsheet::set::Krachtsverdeling"] && !plaat.attributen["openaec::calcsheet::set::Paalreacties"]);
  const wap = plaat.attributen["openaec::calcsheet::set::Wapening"];
  waar("de wapening als set", wap?.net_onder === "Ø12-150" && wap.net_boven === "Ø10-150" && wap.bijleg_boven === "Ø12-125" && wap.bijleg_onder === "Ø16-150" && wap.c_nom?.waarde === 30);
  const invoer = vloerOpPalenInvoerUitScope(scope);
  waar("de generator leest het blad zelf, het blok voegt niets toe", JSON.stringify(vloerOpPalenIfcxDocument(invoer)) === JSON.stringify(blok.document));
}

// ── 4. Met de vastgelegde antwoorden van FEM Studio ──────────────────────────
console.log("\n4. Met de vastgelegde antwoorden van FEM Studio");
if (!fixture) {
  waar(`de antwoorden staan in ${FIXTURE}`, false, "maak ze met --schrijf");
} else {
  const { blok, scope } = reken({ ...MET_FEM, ...fixture.waarden }, { metFem: true });
  waar("het blad is gerekend", getal(scope.gerekend) === 1 && getal(scope.alles) === 1);
  const els = leesIfcx(kopie(blok.document)).elementen;
  const plaat = els.find((e) => e.naam === "Vloerplaat");
  const toetsen = plaat.attributen["openaec::calcsheet::set::Toetsen"];
  const namen = ["UC_pt", "UC_bt", "UC_w", "UC_o", "UC_b", "UC_pk", "UC_p0", "UC_pons"];
  waar("elke toets van de samenvatting met de UC van het blad", namen.every((n) => dichtbij(toetsen[n]?.waarde, getal(scope[n]), 1e-4)), JSON.stringify(Object.fromEntries(namen.map((n) => [n, [toetsen[n]?.waarde, getal(scope[n])]]))));
  const max = Math.max(...namen.map((n) => getal(scope[n])));
  waar("de maatgevende UC is de grootste, met het oordeel", dichtbij(toetsen.UC_max.waarde, max, 1e-4) && toetsen.oordeel === (max <= 1 ? "voldoet" : "voldoet niet") && dichtbij(plaat.attributen["openaec::calcsheet::calc::unityCheck"], max, 1e-4), `${toetsen.UC_max?.waarde} ${toetsen.oordeel}`);
  const kv = plaat.attributen["openaec::calcsheet::set::Krachtsverdeling"];
  waar("de momenten per zone in kNm/m", ["o_1", "o_2", "o_3", "o_4", "b_6", "b_7", "b_8", "m_piek"].every((n) => dichtbij(kv[n]?.waarde, getal(scope[n], "kN*m/m"), 1e-3) && kv[n].eenheid === "kN m / m"), JSON.stringify(kv));
  waar("en de doorbuiging", dichtbij(kv.w_BGT?.waarde, getal(scope.w_BGT, "mm"), 1e-3));

  const palen = klasse(els, "IfcPile");
  const R = (p) => p.attributen["openaec::calcsheet::set::Paal"].R_d?.waarde;
  const per = (soort) => Math.max(...palen.filter((p) => p.attributen["openaec::calcsheet::set::Paal"].soort === soort).map(R));
  const re = plaat.attributen["openaec::calcsheet::set::Paalreacties"];
  waar("elke paal heeft zijn rekenwaarde en zijn karakteristieke reactie", palen.length === 16 && palen.every((p) => R(p) > 0 && p.attributen["openaec::calcsheet::set::Paal"].R_k?.waarde > 0 && p.attributen["openaec::calcsheet::set::Paal"].R_k.waarde < R(p)));
  waar("de grootste per soort is R_binnen, R_rand en R_hoek van het blad", dichtbij(per("binnenpaal"), getal(scope.R_binnen, "kN"), 0.01) && dichtbij(per("randpaal"), getal(scope.R_rand, "kN"), 0.01) && dichtbij(per("hoekpaal"), getal(scope.R_hoek, "kN"), 0.01),
    `${per("binnenpaal")} / ${getal(scope.R_binnen, "kN")}`);
  waar("de set Paalreacties op de plaat", dichtbij(re.R_binnen.waarde, getal(scope.R_binnen, "kN"), 0.01) && dichtbij(re.R_paal.waarde, getal(scope.R_paal, "kN"), 0.01) && re.R_paal.eenheid === "kN");
  const ugt = fixture && getal(scope.vloer_UGT_vol_R?.toArray?.()[5], "kN");
  const zes = palen.find((p) => p.naam === "Paal 6");
  waar("paal 6 (rij 2, kolom 2) leest de zesde reactie van FEM Studio", zes && R(zes) >= ugt - 0.01 && dichtbij(midden(zes, 0), 0.3 + 3.6, 1e-5) && dichtbij(midden(zes, 1), 0.3 + 3.6, 1e-5));

  const bijleg = metNaam(els, "Bijleg boven");
  const lx = getal(scope.l_bx, "m");
  const ly = getal(scope.l_by, "m");
  waar("bijleg boven op elke paal (IfcReinforcingBar), met de lengte uit het blad", bijleg.length === 16 && bijleg.every((b) => b.klasse === "IfcReinforcingBar"));
  const binnen = bijleg.find((b) => b.naam === "Bijleg boven paal 6");
  waar("de bijleg van een binnenpaal: l_bx × l_by, over een half veld breed", binnen && dichtbij(maat(binnen, 0), lx, 1e-5) && dichtbij(maat(binnen, 1), ly, 1e-5) && dichtbij(midden(binnen, 0), 3.9, 1e-5), binnen ? `${maat(binnen, 0)} × ${maat(binnen, 1)}` : "");
  waar("de bijleg ligt in de bovenste lagen", bijleg.every((b) => b.grenzen.max[2] <= -0.03 + 1e-9 && b.grenzen.min[2] > -0.1));
  const hoek = bijleg.find((b) => b.naam === "Bijleg boven paal 1");
  waar("bij de hoekpaal stopt de bijleg op de dekking", hoek && dichtbij(hoek.grenzen.min[0], 0.03, 1e-6) && dichtbij(hoek.grenzen.min[1], 0.03, 1e-6));
  waar("de wapening noemt de lengte van de bijleg", /Ø12-125, 2\.5 × 2\.5 m/.test(plaat.attributen["openaec::calcsheet::set::Wapening"].bijleg_boven), plaat.attributen["openaec::calcsheet::set::Wapening"].bijleg_boven);
  const vormen = blok.document.data.filter((k) => k.attributes?.["usd::usdgeom::mesh"]).length;
  waar("gelijke vormen één keer: palen en bijleg delen hun vorm", vormen <= 1 + 1 + 2 + 9, String(vormen));
}

// ── 5. De IFC van het project ────────────────────────────────────────────────
console.log("\n5. De IFC van het project");
{
  const waarden = { ...MET_FEM, ...fixture?.waarden };
  if (fixture) cache.zetVastgelegd([fixture.toetsingen]);
  const ex = { id: "ex-vloer", naam: "Vloer hal 1", templateId: "vloer-op-palen", source: VLOER, waarden, toetsingen: fixture?.toetsingen };
  const project = { versie: 2, naam: "Verzonnen project", gegevens: { CC: "2" }, exemplaren: [ex] };
  const [blad] = bladenVoorIfc(project);
  waar("het blad levert zijn geometrie", !blad.fout && (blad.geometrie?.length ?? 0) > 0, blad.fout ?? "");
  const doc = projectIfcx(project, [blad]);
  const a = afwijkingen(kopie(doc)).filter((x) => !x.includes("wortels") && !x.includes("openaec::calcsheet::"));
  waar("het projectbestand is geldig IFCX", a.length === 0, a.slice(0, 3).join(" | "));
  const uit = leesIfcx(doc);
  waar("de lezer vindt de plaat, de palen, de netten en de bijleg", klasse(uit.elementen, "IfcSlab").length === 1 && klasse(uit.elementen, "IfcPile").length === 16
    && klasse(uit.elementen, "IfcReinforcingMesh").length === 2 && klasse(uit.elementen, "IfcReinforcingBar").length === (fixture ? 16 : 0));
  const laag = doc.data.find((k) => k.attributes?.["bsi::ifc::class"]?.code === "IfcBuildingStorey");
  const wortel = doc.data.find((k) => k.attributes?.["bsi::ifc::class"]?.code === "IfcElementAssembly");
  waar("het stuk hangt onder de bouwlaag", Object.values(laag.children ?? {}).includes(wortel?.path));
  const bladKnoop = doc.data.find((k) => k.attributes?.["openaec::calcsheet::blad"]?.id === "ex-vloer");
  const plaat = doc.data.find((k) => k.attributes?.["bsi::ifc::prop::Name"] === "Vloerplaat");
  waar("elk element verwijst naar de toetsing van zijn blad", plaat?.attributes["openaec::calcsheet::element"]?.toetsingen?.[0]?.ref === bladKnoop?.path);
  waar("het blad bewaart de schakelaar als invoer", bladKnoop?.attributes["openaec::calcsheet::blad::invoer"]?.some((i) => i.naam === "ifc_geometrie" && i.waarde === "1"));
  waar("het 3D-beeld is geen figuur met een kopie van het model", !JSON.stringify(bladKnoop?.attributes ?? {}).includes("usd::usdgeom::mesh"));

  const step = projectStep(project, [blad]);
  const tel = (t) => (step.match(new RegExp(`=${t}\\(`, "g")) ?? []).length;
  waar("de STEP: één IfcSlab, zestien IfcPile, twee IfcReinforcingMesh en de bijleg", tel("IFCSLAB") === 1 && tel("IFCPILE") === 16 && tel("IFCREINFORCINGMESH") === 2 && tel("IFCREINFORCINGBAR") === (fixture ? 16 : 0),
    ["IFCSLAB", "IFCPILE", "IFCREINFORCINGMESH", "IFCREINFORCINGBAR"].map((t) => `${t} ${tel(t)}`).join(", "));
  const net = step.match(/=IFCREINFORCINGMESH\((.*)\);/)?.[1] ?? "";
  const velden = net.replace(/'[^']*'/g, "T").split(",");
  // Achttien velden; MeshLength, MeshWidth, de diameters en de h.o.h. in millimeter.
  waar("een net heeft de velden van IFC4X3 met zijn maten in mm", velden.length === 18 && parseFloat(velden[9]) === 11340 && parseFloat(velden[10]) === 11340
    && parseFloat(velden[11]) === 12 && parseFloat(velden[12]) === 12 && parseFloat(velden[15]) === 150 && parseFloat(velden[16]) === 150 && velden[17] === ".NOTDEFINED.", net.slice(0, 200));
  const set = (naam) => step.match(new RegExp(`=IFCPROPERTYSET\\([^;]*'${naam}'`, "g")) ?? [];
  waar("de sets OCSS_Belastingen, _Toetsen, _Wapening op de plaat", set("OCSS_Belastingen").length === 1 && set("OCSS_Toetsen").length === 1 && set("OCSS_Wapening").length === 1);
  waar("een set OCSS_Paal op elke paal", set("OCSS_Paal").length === 16);
  waar("q_k met zijn omschrijving, als vlaklast met zijn eenheid", /IFCPROPERTYSINGLEVALUE\('q_k','veranderlijk \(opslag, cat\. E\)',IFCPLANARFORCEMEASURE\(20\.\),#\d+\)/.test(step), step.split("\n").find((r) => r.includes("('q_k'")));
  if (fixture) {
    waar("de sets OCSS_Krachtsverdeling en _Paalreacties", set("OCSS_Krachtsverdeling").length === 1 && set("OCSS_Paalreacties").length === 1);
    waar("de maatgevende UC en het oordeel in OCSS_Toetsen", /IFCPROPERTYSINGLEVALUE\('UC_max','[^']*',IFCREAL\(1\.3/.test(step) && /IFCPROPERTYSINGLEVALUE\('oordeel',\$,IFCLABEL\('voldoet niet'\)/.test(step));
    waar("de paalreactie als kracht", /IFCPROPERTYSINGLEVALUE\('R_d','[^']*',IFCFORCEMEASURE\(/.test(step));
  }
  const gids = (s) => (s.match(/=IFCPILE\('([^']+)'/g) ?? []).join();
  waar("vaste GlobalId's: dezelfde bij een tweede export", gids(step) === gids(projectStep(project, bladenVoorIfc(project))) && gids(step).length > 0);
  waar("de STEP uit het document is dezelfde", bouwProjectStep(doc).length === step.length);

  // Het projectbestand: de geometrie is afgeleid, de schakelaar is invoer.
  const bestand = bouwProjectBestand(project, [blad]);
  waar("het projectbestand draagt het stuk", bestand.includes("IfcReinforcingMesh") && bestand.includes("openaec::calcsheet::set::Belastingen"));
  const terug = leesProjectBestand(bestand, "proef").exemplaren;
  waar("heropenen geeft het blad terug met de schakelaar aan", terug.length === 1 && terug[0].waarden.ifc_geometrie === "1" && terug[0].source === VLOER);
  const uitgezet = bladenVoorIfc({ gegevens: { CC: "2" }, exemplaren: [{ ...ex, id: "ex-uit", waarden: { ...waarden, ifc_geometrie: "0" } }] })[0];
  waar("de schakelaar uit: geen geometrie in de IFC", uitgezet.geometrie === undefined && !projectStep({ ...project, exemplaren: [{ ...ex, waarden: { ...waarden, ifc_geometrie: "0" } }] }).includes("IFCPILE"));

  // De MCP-tool export_ifc: dezelfde route.
  const { MCP_TOOLS } = await import("../packages/desktop/src/mcp/tools.ts");
  const { maakApp, maakContext } = await import("./lib/mcpproef.mjs");
  const { verwerkMcpBericht } = await import("../packages/desktop/src/mcp/dispatcher.ts");
  const app = maakApp({ sjablonen: { "vloer-op-palen": VLOER } });
  const deps = { tools: MCP_TOOLS, serverInfo: { name: "open-calcsheet-studio", version: "0.0.0-check" }, context: () => maakContext(app.omgeving, { alleenLezen: false, gepauzeerd: false })() };
  let nr = 0;
  const roep = async (name, args) => JSON.parse(await verwerkMcpBericht(JSON.stringify({ jsonrpc: "2.0", id: ++nr, method: "tools/call", params: { name, arguments: args } }), deps)).result;
  const toe = await roep("sheet_add", { templateId: "vloer-op-palen" });
  const id = toe?.structuredContent?.id;
  await roep("sheet_set_input", { id, values: waarden });
  const pad = "C:/proef/vloer.ifc";
  const geschreven = await roep("export_ifc", { format: "ifc", path: pad });
  const inhoud = app.schijf.get(pad) ?? "";
  waar("export_ifc schrijft de vloer, de palen en de netten", !geschreven?.isError && (inhoud.match(/=IFCPILE\(/g) ?? []).length === 16 && (inhoud.match(/=IFCREINFORCINGMESH\(/g) ?? []).length === 2 && inhoud.includes("'OCSS_Belastingen'"),
    geschreven?.isError ? JSON.stringify(geschreven.content) : `${inhoud.length} tekens`);
}

// ── 6. De taal ───────────────────────────────────────────────────────────────
console.log("\n6. De taal");
{
  const bron = vertaalBron(VLOER, vloerOpPalenEn, "en");
  waar("de Engelse uitvoer vraagt het document in het Engels", /@ifcx vloer-op-palen taal=en ifc=ja/.test(bron));
  const { blok } = reken({ ifc_geometrie: "1", ponskop: "1", stroken: "3", heftruck: "2" }, { bron });
  const namen = blok.document.data.map((k) => [k.attributes?.["bsi::ifc::prop::Name"], k.attributes?.["bsi::ifc::prop::Description"]]).flat().filter(Boolean).join(" ");
  waar("het document in het Engels is Engels", !!blok.document && !/Vloer|Paal|Ponskop|Strook|Bijleg|Net onder|Net boven|binnenpaal|velden|Verdieping|Gebouw/.test(namen), namen.slice(0, 200));
  const sets = JSON.stringify(blok.document.data.map((k) => Object.entries(k.attributes ?? {}).filter(([a]) => a.startsWith("openaec::calcsheet::set::"))));
  waar("de omschrijvingen in de sets ook", !/afwerking|veranderlijk|niet gerekend|binnenpaal|dekking|geen heftruck/.test(sets), sets.slice(0, 200));
}

// ── 7. Onzin tijdens het typen ───────────────────────────────────────────────
console.log("\n7. Onzin tijdens het typen");
{
  const dicht = reken({ ifc_geometrie: "1", s_o: "1", s_b: "0.5" }).blok;
  const els = leesIfcx(kopie(dicht.document)).elementen;
  const onder = els.find((e) => e.naam === "Net onder");
  const getoond = onder?.attributen["openaec::calcsheet::calc::aantalGetoond"];
  waar("h.o.h. 1 mm: een selectie, met het echte aantal erbij", getoond === 2 * VLOER_MAX_STAVEN && onder.attributen["openaec::calcsheet::calc::aantalStaven"] > 20000 && afwijkingen(kopie(dicht.document)).length === 0, `${getoond} van ${onder?.attributen["openaec::calcsheet::calc::aantalStaven"]}`);
  for (const [naam, w] of [["vloerdikte 0", { h: "0" }], ["paalafstand 0", { L_x: "0" }], ["net zonder h.o.h.", { s_o: "0" }], ["geen paalkop", { d_kop: "0" }], ["een negatieve rand", { a_r: "-0.2" }]]) {
    let blok;
    let fout = "";
    try {
      blok = reken({ ifc_geometrie: "1", ...w }).blok;
    } catch (e) {
      fout = e.message;
    }
    const kapot = blok?.document && /NaN|Infinity|null/.test(JSON.stringify(blok.document.data.filter((k) => k.attributes?.["usd::usdgeom::mesh"])));
    waar(`${naam}: geen fout en geen kapotte vorm`, !fout && !kapot && (!blok?.document || afwijkingen(kopie(blok.document)).length === 0), fout || (blok?.meldingen ?? []).join(" | "));
  }
}

// ── 8. De controle fysisch niet-lineair ─────────────────────────────────────
console.log("\n8. De controle fysisch niet-lineair is te rekenen");
if (fixture) {
  // Met de lineaire antwoorden is de paal gekozen; dan pas komt het model van de controle aan de beurt.
  const { nodes } = evaluateMetScope(parse(VLOER, PARSE), { ...MET_FEM, krachtsverdeling: "1" }, SCOPE, { toetsingen: antwoorden, toetsModus: "lezen" });
  const tekst = render(nodes);
  const meldingen = tekst.match(/regel \d+: [^<]{0,120}/g) ?? [];
  waar("het model van de controle heeft geen fouten", tekst.includes("GL+FNL") && meldingen.length === 0, meldingen.join(" | "));
}

console.log(`\nVloer op palen in IFC: ${getest} controles, ${fouten} fout(en).`);
process.exit(fouten === 0 ? 0 : 1);
