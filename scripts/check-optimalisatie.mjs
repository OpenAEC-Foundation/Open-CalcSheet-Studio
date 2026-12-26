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
 *   • afbreken: wat tot dan is gevonden, blijft;
 *   • narekenen: het goedkoopste ontwerp dat ook de zwaardere controle haalt.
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

console.log("\nConvex, simulated annealing, gradient descent en exacte controle");
{
  const { lineair } = await import("../packages/desktop/src/rekenen/zoekmethoden.ts");
  // max 3x + 2y met x + y <= 4, x + 3y <= 6, x <= 3: x = 3, y = 1.
  const lp = lineair([-3, -2], [[1, 1], [1, 3]], [4, 6], [3, 10]);
  meld(dichtbij(lp[0], 3, 1e-9) && dichtbij(lp[1], 1, 1e-9), "het lineaire programma vindt het hoekpunt", json(lp));
  // min x + y met x + 2y >= 4 (x = 0 voldoet niet): y = 2.
  const lp2 = lineair([1, 1], [[-1, -2]], [-4], [10, 10]);
  meld(dichtbij(lp2[0], 0, 1e-9) && dichtbij(lp2[1], 2, 1e-9), "ook als het beginpunt niet voldoet", json(lp2));
  meld(dichtbij(lineair([1], [[-1]], [-4], [3])[0], 3, 1e-9), "kan het niet, dan zo dicht mogelijk bij de grens");

  const tekst = `${BASIS}\nstrategie "C"\n  convex max 80\nstrategie "S"\n  afkoelen max 150 zaad 2\nstrategie "G"\n  gradient max 80\nstrategie "E"\n  convex max 80\n  exact max 300`;
  const { model, fouten: f } = leesModel(tekst);
  meld(f.length === 0 && json(leesModel(modelTekst(model)).model) === json(model) && json(leesModel(modelTekst(model, "en")).model) === json(model), "de blokken gaan heen en terug door de tekst, ook in het Engels", json(f));
  meld(/^  anneal max 150 seed 2$/m.test(modelTekst(model, "en")), "simulated annealing heet anneal in de Engelse tekst");
  for (const [naam, h, s] of [["dun, te hoge UC", "200", "5.4"], ["dik, dicht op elkaar", "450", "2.4"], ["midden", "300", "3.6"]]) {
    telOpnieuw();
    const u = await optimaliseer(model, velden, beoordeel, { start: { h, s, beton: "1" } });
    const k = u.strategieen.map((x) => u.punten[x.beste]?.getallen.K);
    meld(dichtbij(k[0], 82.24, 0.83), `${naam}: convex binnen 1 % van het optimum (${u.strategieen[0].blokken[0].nieuw} berekeningen)`, json(k));
    meld(dichtbij(k[1], 82.24, 4.2), `${naam}: simulated annealing binnen 5 %`, json(k));
    const begin = u.punten[u.strategieen[2].bezocht[0]];
    meld(k[2] !== undefined && (!begin.geldig || k[2] < begin.getallen.K), `${naam}: gradient descent komt op een beter ontwerp dat voldoet`, json([begin.getallen.K, k[2]]));
    meld(u.strategieen.every((x) => x.beste === undefined || (u.punten[x.beste].geldig && u.punten[x.beste].uc <= 1)), `${naam}: elk gekozen ontwerp voldoet`);
    meld(u.strategieen[0].blokken[0].evaluaties <= 80 && u.strategieen[1].blokken[0].evaluaties <= 150 && u.strategieen[2].blokken[0].evaluaties <= 80 && dubbel === 0, `${naam}: binnen het aantal, en geen combinatie dubbel`, json(u.strategieen.map((x) => x.blokken.map((b) => b.evaluaties))));
    const e = u.strategieen[3];
    const best = u.punten[e.beste];
    const D = dimensies(model, velden);
    const op = (p) => D.map((d) => d.waarden.indexOf(p.waarden[d.veld]));
    const rond = u.punten.filter((p) => op(p).every((x, i) => Math.abs(x - op(best)[i]) <= 1 || D[i].veld === "beton"));
    meld(e.blokken[1].melding === "omgevingBewezen" && rond.every((p) => !p.geldig || p.getallen.K >= best.getallen.K - 1e-9) && !e.bewezen, `${naam}: de exacte controle rekent de omgeving na en claimt geen bewijs voor alles`, json([e.blokken, rond.length]));
  }
  // Een profiel uit een lijst: het beginprofiel voldoet bij geen enkele afstand.
  const W = [100, 420, 160, 300, 220];
  const balk = async (w) => {
    const uc = (Number(w.a) * 0.9) / W[Number(w.profiel) - 1];
    return { resultaat: { uc, voldoet: uc <= 1 }, getallen: { K: (4000 + 25 * W[Number(w.profiel) - 1]) / Number(w.a), UC: uc } };
  };
  const vb = [getalVeld("a"), { naam: "profiel", soort: "keuze", beginwaarde: "1", eenheid: "", keuzes: W.map((_, i) => ({ text: `P${i}`, value: String(i + 1) })) }];
  const pb = 'doel min K\nvariabele a van 300 tot 600 stap 50\nvariabele profiel keuzes 1 | 2 | 3 | 4 | 5\ngrens 1';
  const ub = await optimaliseer(leesModel(`${pb}\nstrategie "C"\n  convex max 80\nstrategie "R"\n  rooster`).model, vb, balk, { start: { a: "600", profiel: "1" } });
  const kb = ub.strategieen.map((x) => ub.punten[x.beste]?.getallen.K);
  meld(ub.punten[ub.strategieen[0].beste]?.geldig && kb[0] <= kb[1] * 1.05, "convex kiest ook een ander profiel als dat nodig is", json(kb));
  const kort = await optimaliseer(leesModel(`${BASIS}\nstrategie "E"\n  exact max 5`).model, velden, beoordeel, {});
  meld(kort.strategieen[0].blokken[0].melding === "omgevingNietAf", "te weinig berekeningen: dat staat erbij");
  const serie = await optimaliseer(model, velden, beoordeel, { start: { h: "300", s: "3.6", beton: "1" } });
  const naast = await optimaliseer(model, velden, beoordeel, { start: { h: "300", s: "3.6", beton: "1" }, tegelijk: 4 });
  meld(json(serie.strategieen.map((x) => [x.bezocht, x.beste])) === json(naast.strategieen.map((x) => [x.bezocht, x.beste])), "vier tegelijk geeft dezelfde zoektocht");
}

