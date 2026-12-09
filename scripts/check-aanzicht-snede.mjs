/**
 * `@aanzicht` met een snede en zichtbaarheid in de rekentekst (docs/rekentaal.md):
 *
 *   1. de rekenkern leest de soort, de snede, `toon`, `verberg` en `weergave`, en laat de rest van het blad met rust;
 *   2. een bewaard aanzicht op naam werkt zoals het deed;
 *   3. de beschrijving wordt met het model een aanzicht: de doos van de snede en wat er uit staat;
 *   4. wat niet in het model staat, komt als melding en verandert het beeld niet;
 *   5. het proefmodel scripts/fixtures/model/woning.ifc heeft wat de voorbeelden noemen.
 *
 * Draaien:  node scripts/check-aanzicht-snede.mjs   (na npm run build --workspace=@ifc-calc/core)
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse, evaluate, render, leesAanzicht, leesSnede, leesMaat, leesWeergave, SOORTWOORDEN } from "../packages/core/dist/index.js";
import { aanzichtUitDefinitie, ONDER_PEIL } from "../packages/desktop/src/store/aanzichtDefinitie.ts";

let stappen = 0;
const ok = (tekst) => {
  stappen++;
  console.log(`  OK  ${tekst}`);
};
const bijna = (a, b, wat) => assert(Math.abs(a - b) < 1e-9, `${wat}: ${a} ≠ ${b}`);

// ── 1. De rekenkern ────────────────────────────────────────────────────────
{
  assert.equal(leesMaat("1,2 m"), 1.2);
  assert.equal(leesMaat("1200 mm"), 1.2);
  assert.equal(leesMaat("120cm"), 1.2);
  assert.equal(leesMaat("3"), 3);
  assert.equal(leesMaat("drie"), null);
  assert.deepEqual(leesSnede('1,2 m boven "00 begane grond"'), { vlak: "z", hoogte: 1.2, boven: "00 begane grond", diepte: null });
  assert.deepEqual(leesSnede("z = 4 m"), { vlak: "z", hoogte: 4, boven: null, diepte: null });
  assert.deepEqual(leesSnede("x = 3500 mm vanaf rechts"), { vlak: "x", op: 3.5, vanaf: "rechts", diepte: null });
  assert.deepEqual(leesSnede("door as B vanaf links diepte 1,5 m"), { vlak: "as", as: "B", vanaf: "links", diepte: 1.5 });
  assert.deepEqual(leesSnede("through axis 2 depth 2 m from front"), { vlak: "as", as: "2", vanaf: "voor", diepte: 2 });
  assert.equal(leesSnede("ergens in het midden"), null);

  const a = leesAanzicht("plattegrond breedte=160", ['  snede 1,2 m boven "00 begane grond"', '  toon wanden, ramen, IfcDoor, bouwlaag "00, links"', "  verberg meubels, iets raars"]);
  assert.equal(a.naam, "");
  assert.equal(a.breedte, 160);
  assert.equal(a.definitie.soort, "plattegrond");
  assert.deepEqual(a.definitie.toon, [{ klasse: "IfcWall" }, { klasse: "IfcWindow" }, { klasse: "IfcDoor" }, { bouwlaag: "00, links" }]);
  assert.deepEqual(a.definitie.verberg, [{ klasse: SOORTWOORDEN.meubels }]);
  assert.deepEqual(a.definitie.onbekend, ["iets raars"]);
  assert.deepEqual(leesAanzicht("links").definitie, { soort: "aanzicht", kant: "links", snede: null, toon: null, verberg: [], weergave: null, onbekend: [] });
  assert.equal(leesAanzicht("section").definitie.soort, "doorsnede");
  assert.equal(leesAanzicht("3d", ["  toon wanden", "  toon alles"]).definitie.toon, null, "toon alles zet alles weer aan");
  assert.equal(leesWeergave("verborgen lijnen"), "verborgen");
  assert.equal(leesWeergave("Hidden Line"), "verborgen");
  assert.equal(leesWeergave("draadmodel"), "draad");
  assert.equal(leesWeergave("wireframe"), "draad");
  assert.equal(leesWeergave("shaded"), "geschaduwd");
  assert.equal(leesWeergave("consistent colors"), "kleuren");
  assert.equal(leesWeergave("glanzend"), null);
  assert.equal(leesAanzicht("plattegrond", ["  weergave verborgen lijnen"]).definitie.weergave, "verborgen");
  assert.deepEqual(leesAanzicht("3d", ["  weergave glanzend"]).definitie.onbekend, ["weergave glanzend"]);
  ok("de kern leest maten, sneden, soorten, bouwlagen, de weergave en wat niet te lezen is");

  const bron = [
    "a = 3 m",
    "@aanzicht plattegrond breedte=160",
    '  snede 1,2 m boven "00 begane grond"',
    "  toon wanden, ramen",
    "toon = a*2",
    "@aanzicht doorsnede",
    "  snede door as 3 vanaf links",
    "@end",
    "b = toon + 1 m",
    '@aanzicht "Voorgevel" breedte=120',
  ].join("\n");
  const boom = evaluate(parse(bron));
  const html = render(boom.nodes ?? boom);
  const figuren = [...html.matchAll(/<figure class="calc-aanzicht"([^>]*)>/g)].map((m) => m[1]);
  assert.equal(figuren.length, 3);
  assert(/data-def=/.test(figuren[0]) && /data-breedte="160"/.test(figuren[0]) && /data-aanzicht=""/.test(figuren[0]));
  assert(/&quot;as&quot;:&quot;3&quot;/.test(figuren[1]), "de tweede figuur draagt de snede door as 3");
  assert(/data-aanzicht="Voorgevel"/.test(figuren[2]) && !/data-def/.test(figuren[2]));
  assert(!/snede|@end/.test(html.replace(/data-def="[^"]*"/g, "")), "de regels van het blok staan niet als tekst in de uitwerking");
  assert(/7/.test(html), "de formules om het blok heen rekenen door: b = 7 m");
  ok("in een blad: drie figuren, het blok is geen rekenwerk, de formules eromheen rekenen door");
}

// ── 2. Een bewaard aanzicht ────────────────────────────────────────────────
{
  assert.deepEqual(leesAanzicht('"Begane grond"'), { naam: "Begane grond", breedte: null });
  assert.deepEqual(leesAanzicht("Voorgevel breedte=120"), { naam: "Voorgevel", breedte: 120 });
  assert.deepEqual(leesAanzicht('"links"'), { naam: "links", breedte: null }, "tussen aanhalingstekens is het een naam");
  const metRegels = leesAanzicht('"Begane grond"', ["  verberg meubels"]);
  assert.equal(metRegels.naam, "Begane grond");
  assert.equal(metRegels.definitie.soort, null);
  ok("een naam blijft een naam; regels eronder gaan over het bewaarde aanzicht heen");
}

// ── 3. Van beschrijving naar aanzicht ──────────────────────────────────────
const MODEL = {
  grenzen: { min: [-0.3, -0.3, -0.2], max: [10.3, 5.3, 5.4] },
  peilen: [{ naam: "00 begane grond", peil: 0 }, { naam: "01 verdieping", peil: 2.8 }],
  stramien: [
    { naam: "A", van: [0, -1.5], naar: [0, 6.5] },
    { naam: "B", van: [7, -1.5], naar: [7, 6.5] },
    { naam: "1", van: [-1.5, 0], naar: [11.5, 0] },
    { naam: "S", van: [0, 0], naar: [5, 5] },
  ],
  categorieen: ["IfcSlab", "IfcWall", "IfcWindow", "IfcDoor", "IfcFurniture"],
  bouwlagen: ["00 begane grond", "01 verdieping"],
};
const maak = (kop, regels, basis) => aanzichtUitDefinitie(leesAanzicht(kop, regels.map((r) => `  ${r}`)).definitie, basis, MODEL);
{
  const plan = maak("plattegrond", ['snede 1,2 m boven "01 verdieping"', "verberg meubels"]);
  assert.equal(plan.aanzicht.soort, "plattegrond");
  bijna(plan.aanzicht.doos.max[2], 4.0, "de snede ligt 1,2 m boven het peil van de verdieping");
  bijna(plan.aanzicht.doos.min[2], 2.8 - ONDER_PEIL, "en het beeld reikt tot net onder die vloer");
  assert.deepEqual(plan.aanzicht.soortenUit, ["IfcFurniture"]);
  assert.deepEqual(plan.meldingen, []);

  const snedeB = maak("doorsnede", ["snede door as B vanaf links diepte 1,5 m"]);
  assert.equal(snedeB.aanzicht.soort, "aanzicht");
  assert.equal(snedeB.aanzicht.richting, "links");
  bijna(snedeB.aanzicht.doos.min[0], 7, "wat voor as B ligt, valt weg");
  bijna(snedeB.aanzicht.doos.max[0], 8.5, "en de diepte zet het achterste vlak");
  const vanRechts = maak("doorsnede", ["snede x = 7 m vanaf rechts"]);
  assert.equal(vanRechts.aanzicht.richting, "rechts");
  bijna(vanRechts.aanzicht.doos.max[0], 7, "van rechts gezien valt de hoge kant weg");
  const as1 = maak("doorsnede", ["snede door as 1"]);
  assert.equal(as1.aanzicht.richting, "voor", "een as langs x geeft een snede loodrecht op y, van voren gezien");
  bijna(as1.aanzicht.doos.min[1], 0, "op y = 0");
  assert.equal(maak("rechts", ["snede x = 5 m"]).aanzicht.richting, "rechts", "@aanzicht rechts bepaalt de kant als de snede niets zegt");

  const alleen = maak("3d", ["toon wanden, ramen", 'toon bouwlaag "01 VERDIEPING"']);
  assert.equal(alleen.aanzicht.soort, "3d");
  assert.deepEqual(alleen.aanzicht.soortenUit, ["IfcSlab", "IfcDoor", "IfcFurniture"]);
  assert.deepEqual(alleen.aanzicht.lagenUit, ["00 begane grond"], "de naam van een bouwlaag let niet op hoofdletters");

  const basis = { id: "a3", naam: "Begane grond", soort: "plattegrond", doos: { min: [0, 0, 0], max: [5, 5, 3] }, soortenUit: ["IfcDoor"], modellen: ["m1"] };
  const over = maak('"Begane grond"', ["verberg meubels"], basis);
  assert.equal(over.aanzicht.naam, "Begane grond");
  assert.deepEqual(over.aanzicht.doos, basis.doos, "zonder snede blijft de doos van het bewaarde aanzicht");
  assert.deepEqual(over.aanzicht.soortenUit, ["IfcDoor", "IfcFurniture"]);
  assert.deepEqual(over.aanzicht.modellen, ["m1"]);
  assert.equal(maak("plattegrond", ["weergave verborgen lijnen"]).aanzicht.weergave, "verborgen");
  assert.equal(maak("plattegrond", ["weergave geschaduwd"]).aanzicht.weergave, undefined, "geschaduwd is de standaard en staat er niet bij");
  assert.equal(maak('"Begane grond"', ["verberg meubels"], { ...basis, weergave: "draad" }).aanzicht.weergave, "draad", "zonder regel: de weergave van het bewaarde aanzicht");
  assert.equal(maak('"Begane grond"', ["weergave kleuren"], { ...basis, weergave: "draad" }).aanzicht.weergave, "kleuren");
  ok("plattegrond, doorsnede langs een as of op een maat, kant en diepte, soorten en bouwlagen, de weergave, over een bewaard aanzicht heen");
}

// ── 4. Wat niet in het model staat ─────────────────────────────────────────
{
  const hele = { min: MODEL.grenzen.min.map((v) => v - 0.1), max: MODEL.grenzen.max.map((v) => v + 0.1) };
  const laag = maak("plattegrond", ['snede 1,2 m boven "zolder"']);
  assert.deepEqual(laag.meldingen, [{ soort: "bouwlaag", naam: "zolder" }]);
  assert.deepEqual(laag.aanzicht.doos, hele, "zonder de bouwlaag blijft het hele model in beeld");
  assert.deepEqual(maak("doorsnede", ["snede door as Q"]).meldingen, [{ soort: "as", naam: "Q" }]);
  assert.deepEqual(maak("doorsnede", ["snede door as S"]).meldingen, [{ soort: "schuineAs", naam: "S" }]);
  const kant = maak("doorsnede", ["snede x = 5 m vanaf voor"]);
  assert.deepEqual(kant.meldingen, [{ soort: "kant", kant: "voor" }]);
  assert.equal(kant.aanzicht.richting, "links", "een kant die niet bij het vlak past: de standaardkant");
  assert.deepEqual(maak("3d", ["toon wanden, kozijnstijlen", 'verberg bouwlaag "kelder"']).meldingen, [{ soort: "onbekend", tekst: "kozijnstijlen" }, { soort: "bouwlaag", naam: "kelder" }]);
  assert.deepEqual(maak("doorsnede", ["snede x = 50 m"]).aanzicht.doos, hele, "een snede buiten het model snijdt niets");
  assert.equal(aanzichtUitDefinitie(leesAanzicht("plattegrond").definitie, undefined, { ...MODEL, grenzen: null }).aanzicht.doos, undefined, "een leeg model heeft geen doos");
  ok("onbekende bouwlaag, as, soort en kant: een melding, en het beeld blijft zoals het zonder die regel was");
}

// ── 5. Het proefmodel ──────────────────────────────────────────────────────
{
  const ifc = readFileSync(new URL("./fixtures/model/woning.ifc", import.meta.url), "utf8");
  for (const wat of ["'00 begane grond'", "'01 verdieping'", "IFCGRIDAXIS('B'", "IFCWALL(", "IFCWINDOW(", "IFCDOOR(", "IFCFURNITURE("]) assert(ifc.includes(wat), `woning.ifc: ${wat}`);
  ok("woning.ifc heeft de bouwlagen, het stramien en de soorten uit de voorbeelden");
}

console.log(`@aanzicht met snede en zichtbaarheid: ${stappen} controles geslaagd.`);
