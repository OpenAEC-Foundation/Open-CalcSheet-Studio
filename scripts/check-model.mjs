/**
 * Controle van de 3D-modellen van een project (packages/desktop/src/store/modellen.ts) en
 * van het lezen van een modelbestand (packages/desktop/src/model/ifcLezen.ts).
 *
 * Het proefmodel is scripts/fixtures/model/proef.ifc, met de hand geschreven, in mm:
 *   • kolom K1 300 × 300, hoog 3000, hart op (2000, 1000), op de begane grond;
 *   • ligger L1 200 × 400, lang 4000, vanaf (2000, 1000) in de x-richting, hart op 3000,
 *     op de verdieping;
 *   • een stramien met een eigen plaatsing op x = 1000: A op x = 2000, B op x = 6000,
 *     1 op y = 1000, 2 op y = 5000.
 * De verwachte waarden hieronder volgen daar met de hand uit, in meters.
 *
 * Toetst:
 *   • het model in het project: de ids, het soort bestand, en wat er van een kapotte lijst
 *     overblijft;
 *   • het lezen van een `.ifc`: de elementen op hun plek in meters met z omhoog, hun naam,
 *     klasse en bouwlaag, de peilen, het stramien met zijn plaatsing; en van een `.ifcx`;
 *   • de store: koppelen, aan en uit, opnieuw gelezen, verwijderen, ongedaan maken; een
 *     model is van het project en blijft bij een ander rapport; een nieuw project heeft er
 *     geen;
 *   • het bestand: zonder modellen niets extra's; met modellen komen ze terug zoals ze
 *     waren, en tellen ze niet als gegevens van een ander programma;
 *   • de rekendienst: laden en weer opslaan houdt de modellen;
 *   • de aanzichten (packages/desktop/src/store/aanzichten.ts): de doos om een selectie en
 *     om het model, de vlakken waarmee de doos afsnijdt, de camera van een plattegrond, een
 *     aanzicht van opzij en een 3D-aanzicht, bewaren en verwijderen in de store, ongedaan
 *     maken, het bestand, en dat een blad zijn aanzichten in de uitdraai krijgt;
 *   • de vertalingen en de documentatie.
 *
 * Draaien:  node scripts/check-model.mjs
 */
import { readFileSync } from "node:fs";
import { IfcAPI } from "web-ifc";
import { leesModellen, modelSoort, modellenVoorOpslag, nieuweModelId } from "../packages/desktop/src/store/modellen.ts";
import { leesIfcModel, leesIfcxModel, modelGrenzen } from "../packages/desktop/src/model/ifcLezen.ts";
import { elementMaten, inEenheid } from "../packages/desktop/src/model/elementMaten.ts";
import {
  KIJKRICHTINGEN, MARGE_MODEL, MARGE_SELECTIE, aanzichtStand, doosOm, doosVlakken, geldigeDoos, grenzenVan, inAanzicht, kaderVan, kijkrichting,
  leesAanzichten, leesBladAanzichten, nieuweAanzichtId,
} from "../packages/desktop/src/store/aanzichten.ts";
import { categorie } from "../packages/desktop/src/model/categorie.ts";
import { afwijkingen } from "./lib/ifcx-specificatie.mjs";
import { bouwProjectBestand, leesProjectBestand, PROJECT_FORMAAT_VERSIE } from "../packages/desktop/src/store/projectBestand.ts";
import { maakGeheugenProject } from "../packages/desktop/src/mcp/dienst/geheugen.ts";

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};
const gelijk = (wat, kreeg, verwacht) => meld(JSON.stringify(kreeg) === JSON.stringify(verwacht), wat, `${JSON.stringify(kreeg)} in plaats van ${JSON.stringify(verwacht)}`);
const lees = (pad) => readFileSync(new URL(`../${pad}`, import.meta.url), "utf8");
const bytes = (pad) => new Uint8Array(readFileSync(new URL(`../${pad}`, import.meta.url)));
const mm = (n) => Math.round(n * 1000) / 1000;
/** Dezelfde velden met dezelfde waarden; de volgorde van de velden telt niet. */
const opVolgorde = (x) => JSON.parse(JSON.stringify(x, (_k, w) => (w && typeof w === "object" && !Array.isArray(w) ? Object.fromEntries(Object.entries(w).sort(([a], [b]) => a.localeCompare(b))) : w)));

console.log("Het model in het project");
gelijk("het eerste vrije id", [nieuweModelId([]), nieuweModelId(["m1"]), nieuweModelId(["m1", "m3"])], ["m1", "m2", "m4"]);
gelijk("het soort bestand volgt uit de naam", [modelSoort("C:\\werk\\Gebouw.IFC"), modelSoort("gebouw.ifcx"), modelSoort("gebouw.dwg"), modelSoort("ifc")], ["ifc", "ifcx", null, null].map((x) => x ?? undefined));
const MODEL = {
  id: "m1", naam: "Constructie", soort: "ifc", pad: "C:\\werk\\2685\\model\\constructie.ifc", relatief: "model/constructie.ifc",
  zichtbaar: true, gelezenOp: "2026-12-03T08:00:00.000Z", hash: "0123abcd-ddc",
  peilen: [{ naam: "Begane grond", peil: 0 }, { naam: "Verdieping 1", peil: 3 }],
  stramien: [{ naam: "A", van: [2, -1], naar: [2, 6] }],
};
gelijk("een goed model komt ongewijzigd terug", opVolgorde(leesModellen([MODEL])), opVolgorde([MODEL]));
gelijk("wat onbruikbaar is valt weg: geen lijst, een dubbel id, geen pad, geen modelbestand, een vreemd id",
  [leesModellen({ m1: MODEL }).length, leesModellen([MODEL, MODEL]).length, leesModellen([{ ...MODEL, pad: "" }]).length, leesModellen([{ id: "m1", pad: "tekening.dwg" }]).length, leesModellen([{ ...MODEL, id: "x" }]).length],
  [0, 1, 0, 0, 0]);