console.log("\nDe vensters van een blad");
{
  const { wisselVenster, vensterModus } = await import("../packages/desktop/src/components/calc/vensters.ts");
  meld(wisselVenster("vu", "c", true) === "cvu" && wisselVenster("cvu", "v", true) === "cu" && wisselVenster("cu", "c", true) === "u", "een klik zet een venster aan of uit");
  meld(wisselVenster("u", "u", true) === "u", "het laatste venster blijft open");
  meld(wisselVenster("vu", "u", false) === "vu" && wisselVenster("vu", "c", false) === "cvu", "vanuit een voorbeeld komt een venster terug, en gaat er geen dicht");
  meld(vensterModus("vu", false) === "cu" && vensterModus("u", false) === "u" && vensterModus("cvu", true) === "cvu", "een blad zonder beeld toont code en uitwerking");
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
  meld(vop.slice(0, 6).map((v) => v.veld).join() === "h,L_x,L_y,paaltype,paal_h,ponskop" && vop.find((v) => v.veld === "L_y").gelijk === "L_x", "de bedrijfsvloer op palen: dikte, raster (y gekoppeld aan x), paaltype, maat van de HSP-paal en ponskop", json(vop));
  meld(vop.find((v) => v.veld === "betonklasse").keuzes.join() === "20,25", "beton: C20/25 en C25/30, de rest is aan te vinken");
  {
    const vv = [{ naam: "h", soort: "getal" }, { naam: "L_x", soort: "getal" }, { naam: "L_y", soort: "getal" }, { naam: "paaltype", soort: "keuze", keuzes: ["1", "2", "3", "4", "5", "6", "7"].map((value) => ({ value, label: value })) }];
    const mv = beginModel(vv, {}, ["K"], vop);
    const ruimte = dimensies(mv, vv).reduce((n, d) => n * d.waarden.length, 1);
    meld(ruimte === 245, "5 diktes × 7 rasters × 7 paaltypes = 245: een gekoppelde maat telt niet mee", String(ruimte));
  }
  {
    const { staafmaatVan, wapeningVan } = await import("../packages/desktop/src/components/calc/varianten/optimalisatie/modelHulp.ts");
    const vv = ["ø_o", "s_o"].map((naam) => ({ naam, soort: "getal" }));
    const mv = beginModel(vv, {}, ["K"], vop);
    const d = dimensies(mv, vv);
    meld(json(d.map((x) => x.waarden)) === json([["8", "10", "12", "16", "20"], ["100", "125", "150", "175", "200"]]) && d.every((x) => x.geordend && x.binnen), "wapening: standaarddiameters en vaste afstanden, op volgorde", json(d));
    meld(modelTekst(leesModel(modelTekst(mv)).model) === modelTekst(mv) && json(dimensies(leesModel(modelTekst(mv)).model, vv)) === json(d), "een vaste lijst voor een getal: tekst heen en terug", modelTekst(mv));
    meld(json(dimensies({ ...mv, variabelen: [{ veld: "ø_o", keuzes: ["20", "8,0", "x", "8"] }] }, vv)[0].waarden) === json(["8", "20"]), "gesorteerd, zonder dubbele en zonder tekst");
    meld(json(dimensies({ ...mv, variabelen: [{ veld: "ø_o", van: "8", tot: "12", stap: "2" }] }, vv)[0].waarden) === json(["8", "10", "12"]), "een bewaard model met een bereik blijft werken");
    meld(staafmaatVan("vloer-op-palen", "ø_bb").standaard.join() === "8,10,12,14,16,20" && staafmaatVan("vloer-op-palen", "h") === undefined && Math.abs(wapeningVan(12, 150) - 754) < 0.1, "de lijsten horen bij de wapening; Ø12-150 is 754 mm²/m");
  }
  const velden = [{ naam: "profiel", soort: "keuze", keuzes: [{ value: "1" }, { value: "2" }] }, { naam: "hoh", soort: "getal", beginwaarde: "600" }];
  const m = beginModel(velden, {}, ["K", "UC_max", "UC_buiging"], beginVelden("balklaag", []));
  meld(m.variabelen.map((v) => v.veld).join() === "profiel,hoh", "een voorgesteld veld dat het blad niet heeft, valt weg", json(m.variabelen));
}

