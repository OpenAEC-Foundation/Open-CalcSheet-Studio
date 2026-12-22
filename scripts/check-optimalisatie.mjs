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
  meld(vop.slice(0, 5).map((v) => v.veld).join() === "h,L_x,L_y,paaltype,ponskop" && vop.find((v) => v.veld === "L_y").gelijk === "L_x", "de bedrijfsvloer op palen: dikte, raster (y gekoppeld aan x), paaltype en ponskop", json(vop));
  meld(vop.find((v) => v.veld === "betonklasse").keuzes.join() === "20,25", "beton: C20/25 en C25/30, de rest is aan te vinken");
  {
    const vv = [{ naam: "h", soort: "getal" }, { naam: "L_x", soort: "getal" }, { naam: "L_y", soort: "getal" }, { naam: "paaltype", soort: "keuze", keuzes: ["1", "2", "3", "4", "5", "6", "7"].map((value) => ({ value, label: value })) }];
    const mv = beginModel(vv, {}, ["K"], vop);
    const ruimte = dimensies(mv, vv).reduce((n, d) => n * d.waarden.length, 1);
    meld(ruimte === 245, "5 diktes × 7 rasters × 7 paaltypes = 245: een gekoppelde maat telt niet mee", String(ruimte));
  }
  const velden = [{ naam: "profiel", soort: "keuze", keuzes: [{ value: "1" }, { value: "2" }] }, { naam: "hoh", soort: "getal", beginwaarde: "600" }];
  const m = beginModel(velden, {}, ["K", "UC_max", "UC_buiging"], beginVelden("balklaag", []));
  meld(m.variabelen.map((v) => v.veld).join() === "profiel,hoh", "een voorgesteld veld dat het blad niet heeft, valt weg", json(m.variabelen));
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
  meld(oorzaakVan({ getallen: { UC_max: 1.4, UC_a: 1.1, UC_b: 1.4 } }, model) === "UC_b", "de toets die het verst over de grens gaat, telt");
  const g = metToetsen("vloer-op-palen", { K: 1 }, { UC_pons: 0.8, UC_p1: 1.3 });
  meld(g.UC_pons === 0.8 && !("UC_p1" in g) && json(metToetsen("balklaag", { K: 1 }, { UC_x: 2 })) === json({ K: 1 }), "pons zonder ponswapening is een tussenstap, geen randvoorwaarde", json(g));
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

console.log(fouten === 0 ? "\nAlle controles geslaagd." : `\n${fouten} controle(s) gezakt.`);
process.exit(fouten === 0 ? 0 : 1);