gelijk("wat ontbreekt krijgt een waarde: de naam uit het pad, in beeld, geen peilen",
  leesModellen([{ id: "m2", pad: "C:\\werk\\gebouw.ifcx", peilen: [{ naam: "x" }, { naam: "ok", peil: 1.5 }], stramien: [{ naam: "A", van: [0], naar: [1, 1] }] }]),
  [{ id: "m2", naam: "gebouw.ifcx", soort: "ifcx", pad: "C:\\werk\\gebouw.ifcx", zichtbaar: true, gelezenOp: "", hash: "", peilen: [{ naam: "ok", peil: 1.5 }], stramien: [] }]);
gelijk("zonder modellen komt er niets in het bestand", [modellenVoorOpslag([]), modellenVoorOpslag([MODEL])?.length], [undefined, 1]);

console.log("\nEen .ifc lezen");
const api = new IfcAPI();
await api.Init();
const gelezen = leesIfcModel(api, bytes("scripts/fixtures/model/proef.ifc"));
gelijk("twee elementen, met hun GlobalId, naam, klasse en bouwlaag",
  gelezen.elementen.map((e) => [e.id, e.naam, e.klasse, e.bouwlaag]),
  [["0PROEF000000000000KOL1", "Kolom K1", "IfcColumn", "Begane grond"], ["0PROEF000000000000LIG1", "Ligger L1", "IfcBeam", "Verdieping 1"]]);
const doos = (e) => {
  const g = modelGrenzen([e]);
  return [g.min.map(mm), g.max.map(mm)];
};
// Kolom: hart (2,000; 1,000), 0,300 breed, van 0 tot 3,000.
gelijk("de kolom staat op zijn plek, in meters, z omhoog", doos(gelezen.elementen[0]), [[1.85, 0.85, 0], [2.15, 1.15, 3]]);
// Ligger: van x = 2,000 tot 6,000, 0,200 breed om y = 1,000, 0,400 hoog om z = 3,000.
gelijk("de ligger ook: gedraaid in zijn plaatsing en op het peil van zijn bouwlaag", doos(gelezen.elementen[1]), [[2, 0.9, 2.8], [6, 1.1, 3.2]]);

console.log("\nDe maten van een element");
const rond = (m) => m && Object.fromEntries(Object.entries(m).map(([k, v]) => [k, mm(v)]));
// Kolom 0,300 × 0,300, hoog 3,000: de lengte is de hoogte van de kolom; volume 0,27 m³.
gelijk("de kolom: lengte langs de as, de doorsnede dwars erop, onder- en bovenkant, volume",
  rond(elementMaten(gelezen.elementen[0])), { lengte: 3, breedte: 0.3, hoogte: 0.3, onderkant: 0, bovenkant: 3, volume: 0.27 });
// Ligger 4,000 lang, 0,200 breed, 0,400 hoog: volume 0,32 m³.
gelijk("de ligger: de breedte ligt horizontaal, de hoogte staat verticaal",
  rond(elementMaten(gelezen.elementen[1])), { lengte: 4, breedte: 0.2, hoogte: 0.4, onderkant: 2.8, bovenkant: 3.2, volume: 0.32 });
// Dezelfde ligger 30° gedraaid om de verticale as: de omhullende doos wordt groter, de maten blijven.
{
  const e = gelezen.elementen[1];
  const [c, s] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
  const p = new Float32Array(e.posities.length);
  for (let i = 0; i < p.length; i += 3) {
    p[i] = c * e.posities[i] - s * e.posities[i + 1];
    p[i + 1] = s * e.posities[i] + c * e.posities[i + 1];
    p[i + 2] = e.posities[i + 2];
  }
  const m = elementMaten({ posities: p, indices: e.indices });
  gelijk("een schuine ligger houdt zijn eigen lengte, breedte en hoogte", [m.lengte, m.breedte, m.hoogte, m.volume].map(mm), [4, 0.2, 0.4, 0.32]);
}
gelijk("een lengte in de eenheid van het invoerveld; een andere eenheid niet", [inEenheid(3.0000001, "mm"), inEenheid(0.2, "cm"), inEenheid(4, "m"), inEenheid(1, "kN")], [3000, 20, 4, null]);
gelijk("een balk heeft twaalf driehoeken", gelezen.elementen.map((e) => e.indices.length / 3), [12, 12]);
gelijk("de peilen, van mm naar m, van laag naar hoog", gelezen.peilen, [{ naam: "Begane grond", peil: 0 }, { naam: "Verdieping 1", peil: 3 }]);
// Het stramien is 1,000 in x geplaatst: A staat op 1,000 + 1,000, B op 1,000 + 5,000.
gelijk("het stramien, met de plaatsing van het raster erbij", gelezen.stramien, [
  { naam: "A", van: [2, -1], naar: [2, 6] }, { naam: "B", van: [6, -1], naar: [6, 6] },
  { naam: "1", van: [1, 1], naar: [7, 1] }, { naam: "2", van: [1, 5], naar: [7, 5] },
]);
gelijk("niets te melden", gelezen.meldingen, []);
gelijk("de grenzen van het hele model", (() => { const g = modelGrenzen(gelezen.elementen); return [g.min.map(mm), g.max.map(mm)]; })(), [[1.85, 0.85, 0], [6, 1.15, 3.2]]);
{
  let leeg;
  try {
    leeg = leesIfcModel(api, new TextEncoder().encode("dit is geen ifc"));
  } catch (err) {
    leeg = { elementen: [], meldingen: [String(err)] };
  }
  meld(leeg.elementen.length === 0 && leeg.meldingen.length > 0, "een bestand dat geen IFC is geeft geen elementen en een melding", JSON.stringify(leeg.meldingen));
  gelijk("en daarna leest de lezer weer gewoon", leesIfcModel(api, bytes("scripts/fixtures/model/proef.ifc")).elementen.length, 2);
}

console.log("\nEen .ifcx lezen");
{
  const x = leesIfcxModel(bytes("scripts/fixtures/palenplan-proef.ifcx"));
  gelijk("de elementen met een vorm: hun aantal en het eerste", [x.elementen.length, x.elementen[0].naam, x.elementen[0].klasse, x.elementen[0].indices.length / 3], [11, "Poer P1", "IfcFooting", 12]);
  meld(x.elementen.every((e) => e.posities.length % 3 === 0 && Math.max(...e.indices) < e.posities.length / 3), "elke driehoek wijst naar bestaande punten");
  gelijk("een IFCX-document heeft hier geen peilen of stramien", [x.peilen, x.stramien], [[], []]);
  gelijk("geen JSON: geen elementen en een melding", [leesIfcxModel(new TextEncoder().encode("{")).elementen.length, leesIfcxModel(new TextEncoder().encode("{")).meldingen.length], [0, 1]);
}