// Een ander doel dan de kosten: bij gelijk beton wint de goedkoopste, en de ondergrens gooit die niet weg.
console.log("\nMinste beton, en bij gelijk de goedkoopste");
{
  const { metKostenErna, doelenVan } = await import("../packages/desktop/src/components/calc/varianten/optimalisatie/modelHulp.ts");
  const vv = ["h", "s", "d"].map((naam) => ({ naam, soort: "getal", beginwaarde: { h: "300", s: "4", d: "16" }[naam] }));
  const { model } = leesModel('doel min V\nvariabele h van 200 tot 400 stap 50\nvariabele s van 3 tot 6 stap 0.5\nvariabele d binnen van 8 tot 20 stap 2\ngrens 1\nstrategie "G"\n  gelaagd buiten 60 binnen 12 zaad 1');
  const m = metKostenErna(model, ["K", "V"]);
  meld(m.doelen[0].daarna === "K" && modelTekst(m) === modelTekst(model) && metKostenErna(leesModel("doel min K").model, ["K"]).doelen[0].daarna === undefined, "de kosten als tweede staan niet in de tekst, en niet bij het doel kosten");
  const K = (w) => 0.3 * w.h + 400 / w.s + 2 * w.d;
  const UC = (w) => 0.4 * (w.s / 4) ** 2 * (300 / w.h) * (16 / w.d);
  let alles = [];
  for (let h = 200; h <= 400; h += 50) for (let s = 3; s <= 6; s += 0.5) for (let d = 8; d <= 20; d += 2) if (UC({ h, s, d }) <= 1) alles.push({ h, s, d });
  alles.sort((a, b) => a.h - b.h || K(a) - K(b));
  const u = await optimaliseer(m, vv, async (t, stop) => {
    const w = Object.fromEntries(Object.entries(t).map(([k, x]) => [k, Number(x)]));
    const o = { V_ogr: w.h / 1000, V_buiten_ogr: w.h / 1000, K_ogr: K(w) - 1, K_buiten_ogr: K({ ...w, d: 8 }) - 1 };
    if (stop?.(o)) return { resultaat: { uc: null, voldoet: null }, getallen: {}, ondergrenzen: o, afgevallen: true };
    return { resultaat: { uc: UC(w), voldoet: UC(w) <= 1 }, getallen: { V: w.h / 1000, K: K(w), UC_max: UC(w) }, ondergrenzen: o };
  });
  const g = u.punten[u.beste];
  meld(g.getallen.V === alles[0].h / 1000 && Math.abs(g.getallen.K - K(alles[0])) < 1e-9 && u.afgevallen > 0, "minste beton, en daarvan de goedkoopste", json([g.waarden, alles[0], u.afgevallen]));
  meld(doelenVan("vloer-op-palen").map((d) => d.id).join() === "kosten,beton,wapening,co2" && doelenVan("leeg").length === 0, "de vloer op palen biedt vier doelen aan");
}

