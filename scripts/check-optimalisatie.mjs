/**
 * Controle van de optimalisatie in de tab Varianten (packages/desktop/src/rekenen/optimalisatie.ts).
 *
 * Toetst:
 *   • de tekstvorm: model → tekst → model is gelijk, foute regels komen terug met hun
 *     regelnummer en tellen niet mee;
 *   • de zoekruimte: de waarden per variabele en het aantal combinaties;
 *   • het rooster: op een vloer met drie variabelen en een bekend optimum vindt het dat
 *     optimum en meldt het bewezen; een combinatie die niet voldoet wint nooit;
 *   • randvoorwaarden: een actieve randvoorwaarde sluit combinaties uit, een uitgezette
 *     niet, en een randvoorwaarde zonder getal maakt een combinatie nooit geldig;
 *   • de automatische strategie en het genetisch blok met patroonzoeken: binnen 1 % van het
 *     optimum, met dezelfde startwaarde dezelfde uitkomst, geen combinatie twee keer gerekend;
 *   • het Pareto-front over kosten en CO₂: geen punt op het front wordt door een ander
 *     gedomineerd, en de uitersten zijn de beste per doel;
 *   • afbreken: wat tot dan is gevonden, blijft.
 *
 * Het blad (zie ook check-varianten.mjs, "genetisch algoritme"):
 *   UC = 0,97 · (s/3,6 · 250/h)² / k_b, k_b = 0,8 + 0,2·klasse
 *   K  = h · (120 + 15·klasse) + 950/s²
 *   CO2 = 0,24·h + 170/s²  (h in mm, s in m)
 *   optimum op K: h = 400, s = 5,8, C20/25, K = 82,24
 *
 * Draaien:  node scripts/check-optimalisatie.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { rekenVariant, voldoetAan } from "../packages/desktop/src/rekenen/varianten.ts";
import {
  dimensies,
  leesModel,
  modelTekst,
  optimaliseer,
  paretoFront,
  ruimteVan,
  score,
} from "../packages/desktop/src/rekenen/optimalisatie.ts";

let fouten = 0;
function meld(ok, tekst, detail = "") {
  console.log(`  ${ok ? "✓" : "✗"}  ${tekst}${ok || !detail ? "" : "  -> " + detail}`);
  if (!ok) fouten++;
}
const json = (x) => JSON.stringify(x);
const dichtbij = (a, b, tol) => typeof a === "number" && Math.abs(a - b) <= tol;

const VLOER = [
  '"Vloer',
  "h = ?{250}*(mm)', dikte'",
  "s = ?{3.6}*(m)', paalafstand'",
  '@select beton "Betonklasse"',
  "  C20/25 = 1",
  "  C30/37 = 2",
  "  C35/45 = 3",
  "@end",
  "k_b = 0.8 + 0.2*beton",
  "UC_max = 0.97*(s/(3.6 m)*(250 mm)/h)^2/k_b",
  "UC_pons = 0.25*s/(1 m)",
  "CO2 = 0.24*h/(1 mm) + 170*(1 m)^2/s^2",
  '@kosten K "Per m² vloer"',
  '  "Beton"; h*1 m^2; m^3; 120 + 15*beton',
  '  "Paal"; 1 m^2/s^2; st; 950',
  "@end",
].join("\n");

const getalVeld = (naam) => ({ naam, soort: "invoer", beginwaarde: "", eenheid: "", keuzes: [] });
const velden = [
  getalVeld("h"),
  getalVeld("s"),
  { naam: "beton", soort: "keuze", beginwaarde: "1", eenheid: "", keuzes: [{ text: "C20/25", value: "1" }, { text: "C30/37", value: "2" }, { text: "C35/45", value: "3" }] },
];
let gerekend = 0;
const sleutels = new Set();
let dubbel = 0;
const beoordeel = async (w) => {
  gerekend++;
  const k = json(w);
  if (sleutels.has(k)) dubbel++;
  sleutels.add(k);
  const u = rekenVariant(VLOER, w, {}, "Vloer");
  return { resultaat: u.resultaat, getallen: u.getallen, ...(u.fout ? { fout: u.fout } : {}) };
};
const telOpnieuw = () => {
  gerekend = 0;
  dubbel = 0;
  sleutels.clear();
};

const BASIS = [
  "doel min K",
  "doel min CO2",
  "variabele h van 200 tot 450 stap 10",
  "variabele s van 2,4 tot 6 stap 0,2",
  "variabele beton keuzes 1 | 2 | 3",
].join("\n");

console.log("Tekstvorm");
{
  const tekst = `${BASIS}\nvoorwaarde UC_pons <= 1\nvoorwaarde UC_max <= 0.9 uit\ngrens 1\nstrategie "Alles" \n  rooster\nstrategie "Snel"\n  verkennen aantal 20 zaad 3\n  genetisch populatie 12 generaties 8 zaad 2\n  patroon max 40\nstrategie "Auto" automatisch`;
  const { model, fouten: f } = leesModel(tekst);
  meld(f.length === 0, "een volledig model leest zonder fouten", json(f));
  meld(model.doelen.length === 2 && model.doelen[0].uitkomst === "K" && model.doelen[1].richting === "min", "twee doelen, het eerste is het hoofddoel");
  meld(json(model.variabelen[2].keuzes) === json(["1", "2", "3"]) && model.variabelen[1].van === "2,4", "variabelen met bereik en keuzes, als getypt");
  meld(model.voorwaarden.length === 2 && model.voorwaarden[1].uit === true && model.voorwaarden[1].grens === 0.9, "randvoorwaarden, één uitgezet");
  meld(model.strategieen.length === 3 && model.strategieen[1].blokken.map((b) => b.soort).join() === "verkennen,genetisch,patroon" && model.strategieen[2].automatisch === true,
    "drie strategieën, de blokken in hun volgorde", json(model.strategieen));
  const terug = leesModel(modelTekst(model));
  meld(json(terug.model) === json(model) && terug.fouten.length === 0, "model → tekst → model is gelijk");
  const engels = modelTekst(model, "en");
  meld(/^objective min K$/m.test(engels) && /^variable h from 200 to 450 step 10$/m.test(engels) && /^variable beton choices 1 \| 2 \| 3$/m.test(engels)
    && /^constraint UC_max <= 0.9 off$/m.test(engels) && /^strategy "Auto" automatic$/m.test(engels) && /^  genetic population 12 generations 8 seed 2$/m.test(engels),
    "in het Engels: de sleutelwoorden vertaald, namen en getallen gelijk", engels);
  const terugEn = leesModel(engels);
  meld(json(terugEn.model) === json(model) && terugEn.fouten.length === 0, "Engelse tekst → hetzelfde model");
  const naam = leesModel("variabele to van 1 tot 2 stap 1\nvariable step from 1 to 3 step 1").model.variabelen;
  meld(json(naam.map((v) => [v.veld, v.van, v.tot, v.stap])) === json([["to", "1", "2", "1"], ["step", "1", "3", "1"]]), "een veld dat to of step heet, blijft zo heten", json(naam));
  const fout = leesModel("doel laag K\nvariabele h\nrooster\nvoorwaarde X < 1\nonzin\ndoel min K\ndoel max K");
  meld(json(fout.fouten.map((x) => [x.regel, x.sleutel])) === json([[1, "doel"], [2, "variabele"], [3, "zonderStrategie"], [4, "voorwaarde"], [5, "onbekend"], [7, "dubbel"]]),
    "foute regels met regelnummer en soort", json(fout.fouten));
  meld(fout.model.doelen.length === 1 && fout.model.strategieen[0].automatisch, "een foute regel telt niet mee; zonder strategie de automatische");
}

console.log("\nZoekruimte");
{
  const { model } = leesModel(BASIS);
  const dims = dimensies(model, velden);
  meld(json(dims.map((d) => d.waarden.length)) === json([26, 19, 3]) && ruimteVan(dims) === 1482, "26 × 19 × 3 = 1482 combinaties", json(dims.map((d) => d.waarden.length)));
  meld(dimensies(leesModel("variabele onbekend van 1 tot 2 stap 1").model, velden).length === 0, "een veld dat het blad niet heeft, doet niet mee");
}

console.log("\nRooster");
let rooster;
{
  telOpnieuw();
  const { model } = leesModel(`${BASIS}\nstrategie "Alles"\n  rooster`);
  rooster = await optimaliseer(model, velden, beoordeel);
  const b = rooster.punten[rooster.beste];
  meld(json(b?.waarden) === json({ h: "400", s: "5.8", beton: "1" }) && dichtbij(b.getallen.K, 82.24, 0.005), "het optimum: h = 400, s = 5,8, C20/25, K = 82,24", json(b?.waarden));
  meld(rooster.strategieen[0].bewezen && rooster.berekeningen === 1482 && rooster.punten.length === 1482, "alles doorgerekend en bewezen", json([rooster.berekeningen]));
  meld(rooster.punten.every((p) => !p.geldig || voldoetAan({ uc: p.uc, voldoet: p.uc <= 1 }, 1)), "geen geldig punt boven UC 1");
  const goedkoopst = rooster.punten.reduce((a, p) => (p.getallen.K < a.getallen.K ? p : a));
  meld(!goedkoopst.geldig && goedkoopst.reden === "blad", "de goedkoopste van alle combinaties voldoet niet en is ongeldig");
  meld(dubbel === 0, "geen combinatie twee keer gerekend");
}

console.log("\nRandvoorwaarden");
{
  const { model } = leesModel(`${BASIS}\nvoorwaarde UC_pons <= 1.2\nstrategie "Alles"\n  rooster`);
  const u = await optimaliseer(model, velden, beoordeel);
  const b = u.punten[u.beste];
  meld(b && b.getallen.UC_pons <= 1.2 && Number(b.waarden.s) <= 4.8, "UC_pons ≤ 1,2 beperkt de paalafstand tot 4,8 m", json(b?.waarden));
  meld(u.punten.every((p) => !p.geldig || p.getallen.UC_pons <= 1.2), "geen geldig punt buiten de randvoorwaarde");
  const uit = await optimaliseer(leesModel(`${BASIS}\nvoorwaarde UC_pons <= 1.2 uit\nstrategie "Alles"\n  rooster`).model, velden, beoordeel);
  meld(json(uit.punten[uit.beste].waarden) === json({ h: "400", s: "5.8", beton: "1" }), "uitgezet telt hij niet mee");
  const zonder = await optimaliseer(leesModel(`${BASIS}\nvoorwaarde UC_bestaatniet <= 1\nstrategie "Alles"\n  rooster`).model, velden, beoordeel);
  meld(zonder.beste === undefined && zonder.punten.every((p) => !p.geldig && p.reden !== null), "een randvoorwaarde zonder getal: nooit geldig");
}

console.log("\nAutomatisch, genetisch en patroonzoeken");
{
  telOpnieuw();
  const { model } = leesModel(`${BASIS}\nstrategie "Auto" automatisch\nstrategie "GA"\n  genetisch populatie 16 generaties 12 zaad 1\n  patroon max 60`);
  const u = await optimaliseer(model, velden, beoordeel);
  const [a, g] = u.strategieen;
  meld(a.blokken.map((b) => b.soort).join() === "verkennen,genetisch,patroon", "1482 combinaties: de automatische strategie verkent, zoekt genetisch en verfijnt", json(a.blokken.map((b) => b.soort)));
  const k = (i) => u.punten[i]?.getallen.K;
  meld(dichtbij(k(a.beste), 82.24, 0.83) && dichtbij(k(g.beste), 82.24, 0.83), "beide strategieën binnen 1 % van het optimum (K = 82,24)", json([k(a.beste), k(g.beste)]));
  meld(!a.bewezen && !g.bewezen, "zonder alles door te rekenen: niet bewezen");
  meld(u.berekeningen < 600 && dubbel === 0, "minder dan 600 berekeningen, geen combinatie twee keer", json([u.berekeningen, dubbel]));
  meld(a.verloop.every((x, i) => i === 0 || x === null || a.verloop[i - 1] === null || x <= a.verloop[i - 1] + 1e-9), "het beste doel in het verloop wordt nooit slechter");
  const nog = await optimaliseer(model, velden, beoordeel);
  meld(json(nog.punten.map((p) => p.waarden)) === json(u.punten.map((p) => p.waarden)), "dezelfde startwaarden: dezelfde zoektocht");
}

console.log("\nPareto-front");
{
  const front = rooster.pareto.map((i) => rooster.punten[i]);
  const doelen = [{ uitkomst: "K", richting: "min" }, { uitkomst: "CO2", richting: "min" }];
  const gedomineerd = (a) => rooster.punten.some((b) => b.geldig && b.getallen.K <= a.getallen.K && b.getallen.CO2 <= a.getallen.CO2 && (b.getallen.K < a.getallen.K || b.getallen.CO2 < a.getallen.CO2));
  meld(front.length >= 2 && front.every((p) => p.geldig && !gedomineerd(p)), `${front.length} punten op het front, geen gedomineerd`);
  meld(front.every((p, i) => i === 0 || p.getallen.K >= front[i - 1].getallen.K), "gesorteerd op het hoofddoel");
  const [uk, uc] = rooster.uitersten.map((i) => rooster.punten[i]);
  const minCO2 = Math.min(...rooster.punten.filter((p) => p.geldig).map((p) => p.getallen.CO2));
  meld(dichtbij(uk.getallen.K, 82.24, 0.005) && dichtbij(uc.getallen.CO2, minCO2, 1e-9), "de uitersten: de goedkoopste en die met de minste CO₂");
  meld(score({ getallen: { X: 5 } }, { uitkomst: "X", richting: "max" }) === -5 && json(paretoFront([], doelen)) === "[]", "maximaliseren telt als minimaliseren van het tegendeel");
}

console.log("\nAfbreken");
{
  let n = 0;
  const { model } = leesModel(`${BASIS}\nstrategie "Alles"\n  rooster`);
  const u = await optimaliseer(model, velden, beoordeel, { afbreken: () => ++n > 100 });
  meld(u.afgebroken && u.berekeningen === 100 && !u.strategieen[0].bewezen && u.strategieen[0].blokken[0].melding === "afgebroken", "na 100 berekeningen afgebroken, niet bewezen", json([u.berekeningen]));
}

// Het eerste model van een module begint met ontwerpvariabelen, zodat Optimaliseren meteen kan.
console.log("\nHet eerste model van een module");
{
  const { beginVelden, beginModel } = await import("../packages/desktop/src/components/calc/varianten/optimalisatie/modelHulp.ts");
  meld(beginVelden("balklaag", []).join() === "profiel,hoh,sterkteklasse", "balklaag: profiel, h.o.h. en sterkteklasse");
  meld(beginVelden("balklaag", ["hoh"]).join() === "hoh", "wat al in de tabel varieert, gaat voor");
  meld(beginVelden("leeg", []).length === 0 && beginVelden(undefined, []).length === 0, "een eigen blad begint zonder");
  const vop = beginVelden("vloer-op-palen", []);
  meld(vop.map((v) => v.veld).join() === "h,L_x,L_y,paal", "de bedrijfsvloer op palen: dikte, raster en paalmaat, met een eigen bereik", json(vop));
  {
    const vv = [{ naam: "h", soort: "getal" }, { naam: "L_x", soort: "getal" }, { naam: "L_y", soort: "getal" }, { naam: "paal", soort: "keuze", keuzes: ["0", "220", "250", "290", "320", "350", "400", "450"].map((value) => ({ value, label: value })) }];
    const mv = beginModel(vv, {}, ["K"], vop);
    const ruimte = dimensies(mv, vv).reduce((n, d) => n * d.waarden.length, 1);
    meld(ruimte === 256, "dat zijn 4 × 4 × 4 × 4 = 256 combinaties", String(ruimte));
  }
  const velden = [{ naam: "profiel", soort: "keuze", keuzes: [{ value: "1" }, { value: "2" }] }, { naam: "hoh", soort: "getal", beginwaarde: "600" }];
  const m = beginModel(velden, {}, ["K", "UC_max", "UC_buiging"], beginVelden("balklaag", []));
  meld(m.variabelen.map((v) => v.veld).join() === "profiel,hoh", "een voorgesteld veld dat het blad niet heeft, valt weg", json(m.variabelen));
}

console.log(fouten === 0 ? "\nAlle controles geslaagd." : `\n${fouten} controle(s) gezakt.`);
process.exit(fouten === 0 ? 0 : 1);