console.log("\nAanzichten: de doos");
const [kolom, ligger] = gelezen.elementen;
const rondDoos = (d) => d && { min: d.min.map(mm), max: d.max.map(mm) };
// Kolom van (1,850; 0,850; 0) tot (2,150; 1,150; 3,000), met 0,500 marge.
const DOOS = doosOm(grenzenVan([kolom]), MARGE_SELECTIE);
gelijk("de doos om een selectie: de omhullende doos van het element met een halve meter marge", DOOS, { min: [1.35, 0.35, -0.5], max: [2.65, 1.65, 3.5] });
// Het model van (1,850; 0,850; 0) tot (6,000; 1,150; 3,200), met 0,100 marge.
const GRENZEN = grenzenVan(gelezen.elementen);
gelijk("de doos om het hele model, met een decimeter marge", doosOm(GRENZEN, MARGE_MODEL), { min: [1.75, 0.75, -0.1], max: [6.1, 1.25, 3.3] });
gelijk("zonder vormen geen doos; een doos zonder maat in een richting is geen doos",
  [grenzenVan([]), geldigeDoos({ min: [0, 0, 0], max: [1, 1, 0] }), geldigeDoos({ min: [0, 0, 0], max: [1, 1, 1] }), geldigeDoos(null), geldigeDoos({ min: [0, 0], max: [1, 1] })],
  [null, false, true, false, false]);
const binnen = (d, p) => doosVlakken(d).every(([x, y, z, c]) => x * p[0] + y * p[1] + z * p[2] + c >= 0);
gelijk("de zes vlakken van de doos snijden af: het hart van de kolom valt erbinnen, dat van de ligger en een punt erboven niet",
  [doosVlakken(DOOS).length, binnen(DOOS, [2, 1, 1.5]), binnen(DOOS, [4, 1, 3]), binnen(DOOS, [2, 1, 3.6]), binnen(DOOS, [1.35, 0.35, -0.5])],
  [6, true, false, false, true]);
gelijk("het kader van een aanzicht is het deel van het model binnen de doos; zonder doos het hele model; naast het model de doos zelf",
  [rondDoos(kaderVan(DOOS, GRENZEN)), rondDoos(kaderVan(undefined, GRENZEN)), kaderVan({ min: [20, 20, 20], max: [21, 21, 21] }, GRENZEN)],
  [{ min: [1.85, 0.85, 0], max: [2.65, 1.15, 3.2] }, { min: [1.85, 0.85, 0], max: [6, 1.15, 3.2] }, { min: [20, 20, 20], max: [21, 21, 21] }]);
gelijk("een bouwlaag of een categorie die uit staat, doet niet mee",
  [inAanzicht({ lagenUit: ["Verdieping 1"] }, ligger.bouwlaag, categorie(ligger.klasse)), inAanzicht({ soortenUit: ["IfcBeam"] }, ligger.bouwlaag, categorie("IfcBeamStandardCase")),
    inAanzicht({ lagenUit: ["Verdieping 1"], soortenUit: ["IfcBeam"] }, kolom.bouwlaag, categorie(kolom.klasse)), inAanzicht({ lagenUit: [""] }, undefined, "IfcColumn"), inAanzicht({}, undefined, "IfcColumn")],
  [false, false, true, false, true]);

console.log("\nAanzichten: de camera");
// Een beeld van 310 × 212, zoals op papier. Het model is 4,150 × 0,300 × 3,200.
const V = 310 / 212;
const richting = (s) => s.positie.map((v, i) => mm((v - s.doel[i]) / s.afstand));
const plat = aanzichtStand({ soort: "plattegrond" }, GRENZEN, V);
gelijk("een plattegrond: orthografisch, recht van boven, met +y boven in het beeld",
  [plat.orthografisch, richting(plat), plat.op, plat.hoek, plat.doel.map(mm)], [true, [0, 0, 1], [0, 1, 0], 0, [3.925, 1, 1.6]]);
// De breedte (4,150) bepaalt de maat: halve hoogte = 4,150 / 2 / (310/212) × 1,04.
gelijk("het model past in de plattegrond, met een smalle rand", mm(plat.halveHoogte), mm((4.15 / 2 / V) * 1.04));
gelijk("de aanzichten van opzij: orthografisch, horizontaal, met z boven; de voorkant is de kant van −y",
  KIJKRICHTINGEN.map((r) => {
    const s = aanzichtStand({ soort: "aanzicht", richting: r }, GRENZEN, V);
    return [r, s.orthografisch, richting(s), s.op];
  }),
  [["voor", true, [0, -1, 0], [0, 0, 1]], ["achter", true, [0, 1, 0], [0, 0, 1]], ["links", true, [-1, 0, 0], [0, 0, 1]], ["rechts", true, [1, 0, 0], [0, 0, 1]]]);
// Van voren is het beeld 4,150 breed en 3,200 hoog: de hoogte bepaalt. Van opzij 0,300 breed: ook de hoogte.
gelijk("de hoogte van het model past in het aanzicht, van voren en van opzij",
  ["voor", "links"].map((r) => mm(aanzichtStand({ soort: "aanzicht", richting: r }, GRENZEN, V).halveHoogte)), [1.664, 1.664]);
meld(KIJKRICHTINGEN.every((r) => {
  const s = aanzichtStand({ soort: "aanzicht", richting: r }, GRENZEN, V);
  return s.afstand > s.straal && s.positie[2] === s.doel[2];
}), "de camera van een aanzicht staat buiten het model, op de hoogte van het midden");
// De bewaarde stand kijkt van (10; −6; 8) naar (4; 2; 2): de richting (6; −8; 6) / √136.
const drie = aanzichtStand({ soort: "3d", camera: { positie: [10, -6, 8], doel: [4, 2, 2] } }, GRENZEN, V);
gelijk("een 3D-aanzicht: perspectief, in de kijkrichting van de bewaarde stand, gericht op het midden van het kader",
  [drie.orthografisch, richting(drie), drie.hoek, drie.op, drie.doel.map(mm), drie.afstand > drie.straal], [false, [0.514, -0.686, 0.514], 35, [0, 0, 1], [3.925, 1, 1.6], true]);
