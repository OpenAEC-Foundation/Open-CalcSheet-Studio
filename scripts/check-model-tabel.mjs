/**
 * `@tabel` (een tabel uit het model) en het Bbl-rapport dat uit het model wordt gegenereerd
 * (docs/rekentaal.md, docs/rapporttemplates.md):
 *
 *   1. de rekenkern leest de bron, `waar`, `kolom`, `toets` en `totaal`, en laat de rest van het blad met rust;
 *   2. de tabel: de waarden uit de vorm van de elementen, een filter, eenheden, een toets per rij en een som;
 *   3. wat niet kan, komt als melding;
 *   4. het rapport: uitgangspunten, een plattegrond per bouwlaag, een doorsnede en de toets van de vrije hoogte, als rekentekst die de kern leest;
 *   5. de aansluiting in de app;
 *   6. rekenen met het model: namen uit de tabel in formules, een grens uit het blad, en de UC en het oordeel van de toets.
 *
 * Draaien:  node scripts/check-model-tabel.mjs   (na npm run build --workspace=@ifc-calc/core)
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse, evaluate, render, leesModelTabel, rekenModelTabel } from "../packages/core/dist/index.js";
import { alsModelRij, maakTabel, tabelHtml, veldWaarde } from "../packages/desktop/src/store/modelTabel.ts";
import { bblRapportBladen } from "../packages/desktop/src/requirements/genereren/bblRapport.ts";

let stappen = 0;
const ok = (tekst) => {
  stappen++;
  console.log(`  OK  ${tekst}`);
};
const lees = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// ── 1. De rekenkern ────────────────────────────────────────────────────────
{
  const t = leesModelTabel('ruimten "Ruimten begane grond"', [
    '  waar bouwlaag = "00 begane grond"',
    '  kolom "Ruimte" = naam',
    "  kolom oppervlakte",
    '  kolom "Vrije hoogte" = hoogte mm',
    "  toets hoogte >= 2,6 m",
    "  toets oppervlakte >= 5",
    "  totaal oppervlakte",
    "  kolom kleur",
    "  toets naam >= 3",
  ]);
  assert.deepEqual(t.bron, { soort: "ruimten" });
  assert.equal(t.titel, "Ruimten begane grond");
  assert.deepEqual(t.waar, [{ veld: "bouwlaag", waarde: "00 begane grond" }]);
  assert.deepEqual(t.kolommen, [{ kop: "Ruimte", veld: "naam", eenheid: null }, { kop: null, veld: "oppervlakte", eenheid: null }, { kop: "Vrije hoogte", veld: "hoogte", eenheid: "mm" }]);
  assert.deepEqual(t.toetsen, [{ veld: "hoogte", op: ">=", grens: 2.6, tekst: "2,6 m" }, { veld: "oppervlakte", op: ">=", grens: 5, tekst: "5 m²" }]);
  assert.deepEqual(t.totalen, ["oppervlakte"]);
  assert.deepEqual(t.onbekend, ["kolom kleur", "toets naam >= 3"]);
  assert.deepEqual(leesModelTabel("wanden").bron, { soort: "klasse", klasse: "IfcWall" });
  assert.deepEqual(leesModelTabel("IfcSpace").bron, { soort: "ruimten" });
  assert.deepEqual(leesModelTabel("storeys").bron, { soort: "bouwlagen" });
  assert.equal(leesModelTabel("dingen").bron, null);
  assert.deepEqual(leesModelTabel("ruimten", ["  toets hoogte ≥ 2600 mm"]).toetsen, [{ veld: "hoogte", op: ">=", grens: 2.6, tekst: "2600 mm" }]);

  const bron = ["a = 3 m", '@tabel ruimten "Ruimten"', "  kolom naam", "  toets hoogte >= 2,6 m", "kolom = a*2", "@tabel bouwlagen", "b = kolom + 1 m"].join("\n");
  const boom = evaluate(parse(bron));
  const html = render(boom.nodes ?? boom);
  const plekken = [...html.matchAll(/<div class="calc-modeltabel" data-def="([^"]*)">/g)].map((m) => JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&")));
  assert.equal(plekken.length, 2);
  assert.deepEqual(plekken[0].toetsen[0].grens, 2.6);
  assert.deepEqual(plekken[1].bron, { soort: "bouwlagen" });
  assert(!/toets hoogte/.test(html.replace(/data-def="[^"]*"/g, "")), "de regels van het blok staan niet als tekst in de uitwerking");
  assert(/7/.test(html), "de formules om het blok heen rekenen door: b = 7 m");
  ok("de kern leest bron, titel, waar, kolom, toets en totaal; het blok is geen rekenwerk");
}

// ── 2. De tabel ────────────────────────────────────────────────────────────
const W = {
  veld: { naam: "Naam", bouwlaag: "Bouwlaag", klasse: "Klasse", oppervlakte: "Oppervlakte", hoogte: "Hoogte", breedte: "Breedte", lengte: "Lengte", onderkant: "Onderkant", bovenkant: "Bovenkant", peil: "Peil" },
  eis: "Eis", oordeel: "Oordeel", voldoet: "voldoet", voldoetNiet: "voldoet niet", nietGetoetst: "niet getoetst", totaal: "Totaal",
  getal: (n, d) => n.toFixed(d).replace(".", ","),
};
const ruimte = (naam, bouwlaag, x0, x1, hoogte, z = 0) => ({ id: `g-${naam}`, naam, bouwlaag, klasse: "IfcSpace", doos: { min: [x0, 0, z], max: [x1, 5, z + hoogte] }, oppervlakte: (x1 - x0) * 5 });
const RUIMTEN = [
  ruimte("Woonkamer", "00 begane grond", 0, 6.95, 2.6),
  ruimte("Hal", "00 begane grond", 7.05, 10, 2.6),
  ruimte("Berging", "00 begane grond", 10.1, 11.5, 2.2),
  ruimte("Slaapkamer", "01 verdieping", 0, 4, 2.6, 2.8),
];
const PEILEN = [{ naam: "00 begane grond", peil: 0 }, { naam: "01 verdieping", peil: 2.8 }];
{
  assert.equal(veldWaarde(RUIMTEN[0], "breedte"), 5, "de breedte is de korte zijde");
  assert.equal(veldWaarde(RUIMTEN[0], "lengte"), 6.95);
  assert.equal(veldWaarde(RUIMTEN[3], "onderkant"), 2.8);

  const def = leesModelTabel('ruimten "Ruimten begane grond"', ['  waar bouwlaag = "00 BEGANE GROND"', '  kolom "Ruimte" = naam', "  kolom oppervlakte", "  kolom hoogte mm", "  toets hoogte >= 2,6 m", "  totaal oppervlakte"]);
  const t = maakTabel(def, RUIMTEN, PEILEN, W);
  assert.deepEqual(t.koppen.map((k) => k.tekst), ["Ruimte", "Oppervlakte (m²)", "Hoogte (mm)", "Eis hoogte", "Oordeel"]);
  assert.deepEqual(t.rijen.map((r) => r.cellen), [
    ["Woonkamer", "34,8", "2600", "≥ 2,6 m", "voldoet"],
    ["Hal", "14,8", "2600", "≥ 2,6 m", "voldoet"],
    ["Berging", "7,0", "2200", "≥ 2,6 m", "voldoet niet"],
  ], "alleen de begane grond (de naam let niet op hoofdletters), in de eenheid van de kolom, met het oordeel per rij");
  assert.deepEqual(t.rijen.map((r) => r.oordelen[0]), [true, true, false]);
  assert.deepEqual(t.totaal, ["Totaal", "56,5", "", "", ""]);
  assert.deepEqual(t.meldingen, []);
  const html = tabelHtml(t);
  assert(html.includes("<strong>Ruimten begane grond</strong>") && html.includes('class="calc-modeltabel-fout">voldoet niet<') && html.includes('class="calc-modeltabel-goed">voldoet<') && html.includes('<tr class="som">'));
  assert(tabelHtml(maakTabel(leesModelTabel('ruimten "<b>x</b>"'), RUIMTEN, PEILEN, W)).includes("&lt;b&gt;x&lt;/b&gt;"), "een titel is tekst, geen html");

  const kaal = maakTabel(leesModelTabel("ruimten"), RUIMTEN, PEILEN, W);
  assert.deepEqual(kaal.koppen.map((k) => k.tekst), ["Naam", "Bouwlaag", "Oppervlakte (m²)"], "zonder kolommen: naam, bouwlaag en oppervlakte");
  assert.equal(kaal.rijen.length, 4);
  const lagen = maakTabel(leesModelTabel("bouwlagen"), [], PEILEN, W);
  assert.deepEqual(lagen.rijen.map((r) => r.cellen), [["00 begane grond", "0,00"], ["01 verdieping", "2,80"]]);
  assert.equal(maakTabel(leesModelTabel("ruimten", ["  toets hoogte >= 2,6 m"]), [ruimte("Net", "00", 0, 1, 2.5996)], PEILEN, W).rijen[0].oordelen[0], true, "een halve mm onder de grens telt als gehaald");
  ok("de tabel: filter, eenheden, toets per rij met kleur, som, en de bouwlagen");
}

// ── 3. Wat niet kan ────────────────────────────────────────────────────────
{
  assert.deepEqual(maakTabel(leesModelTabel("dingen"), RUIMTEN, PEILEN, W).meldingen, [{ soort: "onbekend", tekst: "@tabel dingen" }, { soort: "geenBron" }]);
  assert.deepEqual(maakTabel(leesModelTabel("ruimten", ['  waar bouwlaag = "zolder"', "  totaal oppervlakte"]), RUIMTEN, PEILEN, W).meldingen, [{ soort: "leeg" }]);
  assert.deepEqual(maakTabel(leesModelTabel("ruimten", ["  kolom kleur"]), RUIMTEN, PEILEN, W).meldingen, [{ soort: "onbekend", tekst: "kolom kleur" }]);
  ok("een onbekende bron, een filter zonder rijen en een onbekend veld: een melding");
}

// ── 4. Het rapport ─────────────────────────────────────────────────────────
{
  const bladen = bblRapportBladen({ bestandsnaam: "woning's.ifc", datum: "10-12-2026", bouwlagen: ["00 begane grond", '01 "verdieping"'], snedeY: 2.5, taal: "nl" });
  assert.deepEqual(bladen.map((b) => b.naam), ["Uitgangspunten", "Plattegrond 00 begane grond", "Plattegrond 01 ’verdieping’", "Doorsnede", "Toets vrije hoogte"]);
  for (const b of bladen) {
    const boom = evaluate(parse(b.bron));
    const html = render(boom.nodes ?? boom);
    assert.deepEqual(boom.errors ?? [], [], `${b.naam}: de rekentekst leest zonder fout`);
    for (const m of html.matchAll(/data-def="([^"]*)"/g)) {
      const def = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
      assert.deepEqual(def.onbekend, [], `${b.naam}: elke regel van elk blok is begrepen`);
    }
  }
  const plan = bladen[1].bron;
  assert(plan.includes('snede 1,2 m boven "00 begane grond"') && plan.includes("label ruimten") && plan.includes("maat ruimten") && plan.includes('waar bouwlaag = "00 begane grond"'));
  assert(bladen[3].bron.includes("snede y = 2,5 m") && bladen[3].bron.includes("maat peilen"));
  assert(bladen[0].bron.includes("woning’s.ifc") && bladen[0].bron.includes("@tabel bouwlagen"));
  // De toets: de grens is een invoerveld. Zonder normpakket staat hij op 0 (niet getoetst); met een
  // pakket staat de waarde van het pakket er, met zijn bron. Een getal staat nooit in de tabel zelf.
  assert(!bladen.some((b) => /^\s+(toets|check) \S+ *[<>]=? *\d/m.test(b.bron)), "het rapport zet zelf geen grenswaarde in een tabel");
  const toets = bladen[4].bron;
  assert(toets.includes("h_eis = ?{0} m") && toets.includes("  toets hoogte >= h_eis") && toets.includes("  kleinste h_min = hoogte") && toets.includes("UC_max = h_eis/h_min") && toets.includes("Met 0 is er niet getoetst"));
  const metEis = bblRapportBladen({ bestandsnaam: "x.ifc", datum: "d", bouwlagen: [], snedeY: null, taal: "nl", hoogteEis: { waarde: 2.6, bron: "Pakket, art. 1" } })[1].bron;
  assert(metEis.includes("h_eis = ?{2,6} m") && metEis.includes("(Pakket, art. 1)") && !metEis.includes("Met 0"), "de grens uit het normpakket staat in het invoerveld, met zijn bron");
  assert.equal(bblRapportBladen({ bestandsnaam: "x.ifc", datum: "d", bouwlagen: [], snedeY: null, taal: "nl" }).length, 2, "zonder bouwlagen en zonder snede: de uitgangspunten en de toets");
  // In een andere taal dan Nederlands staat ook de rekentekst zelf in het Engels, en leest de kern hetzelfde.
  const nl = bblRapportBladen({ bestandsnaam: "x.ifc", datum: "d", bouwlagen: ["L0"], snedeY: 2.5, taal: "nl-NL" });
  const en = bblRapportBladen({ bestandsnaam: "x.ifc", datum: "d", bouwlagen: ["L0"], snedeY: 2.5, taal: "en" });
  assert.deepEqual(en.map((b) => b.naam), ["Basis", "Floor plan L0", "Section", "Check clear height"]);
  assert(en[3].bron.includes("  check height >= h_eis") && en[3].bron.includes("  smallest h_min = height"));
  assert.deepEqual(bblRapportBladen({ bestandsnaam: "x.ifc", datum: "d", bouwlagen: ["L0"], snedeY: 2.5, taal: "lt" }).map((b) => b.bron), en.map((b) => b.bron), "een andere taal dan Nederlands krijgt Engels");
  const code = (b) => b.bron.split("\n").filter((r) => r && !r.startsWith("'") && !r.startsWith("#")).join("\n");
  const NEDERLANDS = /@aanzicht|@tabel|\b(snede|boven|weergave|verborgen|ruimten|maat|totaal|peilen|bouwlagen|bouwlaag|waar|kolom|naam|oppervlakte|hoogte|breedte|lengte|plattegrond|doorsnede)\b/;
  for (const b of en) assert(!NEDERLANDS.test(code(b).replace(/"[^"]*"/g, '""')), `${b.naam}: geen Nederlands woord in de Engelse rekentekst\n${code(b)}`);
  assert(en[1].bron.includes('@view plan width=170') && en[1].bron.includes('section 1.2 m above "L0"') && en[1].bron.includes('where storey = "L0"') && en[2].bron.includes("section at y = 2.5 m"));
  const defs = (bladen) => bladen.flatMap((b) => {
    const boom = evaluate(parse(b.bron));
    assert.deepEqual(boom.errors ?? [], [], `${b.naam}: leest zonder fout`);
    return [...render(boom.nodes ?? boom).matchAll(/data-def="([^"]*)"/g)].map((m) => {
      const def = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
      // De titel en de koppen zijn tekst voor de lezer en verschillen per taal; de rest is de beschrijving.
      return { ...def, titel: "", kolommen: def.kolommen?.map((k) => ({ ...k, kop: null })), toetsen: undefined };
    });
  });
  assert.deepEqual(defs(en), defs(nl), "de Engelse en de Nederlandse rekentekst beschrijven dezelfde aanzichten en tabellen");
  assert.equal(defs(en).length, 7);
  ok("het rapport: uitgangspunten, een plattegrond per bouwlaag, een doorsnede en de toets van de vrije hoogte, zonder eigen grenswaarden; in het Engels is ook de rekentekst Engels");
}

// ── 5. De aansluiting in de app ────────────────────────────────────────────
{
  const D = "packages/desktop/src";
  for (const p of [`${D}/components/calc/Preview.tsx`, `${D}/components/calc/UitwerkingHtml.tsx`]) assert(/useModelTabellen\(/.test(lees(p)), `${p} vult de tabellen`);
  const blok = lees(`${D}/components/model/modelTabelBlok.ts`);
  assert(blok.includes("data-afdruk-laadt") && blok.includes("m.model.ruimten"), "de tabel houdt het afdrukken tegen zolang het model laadt, en leest de ruimten");
  const regel = lees(`${D}/components/model/aanzichtBlok.ts`);
  assert(regel.includes('"@aanzicht" : "@view"') && lees(`${D}/components/model/ModelPaneel.tsx`).includes("aanzichtRegel(aanzichtNu.naam, i18n.language)"), "het scherm Model zet een aanzicht in de taal van de app in de tekst");
  const inApp = lees(`${D}/requirements/templates/inApp.ts`);
  assert(inApp.includes("bblRapportBladen(") && inApp.includes("koppelIngeslotenModel()"), "Rapport toevoegen genereert de bladen en koppelt het model voor de aanzichten");
  const sleutels = (o, voor = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? sleutels(v, `${voor}${k}.`) : [`${voor}${k}`]));
  const nl = sleutels(JSON.parse(lees(`${D}/i18n/locales/nl/beelden.json`)).afdruk.modelTabel).sort();
  for (const taal of ["en", "lt"]) assert.deepEqual(sleutels(JSON.parse(lees(`${D}/i18n/locales/${taal}/beelden.json`)).afdruk.modelTabel).sort(), nl, `${taal}: dezelfde teksten als nl`);
  for (const [, sleutel] of blok.matchAll(/t\("afdruk\.modelTabel\.([a-zA-Z.]+)"\)/g)) assert(nl.includes(sleutel), `vertaling ${sleutel}`);
  ok("de app vult de tabellen op het scherm en op papier; teksten in nl, en en lt");
}

// ── 6. Rekenen met het model ───────────────────────────────────────────────
{
  const MODEL = { ruimten: RUIMTEN.map((r) => alsModelRij(r, "IfcSpace")), bouwdelen: [], peilen: PEILEN };
  assert.deepEqual(MODEL.ruimten[0], { naam: "Woonkamer", bouwlaag: "00 begane grond", klasse: "IfcSpace", soort: "IfcSpace", oppervlakte: 34.75, hoogte: 2.6, breedte: 5, lengte: 6.95, onderkant: 0, bovenkant: 2.6 });

  const def = leesModelTabel("ruimten", ["  toets hoogte >= h_eis", "  totaal A_tot = oppervlakte", "  aantal n", "  kleinste h_min = hoogte", "  grootste h_max = hoogte", "  aantal 3x", "  kleinste q = naam"]);
  assert.deepEqual(def.toetsen, [{ veld: "hoogte", op: ">=", grens: null, tekst: "h_eis", expr: "h_eis" }], "een grens die geen getal is, is een uitdrukking van het blad");
  assert.deepEqual(def.namen, [{ naam: "A_tot", soort: "som", veld: "oppervlakte" }, { naam: "n", soort: "aantal", veld: null }, { naam: "h_min", soort: "kleinste", veld: "hoogte" }, { naam: "h_max", soort: "grootste", veld: "hoogte" }]);
  assert.deepEqual(def.totalen, ["oppervlakte"], "een totaal met een naam staat ook onder de tabel");
  assert.deepEqual(def.onbekend, ["aantal 3x", "kleinste q = naam"]);
  assert.deepEqual(leesModelTabel("spaces", ["  check height >= h_eis", "  total A_tot = area", "  count n", "  smallest h_min = height", "  largest h_max = height"]).namen, def.namen, "in het Engels hetzelfde");

  const reken = (bron, model, waarden = {}) => {
    const boom = evaluate(parse(bron), waarden, {}, { model, taal: "nl" });
    return { boom, tabel: boom.find((n) => n.type === "modeltabel"), html: render(boom) };
  };
  const BLAD = ["h_eis = ?{2,6} m", "@tabel ruimten", '  waar bouwlaag = "00 begane grond"', "  toets hoogte >= h_eis", "  totaal A_tot = oppervlakte", "  aantal n", "  kleinste h_min = hoogte", "A_gem = A_tot/n", "UC_h = h_eis/h_min"].join("\n");
  const a = reken(BLAD, MODEL);
  assert.equal(a.tabel.status, "klaar");
  assert.deepEqual(a.tabel.namen, [{ naam: "A_tot", waarde: 56.5 }, { naam: "n", waarde: 3 }, { naam: "h_min", waarde: 2.2 }]);
  assert.equal(a.tabel.def.toetsen[0].grens, 2.6, "de grens uit het invoerveld staat uitgerekend in de beschrijving");
  assert(Math.abs(a.tabel.uc - 2.6 / 2.2) < 1e-9 && a.tabel.voldoet === false, "de berging van 2,2 m is maatgevend: UC = 2,6/2,2");
  assert(!/Undefined symbol|Error/.test(a.html) && /18[.,]83/.test(a.html) && /1[.,]182/.test(a.html), "de namen uit de tabel rekenen door in de formules eronder");
  const plek = JSON.parse(/data-def="([^"]*)"/.exec(a.html)[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
  assert.equal(plek.toetsen[0].grens, 2.6, "de app tekent de tabel met de uitgerekende grens");
  assert.equal(maakTabel(plek, RUIMTEN, PEILEN, W).rijen[2].cellen.at(-1), "voldoet niet");

  const lager = reken(BLAD, MODEL, { h_eis: "2,2" }).tabel;
  assert(lager.voldoet === true && Math.abs(lager.uc - 1) < 1e-9, "met een grens van 2,2 m voldoet elke ruimte: UC = 1");
  const nul = reken(BLAD, MODEL, { h_eis: "0" });
  assert(nul.tabel.voldoet === null && nul.tabel.uc === null && nul.tabel.def.toetsen[0].grens === null, "een grens van 0: niet getoetst");
  assert.deepEqual(maakTabel(nul.tabel.def, RUIMTEN, PEILEN, W).rijen[0].oordelen, [null]);
  assert.equal(maakTabel(nul.tabel.def, RUIMTEN, PEILEN, W).rijen[0].cellen.at(-1), "niet getoetst");
  const zonder = reken(BLAD, undefined);
  assert(zonder.tabel.status === "geenModel" && zonder.tabel.rekent && zonder.tabel.namen.length === 0 && /Undefined symbol/.test(zonder.html), "zonder model rekent de tabel niet en bestaan zijn namen niet");

  const kleiner = rekenModelTabel(leesModelTabel("ruimten", ["  toets oppervlakte <= 20 m²"]), MODEL, { reken: () => 0, getal: String });
  assert(Math.abs(kleiner.uc - 34.75 / 20) < 1e-9 && kleiner.voldoet === false, "bij <= is de UC de waarde gedeeld door de grens");
  const leeg = rekenModelTabel(leesModelTabel("ruimten", ['  waar bouwlaag = "zolder"', "  toets hoogte >= 2,6 m", "  kleinste h_min = hoogte", "  totaal A = oppervlakte"]), MODEL, { reken: () => 0, getal: String });
  assert(leeg.voldoet === null && leeg.uc === null && leeg.namen.length === 1 && leeg.namen[0].naam === "A", "zonder rijen: geen oordeel en geen kleinste, de som is 0");
  const verborgen = evaluate(parse(["#hide", "@tabel ruimten", "  aantal n", "#show", "m = n + 1"].join("\n")), {}, {}, { model: MODEL });
  assert(!verborgen.some((n) => n.type === "modeltabel") && /5/.test(render(verborgen)), "een verborgen tabel zet zijn namen wel");

  const D = "packages/desktop/src";
  const lezen = lees(`${D}/components/calc/bladLezen.ts`);
  assert(lezen.includes('n.type === "modeltabel"') && lezen.includes('t.status === "geenModel"') && lezen.includes("t.voldoet === false"), "de toets van een tabel telt mee in de UC en het oordeel van het blad");
  {
    const { zetModel } = await import("../packages/desktop/src/rekenen/modelCache.ts");
    const { metToetsingen, toetsVersie, veranderdSinds } = await import("../packages/desktop/src/rekenen/toetsCache.ts");
    const voor = toetsVersie();
    assert(!veranderdSinds(voor, []) && metToetsingen({}, "vragen").model === undefined, "zonder model gaat er geen model mee");
    zetModel(MODEL, "controle");
    assert(metToetsingen({}, "vragen").model === MODEL, "elke doorrekening krijgt het model mee");
    assert(toetsVersie() > voor && veranderdSinds(voor, []) && veranderdSinds(voor, null), "een ander model rekent elk blad opnieuw, ook een blad zonder antwoorden van FEM Studio");
    zetModel(undefined, "");
  }
  const door = lees(`${D}/rekenen/doorrekening.ts`);
  assert(door.includes("HEEFT_MODELTABEL.test(source)") && door.includes("zorgVoorModel()"), "een blad met een tabel laat het model lezen; een blad zonder krijgt het niet mee naar de worker");
  assert(lees(`${D}/requirements/templates/inApp.ts`).includes('"verblijfsgebied_hoogte_m"'), "de grens van de vrije hoogte komt uit het normpakket");
  ok("rekenen met het model: namen in formules, een grens uit het blad, UC en oordeel; zonder model niet getoetst");
}

console.log(`@tabel en het Bbl-rapport: ${stappen} controles geslaagd.`);