// Gelaagd: de buitenste maten bepalen het dure rekenmodel, de binnenste (wapening) niet.
console.log("\nGelaagd zoeken, met afvallen op een ondergrens");
{
  const { voegSamen } = await import("../packages/desktop/src/rekenen/optimalisatie.ts");
  const { telStand, oorzaakVan } = await import("../packages/desktop/src/components/calc/varianten/optimalisatie/zoekTelling.ts");
  const { metToetsen } = await import("../packages/desktop/src/components/calc/varianten/optimalisatie/modelHulp.ts");
  const vv = [{ naam: "h", soort: "getal", beginwaarde: "300" }, { naam: "s", soort: "getal", beginwaarde: "4" }, { naam: "d", soort: "getal", beginwaarde: "16" }];
  const tekst = 'doel min K\nvariabele h van 200 tot 400 stap 50\nvariabele s van 3 tot 6 stap 0.5\nvariabele d binnen van 8 tot 20 stap 2\ngrens 1\nstrategie "Gelaagd"\n  gelaagd buiten 60 binnen 10 zaad 1';
  const { model, fouten: regels } = leesModel(tekst);
  meld(regels.length === 0 && json(leesModel(modelTekst(model)).model) === json(model), "gelaagd en binnen: tekst heen en terug", json(regels));
  // K = 0,3·h + 400/s + 2·d; UC = 0,4·(s/4)²·(300/h)·(16/d). De ondergrens laat de wapening weg.
  const K = (w) => 0.3 * w.h + 400 / w.s + 2 * w.d;
  const UC = (w) => 0.4 * (w.s / 4) ** 2 * (300 / w.h) * (16 / w.d);
  let duur = 0;
  const reken = async (tekstwaarden, stop) => {
    const w = Object.fromEntries(Object.entries(tekstwaarden).map(([k, x]) => [k, Number(x)]));
    const ondergrenzen = { K_ogr: K(w) - 1, K_buiten_ogr: K({ ...w, d: 8 }) - 1 };
    if (stop(ondergrenzen)) return { resultaat: { uc: null, voldoet: null }, getallen: {}, ondergrenzen, afgevallen: true };
    duur++;
    const uc = UC(w);
    return { resultaat: { uc, voldoet: uc <= 1 }, getallen: { K: K(w), UC_max: uc, UC_pons: uc }, ondergrenzen };
  };
  let optimum = Infinity;
  for (let h = 200; h <= 400; h += 50) for (let s = 3; s <= 6; s += 0.5) for (let d = 8; d <= 20; d += 2) if (UC({ h, s, d }) <= 1) optimum = Math.min(optimum, K({ h, s, d }));
  const u = await optimaliseer(model, vv, reken);
  meld(u.beste !== undefined && dichtbij(u.punten[u.beste].getallen.K, optimum, 1e-9), "vindt het optimum van alle 245 combinaties", json([optimum, u.punten[u.beste]?.getallen]));
  const st = u.stappen;
  const t = telStand(u.punten, st, st.length, model);
  meld(t.duurder > 0 && t.gerekend === duur && t.bekeken === t.duurder + t.zeker + t.gerekend, "wat duurder is dan de beste valt af vóór het rekenmodel, en de telling klopt", json([t, duur]));
  meld(t.gerekend === t.geldig + t.nietGeldig && (t.nietGeldig === 0 || t.oorzaak === "UC_pons"), "doorgerekend = voldoet + voldoet niet, met de toets die tegenhoudt", json(t));
  meld(u.punten.filter((p) => p.reden === "duurder").every((p) => K(Object.fromEntries(Object.entries(p.waarden).map(([k, x]) => [k, Number(x)]))) > optimum - 1), "geen afgevallen combinatie was beter dan de beste");
  const dun = await optimaliseer(leesModel(tekst.replace("tot 400 stap 50", "tot 200 stap 50")).model, vv, reken);
  const samen = voegSamen(dun, u, model.doelen);
  meld(samen.punten.length === dun.punten.length + u.punten.length && dichtbij(samen.punten[samen.beste].getallen.K, optimum, 1e-9), "twee zoektochten samen: de beste van beide");
  meld(samen.stappen.every((x, i, l) => !i || l[i - 1].beste === undefined || samen.punten[x.beste].getallen.K <= samen.punten[l[i - 1].beste].getallen.K), "en de beste tot dan wordt over de naad heen nooit slechter");
  meld(oorzaakVan({ getallen: { UC_max: 1.4, UC_a: 1.1, UC_b: 1.4 } }, model) === "UC_b", "de toets die het verst over de grens gaat, telt");
  const g = metToetsen("vloer-op-palen", { K: 1 }, { UC_pons: 0.8, UC_p1: 1.3 });
  meld(g.UC_pons === 0.8 && !("UC_p1" in g) && json(metToetsen("balklaag", { K: 1 }, { UC_x: 2 })) === json({ K: 1 }), "pons zonder ponswapening is een tussenstap, geen randvoorwaarde", json(g));
}