gelijk("zonder bewaarde stand het startaanzicht van het scherm Model", kijkrichting({ soort: "3d" }).map(mm), [0.609, -0.609, 0.508]);

console.log("\nAanzichten in het project");
const AANZICHT = {
  id: "a1", naam: "Kolom K1", soort: "3d", camera: { positie: [10, -6, 8], doel: [2, 1, 1.5] }, doos: DOOS,
  modellen: ["m1"], lagenUit: ["Verdieping 1"], soortenUit: ["IfcBeam"],
};
gelijk("het eerste vrije id", [nieuweAanzichtId([]), nieuweAanzichtId(["a1", "a4"])], ["a1", "a5"]);
gelijk("een goed aanzicht komt ongewijzigd terug", opVolgorde(leesAanzichten([AANZICHT])), opVolgorde([AANZICHT]));
gelijk("wat onbruikbaar is valt weg: geen lijst, een dubbel id, een vreemd id, een onbekende soort",
  [leesAanzichten({ a1: AANZICHT }).length, leesAanzichten([AANZICHT, AANZICHT]).length, leesAanzichten([{ ...AANZICHT, id: "x1" }]).length, leesAanzichten([{ ...AANZICHT, soort: "doorsnede" }]).length],
  [0, 1, 0, 0]);
gelijk("wat niet klopt valt weg of krijgt een waarde: de naam, de kijkrichting, een camera bij een aanzicht van opzij, een doos zonder maat, een model dat geen model is",
  leesAanzichten([{ id: "a2", soort: "aanzicht", naam: " ", richting: "schuin", camera: { positie: [1, 2, 3], doel: [0, 0, 0] }, doos: { min: [0, 0, 0], max: [1, 1, 0] }, lagenUit: [], modellen: ["x"] }]),
  [{ id: "a2", naam: "a2", soort: "aanzicht", richting: "voor" }]);
gelijk("de aanzichten van een blad: bestaande vorm, elk één keer; zonder niets",
  [leesBladAanzichten(["a1", "a1", "x", 3, "a2"]), leesBladAanzichten([]), leesBladAanzichten("a1")], [["a1", "a2"], undefined, undefined]);

console.log("\nDe store");
const { laadRapportAfdruk } = await import("./lib/rapport-html.mjs");
const m = await laadRapportAfdruk();
const st = () => m.useProjectStore.getState();
st().laadProject({ projectNaam: "Proef", gegevens: { project_nummer: "2685" }, exemplaren: [] });
gelijk("een project begint zonder modellen", [st().modellen, st().dirty], [[], false]);
const { id: _weg, ...zonderId } = MODEL;
const m1 = st().voegModelToe({ ...zonderId, peilen: [], stramien: [] });
gelijk("een model koppelen: het krijgt een id en het project is gewijzigd", [m1, st().modellen.length, st().dirty], ["m1", 1, true]);
st().markeerOpgeslagen("proef.ifccalculation");
st().werkModelBij(m1, { gelezenOp: "2026-12-03T09:00:00.000Z" });
gelijk("opnieuw gelezen zonder verschil: geen wijziging van het project", [st().dirty, st().modellen[0].gelezenOp], [false, "2026-12-03T09:00:00.000Z"]);
st().werkModelBij(m1, { hash: "nieuw-1", peilen: gelezen.peilen, stramien: gelezen.stramien });
gelijk("opnieuw gelezen met een andere inhoud: de peilen en het stramien komen in het project", [st().dirty, st().modellen[0].peilen.length, st().modellen[0].stramien.length], [true, 2, 4]);
const stappen = st().verleden.length;
st().wijzigModel(m1, { zichtbaar: true });
gelijk("aanzetten wat al aan staat is geen stap", st().verleden.length, stappen);
st().wijzigModel(m1, { zichtbaar: false });
gelijk("uitzetten wel", [st().modellen[0].zichtbaar, st().verleden.length], [false, stappen + 1]);
st().ongedaan();
gelijk("en dat gaat ongedaan", st().modellen[0].zichtbaar, true);
const m2 = st().voegModelToe({ ...zonderId, naam: "Installaties", pad: "installaties.ifcx", soort: "ifcx", relatief: undefined });
gelijk("een tweede model", [m2, st().modellen.map((x) => x.naam)], ["m2", ["Constructie", "Installaties"]]);
st().voegRapportToe("Fundering");
gelijk("een model is van het project: bij een ander rapport staat het er nog", [st().rapportId, st().modellen.length], ["r2", 2]);
st().verwijderModel(m1);
gelijk("een model uit het project halen", st().modellen.map((x) => x.id), ["m2"]);
gelijk("het volgende model krijgt geen id dat nog in gebruik is", nieuweModelId(st().modellen.map((x) => x.id)), "m3");
st().ongedaan();
gelijk("verwijderen gaat ongedaan", st().modellen.map((x) => x.id), ["m1", "m2"]);
st().verwijderModel("m9");
gelijk("een model dat er niet is: niets", st().modellen.length, 2);

