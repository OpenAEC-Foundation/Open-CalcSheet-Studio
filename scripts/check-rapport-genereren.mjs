/**
 * Een Bbl-toets genereren uit het IFC-model (docs/rapporttemplates.md, "Genereren uit het model"):
 *
 *   1. wat uit het model wordt afgeleid: de breedte van een rechthoekige ruimte, de ramen in de gevel;
 *   2. genereren: de toets krijgt die waarden en zijn herkomst;
 *   3. het model verandert: de toets weet het, met de ruimten die nieuw, gewijzigd of vervallen zijn;
 *   4. opnieuw genereren laat staan wat de gebruiker zelf invulde;
 *   5. de herkomst gaat mee in het projectbestand en niet in een eigen template;
 *   6. het template bbl-woonfunctie is gemerkt als "uit model".
 *
 * Draaien:  node scripts/check-rapport-genereren.mjs   (na npm run build --workspace=@ifc-calc/core)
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

/** Een ruimte zoals de IFC-lezer hem geeft: een rechthoek van b × d op (x, y), vloer op z. */
const ruimte = (globalId, naam, x, y, b, d, z = 0, extra = {}) => ({
  globalId, naam, omschrijving: "", soort: "", bouwlaag: z === 0 ? "00 begane grond" : "01 verdieping", zone: "Woning A",
  oppervlakteGeometrie: b * d, nettoQto: null, brutoQto: null, hoogte: 2.6,
  min: [x, y, z], max: [x + b, y + d, z + 2.6], vlak: [], buiten: false, ...extra,
});
const raam = (globalId, naam, min, max, extra = {}) => ({ globalId, klasse: "IfcWindow", naam, bouwlaag: min[2] < 2.8 ? "00 begane grond" : "01 verdieping", min, max, ...extra });

const RUIMTEN = [
  ruimte("G-WOON", "Woonkamer", 0, 0, 7, 5),
  ruimte("G-HAL", "Hal", 7, 0, 3, 5),
  // Een L-vorm: de vloer vult zijn omhullende rechthoek niet.
  ruimte("G-KEUKEN", "Keuken", 0, 5, 4, 4, 0, { oppervlakteGeometrie: 12 }),
  ruimte("G-SLK", "Slaapkamer", 0, 0, 4, 5, 2.8),
];
const ELEMENTEN = [
  raam("W-1", "Raam voorgevel", [2.3, -0.2, 0.9], [4.7, -0.1, 2.4]),
  // Tot op de vloer: alleen het deel boven 0,6 m telt.
  raam("W-2", "Pui", [0.5, -0.2, 0], [2.0, -0.1, 2.4]),
  raam("W-3", "Raam slaapkamer", [1.0, -0.2, 3.7], [2.8, -0.1, 5.2]),
  // Een binnenraam en een raam dat schuin staat doen niet mee.
  raam("W-4", "Binnenraam", [7.0, 1.0, 1.0], [7.1, 2.0, 2.0], { eigenschappen: { IsExternal: "nee" } }),
  raam("W-5", "Schuin raam", [8.0, -1.0, 1.0], [9.0, 0.0, 2.0]),
  { globalId: "D-1", klasse: "IfcDoor", naam: "Voordeur", bouwlaag: "00 begane grond", min: [8, -0.2, 0], max: [9, -0.1, 2.3] },
];

/** De oppervlakteberekening zoals de kern hem uit het model maakt, hier met de hand. */
const oppervlakte = (ruimten) => ({
  ruimten: ruimten.map((r) => ({
    id: `r-${r.globalId}`, naam: r.naam, bouwlaag: r.bouwlaag, functie: "woonfunctie", object: "Woning A", categorie: "verblijf",
    oppervlakteM2: r.oppervlakteGeometrie, laagM2: 0, hoogteM: r.hoogte, bron: "geometrie", eigen: [], globalId: r.globalId,
  })),
  bouwlagen: [], status: "concept", revisies: [],
});