// Per keuze: het verloop, de opbouw en het kleinere raster voor een lichte paal.
console.log("\nPer keuze zoeken");
{
  const { reeksenPer, opbouwVan } = await import("../packages/desktop/src/components/calc/varianten/optimalisatie/reeksen.ts");
  const { alleDimensies, beginModel, beginVelden, opbouwSoorten, perKeuzeVan, variabelenPer } = await import("../packages/desktop/src/components/calc/varianten/optimalisatie/modelHulp.ts");
  const doel = { uitkomst: "K", richting: "min" };
  const p = (w, K, geldig = true) => ({ waarden: { t: w }, getallen: geldig ? { K } : {}, geldig, uc: null, strategie: 0 });
  const punten = [p("1", 0, false), p("1", 120), p("2", 90), p("1", 130), p("1", 100), p("2", 95)];
  const stappen = [0, 1, 2, 1, 3, 4, 5].map((i) => ({ p: i, fase: "start", strategie: 0 }));
  const r = reeksenPer([{ punten, stappen }], "t", ["1", "2", "3"], doel);
  meld(json(r) === json([{ w: "1", verloop: [null, 120, 120, 100], eind: 100, stil: 0 }, { w: "2", verloop: [90, 90], eind: 90, stil: 1 }, { w: "3", verloop: [], stil: 0 }]), "het verloop per keuze: alleen beter telt, een herhaling niet", json(r));
  const { Samenloop } = await import("../packages/desktop/src/components/calc/varianten/optimalisatie/reeksen.ts");
  const loop = new Samenloop(doel);
  const A = { punten: [p("1", 120), p("1", 100)], stappen: [{ p: 0, fase: "start", strategie: 0, beste: 0 }] };
  const Bz = { punten: [p("2", 110)], stappen: [{ p: 0, fase: "start", strategie: 0, beste: 0 }] };
  loop.neem("a", A); loop.neem("b", Bz); A.stappen.push({ p: 1, fase: "start", strategie: 0, beste: 1 }); loop.neem("a", A); loop.neem("a", A);
  meld(json(loop.stappen.map((x) => loop.punten[x.beste].getallen.K)) === json([120, 110, 100]) && loop.punten.length === 3, "tegelijk zoeken: één lijst met stappen, de beste loopt over alle zoektochten", json(loop.stappen));
  const [kosten, co2] = opbouwSoorten("vloer-op-palen");
  const g = { K_1: 41.25, K_2: 11, K_3: 27.85, K_4: 13.93, K_5: 75.14, K_6: 5.54, K_7: 4.24 };
  const o = opbouwVan(g, kosten.delen);
  meld(dichtbij(o.reduce((x, d) => x + d.bedrag, 0), 178.95, 1e-6) && dichtbij(o.find((d) => d.id === "paal").bedrag, 79.38, 1e-6), "de opbouw telt op tot het totaal: 178,95, waarvan 79,38 palen", json(o));
  const namen = kosten.delen.flatMap((d) => d.namen);
  meld(new Set(namen).size === 13 && Array.from({ length: 13 }, (_, i) => `K_${i + 1}`).every((n) => namen.includes(n)), "elke post van de begroting staat in precies één deel");
  meld(opbouwVan({ K: 1 }, co2.delen).length === 0, "zonder posten in het blad geen opbouw");
  const vv = [{ naam: "h", soort: "getal" }, { naam: "L_x", soort: "getal" }, { naam: "paaltype", soort: "keuze", keuzes: ["1", "5"].map((value) => ({ value, text: value })) }, { naam: "s_o", soort: "getal" }];
  const m = beginModel(vv, {}, ["K", "CO2"], beginVelden("vloer-op-palen", []));
  meld(json(m.doelen) === json([doel]), "bij een duur rekenmodel is CO₂ geen tweede doel, anders valt niets op prijs af", json(m.doelen));
  const per = perKeuzeVan("vloer-op-palen");
  const van = (w) => dimensies({ ...m, variabelen: variabelenPer(m, per, "paaltype", w) }, vv);
  const L = (d) => d.find((x) => x.veld === "L_x").waarden.map(Number);
  meld(json(L(van("5"))) === json([1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3]) && Math.min(...L(van("1"))) === 3, "HSP zoekt van 1,2 tot 3 m, prefab het gewone raster", json(L(van("5"))));
  const alle = alleDimensies(dimensies(m, vv), [van("1"), van("5")]);
  meld(L(alle).length === 13 && L(alle).every((x, i, l) => !i || x > l[i - 1]), "de kaart krijgt alle rasters op volgorde", json(L(alle)));
}