console.log("\nAanzichten in de store");
const bladA = st().voegToe("", "Kolom K1", "a = 1");
const bladB = st().voegToe("", "Ligger L1", "b = 2");
const blad = (id) => st().exemplaren.find((e) => e.id === id);
st().markeerOpgeslagen("proef.ifccalculation");
const { id: _a, ...zonderA } = AANZICHT;
const a1 = st().voegAanzichtToe(zonderA);
const a2 = st().voegAanzichtToe({ naam: "Plattegrond begane grond", soort: "plattegrond", doos: DOOS });
gelijk("een aanzicht bewaren: het krijgt een id en het project is gewijzigd", [a1, a2, st().aanzichten.map((a) => a.soort), st().dirty], ["a1", "a2", ["3d", "plattegrond"], true]);
{
  const voor = st().verleden.length;
  st().zetBladAanzichten(bladA, [a1, a2, a1]);
  gelijk("aanzichten bij een blad zetten: één stap, elk aanzicht één keer", [blad(bladA).aanzichten, st().verleden.length], [["a1", "a2"], voor + 1]);
  st().zetBladAanzichten(bladA, [a1, a2]);
  gelijk("hetzelfde nog eens is geen stap", st().verleden.length, voor + 1);
  st().ongedaan();
  gelijk("en dat gaat ongedaan", [blad(bladA).aanzichten, "aanzichten" in blad(bladA)], [undefined, false]);
  st().opnieuw();
  gelijk("en weer opnieuw", blad(bladA).aanzichten, ["a1", "a2"]);
  st().hernoemAanzicht(a2, "Plattegrond");
  gelijk("een aanzicht hernoemen", st().aanzichten.map((a) => a.naam), ["Kolom K1", "Plattegrond"]);
  st().zetBladAanzichten(bladB, [a2]);
  // Het aanzicht verwijderen terwijl een ander rapport open staat.
  st().kiesRapport("r1");
  gelijk("een aanzicht is van het project: bij een ander rapport staat het er nog", [st().rapportId, st().aanzichten.length], ["r1", 2]);
  st().verwijderAanzicht(a2);
  st().kiesRapport("r2");
  gelijk("een aanzicht verwijderen haalt het ook weg bij de bladen die het tonen, ook in een rapport dat niet open staat",
    [st().aanzichten.map((a) => a.id), blad(bladA).aanzichten, blad(bladB).aanzichten], [["a1"], ["a1"], undefined]);
  st().ongedaan();
  st().kiesRapport("r2");
  gelijk("verwijderen gaat ongedaan, met de bladen", [st().aanzichten.map((a) => a.id), blad(bladA).aanzichten, blad(bladB).aanzichten], [["a1", "a2"], ["a1", "a2"], ["a2"]]);
  st().verwijderAanzicht("a9");
  gelijk("een aanzicht dat er niet is: niets", st().aanzichten.length, 2);
  // Blad B noemt een aanzicht dat niet bestaat: dat mag in een bestand staan, en toont niets.
  st().zetBladAanzichten(bladB, ["a9"]);
}

console.log("\nHet bestand");
const payloadVan = (s) => ({
  versie: PROJECT_FORMAAT_VERSIE, id: s.projectId, naam: s.projectNaam, gegevens: s.gegevens,
  exemplaren: s.exemplaren, rapport: s.rapport, modellen: s.modellen, aanzichten: s.aanzichten,
});
const tekst = bouwProjectBestand(payloadVan(st()), null);
const project = JSON.parse(tekst).data.find((k) => k.attributes?.["openaec::calcsheet::project"]).attributes["openaec::calcsheet::project"];
gelijk("de modellen staan bij het project", project.modellen.map((x) => [x.id, x.naam, x.soort]), [["m1", "Constructie", "ifc"], ["m2", "Installaties", "ifcx"]]);
meld(!tekst.includes("posities") && tekst.length < 60000, "zonder geometrie: het bestand blijft klein", String(tekst.length));
const terug = leesProjectBestand(tekst, "proef");
gelijk("lezen geeft dezelfde modellen terug", opVolgorde(terug.modellen), opVolgorde(st().modellen));
meld(terug.vreemd === undefined, "ze tellen niet als gegevens van een ander programma", JSON.stringify(terug.vreemd)?.slice(0, 200));
{
  const bladKnoop = JSON.parse(tekst).data.find((k) => k.attributes?.["openaec::calcsheet::blad"]?.id === bladA);
  gelijk("de aanzichten staan bij het project, en het blad noemt de zijne",
    [project.aanzichten.map((a) => [a.id, a.soort, a.naam]), bladKnoop.attributes["openaec::calcsheet::blad::aanzichten"]], [[["a1", "3d", "Kolom K1"], ["a2", "plattegrond", "Plattegrond"]], ["a1", "a2"]]);
  gelijk("lezen geeft dezelfde aanzichten terug, ook bij de bladen", [opVolgorde(terug.aanzichten), terug.exemplaren.map((e) => e.aanzichten)], [opVolgorde(st().aanzichten), [["a1", "a2"], ["a9"]]]);
  const afw = afwijkingen(JSON.parse(tekst));
  meld(afw.length === 0, "het bestand met aanzichten voldoet aan de specificatie van IFCX", JSON.stringify(afw.slice(0, 3)));
  const zonder = JSON.parse(bouwProjectBestand({ ...payloadVan(st()), aanzichten: [], exemplaren: st().exemplaren.map(({ aanzichten: _weg, ...e }) => e) }, null));
  meld(zonder.data.every((k) => !("aanzichten" in (k.attributes?.["openaec::calcsheet::project"] ?? {})) && !("openaec::calcsheet::blad::aanzichten" in (k.attributes ?? {}))), "een project zonder aanzichten schrijft niets extra's");
}
st().laadProject(terug);
gelijk("een geopend project heeft zijn aanzichten", [st().aanzichten.map((a) => a.id), st().exemplaren.map((e) => e.aanzichten), st().dirty], [["a1", "a2"], [["a1", "a2"], ["a9"]], false]);
gelijk("een geopend project heeft zijn modellen", [st().modellen.map((x) => x.id), st().modellen[0].stramien.length, st().dirty], [["m1", "m2"], 4, false]);
{
  const zonder = bouwProjectBestand({ ...payloadVan(st()), modellen: [] }, null);
  meld(!("modellen" in JSON.parse(zonder).data.find((k) => k.attributes?.["openaec::calcsheet::project"]).attributes["openaec::calcsheet::project"]), "een project zonder modellen schrijft niets extra's");
  gelijk("en leest er ook geen", leesProjectBestand(zonder, "proef").modellen, undefined);
  const kapot = JSON.parse(tekst);
  kapot.data.find((k) => k.attributes?.["openaec::calcsheet::project"]).attributes["openaec::calcsheet::project"].modellen = [{ id: "m1" }, project.modellen[1]];
  gelijk("een kapot model valt weg, het andere blijft", leesProjectBestand(JSON.stringify(kapot), "proef").modellen?.map((x) => x.id), ["m2"]);
}

