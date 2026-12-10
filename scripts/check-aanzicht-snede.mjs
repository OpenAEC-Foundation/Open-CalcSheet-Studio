/**
 * `@aanzicht` met een snede en zichtbaarheid in de rekentekst (docs/rekentaal.md):
 *
 *   1. de rekenkern leest de soort, de snede, `toon`, `verberg` en `weergave`, en laat de rest van het blad met rust;
 *   2. een bewaard aanzicht op naam werkt zoals het deed;
 *   3. de beschrijving wordt met het model een aanzicht: de doos van de snede en wat er uit staat;
 *   4. wat niet in het model staat, komt als melding en verandert het beeld niet;
 *   5. het proefmodel scripts/fixtures/model/woning.ifc heeft wat de voorbeelden noemen;
 *   6. maatvoering en schaal: de maten komen uit het model en staan op de goede plek op het vel;
 *   7. ruimten en elementen: in beeld met `toon ruimten`, een gevulde snede, labels en maten.
 *
 * Draaien:  node scripts/check-aanzicht-snede.mjs   (na npm run build --workspace=@ifc-calc/core)
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse, evaluate, render, leesAanzicht, leesSnede, leesMaat, leesWeergave, leesMaatregel, leesSchaal, SOORTWOORDEN } from "../packages/core/dist/index.js";
import { aanzichtUitDefinitie, ONDER_PEIL } from "../packages/desktop/src/store/aanzichtDefinitie.ts";
import { aanzichtStand } from "../packages/desktop/src/store/aanzichten.ts";
import { doosVan, halveHoogteBijSchaal, ingepast, maatSvg, maatTekening, maatTekst, omvang, peilTekst, projectie, schaalVan, vloerOppervlak } from "../packages/desktop/src/store/aanzichtMaten.ts";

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
  assert.deepEqual(leesAanzicht("links").definitie, { soort: "aanzicht", kant: "links", snede: null, toon: null, verberg: [], weergave: null, maten: [], schaal: null, labels: [], onbekend: [] });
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

// ── 6. Maatvoering en schaal ───────────────────────────────────────────────
{
  assert.deepEqual(leesMaatregel("stramien"), { soort: "stramien" });
  assert.deepEqual(leesMaatregel("as A tot as C"), { soort: "assen", van: "A", naar: "C" });
  assert.deepEqual(leesMaatregel('from axis "1 a" to 2'), { soort: "assen", van: "1 a", naar: "2" });
  assert.deepEqual(leesMaatregel("totaal"), { soort: "totaal" });
  assert.deepEqual(leesMaatregel("peilen"), { soort: "peilen" });
  assert.deepEqual(leesMaatregel("(2,3; 0) tot (4700 mm; 0)"), { soort: "punten", van: [2.3, 0], naar: [4.7, 0] });
  assert.equal(leesMaatregel("(1; 2) tot (1; 2; 3)"), null, "twee punten hebben evenveel getallen");
  assert.equal(leesMaatregel("overal"), null);
  assert.equal(leesSchaal("1:100"), 100);
  assert.equal(leesSchaal("1 : 50"), 50);
  assert.equal(leesSchaal("100"), null);
  const def = leesAanzicht("plattegrond", ["  schaal 1:100", "  maat stramien", "  maat totaal", "  maat ergens"]).definitie;
  assert.equal(def.schaal, 100);
  assert.deepEqual(def.maten, [{ soort: "stramien" }, { soort: "totaal" }]);
  assert.deepEqual(def.onbekend, ["maat ergens"]);
  assert.equal(maatTekst(7), "7000");
  assert.equal(maatTekst(2.4004), "2400");
  assert.deepEqual([peilTekst(0), peilTekst(2.8), peilTekst(-0.3)], ["0", "+2800", "−300"]);
  ok("de kern leest maat (stramien, assen, totaal, peilen, punten) en schaal");

  // De woning: 10 x 5 m binnenwerks, wanden 0,3 m, stramien A, B, C op x = 0, 7, 10 en 1, 2 op y = 0, 5.
  const inhoud = { min: [-0.3, -0.3, -0.2], max: [10.3, 5.3, 5.4] };
  const stramien = [
    { naam: "A", van: [0, -1.5], naar: [0, 6.5] }, { naam: "B", van: [7, -1.5], naar: [7, 6.5] }, { naam: "C", van: [10, -1.5], naar: [10, 6.5] },
    { naam: "1", van: [-1.5, 0], naar: [11.5, 0] }, { naam: "2", van: [-1.5, 5], naar: [11.5, 5] },
  ];
  const peilen = [{ naam: "00 begane grond", peil: 0 }, { naam: "01 verdieping", peil: 2.8 }];
  const V = 3 / 2;
  const B = 160;
  const tekening = (aanzicht, maten) => {
    const metSchaal = { ...aanzicht, halveHoogte: halveHoogteBijSchaal(100, V, B) };
    const stand = aanzichtStand(metSchaal, inhoud, V);
    return { stand, t: maatTekening({ maten, stand, verhouding: V, breedteMm: B, inhoud, peilen, stramien }) };
  };

  const plan = tekening({ soort: "plattegrond" }, [{ soort: "stramien" }, { soort: "totaal" }, { soort: "punten", van: [2.3, 0], naar: [4.7, 0] }]);
  bijna(schaalVan(plan.stand, V, B), 100, "het beeld is op schaal 1:100");
  const p = projectie(plan.stand, V, B);
  bijna(p.mmPerMeter, 10, "1 m in het model is 10 mm op het vel");
  const [ax, ay] = p.naarVel([0, 0, 0]);
  const [cx, cy] = p.naarVel([10, 5, 0]);
  bijna(cx - ax, 100, "x loopt naar rechts");
  bijna(ay - cy, 50, "y loopt naar boven");
  const waarden = plan.t.teksten.map((x) => x.tekst);
  assert.deepEqual(waarden, ["7000", "3000", "10000", "5000", "10600", "5600", "2400"], "stramien, het totaal, de buitenmaat en het raam");
  assert.deepEqual(plan.t.bollen.map((b) => b.tekst), ["A", "B", "C", "2", "1"]);
  assert.deepEqual(plan.t.meldingen, []);
  const onder = p.naarVel([0, -0.3, 0])[1];
  assert(plan.t.teksten.filter((x) => x.hoek === 0).every((x) => x.y > onder), "de liggende maten staan onder de tekening");
  const links = p.naarVel([-0.3, 0, 0])[0];
  assert(plan.t.teksten.filter((x) => x.hoek === -90).every((x) => x.x < links), "de staande maten staan links van de tekening");
  const hoogten = [...new Set(plan.t.teksten.filter((x) => x.hoek === 0).map((x) => Math.round(x.y * 10)))];
  assert.equal(hoogten.length, 4, "elke liggende maat heeft zijn eigen rij: de ketting, het totaal, de buitenmaat en het raam");
  const svg = maatSvg(plan.t, B, V);
  assert(svg.startsWith("<svg") && svg.includes('viewBox="0 0 160 106.67"') && svg.includes(">7000</text>") && !/NaN|undefined/.test(svg), "de vectorlaag heeft de maat van het beeld in mm");

  const voor = tekening({ soort: "aanzicht", richting: "voor" }, [{ soort: "assen", van: "a", naar: "C" }, { soort: "peilen" }, { soort: "stramien" }]);
  assert.deepEqual(voor.t.teksten.map((x) => x.tekst), ["10000", "2800", "+2800", "0", "7000", "3000", "10000"], "in een aanzicht: de assen loodrecht op het beeld, en de peilen");
  assert.deepEqual(voor.t.bollen.map((b) => b.tekst), ["A", "B", "C"], "de stramienlijnen in het vlak van het beeld doen niet mee");
  const vanLinks = tekening({ soort: "aanzicht", richting: "links" }, [{ soort: "stramien" }]);
  assert.deepEqual(vanLinks.t.bollen.map((b) => b.tekst), ["2", "1"], "van links gezien ligt as 2 links van as 1");
  assert.deepEqual(vanLinks.t.teksten.map((x) => x.tekst), ["5000"]);

  assert.deepEqual(tekening({ soort: "plattegrond" }, [{ soort: "peilen" }, { soort: "assen", van: "A", naar: "1" }, { soort: "assen", van: "A", naar: "Q" }]).t.meldingen,
    [{ soort: "peilenInPlattegrond" }, { soort: "assenKruisen", van: "A", naar: "1" }, { soort: "as", naam: "Q" }]);
  const drieD = aanzichtStand({ soort: "3d" }, inhoud, V);
  assert.deepEqual(maatTekening({ maten: [{ soort: "totaal" }], stand: drieD, verhouding: V, breedteMm: B, inhoud, peilen, stramien }).meldingen, [{ soort: "maat3d" }]);
  // Inpassen: de tekening schuift op zodat zij met haar maatlijnen midden in het beeld staat.
  const maten = [{ soort: "stramien" }, { soort: "totaal" }];
  const op200 = { soort: "plattegrond", halveHoogte: halveHoogteBijSchaal(200, V, B) };
  const invoer = { maten, stand: aanzichtStand(op200, inhoud, V), verhouding: V, breedteMm: B, inhoud, peilen, stramien };
  const pas = ingepast(invoer);
  assert.equal(pas.past, true, "op 1:200 past de woning met haar maten in een figuur van 160 mm");
  const stand2 = aanzichtStand({ ...op200, midden: pas.midden }, inhoud, V);
  assert.deepEqual(stand2.doel, pas.midden, "het aanzicht krijgt het verschoven midden, zodat het beeld meeschuift");
  const vak = omvang(pas.tekening, { ...invoer, stand: stand2 });
  bijna(Math.round((vak.x0 + vak.x1) / 2), B / 2, "tekening en maten staan samen in het midden, liggend");
  bijna(Math.round((vak.y0 + vak.y1) / 2), Math.round(B / V / 2), "en staand");
  assert(vak.x0 >= 0 && vak.y0 >= 0 && vak.x1 <= B && vak.y1 <= B / V, "alles valt binnen het beeld");
  assert.deepEqual(pas.tekening.teksten.map((x) => x.tekst), ["7000", "3000", "10000", "5000", "10600", "5600"], "verschuiven verandert geen maat");
  assert.equal(ingepast({ ...invoer, stand: plan.stand }).past, true, "op 1:100 ook, nu de tekening opschuift");
  const op50 = aanzichtStand({ soort: "plattegrond", halveHoogte: halveHoogteBijSchaal(50, V, B) }, inhoud, V);
  assert.equal(ingepast({ ...invoer, stand: op50 }).past, false, "op 1:50 past het niet: dan komt er een melding");
  ok("maatvoering: de waarden uit het model, op schaal, elk in een eigen rij buiten de tekening, samen ingepast; meldingen waar het niet kan");
}

// ── 7. Ruimten en elementen ────────────────────────────────────────────────
{
  assert.deepEqual(leesMaatregel("ruimten"), { soort: "ruimten" });
  assert.deepEqual(leesMaatregel('element "Tafel 1"'), { soort: "element", naam: "Tafel 1" });
  const def = leesAanzicht("plattegrond", ["  toon wanden, ruimten", "  label ruimten", "  maat ruimten", "  label wanden"]).definitie;
  assert.deepEqual(def.labels, ["ruimten"]);
  assert.deepEqual(def.onbekend, ["label wanden"]);

  // Ruimten zijn geen bouwdeel: ze komen in beeld als het blad ze noemt, en een snede is gevuld.
  const kennis = { ...MODEL, categorieen: [...MODEL.categorieen, "IfcSpace"] };
  const metRuimten = aanzichtUitDefinitie(def, undefined, kennis).aanzicht;
  assert.equal(metRuimten.ruimten, true);
  assert.deepEqual(metRuimten.soortenUit, ["IfcSlab", "IfcWindow", "IfcDoor", "IfcFurniture"], "naast de ruimten alleen de wanden");
  const alleenRuimten = aanzichtUitDefinitie(leesAanzicht("plattegrond", ["  toon ruimten"]).definitie, undefined, kennis).aanzicht;
  assert.equal(alleenRuimten.soortenUit, undefined, "alleen ruimten noemen laat de bouwdelen zoals ze waren");
  assert.equal(aanzichtUitDefinitie(leesAanzicht("plattegrond").definitie, undefined, kennis).aanzicht.ruimten, undefined, "zonder ze te noemen: geen ruimten");
  assert.equal(maak("plattegrond", ['snede 1,2 m boven "00 begane grond"']).aanzicht.gevuld, true, "een snede is gevuld");
  assert.equal(maak("plattegrond", []).aanzicht.gevuld, undefined);
  const open3d = maak("3d", ["snede x = 5 m"]).aanzicht;
  assert.equal(open3d.soort, "3d", "een 3D-beeld met een snede blijft 3D");
  bijna(open3d.doos.max[0], 5, "en is van rechts opengesneden, naar de kijker toe");
  ok("toon ruimten, een gevulde snede, en 3D opengesneden");

  // De vorm van een ruimte: een blok van 6,95 x 5 m, 2,6 m hoog, als twaalf driehoeken.
  const blok = (x0, y0, z0, x1, y1, z1) => {
    const p = [];
    for (const z of [z0, z1]) for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) p.push(x, y, z);
    return { posities: new Float32Array(p), indices: new Uint32Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]) };
  };
  const woon = blok(0, 0, 0, 6.95, 5, 2.6);
  assert.deepEqual(doosVan(woon.posities), { min: [0, 0, 0], max: [6.949999809265137, 5, 2.5999999046325684] });
  bijna(Math.round(vloerOppervlak(woon.posities, woon.indices) * 100) / 100, 34.75, "het vloeroppervlak is dat van de onderkant");

  const inhoud = { min: [-0.3, -0.3, -0.2], max: [10.3, 5.3, 1.2] };
  const V = 3 / 2;
  const B = 160;
  const stand = aanzichtStand({ soort: "plattegrond", halveHoogte: halveHoogteBijSchaal(100, V, B) }, inhoud, V);
  const ruimten = [
    { id: "r1", naam: "Woonkamer", doos: { min: [0, 0, 0], max: [6.95, 5, 2.6] }, onder: "34,8 m²" },
    { id: "r2", naam: "Hal", doos: { min: [7.05, 0, 0], max: [10, 5, 2.6] }, onder: "14,8 m²" },
    // Een ruimte recht onder de woonkamer: de kijker ziet haar niet.
    { id: "r0", naam: "Kelder", doos: { min: [0, 0, -2.8], max: [6.95, 5, -0.2] }, onder: "34,8 m²" },
    // Te klein voor een maat of een label.
    { id: "r3", naam: "Meterkast", doos: { min: [9.5, 5.05, 0], max: [9.9, 5.25, 2.6] } },
  ];
  const elementen = [{ id: "g-tafel", naam: "Tafel", doos: { min: [2.5, 2, 0], max: [4.3, 2.9, 0.75] } }];
  const basis = { stand, verhouding: V, breedteMm: B, inhoud, peilen: [], stramien: [], ruimten, elementen };
  const t = maatTekening({ ...basis, maten: [{ soort: "ruimten" }, { soort: "element", naam: "tafel" }, { soort: "element", naam: "Kast" }], labels: ["ruimten"] });
  assert.deepEqual(t.teksten.map((x) => x.tekst), ["6950", "5000", "2950", "5000", "1800", "900", "Woonkamer", "34,8 m²", "Hal", "14,8 m²"], "de maten in de ruimten, de tafel, en de namen met de oppervlakte");
  assert.deepEqual(t.meldingen, [{ soort: "element", naam: "Kast" }]);
  const p = projectie(stand, V, B);
  const [wx0, wy1] = p.naarVel([0, 0, 0]);
  const [wx1, wy0] = p.naarVel([6.95, 5, 0]);
  const breedte = t.teksten[0];
  assert(breedte.x > wx0 && breedte.x < wx1 && breedte.y > wy0 && breedte.y < wy1, "de maat van een ruimte staat in de ruimte zelf");
  const naam = t.teksten.find((x) => x.tekst === "Woonkamer");
  bijna(Math.round(naam.x * 10), Math.round(((wx0 + wx1) / 2) * 10), "en haar naam in het midden");
  assert.deepEqual(maatTekening({ ...basis, ruimten: [], maten: [{ soort: "ruimten" }] }).meldingen, [{ soort: "geenRuimten" }]);
  assert.deepEqual(maatTekening({ ...basis, maten: [], labels: ["ruimten"] }).teksten.map((x) => x.tekst), ["Woonkamer", "34,8 m²", "Hal", "14,8 m²"], "labels zonder maten");

  // De stramienbollen staan voorbij de laatste maatrij: geen hulplijn loopt erdoor.
  const stramien = [{ naam: "A", van: [0, -1.5], naar: [0, 6.5] }, { naam: "B", van: [7, -1.5], naar: [7, 6.5] }, { naam: "C", van: [10, -1.5], naar: [10, 6.5] }];
  const metBollen = maatTekening({ ...basis, stramien, maten: [{ soort: "stramien" }, { soort: "totaal" }, { soort: "element", naam: "Tafel" }] });
  const bolY = metBollen.bollen[0].y;
  const onderste = Math.max(...metBollen.teksten.filter((x) => x.hoek === 0).map((x) => x.y));
  assert(bolY - metBollen.bollen[0].r > onderste, "de bollen liggen onder alle liggende maten");
  const hulplijnen = metBollen.lijnen.filter((l) => l[0] === l[2]);
  assert(hulplijnen.every((l) => Math.max(l[1], l[3]) < bolY - metBollen.bollen[0].r), "en geen staande hulplijn reikt tot in een bol");
  ok("ruimten en elementen: oppervlakte, maten in de ruimte, labels, alleen wat de kijker ziet, en de bollen voorbij de maatrijen");

  const ifc = readFileSync(new URL("./fixtures/model/woning.ifc", import.meta.url), "utf8");
  assert.equal((ifc.match(/IFCSPACE\(/g) ?? []).length, 5, "woning.ifc heeft vijf ruimten");
}

console.log(`@aanzicht met snede en zichtbaarheid: ${stappen} controles geslaagd.`);