try {
  const g = await server.ssrLoadModule("/src/requirements/genereren/bblUitModel.ts");
  const { leesBblDocument, bblRuimte, zetBblRuimte } = await server.ssrLoadModule("/src/store/bblBlad.ts");
  const rt = await server.ssrLoadModule("/src/requirements/templates/rapporttemplates.ts");

  // ── 1. Afleiden ──────────────────────────────────────────────────────
  assert.equal(g.breedteVan(RUIMTEN[0]), 5, "de korte zijde van een rechthoek");
  assert.equal(g.breedteVan(RUIMTEN[2]), undefined, "een L-vorm heeft geen breedte uit het model");
  const ramen = g.ramenPerRuimte(RUIMTEN, ELEMENTEN);
  assert.deepEqual(ramen.get("G-WOON"), [
    { naam: `Raam voorgevel (${g.RAAM_UIT_MODEL})`, glasM2: 3.6 },
    { naam: `Pui (${g.RAAM_UIT_MODEL})`, glasM2: 2.7 },
  ], "twee ramen in de voorgevel; de pui telt vanaf 0,6 m");
  assert.deepEqual(ramen.get("G-SLK"), [{ naam: `Raam slaapkamer (${g.RAAM_UIT_MODEL})`, glasM2: 2.7 }], "het raam op de verdieping hoort bij de slaapkamer, niet bij de woonkamer eronder");
  assert.equal(ramen.get("G-HAL"), undefined, "een binnenraam, een schuin raam en een deur zijn geen ramen van de hal");
  assert(ramen.get("G-WOON").every((r) => r.cb === undefined && r.cu === undefined), "de factoren blijven leeg");
  ok("afleiden: breedte alleen bij een rechthoek, ramen per ruimte met de maat boven 0,6 m en zonder factoren");

  // ── 2. Genereren ─────────────────────────────────────────────────────
  const model = { bestandsnaam: "woning.ifc", versie: "v1", ruimten: RUIMTEN, elementen: ELEMENTEN };
  const opp = oppervlakte(RUIMTEN);
  const doc = g.genereerBbl(undefined, opp, model, "2026-12-08T10:00:00.000Z");
  assert.equal(doc.model.bestandsnaam, "woning.ifc");
  assert.equal(Object.keys(doc.model.ruimten).length, 4);
  assert.equal(bblRuimte(doc, "r-G-WOON").breedteM, 5);
  assert.equal(bblRuimte(doc, "r-G-WOON").ramen.length, 2);
  assert.equal(bblRuimte(doc, "r-G-KEUKEN").breedteM, undefined);
  assert.equal(bblRuimte(doc, "r-G-WOON").aeM2, undefined, "het daglicht zelf wordt niet ingevuld");
  assert.equal(g.modelstand(doc.model, "v1"), "actueel");
  assert.equal(g.modelstand(undefined, "v1"), "los");
  assert.equal(g.modelstand(doc.model, null), "zonder");
  assert.equal(g.modelversie({ data: "abc", grootte: 3 }), g.modelversie({ data: "abc", grootte: 3 }));
  assert.notEqual(g.modelversie({ data: "abc", grootte: 3 }), g.modelversie({ data: "abd", grootte: 3 }));
  ok("genereren: breedtes en ramen in de toets, de herkomst erbij, de stand ten opzichte van het model");

  // ── 3. Het model verandert ───────────────────────────────────────────
  const gewijzigd = [
    ruimte("G-WOON", "Woonkamer", 0, 0, 7, 4.5),
    ruimte("G-KEUKEN", "Keuken", 0, 5, 4, 4, 0, { oppervlakteGeometrie: 12 }),
    ruimte("G-SLK", "Slaapkamer", 0, 0, 4, 5, 2.8),
    ruimte("G-BERG", "Berging", 7, 0, 3, 2),
  ];
  assert.equal(g.modelstand(doc.model, "v2"), "gewijzigd");
  const verschil = g.verschilMetModel(doc.model, gewijzigd);
  assert.deepEqual(verschil, { nieuw: ["Berging"], vervallen: ["Hal"], gewijzigd: ["Woonkamer"] });
  assert.equal(g.aantalVerschillen(verschil), 3);
  assert.equal(g.aantalVerschillen(g.verschilMetModel(doc.model, RUIMTEN)), 0);
  ok("gewijzigd model: nieuw, gewijzigd en vervallen met de namen van de ruimten");

  // ── 4. Opnieuw genereren ─────────────────────────────────────────────
  let eigen = zetBblRuimte(doc, "r-G-SLK", { breedteM: 3.8, ventilatieDm3s: 18 });
  eigen = zetBblRuimte(eigen, "r-G-WOON", { ramen: [{ naam: "Voorgevel", glasM2: 3.1, cb: 0.75, cu: 1 }], opmerking: "glas nagemeten" });
  eigen = { ...eigen, status: "definitief" };
  const opnieuw = g.genereerBbl(eigen, oppervlakte(gewijzigd), { ...model, versie: "v2", ruimten: gewijzigd }, "2026-12-09T10:00:00.000Z");
  assert.equal(bblRuimte(opnieuw, "r-G-WOON").breedteM, 4.5, "een waarde uit het model volgt het model");
  assert.equal(bblRuimte(opnieuw, "r-G-SLK").breedteM, 3.8, "een eigen breedte blijft");
  assert.equal(bblRuimte(opnieuw, "r-G-SLK").ventilatieDm3s, 18);
  assert.deepEqual(bblRuimte(opnieuw, "r-G-WOON").ramen, [{ naam: "Voorgevel", glasM2: 3.1, cb: 0.75, cu: 1 }], "eigen ramen blijven");
  assert.equal(bblRuimte(opnieuw, "r-G-WOON").opmerking, "glas nagemeten");
  assert.equal(bblRuimte(opnieuw, "r-G-BERG").breedteM, 2, "een nieuwe ruimte doet mee");
  assert.equal(opnieuw.model.versie, "v2");
  assert.equal(g.modelstand(opnieuw.model, "v2"), "actueel");
  assert.equal(opnieuw.status, "concept", "een vastgestelde toets die verandert, is weer een concept");
  const zelfde = g.genereerBbl({ ...doc, status: "definitief" }, opp, model, "2026-12-09T10:00:00.000Z");
  assert.equal(zelfde.status, "definitief", "verandert er niets, dan blijft de status");
  ok("opnieuw genereren: het model volgt, eigen invoer blijft, de status gaat alleen terug als er iets verandert");

  // ── 5. Bestand en template ───────────────────────────────────────────
  const weer = leesBblDocument(JSON.parse(JSON.stringify(opnieuw)));
  assert.deepEqual(weer.model, opnieuw.model, "de herkomst overleeft opslaan en openen");
  assert.equal(leesBblDocument({ ...opnieuw, model: { bestandsnaam: "x" } }).model, undefined, "een onvolledige herkomst vervalt, de toets blijft");
  const blad = rt.bladAlsTemplate({ templateId: "bbl-ruimten", naam: "Bbl", bbl: opnieuw });
  assert.equal(blad.document.model, undefined, "een eigen template neemt de herkomst van dit project niet mee");
  ok("de herkomst gaat mee in het projectbestand en niet in een eigen template");

  // ── 6. Het template ──────────────────────────────────────────────────
  const tpl = rt.INGEBOUWD.find((t) => t.id === "bbl-woonfunctie");
  assert.equal(tpl.uitModel, true);
  assert.deepEqual(tpl.bladen.map((b) => b.soort), ["rekenblad"], "het rapport maakt alleen rekenbladen");
  const kaal = { formaat: 1, id: "proef", groep: "gebouw", naam: { nl: "Proef", en: "Test" }, uitleg: { nl: "x", en: "x" } };
  assert.equal(rt.leesTemplate({ ...kaal, uitModel: true, bladen: [{ soort: "bbl" }] }).fout, null);
  assert.equal(rt.leesTemplate({ ...kaal, uitModel: true, bladen: [{ soort: "rekenblad", bron: "a = 1" }] }).fout, null);
  assert.match(rt.leesTemplate({ ...kaal, uitModel: true, bladen: [{ soort: "oppervlakte" }] }).fout, /Bbl-toets/);
  assert.match(rt.leesTemplate({ ...kaal, uitModel: "ja", bladen: [{ soort: "bbl" }] }).fout, /uitModel/);
  ok("template: bbl-woonfunctie is gemerkt uit model; uitModel zonder rekenblad of Bbl-toets, of met een andere waarde wordt geweigerd");

  console.log(`Genereren uit het model: ${stappen} controles geslaagd.`);
} finally {
  await server.close();
  dom.window.close();
}