console.log("\nDe rekendienst");
{
  const dienst = maakGeheugenProject({ taal: "nl" });
  dienst.laad(tekst, "proef");
  const p = JSON.parse(dienst.inhoud()).data.find((k) => k.attributes?.["openaec::calcsheet::project"]).attributes["openaec::calcsheet::project"];
  gelijk("laden en opslaan houdt de modellen", p.modellen?.map((x) => [x.id, x.peilen.length]), [["m1", 2], ["m2", 2]]);
  const bladKnoop = JSON.parse(dienst.inhoud()).data.find((k) => k.attributes?.["openaec::calcsheet::blad"]?.id === bladA);
  gelijk("en de aanzichten, ook bij het blad", [p.aanzichten?.map((x) => x.id), bladKnoop?.attributes["openaec::calcsheet::blad::aanzichten"]], [["a1", "a2"], ["a1", "a2"]]);
}

console.log("\nDe aanzichten op papier");
{
  // De echte uitdraai van de bladen, in jsdom. Het beeld zelf wordt daar niet getekend (geen
  // WebGL): de figuur staat er dan als plek waar het afdrukken op wacht.
  const [naamA, naamB] = st().exemplaren.map((e) => e.naam);
  const stil = { warn: console.warn, error: console.error };
  console.warn = console.error = () => {};
  const uitdraai = () => {
    const plek = document.createElement("div");
    plek.innerHTML = m.tekenUitdraai();
    return [...plek.querySelectorAll(".print-blad")].map((b) => [
      b.querySelector(".print-blad-naam")?.textContent,
      b.querySelectorAll(".print-aanzichten").length,
      b.querySelectorAll("figure.print-aanzicht").length,
      b.querySelectorAll(".print-aanzichten[data-afdruk-laadt], .print-aanzicht[data-afdruk-laadt]").length,
    ]);
  };
  m.useModelStand.setState({ geladen: { m1: { stand: "klaar", hash: st().modellen[0].hash, model: gelezen }, m2: { stand: "geenBron" } } });
  gelijk("een blad krijgt zijn aanzichten onder de kop, elk als figuur; een blad zonder (bestaand) aanzicht krijgt niets",
    uitdraai(), [[naamA, 1, 2, 2], [naamB, 0, 0, 0]]);
  m.useModelStand.setState({ geladen: { m1: { stand: "laden" }, m2: { stand: "geenBron" } } });
  gelijk("zolang een model gelezen wordt, wacht het afdrukken op het blok", uitdraai(), [[naamA, 1, 0, 1], [naamB, 0, 0, 0]]);
  m.useModelStand.setState({ geladen: { m1: { stand: "geenBron" }, m2: { stand: "geenBron" } } });
  gelijk("zonder gelezen model staat er geen aanzicht, en wacht er niets", uitdraai(), [[naamA, 0, 0, 0], [naamB, 0, 0, 0]]);
  // Het tekenen loopt na: wacht tot het is afgelopen voordat de meldingen weer aan gaan.
  await new Promise((klaar) => setTimeout(klaar, 300));
  Object.assign(console, stil);
}

console.log("\nEen nieuw project");
st().nieuwProject();
gelijk("heeft geen modellen en geen aanzichten", [st().modellen, st().aanzichten], [[], []]);

console.log("\nDe vertalingen en de documentatie");
const SLEUTELS = ["browser", "browserUitleg", "modellen", "koppelen", "koppelenUitleg", "kies", "filter", "geenModel", "leeg", "leegUitleg", "nietsInBeeld", "laden",
  "geenBron", "geenBronBrowser", "fout", "kiesBestand", "verwijderen", "verwijderenVraag", "weergave", "stramien", "peilen", "bouwlagen", "zonderBouwlaag", "categorieen",
  "eigenschappen", "geenKeuze", "naam", "soort", "bouwlaag", "inModel", "kenmerk", "bladen", "geenBladen", "koppelBlad", "openBlad", "ontkoppel",
  "kleurBladen", "overnemen", "geenVelden", "naarBlad", "welkeMaat", "naarVeld", "neemOver", "nuWaarde", "geenWebgl"];
// De sectie Aanzichten van het paneel: `model.aanzicht.…`.
const AANZICHT_TEKSTEN = ["titel", "doos", "snijden", "omSelectie", "omModel", "van", "tot", "eenheid", "doosOngeldig", "naam", "soort", "richting", "bewaar", "bewaarUitleg",
  "naamloos", "geen", "toon", "verwijderen", "verwijderenVraag", "inUitdraai", "geenBladen", "bijBlad", "vanBlad", "inTekst", "inTekstUitleg"];
const MATEN = ["lengte", "breedte", "hoogte", "onderkant", "bovenkant", "volume"];
// De teksten van de kubus rechtsboven, en de namen van de categorieën.
const KUBUS = ["top", "bottom", "front", "back", "left", "right", "home", "hint"];
const klassen = Object.keys(JSON.parse(lees("packages/desktop/src/i18n/locales/nl/werkruimte.json")).model?.klasse ?? {});
for (const taal of ["nl", "en", "lt"]) {
  const blok = JSON.parse(lees(`packages/desktop/src/i18n/locales/${taal}/werkruimte.json`)).model ?? {};
  meld(SLEUTELS.every((k) => typeof blok[k] === "string" && blok[k]) && Object.keys(blok).length === SLEUTELS.length + 5, `de teksten in ${taal}`, SLEUTELS.filter((k) => !blok[k]).join());
  const az = blok.aanzicht ?? {};
  meld(AANZICHT_TEKSTEN.every((k) => typeof az[k] === "string" && az[k]) && Object.keys(az).length === AANZICHT_TEKSTEN.length + 2, `de teksten van de aanzichten in ${taal}`, AANZICHT_TEKSTEN.filter((k) => !az[k]).join());
  gelijk(`de soorten en de kijkrichtingen in ${taal}`, [Object.keys(az.soorten ?? {}), Object.keys(az.richtingen ?? {})], [["3d", "plattegrond", "aanzicht"], [...KIJKRICHTINGEN]]);
  gelijk(`de namen van de maten in ${taal}`, Object.keys(blok.maat ?? {}), MATEN);
  gelijk(`de teksten van de kubus in ${taal}`, Object.keys(blok.kubus ?? {}), KUBUS);
  gelijk(`de categorieën in ${taal}`, Object.keys(blok.klasse ?? {}), klassen);
}
const paneel = lees("packages/desktop/src/components/model/ModelPaneel.tsx");
gelijk("elke tekst van het scherm bestaat", [...paneel.matchAll(/"model\.([A-Za-z]+)"/g)].map((x) => x[1]).filter((k) => !SLEUTELS.includes(k)), []);
gelijk("ook die van de aanzichten", [...new Set([...paneel.matchAll(/"model\.aanzicht\.([A-Za-z]+)"/g)].map((x) => x[1]))].filter((k) => !AANZICHT_TEKSTEN.includes(k)), []);
gelijk("en elke tekst van de aanzichten wordt gebruikt", AANZICHT_TEKSTEN.filter((k) => !paneel.includes(`"model.aanzicht.${k}"`)), []);
meld(lees("docs/projectmodel.md").includes("## 3D-modellen van het project"), "het scherm Model staat in de documentatie");
meld(lees("docs/CHANGELOG.md").includes("IFC-model koppelen"), "de wijziging staat in het logboek");