// Het icoon in het projectpaneel zegt wat een blad rekent.
console.log("\nHet icoon per onderdeel");
{
  const { onderdeelIcoon } = await import("../packages/desktop/src/modules/onderdeelIcoon.ts");
  const { readFileSync } = await import("node:fs");
  const sprite = readFileSync(new URL("../packages/desktop/public/icons/rapport.svg", import.meta.url), "utf8");
  const op = (naam, source = "", templateId = "") => onderdeelIcoon({ naam, source, templateId });
  for (const [naam, soort] of [["Balklaag plat dak", "balklaag"], ["Houttoets opvangbalk", "toets"], ["Bedrijfsvloer op palen 1", "vloer"], ["Funderingspaal", "paal"], ["Ponstoets binnenpaal", "toets"], ["Iets anders", "rekenblad"]])
    meld(op(naam) === `onderdeel.${soort}` && sprite.includes(`onderdeel.${soort}"`), `${naam}: ${soort}`, op(naam));
  meld(op("Dak", "# Balklaag\nh = 1") === "onderdeel.balklaag", "zegt de naam niets, dan telt de titel in de tekst");
}

// Na het zoeken: het goedkoopste ontwerp dat ook de zwaardere controle haalt.
console.log("\nNarekenen met de zwaardere controle");
{
  const { lichteInvoer, narekenen, narekenVolgorde } = await import("../packages/desktop/src/rekenen/narekenen.ts");
  const { controleVan, metToetsen } = await import("../packages/desktop/src/components/calc/varianten/optimalisatie/modelHulp.ts");
  const controle = controleVan("vloer-op-palen");
  const model = { doelen: [{ uitkomst: "K", richting: "min" }], variabelen: [], voorwaarden: [], grens: 1, strategieen: [] };
  const maak = (rijen) => ({ punten: rijen.map(([K, geldig]) => ({ waarden: { h: String(K) }, getallen: { K }, uc: geldig ? 0.9 : 1.2, geldig, reden: null, strategie: 0, blok: 0 })), strategieen: [], pareto: [], uitersten: [], ruimte: 9, berekeningen: 9, afgevallen: 0, stappen: [], afgebroken: false });
  const u = { ...maak([[185, true], [160, false], [170, true], [178, true], [200, true]]), beste: 2 };
  /** `fnl`: de UC van de controle per ontwerp; null: Open FEM Studio gaf niets. */
  const kern = (fnl, gevraagd = [], duur = {}) => async (w) => {
    gevraagd.push(Number(w.h));
    if (w[controle.veld] !== controle.waarde) throw new Error("zonder controle");
    if (duur[w.h]) await new Promise((ok) => setTimeout(ok, duur[w.h]));
    const x = fnl[w.h];
    return x === null ? { resultaat: { uc: 0.9, voldoet: true }, getallen: { K: Number(w.h), UC_fnl: 0 } } : { resultaat: { uc: x, voldoet: x <= 1 }, getallen: { K: Number(w.h), UC_fnl: x } };
  };
  meld(json(narekenVolgorde(u, model)) === json([2, 3, 0, 4]), "het goedkoopste eerst, en wat niet voldoet doet niet mee", json(narekenVolgorde(u, model)));
  const vraag = [];
  const a = await narekenen(u, model, controle, kern({ 170: 1.48, 178: 1.1, 185: 0.88, 200: 0.5 }, vraag));
  meld(a.beste === 0 && json(vraag) === json([170, 178, 185]), "170 en 178 zakken, 185 voldoet: dat wordt de beste, en 200 rekent niet", json([a.beste, vraag]));
  meld(a.punten[2].nagerekend.voldoet === false && a.punten[2].geldig && a.punten[0].nagerekend.voldoet === true && !a.punten[4].nagerekend, "het afgekeurde ontwerp blijft lineair geldig, met zijn oordeel erbij");
  meld(u.beste === 2 && !u.punten[2].nagerekend, "de uitkomst van het zoeken zelf verandert niet");
  const nog = [];
  const b = await narekenen(a, model, controle, kern({}, nog));
  meld(b.beste === 0 && nog.length === 0, "wat al een oordeel heeft, rekent niet nog eens", json(nog));
  const c = await narekenen(u, model, controle, kern({ 170: 0.9, 178: 0.9, 185: 0.9, 200: 0.9 }, [], { 170: 60 }), { tegelijk: 2 });
  meld(c.beste === 2, "tegelijk rekenen: de goedkoopste wint, ook als hij later klaar is", json(c.beste));
  const d = await narekenen(u, model, controle, kern({ 170: null, 178: 0.9 }));
  meld(d.beste === 3 && d.punten[2].nagerekend.voldoet === null, "zonder uitkomst van de controle geen oordeel, en nooit de beste", json(d.punten[2].nagerekend));
  const e = await narekenen(u, model, controle, kern({ 170: 2, 178: 2, 185: 2, 200: 2 }));
  meld(e.beste === 2 && e.punten[2].nagerekend.voldoet === false, "voldoet er geen, dan blijft het goedkoopste staan, met zijn afkeuring");
  const max = [];
  await narekenen(u, model, controle, kern({ 170: 2, 178: 2, 185: 2, 200: 2 }, max), { max: 2 });
  meld(max.length === 2, "niet meer dan het hoogste aantal", json(max));
  const plek = [];
  let gestopt = 0;
  const g = await narekenen(u, model, controle, kern({ 170: 2, 178: 0.9, 185: 2, 200: 2 }, plek, { 170: 80, 185: 400 }), { tegelijk: 2, stop: () => { gestopt++; } });
  meld(g.beste === 3 && json(plek) === json([170, 178]) && gestopt === 0, "na een ontwerp dat voldoet, start er niets duurders", json([g.beste, plek, gestopt]));
  const vrij = [];
  const h = await narekenen(u, model, controle, kern({ 170: 2, 178: 2, 185: 0.9, 200: 0.9 }, vrij, { 170: 120, 185: 30, 200: 2000 }), { tegelijk: 3, stop: () => { gestopt++; } });
  meld(h.beste === 0 && vrij.length === 4 && gestopt === 1 && !h.punten[4].nagerekend, "een vrije plek wacht niet op een trage, en wat overbodig nog loopt stopt", json([h.beste, vrij, gestopt]));
  let stop = false;
  setTimeout(() => { stop = true; }, 50);
  const t0 = Date.now();
  const f = await narekenen(u, model, controle, kern({ 170: 0.9 }, [], { 170: 3000 }), { afbreken: () => stop });
  meld(Date.now() - t0 < 1500 && f.beste === 2 && !f.punten[2].nagerekend, "afbreken wacht niet op de controle die loopt, en geeft geen oordeel", String(Date.now() - t0));
  // 172 en 176 sloeg het zoeken over: hun ondergrens was hoger dan 170.
  const over = { ...maak([[185, true], [170, true], [172, false], [176, false], [190, false]]), beste: 1, afgevallen: 3 };
  for (const [i, ogr] of [[2, 171], [3, 175], [4, 189]]) over.punten[i] = { ...over.punten[i], getallen: {}, uc: null, reden: "duurder", ondergrenzen: { K_ogr: ogr } };
  const beide = (lijst, fnl, lineair) => async (w) => {
    const met = w[controle.veld] === controle.waarde;
    lijst.push(`${w.h}${met ? "!" : ""}`);
    const x = met ? fnl[w.h] : lineair[w.h] ?? 0.9;
    return { resultaat: { uc: x, voldoet: x <= 1 }, getallen: { K: Number(w.h), UC_fnl: met ? x : 0 } };
  };
  const l1 = [];
  const o1 = await narekenen(over, model, controle, beide(l1, { 170: 1.3, 176: 0.95, 185: 0.8 }, { 172: 1.4 }));
  meld(o1.beste === 3 && o1.punten[3].geldig && o1.punten[2].reden === "blad" && !l1.some((x) => x.startsWith("190")), "een ontwerp dat het zoeken op prijs oversloeg, wint alsnog", json([o1.beste, l1]));
  meld(o1.afgevallen === 1 && over.punten[3].reden === "duurder", "de telling klopt, en het zoeken zelf blijft zoals het was", String(o1.afgevallen));
  const l2 = [];
  const o2 = await narekenen(over, model, controle, beide(l2, { 170: 0.9 }, {}));
  meld(o2.beste === 1 && json(l2) === json(["170!"]), "voldoet de goedkoopste meteen, dan rekent er niets extra", json(l2));
  const o3 = await narekenen(over, model, controle, beide([], { 170: 1.3, 176: 0.95, 185: 0.8 }, { 172: 1.4 }), { tegelijk: 4 });
  meld(o3.beste === 3, "met vier tegelijk komt er hetzelfde uit", String(o3.beste));
  const { zwareRij, plekkenBlad } = await import("../packages/desktop/src/rekenen/zwareRij.ts");
  const rust = () => new Promise((r) => setTimeout(r, 5));
  const zr = zwareRij(4);
  const los = {}, begonnen = [];
  const zet = (naam, groep, voor, mis) => zr.doe(groep, voor, () => { begonnen.push(naam); return new Promise((ok, nee) => { los[naam] = () => (mis ? nee(new Error("mis")) : ok(naam)); }); }).catch((e) => e.message);
  const zes = [1, 2, 3, 4, 5, 6].map((n) => zet(`b${n}`, "blad", false, n === 1));
  await rust();
  meld(json(begonnen) === json(["b1", "b2"]) && plekkenBlad(1) === 1, "van zes zware varianten rekenen er twee tegelijk", json(begonnen));
  const drie = [1, 2, 3].map((n) => zet(`o${n}`, "opt", true));
  await rust();
  meld(json(begonnen.slice(2)) === json(["o1", "o2"]), "het narekenen heeft plekken die de varianten niet innemen", json(begonnen));
  los.b1(); await rust();
  meld(begonnen.at(-1) === "o3" && (await zes[0]) === "mis", "het narekenen gaat voor, en een fout geeft zijn plek vrij", json(begonnen));
  const vier = zet("o4", "opt", true);
  zr.vervalt("opt"); await rust();
  meld((await vier) === "afgebroken" && !begonnen.includes("o4"), "wat na afbreken nog wacht, begint niet");
  for (const n of ["b2", "o1", "o2", "o3", "b3", "b4", "b5", "b6"]) { los[n]?.(); await rust(); }
  meld((await Promise.all([...zes, ...drie])).length === 9 && begonnen.length === 9, "daarna rekent alles af", json(begonnen));
  const zwaarBlad = { h: "275", [controle.veld]: controle.waarde };
  meld(json(lichteInvoer(zwaarBlad, controle)) === json({ h: "275", [controle.veld]: controle.uit }) && controle.uit !== controle.waarde && zwaarBlad[controle.veld] === controle.waarde && lichteInvoer(zwaarBlad, undefined) === zwaarBlad, "zoeken rekent zonder de zware controle, ook als het blad haar aan heeft");
  meld(metToetsen("vloer-op-palen", { K: 1 }, { [controle.bewijs]: 0.5 })[controle.bewijs] === 0.5, "het bewijs van de controle staat bij de getallen van het blad");
  const bron = (await import("node:fs")).readFileSync(new URL("../packages/desktop/src/templates/vloer-op-palen.cpd", import.meta.url), "utf8");
  meld(new RegExp(`@select ${controle.veld} [\\s\\S]*?= ${controle.waarde}\\s`).test(bron) && bron.includes(`${controle.bewijs} = 0`), "het blad kent de keuze, en zonder controle staat het bewijs op nul");
}

console.log(fouten === 0 ? "\nAlle controles geslaagd." : `\n${fouten} controle(s) gezakt.`);
process.exit(fouten === 0 ? 0 : 1);