// ── Een blad bij een element, en het plekbeeld op papier ─────────────────────
meld(/zetElementen\(blad\.id/.test(paneel), "het scherm Model koppelt een blad via elementen op het blad");
meld(lees("packages/desktop/src/components/calc/PrintBlad.tsx").includes("<Plekbeeld ex={ex} />"), "een blad op papier heeft zijn plekbeeld");
const plek = lees("packages/desktop/src/components/model/Plekbeeld.tsx");
meld(plek.includes("data-afdruk-laadt") && !/from "three"|from "\.\.\/\.\.\/model\/plekbeeld";\s*$/m.test(plek.replace(/import type[^\n]*\n/g, "")), "het plekbeeld houdt het afdrukken tegen zolang het laadt, en laadt three.js pas als het nodig is");
for (const taal of ["nl", "en", "lt"]) {
  const afdruk = JSON.parse(lees(`packages/desktop/src/i18n/locales/${taal}/beelden.json`)).afdruk ?? {};
  meld(["plek", "plekAlt", "plekMeer"].every((k) => typeof afdruk[k] === "string" && afdruk[k]), `de teksten van het plekbeeld in ${taal}`);
}
meld(lees("docs/projectmodel.md").includes("### Een blad bij een element"), "koppelen en het plekbeeld staan in de documentatie");
meld(/zetWaarde\(neemBlad\.id/.test(paneel) && lees("docs/projectmodel.md").includes("### Een maat uit het model als invoer"), "een maat overnemen zet de invoer van het blad, en staat in de documentatie");

// ── Aanzichten: het scherm, het beeld op papier en de documentatie ────────────
meld(/zetBladAanzichten\(blad\.id/.test(paneel) && /voegAanzichtToe\(aanzicht\)/.test(paneel) && paneel.includes("kijker.current?.zetDoos("),
  "het scherm Model zet de doos in het beeld, bewaart een aanzicht en zet het bij een blad");
{
  const print = lees("packages/desktop/src/components/calc/PrintBlad.tsx");
  meld(print.indexOf("<Aanzichtbeeld ex={ex} />") > print.indexOf("<Plekbeeld ex={ex} />"), "een blad op papier heeft zijn aanzichten, direct na het plekbeeld");
  const az = lees("packages/desktop/src/components/model/Aanzichtbeeld.tsx");
  meld(az.includes("data-afdruk-laadt") && !/from "three"/.test(az) && az.includes('import("../../model/plekbeeld")'), "het aanzicht houdt het afdrukken tegen zolang het laadt, en laadt three.js pas als het nodig is");
  const tekenaar = lees("packages/desktop/src/model/plekbeeld.ts");
  meld(tekenaar.includes("OrthographicCamera") && tekenaar.includes("renderer.localClippingEnabled = true") && tekenaar.includes("doosVlakken(aanzicht.doos).map(") && tekenaar.includes("m.clippingPlanes = snijvlakken") && /export function plekbeeld[^\n]*\n\s*return modelbeeld\(/.test(tekenaar),
    "één tekenaar voor het plekbeeld en de aanzichten: orthografisch waar het aanzicht dat vraagt, afgesneden op de doos");
  const kijker = lees("packages/desktop/src/model/modelKijker.ts");
  meld(kijker.includes("localClippingEnabled = true") && kijker.includes("doosVlakken(doos)"), "het scherm Model snijdt met dezelfde vlakken af");
}
for (const taal of ["nl", "en", "lt"]) {
  const afdruk = JSON.parse(lees(`packages/desktop/src/i18n/locales/${taal}/beelden.json`)).afdruk ?? {};
  gelijk(`de teksten van het aanzicht op papier in ${taal}`, [typeof afdruk.aanzichtAlt, Object.keys(afdruk.aanzichtSoort ?? {})], ["string", ["3d", "plattegrond", ...KIJKRICHTINGEN]]);
}
{
  const doc = lees("docs/projectmodel.md");
  meld(doc.includes("### Aanzichten") && ["gevulde snijvlakken", "maatvoering", "IFCX", "slepen"].every((w) => doc.slice(doc.indexOf("### Aanzichten")).includes(w)),
    "de aanzichten staan in de documentatie, met wat er niet is");
  meld(lees("docs/CHANGELOG.md").includes("Aanzichten op het model"), "de wijziging staat in het logboek");
}

// ── Een aanzicht in de tekst van een blad: `@aanzicht` ──────────────────────
{
  const kern = await import("../packages/core/dist/index.js");
  gelijk("@aanzicht met een naam tussen aanhalingstekens", kern.leesAanzicht('"Begane grond"'), { naam: "Begane grond", breedte: null });
  gelijk("@aanzicht met een breedte in mm", kern.leesAanzicht("Voorgevel breedte=120"), { naam: "Voorgevel", breedte: 120 });
  gelijk("de breedte blijft binnen het vel", [kern.leesAanzicht('"A" breedte=5').breedte, kern.leesAanzicht('"A" width=900mm').breedte], [kern.AANZICHT_BREEDTE.min, kern.AANZICHT_BREEDTE.max]);
  gelijk("zonder naam: een lege naam", kern.leesAanzicht(""), { naam: "", breedte: null });
  const html = kern.render(kern.evaluate(kern.parse('\'Tekst\n@aanzicht "Dak <1>" breedte=90\n@view Gevel\nb = 300 mm'), {}, {}));
  meld(html.includes('<figure class="calc-aanzicht" data-aanzicht="Dak &lt;1&gt;" data-breedte="90"></figure>') && html.includes('<figure class="calc-aanzicht" data-aanzicht="Gevel"></figure>'),
    "de rekenkern schrijft per regel een lege figuur met de naam, letterlijk in de uitwerking", html.slice(0, 400));
  const { JSDOM } = await import("jsdom");
  const { default: createDOMPurify } = await import("dompurify");
  const { maakOpschoner } = await import("../packages/desktop/src/components/calc/uitwerkingRegels.ts");
  const schoonUitwerking = maakOpschoner(createDOMPurify(new JSDOM("").window));
  meld(schoonUitwerking('<figure class="calc-aanzicht" data-aanzicht="Dak" data-breedte="90"></figure>').includes('data-aanzicht="Dak"'), "het opschonen laat de figuur en zijn naam staan");
  const blok = lees("packages/desktop/src/components/model/aanzichtBlok.ts");
  meld(blok.includes("data-afdruk-laadt") && !/from "three"/.test(blok) && blok.includes('import("../../model/plekbeeld")'), "de figuur houdt het afdrukken tegen zolang hij laadt, en laadt three.js pas als het nodig is");
  meld(lees("packages/desktop/src/components/calc/UitwerkingHtml.tsx").includes("useAanzichtBlokken(ref, html, bladId)") && lees("packages/desktop/src/components/calc/Preview.tsx").includes("useAanzichtBlokken(containerRef, html, bladId)"),
    "de figuur wordt getekend op papier en op het scherm");
  meld(/zetBron\(blad\.id, `[^`]*aanzichtRegel\(aanzichtNu\.naam, i18n\.language\)/.test(paneel), "het scherm Model zet de regel in de tekst van een blad");
  for (const taal of ["nl", "en", "lt"]) {
    const afdruk = JSON.parse(lees(`packages/desktop/src/i18n/locales/${taal}/beelden.json`)).afdruk ?? {};
    meld(["aanzichtZonderNaam", "aanzichtGeenModel", "aanzichtOnbekend", "aanzichtMislukt"].every((k) => typeof afdruk[k] === "string"), `de meldingen van een aanzicht in de tekst in ${taal}`);
  }
  meld(lees("docs/rekentaal.md").includes("## Een view uit het 3D-model: `@aanzicht`") && lees("docs/projectmodel.md").includes("Op een plek in de tekst"), "@aanzicht staat in de documentatie");
}

// ── Eén scherm Model: de tabs Model en Bouwplaats, en één model voor beide ──
{
  const scherm = lees("packages/desktop/src/components/model/ModelScherm.tsx");
  const app = lees("packages/desktop/src/App.tsx");
  meld(app.includes('<ModelScherm deel={toontBouwmodel ? "bouwplaats" : "model"} />') && !/<ModelPanel \/>|<ModelPaneel \/>/.test(app),
    "de werkruimte heeft één scherm Model, voor de modellen en voor de bouwplaats");
  meld(scherm.includes("<ModelPaneel />") && scherm.includes("<ModelPanel />") && scherm.includes("selecteer(doel)") && scherm.includes("koppelIngeslotenModel()"),
    "het scherm heeft de tabs Model en Bouwplaats, en koppelt een model dat alleen in het project staat");
  for (const taal of ["nl", "en", "lt"]) {
    const tab = JSON.parse(lees(`packages/desktop/src/i18n/locales/${taal}/werkruimte.json`)).model?.tab ?? {};
    gelijk(`de teksten van de tabs in ${taal}`, Object.keys(tab).sort(), ["bouwplaats", "bouwplaatsUitleg", "model", "modelUitleg"]);
  }
  const samen = lees("packages/desktop/src/model/modelEnBouwplaats.ts");
  meld(samen.includes("bijGelezen(") && samen.includes("zetNoodbron(") && samen.includes("nietVanzelf(bron.bytes.length)"),
    "een gekoppeld IFC-model wordt het model van de bouwplaats (een groot model niet vanzelf), en de kopie in het project is de noodbron");
  const lader = lees("packages/desktop/src/model/modelLader.ts");
  meld(lader.includes("export function bijGelezen") && lader.includes("export async function bronBytes") && lader.includes("leesUitNoodbron(m)"),
    "de lader meldt elk gelezen model, geeft de bytes van zijn bestand en leest de noodbron als het bestand weg is");
  const bouwplaats = lees("packages/desktop/src/requirements/model/ModelPanel.tsx");
  meld(!bouwplaats.includes('type="file"') && bouwplaats.includes("koppelVoorBouwplaats()") && bouwplaats.includes("gebruikVoorBouwplaats(id)"),
    "de tab Bouwplaats leest geen eigen bestand in: het model komt uit de gekoppelde modellen");
  // De twee panelen delen geen klassen meer: de opmaak van het ene raakt het andere niet.
  const klassenVan = (pad) => new Set([...lees(pad).matchAll(/^\.([a-z0-9-]+)/gm)].map((m) => m[1]));
  const a = klassenVan("packages/desktop/src/components/model/ModelPaneel.css");
  const dubbel = [...klassenVan("packages/desktop/src/requirements/model/ModelPanel.css")].filter((k) => a.has(k));
  gelijk("de panelen Model en Bouwplaats delen geen CSS-klassen", dubbel, []);
  meld(lees("docs/projectmodel.md").includes("### Eén model, twee tabs"), "het ene scherm Model staat in de documentatie");
}

console.log(fouten ? `\n${fouten} fout(en)` : "\nAlles in orde");
process.exit(fouten ? 1 : 0);
