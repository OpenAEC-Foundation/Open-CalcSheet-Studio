/**
 * Controle van de varianten van een blad (packages/desktop/src/store/varianten.ts,
 * rekenen/varianten.ts, store/projectBestand.ts en het attribuut
 * `openaec::calcsheet::blad::varianten` in packages/core/src/ifcx/).
 *
 * Toetst:
 *   • het model: de invoer van een variant (het blad plus de eigen waarden van de
 *     gekozen velden), een nieuwe naam, een cel zetten en wissen, velden weghalen,
 *     plakken uit een werkmap, een reeks, en het lezen van wat van buiten komt;
 *   • het bestand: opslaan en openen geeft dezelfde varianten, met een schema;
 *   • rekenen: een variant rekent als het blad met zijn eigen invoer, met de UC, het
 *     oordeel, de getallen en welke velden meedoen;
 *   • optimaliseren: per variant de kleinste waarde die voldoet, en nooit een waarde
 *     die niet voldoet;
 *   • optimaliseren op een doel: de combinatie van één of twee velden die voldoet en
 *     een uitkomst het laagst maakt, met de kosten van een `@kosten`-blok;
 *   • het genetisch algoritme: op een vloer met drie velden en een bekende oplossing vindt
 *     het het optimum (of binnen 1 %), herhaalbaar met dezelfde startwaarde, zonder een
 *     combinatie twee keer te rekenen, begrensd, af te breken, en een combinatie die niet
 *     voldoet wint nooit van een die wel voldoet; de zoektocht in het model en het bestand;
 *   • toetsen: de vastgelegde antwoorden van FEM Studio voor de varianten blijven bij
 *     het opslaan in het bestand;
 *   • de tab: de velden met hun label en kop, en elke schermtekst van de tab in het
 *     Engels en het Nederlands;
 *   • papier: de tabellen onder het blad, met alleen de velden die verschillen, en de
 *     samenvatting: een welgevormde SVG met elke combinatie, de varianten, de grens en het
 *     optimum, en het verloop per generatie, met de teksten in elke taal.
 *
 * Handberekening van het toetsblad (M = 10 kNm, b = 75 mm, f = 24 N/mm²):
 *   W = b·h²/6, σ = M/W, UC = σ/f
 *   h = 225: W = 632 812,5 mm³, σ = 15,80 N/mm², UC = 0,658
 *   h = 200: W = 500 000 mm³,   σ = 20,00 N/mm², UC = 0,833
 *   h = 175: W = 382 812,5 mm³, σ = 26,12 N/mm², UC = 1,088
 *   h = 150: W = 281 250 mm³,   σ = 35,56 N/mm², UC = 1,481
 *   staal (b = 100 mm), h = 225: W = 843 750 mm³, σ = 11,85 N/mm², UC = 0,494
 *
 * Draaien:  node scripts/check-varianten.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import {
  GENETISCH_STANDAARD,
  leesGenetisch,
  leesVarianten,
  MAX_BEREKENINGEN,
  MAX_GEN_WAARDEN,
  nieuweVariant,
  plakBlok,
  reeksWaarden,
  variantInvoer,
  zetCel,
  zetGevonden,
  zetVelden,
  zetZoektocht,
} from "../packages/desktop/src/store/varianten.ts";
import { bouwProjectBestand, leesProjectBestand, PROJECT_FORMAAT_VERSIE } from "../packages/desktop/src/store/projectBestand.ts";
import { legeGegevens } from "../packages/desktop/src/store/projectGegevens.ts";
import { readFileSync } from "node:fs";
import { alsAntwoord, evaluate, parse } from "../packages/core/dist/index.js";
import { aantalKandidaten, kandidaten, oordeelVan, papierTabellen, rekenVariant, rooster, toetsDeel, variantToetsHashes, voldoetAan, zoekKleinste, zoekLaagste } from "../packages/desktop/src/rekenen/varianten.ts";
import * as cache from "../packages/desktop/src/rekenen/toetsCache.ts";
const { gebruikteToetsingen } = cache;
import { bladenVoorIfc } from "../packages/desktop/src/store/projectIfcx.ts";
import { readdirSync } from "node:fs";
import { DUBBELZINNIG, leesCel, variantVelden } from "../packages/desktop/src/components/calc/varianten/velden.ts";
import { toevalVan, vergelijk, zoekGenetisch, zoekruimte } from "../packages/desktop/src/rekenen/genetisch.ts";
import { asVerdeling, doelVan, grafiekGegevens, spreidingSvg, verloopSvg } from "../packages/desktop/src/components/calc/varianten/grafiek.ts";

let fouten = 0;
function meld(ok, tekst, detail = "") {
  console.log(`  ${ok ? "✓" : "✗"}  ${tekst}${ok || !detail ? "" : "  -> " + detail}`);
  if (!ok) fouten++;
}
const json = (x) => JSON.stringify(x);

console.log("Model");
{
  const v1 = { id: "a", naam: "V1", waarden: { h: "250", x: "9" } };
  meld(json(variantInvoer({ b: "75", h: "225" }, v1, ["h"])) === json({ b: "75", h: "250" }),
    "de invoer van een variant: het blad, plus de eigen waarden van de gekozen velden");
  meld(json(variantInvoer({ b: "75", h: "225" }, { id: "a", naam: "V1", waarden: { h: "" } }, ["h"])) === json({ b: "75", h: "225" }),
    "een lege eigen waarde volgt het blad");
  meld(json(variantInvoer({ b: "75" }, { id: "a", naam: "V1", waarden: { L_9: "4" } }, ["L_9"])) === json({ b: "75", L_9: "4" }),
    "een veld dat het blad (nog) niet heeft, gaat gewoon mee: de kern kent het dan niet");

  meld(nieuweVariant([{ id: "a", naam: "V1", waarden: {} }, { id: "b", naam: "V3", waarden: {} }]).naam === "V2",
    "een nieuwe variant krijgt het eerste vrije nummer");
  const n1 = nieuweVariant([]);
  const n2 = nieuweVariant([n1]);
  meld(n1.id !== n2.id && /^var-/.test(n1.id) && json(n1.waarden) === "{}", "een nieuwe variant heeft een eigen id en geen eigen waarden");
  meld(json(nieuweVariant([], { h: "300" }).waarden) === json({ h: "300" }), "of de meegegeven waarden");

  const vs = {
    velden: ["h", "L_1"],
    uitkomsten: [],
    lijst: [{ id: "a", naam: "V1", waarden: { h: "250", L_1: "4,5" }, gezocht: ["h"] }],
  };
  const gewist = zetCel(vs, "a", "h", "");
  meld(!("h" in gewist.lijst[0].waarden) && gewist.lijst[0].waarden.L_1 === "4,5", "een lege cel wist de eigen waarde");
  meld(!gewist.lijst[0].gezocht?.includes("h"), "en het teken van optimaliseren");
  meld(vs.lijst[0].waarden.h === "250", "het oude object blijft ongemoeid (ongedaan maken)");
  const getypt = zetCel(vs, "a", "h", "275");
  meld(getypt.lijst[0].waarden.h === "275" && !getypt.lijst[0].gezocht?.includes("h"), "typen zet de waarde en haalt het teken van optimaliseren weg");
  const minder = zetVelden(vs, ["L_1"]);
  meld(json(minder.velden) === json(["L_1"]) && !("h" in minder.lijst[0].waarden) && !minder.lijst[0].gezocht?.length,
    "een veld weghalen wist zijn eigen waarden en zijn teken");

  const plak = plakBlok({ velden: ["h", "L_1"], uitkomsten: [], lijst: [{ id: "a", naam: "V1", waarden: {} }] },
    "250\t275\t300\r\n4,5\t\t5\r\n", 0, 0);
  meld(plak.lijst.length === 3, "plakken: varianten erbij als het blok verder loopt, geen lege door de laatste regel", String(plak.lijst.length));
  meld(json(plak.lijst.map((v) => v.waarden)) === json([{ h: "250", L_1: "4,5" }, { h: "275" }, { h: "300", L_1: "5" }]),
    "plakken: rijen zijn velden, kolommen varianten, een lege cel volgt het blad", json(plak.lijst.map((v) => v.waarden)));
  meld(json(plak.lijst.map((v) => v.naam)) === json(["V1", "V2", "V3"]), "de nieuwe varianten heten V2 en V3");
  const plakMidden = plakBlok(plak, "9", 1, 2);
  meld(plakMidden.lijst[2].waarden.L_1 === "9" && plakMidden.lijst[2].waarden.h === "300", "plakken vanaf een gekozen cel");
  const plakTeVeel = plakBlok(plak, "1\n2\n3", 1, 0);
  meld(plakTeVeel.lijst[0].waarden.L_1 === "1" && json(plakTeVeel.velden) === json(["h", "L_1"]), "rijen voorbij het laatste veld vallen weg");
  const plakFout = plakBlok(plak, "abc\t260", 0, 0, (veld, w) => (/^\d+$/.test(w) ? w : null));
  meld(plakFout.lijst[0].waarden.h === "250" && plakFout.lijst[1].waarden.h === "260", "een ongeldige waarde laat de cel zoals hij was");

  meld(json(reeksWaarden(3, 4.5, 0.5)) === json([3, 3.5, 4, 4.5]), "een reeks van–tot–stap, met het eind erbij");
  meld(json(reeksWaarden(0.1, 0.3, 0.1)) === json([0.1, 0.2, 0.3]), "zonder afrondingsfouten in de getallen", json(reeksWaarden(0.1, 0.3, 0.1)));
  meld(json(reeksWaarden(5, 3, 1)) === json([5, 4, 3]), "ook aflopend");
  meld(json(reeksWaarden(0, 1, 0)) === "[]" && json(reeksWaarden(0, 1, NaN)) === "[]", "een stap van nul of geen getal: niets");
  meld(reeksWaarden(0, 100, 1).length === 50, "hoogstens 50 waarden");

  // De tabel toont alleen velden die het blad nog heeft: de rijen van het plakblok zijn die rijen.
  const metWeg = { velden: ["X_weg", "h", "L_1"], uitkomsten: [], lijst: [{ id: "a", naam: "V1", waarden: {} }] };
  const geplakt = plakBlok(metWeg, "250\t275\r\n4,5\t5", 0, 0, undefined, ["h", "L_1"]);
  meld(json(geplakt.lijst.map((v) => v.waarden)) === json([{ h: "250", L_1: "4,5" }, { h: "275", L_1: "5" }]),
    "plakken met een verdwenen veld: de rijen zijn de getoonde velden", json(geplakt.lijst.map((v) => v.waarden)));

  meld(leesVarianten(null) === undefined && leesVarianten({}) === undefined, "niets bruikbaars: geen varianten");
  const gelezen = leesVarianten({
    velden: ["h", 3, "L_1"],
    uitkomsten: ["w_fin", null],
    opPapier: true,
    lijst: [
      { id: "a", naam: "V1", waarden: { h: 250, L_1: "4" }, gezocht: ["h", 2] },
      { id: "a", naam: "", waarden: "kapot" },
      "geen variant",
    ],
    zoek: { veld: "h", van: "150", tot: "400", stap: "25", grens: 0.9 },
  });
  meld(json(gelezen?.velden) === json(["h", "L_1"]) && json(gelezen?.uitkomsten) === json(["w_fin"]), "alleen tekst in velden en uitkomsten");
  meld(gelezen?.lijst.length === 2 && json(gelezen.lijst[0].waarden) === json({ L_1: "4" }), "alleen tekst als waarde", json(gelezen?.lijst));
  meld(gelezen?.lijst[1].id !== "a" && gelezen?.lijst[1].naam === "V2" && json(gelezen?.lijst[1].waarden) === "{}",
    "een dubbel id krijgt een nieuw id, een lege naam een vrije");
  meld(json(gelezen?.lijst[0].gezocht) === json(["h"]) && gelezen?.opPapier === true && gelezen?.zoek?.grens === 0.9, "teken, vinkje en zoekopdracht blijven");
  meld(leesVarianten({ velden: [], uitkomsten: [], lijst: [] }) === undefined, "lege varianten: geen varianten");
  meld(leesVarianten({ velden: ["h"], lijst: [], zoek: { veld: 3 } })?.zoek === undefined, "een kapotte zoekopdracht valt weg");
}

console.log("\nBestand");
{
  const varianten = {
    velden: ["h", "L_1"],
    uitkomsten: ["w_fin"],
    opPapier: true,
    zoek: { veld: "h", van: "150", tot: "400", stap: "25", grens: 1 },
    lijst: [
      { id: "var-1", naam: "V1", waarden: { h: "250" }, gezocht: ["h"] },
      { id: "var-2", naam: "lang", waarden: { L_1: "4,5", h: "275" } },
    ],
  };
  const project = (vs) => ({
    versie: PROJECT_FORMAAT_VERSIE,
    naam: "Varianten",
    gegevens: legeGegevens(),
    exemplaren: [{ id: "ex-1", naam: "Ligger", templateId: "", source: "h = ?*(mm)\nL_1 = ?*(m)", waarden: { h: "225" }, elementen: [], ...(vs ? { varianten: vs } : {}) }],
  });
  const tekst = bouwProjectBestand(project(varianten), null);
  const doc = JSON.parse(tekst);
  meld(Object.keys(doc.schemas ?? {}).includes("openaec::calcsheet::blad::varianten"), "het attribuut heeft een schema in het bestand");
  const terug = leesProjectBestand(tekst, "x").exemplaren[0].varianten;
  meld(json(terug) === json(leesVarianten(varianten)), "opslaan en openen: dezelfde varianten", json(terug));
  meld(terug?.lijst[1].waarden.L_1 === "4,5", "een komma blijft een komma");
  const zonder = bouwProjectBestand(project(undefined), null);
  meld(!zonder.includes("openaec::calcsheet::blad::varianten\":") || !JSON.stringify(JSON.parse(zonder).data).includes("openaec::calcsheet::blad::varianten"),
    "een blad zonder varianten schrijft het attribuut niet");
  meld(leesProjectBestand(zonder, "x").exemplaren[0].varianten === undefined, "en opent zonder varianten");
}

const TOETSBLAD = [
  '"Toets',
  '@select materiaal "Materiaal"',
  "  Hout = 1",
  "  Staal = 2",
  "@end",
  "#if materiaal ≡ 1",
  "    b = ?{75}*(mm)', breedte'",
  "#else",
  "    b = 100 mm",
  "#end if",
  "h = ?{225}*(mm)', hoogte'",
  "M = 10 kN*m",
  "W = b*h^2/6 to mm^3",
  "sigma = M/W to N/mm^2",
  "UC_max = sigma/(24 N/mm^2)",
  "#if UC_max ≤ 1.0",
  "    'Maatgevende UC = 'UC_max' → voldoet",
  "#else",
  "    'Maatgevende UC = 'UC_max' → voldoet niet",
  "#end if",
].join("\n");
const dichtbij = (a, b, tol = 0.001) => typeof a === "number" && Math.abs(a - b) <= tol;
const reken = (waarden) => rekenVariant(TOETSBLAD, waarden, {}, "Toets");

console.log("\nRekenen");
{
  const blad = reken({});
  meld(dichtbij(blad.resultaat.uc, 0.658) && blad.resultaat.voldoet === true, "het blad: UC 0,658, voldoet", json(blad.resultaat));
  const laag = reken({ h: "150" });
  meld(dichtbij(laag.resultaat.uc, 1.481) && laag.resultaat.voldoet === false, "h = 150: UC 1,481, voldoet niet", json(laag.resultaat));
  meld(dichtbij(laag.getallen.W, 281250, 0.5), "de getallen van de variant: W = 281 250 mm³", String(laag.getallen.W));
  meld(/^35\.56? N/.test(laag.teksten.sigma ?? ""), "de getoonde tekst met eenheid: σ = 35,56 N/mm²", laag.teksten.sigma);
  const staal = reken({ materiaal: "2" });
  meld(dichtbij(staal.resultaat.uc, 0.494), "staal (b = 100 mm uit het blad): UC 0,494", String(staal.resultaat.uc));
  meld(!staal.actief.includes("b") && staal.actief.includes("h") && staal.actief.includes("materiaal"),
    "bij staal doet b niet mee, h en het materiaal wel", json(staal.actief));
  meld(reken({}).actief.includes("b"), "bij hout doet b mee");
  const kapot = rekenVariant('"Kapot\nx = (\ny = onbekend*2', {}, {}, "Kapot");
  meld(/^Error: Unexpected end/.test(kapot.fout ?? ""), "een regel met een fout: de eerste fout van het blad, voor in de tabel", kapot.fout);
  meld(reken({}).fout === undefined, "zonder fout geen fout");
}

console.log("\nOptimaliseren");
{
  const veldH = { naam: "h", soort: "invoer", beginwaarde: "225", eenheid: "mm", keuzes: [] };
  const zoek = { veld: "h", van: "150", tot: "300", stap: "25", grens: 1 };
  const reeks = ["150", "175", "200", "225", "250", "275", "300"];
  meld(json(kandidaten(veldH, zoek)) === json(reeks), "de kandidaten: van–tot–stap, oplopend", json(kandidaten(veldH, zoek)));
  meld(json(kandidaten(veldH, { ...zoek, van: "300", tot: "150" })) === json(reeks), "ook als van groter is dan tot: van klein naar groot");
  meld(json(kandidaten(veldH, { ...zoek, van: "1,5e2" })) === json(reeks), "een komma als decimaalteken");
  meld(kandidaten(veldH, { ...zoek, stap: "0" }).length === 0 && kandidaten(veldH, { ...zoek, van: "x" }).length === 0, "geen bruikbaar bereik: geen kandidaten");
  const keuze = { naam: "k", soort: "keuze", beginwaarde: "2", eenheid: "", keuzes: [
    { text: "C24", value: "2" }, { text: "C18", value: "1" }, { text: "C30", value: "3" }, { text: "GL24h", value: "4" },
  ] };
  meld(json(kandidaten(keuze, { veld: "k", van: "1", tot: "4", grens: 1 })) === json(["1", "3", "4"]),
    "een keuzelijst: van keuze tot keuze, in de volgorde van het blad");
  meld(json(kandidaten(keuze, { veld: "k", van: "4", tot: "1", grens: 1 })) === json(["1", "3", "4"]), "ook omgekeerd gekozen");

  const beoordeel = async (w) => reken({ h: w }).resultaat;
  const gevonden = await zoekKleinste(kandidaten(veldH, zoek), beoordeel, 1);
  meld(gevonden.waarde === "200", "de kleinste die voldoet: h = 200 (UC 0,833; 175 geeft 1,088)", json(gevonden));
  meld((await zoekKleinste(kandidaten(veldH, zoek), beoordeel, 0.8)).waarde === "225", "met een grens van 0,80: h = 225 (UC 0,658)");
  meld((await zoekKleinste(["150", "175"], beoordeel, 1)).geen === true, "niets voldoet: geen waarde");
  const zonderOordeel = async () => ({ titel: "", norm: "", uc: null, voldoet: null });
  meld((await zoekKleinste(["150", "175"], zonderOordeel, 1)).geen === true, "een blad zonder oordeel: geen waarde");
  meld((await zoekKleinste(["150", "175"], async () => null, 1)).geen === true, "een blad dat niet doorrekent: geen waarde");
  let gevraagd = 0;
  const afgebroken = await zoekKleinste(["150", "175", "200"], async (w) => (gevraagd++, beoordeel(w)), 1, () => gevraagd >= 1);
  meld(afgebroken.afgebroken === true && gevraagd === 1, "afbreken stopt het zoeken", json(afgebroken));

  meld(voldoetAan({ uc: 0.9, voldoet: true }, 1) && !voldoetAan({ uc: 0.9, voldoet: true }, 0.8), "voldoet: oordeel van het blad en UC binnen de grens");
  meld(!voldoetAan({ uc: 0.5, voldoet: false }, 1), "een blad dat afkeurt, voldoet nooit, ook niet met een lage UC");
  meld(!voldoetAan({ uc: 0.5, voldoet: null, nietGetoetst: true }, 1), "niet getoetst voldoet niet");
  meld(voldoetAan({ uc: null, voldoet: true }, 1) && !voldoetAan({ uc: null, voldoet: true }, 0.9), "zonder UC alleen bij een grens van 1 of hoger");
}

console.log("\nOptimaliseren op een doel");
{
  // Een vloer op palen per m² vloer, met een verzonnen toets: UC = (s/3,6 · 250/h)².
  //   kosten: beton h · 1 m² · 145 per m³, palen (1/s²) · 950 per stuk, elk op centen.
  //   s = 3,0: h ≥ 208,3 → h = 225: 32,63 + 105,56 = 138,19
  //   s = 3,6: h ≥ 250   → h = 250: 36,25 +  73,30 = 109,55
  //   s = 4,2: h ≥ 291,7 → h = 300: 43,50 +  53,85 =  97,35   (UC 0,945)
  //   s = 4,8: h ≥ 333,3 → geen h tot 300 voldoet
  //   met h = 300: s = 3,0 geeft 149,06, s = 3,6 geeft 116,80, s = 4,2 geeft 97,35.
  const VLOER = [
    '"Vloer',
    "h = ?{250}*(mm)', dikte'",
    "s = ?{3.6}*(m)', paalafstand'",
    "UC_max = (s/(3.6 m)*(250 mm)/h)^2",
    '@kosten K "Per m² vloer"',
    '  "Beton"; h*1 m^2; m^3; 145',
    '  "Paal"; 1 m^2/s^2; st; 950',
    "@end",
  ].join("\n");
  const vloer = (waarden) => rekenVariant(VLOER, waarden, {}, "Vloer");
  const beoordeel = async (waarden) => {
    const u = vloer(waarden);
    return u.fout ? null : { resultaat: u.resultaat, getallen: u.getallen };
  };
  const basis = vloer({});
  meld(dichtbij(basis.getallen.K, 109.55) && basis.resultaat.voldoet === true, "het blad: 109,55 per m², voldoet", json([basis.getallen.K, basis.resultaat]));

  meld(basis.teksten.K === "€ 109.55" && basis.teksten.K_1 === "€ 36.25", "het totaal en de bedragen staan als tekst klaar voor de tabel", json([basis.teksten.K, basis.teksten.K_1]));
  const hs = ["200", "225", "250", "275", "300"];
  const ss = ["3", "3.6", "4.2", "4.8"];
  meld(json(rooster({ veld: "h", waarden: ["200", "225"] })) === json([{ h: "200" }, { h: "225" }]), "het rooster van één veld: zijn waarden");
  const r = rooster({ veld: "h", waarden: hs }, { veld: "s", waarden: ss });
  meld(r.length === 20 && json(r[0]) === json({ h: "200", s: "3" }) && json(r[1]) === json({ h: "200", s: "3.6" }) && json(r[19]) === json({ h: "300", s: "4.8" }),
    "het rooster van twee velden: elke combinatie, het eerste veld het langzaamst");
  meld(rooster({ veld: "h", waarden: hs }, { veld: "s", waarden: ss }, 7).length === 7, "hoogstens het maximum");

  const opS = await zoekLaagste(rooster({ veld: "s", waarden: ss }), (w) => beoordeel({ h: "300", ...w }), 1, "K");
  meld(opS.waarden?.s === "4.2" && dichtbij(opS.doel, 97.35), "één veld: de goedkoopste paalafstand die voldoet is de grootste, 4,2 m (97,35)", json(opS));
  const samen = await zoekLaagste(r, beoordeel, 1, "K");
  meld(json(samen.waarden) === json({ h: "300", s: "4.2" }) && dichtbij(samen.doel, 97.35), "twee velden: h = 300 en s = 4,2 m, 97,35 per m²", json(samen));
  const klein = await zoekKleinste(hs, async (w) => vloer({ h: w }).resultaat, 1);
  meld(klein.waarde === "250" && dichtbij(vloer({ h: "250" }).getallen.K, 109.55), "de kleinste dikte die voldoet (250) is niet de goedkoopste vloer: 109,55");
  const streng = await zoekLaagste(r, beoordeel, 0.9, "K");
  meld(json(streng.waarden) === json({ h: "275", s: "3.6" }) && dichtbij(streng.doel, 113.18), "met een grens van 0,90: h = 275 en s = 3,6 m (UC 0,826; 113,18)", json(streng));

  let gerekend = 0;
  await zoekLaagste(r, (w) => (gerekend++, beoordeel(w)), 1, "K");
  meld(gerekend === 20, "elke combinatie wordt doorgerekend: er is geen eerste die wint", String(gerekend));
  const gelijkDoel = await zoekLaagste([{ h: "250" }, { h: "275" }], async () => ({ resultaat: { uc: 0.5, voldoet: true }, getallen: { K: 10 } }), 1, "K");
  meld(gelijkDoel.waarden?.h === "250", "bij een gelijk doel wint de eerste");
  meld((await zoekLaagste(rooster({ veld: "h", waarden: ["200", "225"] }), beoordeel, 1, "K")).geen === true, "niets voldoet: geen waarde");
  meld((await zoekLaagste(r, beoordeel, 1, "K_onbekend")).geenDoel === true, "er voldoet iets, maar het doel bestaat niet: een eigen uitkomst");
  meld((await zoekLaagste(r, async () => null, 1, "K")).geen === true, "een blad dat niet doorrekent: geen waarde");
  let gevraagd = 0;
  const gestopt = await zoekLaagste(r, (w) => (gevraagd++, beoordeel(w)), 1, "K", () => gevraagd >= 3);
  meld(gestopt.afgebroken === true && gevraagd === 3, "afbreken stopt het zoeken", json(gestopt));

  const metDoel = leesVarianten({ velden: ["h", "s"], lijst: [], zoek: { veld: "h", van: "200", tot: "300", stap: "25", grens: 1, doel: "K", tweede: { veld: "s", van: "3", tot: "4,8", stap: "0,6" } } });
  meld(metDoel?.zoek?.doel === "K" && json(metDoel.zoek.tweede) === json({ veld: "s", van: "3", tot: "4,8", stap: "0,6" }), "de zoekopdracht bewaart het doel en het tweede veld");
  const zonderDoel = leesVarianten({ velden: ["h", "s"], lijst: [], zoek: { veld: "h", van: "200", tot: "300", grens: 1, tweede: { veld: "s", van: "3", tot: "4" } } });
  meld(zonderDoel?.zoek?.doel === undefined && zonderDoel?.zoek?.tweede === undefined, "zonder doel is er geen tweede veld");
  const dubbel = leesVarianten({ velden: ["h"], lijst: [], zoek: { veld: "h", van: "200", tot: "300", grens: 1, doel: "K", tweede: { veld: "h", van: "3", tot: "4" } } });
  meld(dubbel?.zoek?.doel === "K" && dubbel.zoek.tweede === undefined, "het tweede veld is een ander veld dan het eerste");
}

console.log("\nOptimaliseren met het genetisch algoritme");
// Een vloer op palen met drie velden die samen zoeken: dikte, paalafstand en betonklasse.
//   UC = 0,97 · (s/3,6 · 250/h)² / k_b, met k_b = 0,8 + 0,2·klasse (C20/25 = 1,0)
//   K  = beton h · 1 m² · (120 + 15·klasse) + palen (1/s²) · 950, elk op centen
//   zoekruimte: h 200–450 per 10 (26) × s 2,4–6,0 per 0,2 (19) × 3 klassen = 1482
//   het optimum (alles doorgerekend): h = 400, s = 5,8, C20/25
//     UC = 0,97 · (5,8/3,6 · 0,625)² = 0,9835;  K = 0,4 · 135 + 950/5,8² = 54,00 + 28,24 = 82,24
//   de goedkoopste die niet voldoet: h = 200, s = 6,0, C20/25, K = 53,39 bij UC 4,21
const VLOER3 = [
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
  '@kosten K "Per m² vloer"',
  '  "Beton"; h*1 m^2; m^3; 120 + 15*beton',
  '  "Paal"; 1 m^2/s^2; st; 950',
  "@end",
].join("\n");
const vloer3 = (waarden) => rekenVariant(VLOER3, waarden, {}, "Vloer");
const getalVeld = (naam) => ({ naam, soort: "invoer", beginwaarde: "", eenheid: "", keuzes: [] });
const betonVeld = { naam: "beton", soort: "keuze", beginwaarde: "1", eenheid: "", keuzes: [{ text: "C20/25", value: "1" }, { text: "C30/37", value: "2" }, { text: "C35/45", value: "3" }] };
const hs = kandidaten(getalVeld("h"), { van: "200", tot: "450", stap: "10" }, MAX_GEN_WAARDEN);
const ss = kandidaten(getalVeld("s"), { van: "2,4", tot: "6", stap: "0,2" }, MAX_GEN_WAARDEN);
const bs = kandidaten(betonVeld, { van: "", tot: "", keuzes: ["3", "1", "2"] });
const genVelden = [
  { veld: "h", waarden: hs, geordend: true },
  { veld: "s", waarden: ss, geordend: true },
  { veld: "beton", waarden: bs, geordend: false },
];
const beoordeel3 = async (w) => {
  const u = vloer3(w);
  if (u.fout) return null;
  return { voldoet: voldoetAan(u.resultaat, 1), uc: u.resultaat.uc, doel: Number.isFinite(u.getallen.K) ? u.getallen.K : null };
};
const INST = { populatie: 24, generaties: 20, mutatie: 0.2, kruising: 0.8, elite: 2, zaad: 1, maxBerekeningen: 300 };
const OPTIMUM = { h: "400", s: "5.8", beton: "1" };
let gaUitkomst;
{
  meld(hs.length === 26 && ss.length === 19 && json(bs) === json(["1", "2", "3"]) && zoekruimte(genVelden) === 1482,
    "de waarden per veld: 26 diktes, 19 paalafstanden en de keuzes in de volgorde van het blad, 1482 combinaties", json([hs.length, ss.length, bs]));
  meld(kandidaten(getalVeld("h"), { van: "0", tot: "1000", stap: "1" }).length === 50 && kandidaten(getalVeld("h"), { van: "0", tot: "1000", stap: "1" }, MAX_GEN_WAARDEN).length === MAX_GEN_WAARDEN,
    "een getal: hoogstens 50 waarden in het rooster, hoogstens 200 in het genetisch algoritme");
  meld(aantalKandidaten(getalVeld("h"), { van: "0", tot: "1000", stap: "1" }) === 1001, "het venster telt ook boven het maximum, voor de melding");

  // De bekende oplossing: alles doorrekenen.
  let besteAlles = null;
  let goedkoopste = null;
  for (const h of hs) for (const s of ss) for (const beton of bs) {
    const b = await beoordeel3({ h, s, beton });
    if (!goedkoopste || b.doel < goedkoopste.doel) goedkoopste = { h, s, beton, ...b };
    if (b.voldoet && (!besteAlles || b.doel < besteAlles.doel)) besteAlles = { h, s, beton, ...b };
  }
  meld(besteAlles?.h === "400" && besteAlles.s === "5.8" && besteAlles.beton === "1" && dichtbij(besteAlles.doel, 82.24, 0.005) && dichtbij(besteAlles.uc, 0.9835, 0.0005),
    "alles doorgerekend: h = 400, s = 5,8, C20/25, K = 82,24 bij UC 0,9835 (handberekening)", json(besteAlles));
  meld(!goedkoopste.voldoet && dichtbij(goedkoopste.doel, 53.39, 0.005), "de goedkoopste van alle combinaties voldoet niet: K = 53,39 bij UC 4,21", json(goedkoopste));

  let gevraagd = 0;
  const sleutels = new Set();
  let dubbel = 0;
  const geteld = async (w) => {
    gevraagd++;
    const k = json(w);
    if (sleutels.has(k)) dubbel++;
    sleutels.add(k);
    return beoordeel3(w);
  };
  const standen = [];
  const ga = await zoekGenetisch(genVelden, geteld, INST, { voortgang: (s) => standen.push(s.berekeningen) });
  gaUitkomst = ga;
  meld(json(ga.beste?.waarden) === json(OPTIMUM) && dichtbij(ga.beste.beoordeling.doel, 82.24, 0.005),
    "met startwaarde 1 vindt het genetisch algoritme het optimum: h = 400, s = 5,8, C20/25, K = 82,24", json(ga.beste));
  meld(ga.berekeningen === 300 && ga.reden === "berekeningen" && ga.berekeningen < 1482,
    "in 300 van de 1482 combinaties: begrensd door het aantal berekeningen", json([ga.berekeningen, ga.reden]));
  meld(dubbel === 0 && gevraagd === ga.berekeningen && sleutels.size === ga.punten.length,
    "geen combinatie twee keer gerekend: elke vraag aan het blad is een nieuwe combinatie", json({ gevraagd, dubbel, punten: ga.punten.length }));
  meld(standen.length === ga.berekeningen && standen.every((n, i) => n === i + 1), "de voortgang hoort elke berekening");
  meld(ga.optimum !== undefined && json(ga.punten[ga.optimum].waarden) === json(OPTIMUM) && ga.punten[ga.optimum].voldoet,
    "het optimum staat bij de doorgerekende combinaties, als voldoet");
  const bestes = ga.generaties.map((g) => g.beste);
  meld(bestes.every((b, i) => i === 0 || bestes[i - 1] === null || (b !== null && b <= bestes[i - 1])),
    "het beste doel per generatie daalt of blijft gelijk", json(bestes));
  meld(ga.generaties.every((g) => g.beste === null || ga.punten.some((p) => p.voldoet && p.doel === g.beste)),
    "het beste per generatie is altijd een combinatie die voldoet");

  const nogEens = await zoekGenetisch(genVelden, beoordeel3, INST);
  meld(json(nogEens.punten) === json(ga.punten) && json(nogEens.beste) === json(ga.beste) && json(nogEens.generaties) === json(ga.generaties),
    "herhaalbaar: dezelfde startwaarde geeft dezelfde zoektocht, berekening voor berekening");
  const ander = await zoekGenetisch(genVelden, beoordeel3, { ...INST, zaad: 2 });
  meld(json(ander.punten.map((p) => p.waarden)) !== json(ga.punten.map((p) => p.waarden)), "een andere startwaarde zoekt anders");
  const binnen = [];
  for (let zaad = 1; zaad <= 10; zaad++) {
    const u = await zoekGenetisch(genVelden, beoordeel3, { ...INST, zaad });
    binnen.push(u.beste && u.beste.beoordeling.voldoet && u.beste.beoordeling.doel <= 82.24 * 1.01 ? "ja" : `nee ${json(u.beste)}`);
  }
  meld(binnen.every((x) => x === "ja"), "met de startwaarden 1 tot 10: altijd een combinatie die voldoet, hoogstens 1 % boven het optimum", binnen.join(", "));

  // Een kleine zoekruimte: alles is gerekend, dan stopt het.
  let klein = 0;
  const uitgeput = await zoekGenetisch([{ veld: "beton", waarden: bs, geordend: false }], async (w) => (klein++, beoordeel3({ h: "400", s: "5.8", ...w })), { ...INST, populatie: 10 });
  meld(uitgeput.reden === "uitgeput" && klein === 3 && uitgeput.beste?.waarden.beton === "1", "een zoekruimte van 3: drie berekeningen, dan klaar", json([uitgeput.reden, klein]));

  // Niet voldoen wint nooit, ook niet met een veel lager doel.
  const vals = async (w) => {
    const i = Number(w.a);
    return i % 7 === 3 ? { voldoet: true, uc: 0.9, doel: 1000 + i } : { voldoet: false, uc: 1.01, doel: i };
  };
  const reeks = Array.from({ length: 60 }, (_, i) => String(i));
  const streng = await zoekGenetisch([{ veld: "a", waarden: reeks, geordend: true }], vals, { ...INST, populatie: 12, generaties: 10 });
  meld(streng.beste?.beoordeling.voldoet === true && Number(streng.beste.waarden.a) % 7 === 3,
    "een combinatie die niet voldoet, wint nooit van een die wel voldoet, ook bij een veel lager doel", json(streng.beste));
  meld(vergelijk({ voldoet: true, uc: 0.99, doel: 1e6 }, { voldoet: false, uc: 1.001, doel: 1 }) < 0
    && vergelijk({ voldoet: false, uc: 1.2, doel: 1 }, { voldoet: false, uc: 1.1, doel: 9 }) > 0
    && vergelijk({ voldoet: true, uc: 0.5, doel: 10 }, { voldoet: true, uc: 0.9, doel: 9 }) > 0
    && vergelijk({ voldoet: true, uc: 0.5, doel: null }, { voldoet: true, uc: 0.9, doel: 9 }) > 0
    && vergelijk({ voldoet: false, uc: 5, doel: 1 }, null) < 0,
    "de rangorde: voldoet met het laagste doel, voldoet zonder doel, niet voldoen met de kleinste UC, niet doorgerekend");
  const niets = await zoekGenetisch([{ veld: "a", waarden: reeks, geordend: true }], async () => ({ voldoet: false, uc: 2, doel: 1 }), { ...INST, populatie: 6, generaties: 2 });
  meld(niets.beste === null && !niets.geenDoel && niets.optimum === undefined, "niets voldoet: geen beste");
  const zonderDoel = await zoekGenetisch([{ veld: "a", waarden: reeks, geordend: true }], async () => ({ voldoet: true, uc: 0.5, doel: null }), { ...INST, populatie: 6, generaties: 2 });
  meld(zonderDoel.beste === null && zonderDoel.geenDoel, "er voldoet iets, maar het doel heeft geen getal: een eigen uitkomst");
  const kapot = await zoekGenetisch([{ veld: "a", waarden: reeks, geordend: true }], async () => null, { ...INST, populatie: 6, generaties: 2 });
  meld(kapot.beste === null && kapot.punten.every((p) => !p.voldoet), "een blad dat niet doorrekent: niets voldoet");

  let n = 0;
  const gestopt = await zoekGenetisch(genVelden, async (w) => (n++, beoordeel3(w)), INST, { afbreken: () => n >= 5 });
  meld(gestopt.afgebroken && gestopt.reden === "afgebroken" && gestopt.berekeningen === 5 && n === 5, "afbreken stopt vóór de volgende berekening", json([gestopt.reden, n]));
  meld(gestopt.beste === null || gestopt.beste.beoordeling.voldoet, "na afbreken: het beste tot dan, en dat voldoet");
  const krap = await zoekGenetisch(genVelden, beoordeel3, { ...INST, maxBerekeningen: 50 });
  meld(krap.berekeningen === 50 && krap.reden === "berekeningen", "hoogstens het opgegeven aantal berekeningen");

  meld(json(toevalVan(7)()) === json(toevalVan(7)()) && toevalVan(7)() !== toevalVan(8)(), "de toevalsgenerator: dezelfde startwaarde, hetzelfde getal");

  // De zoekopdracht en de zoektocht in het model en het bestand.
  const gen = leesGenetisch({ velden: [{ veld: "beton", van: "", tot: "", keuzes: ["1", 2, "3"] }, { veld: "h", van: "200", tot: "450", stap: "10" }, { veld: "h", van: "1", tot: "2" }],
    populatie: 1, generaties: 500, mutatie: 2, kruising: -1, elite: 99, zaad: 3.4, maxBerekeningen: 5000 });
  meld(json(gen.velden.map((v) => v.veld)) === json(["beton", "h"]) && json(gen.velden[0].keuzes) === json(["1", "3"]),
    "de velden van het genetisch algoritme: elk één keer, keuzes als tekst", json(gen.velden));
  meld(gen.populatie === 4 && gen.generaties === 200 && gen.mutatie === 1 && gen.kruising === 0 && gen.elite === 3 && gen.zaad === 3 && gen.maxBerekeningen === MAX_BEREKENINGEN,
    "de instellingen binnen hun grenzen", json(gen));
  meld(json(leesGenetisch({ velden: [] })) === json({ velden: [], ...GENETISCH_STANDAARD }), "zonder instellingen: de standaard");
  const zoek = { veld: "h", van: "200", tot: "450", stap: "10", grens: 1, doel: "K", methode: "genetisch", genetisch: { velden: [{ veld: "h", van: "200", tot: "450", stap: "10" }], ...INST } };
  const zoektocht = {
    methode: "genetisch", doel: "K", grens: 1, velden: ["h", "s", "beton"], punten: ga.punten, optimum: ga.optimum, generaties: ga.generaties, zaad: 1,
  };
  const vsGa = {
    velden: ["h", "s", "beton"], uitkomsten: ["K"], opPapier: true, samenvatting: true, zoek,
    lijst: [{ id: "var-1", naam: "V1", waarden: { ...OPTIMUM }, gezocht: ["h", "s", "beton"], zoektocht }],
  };
  const gelezen = leesVarianten(vsGa);
  meld(gelezen.zoek.methode === "genetisch" && gelezen.zoek.genetisch.populatie === 24 && gelezen.samenvatting === true, "de methode, de instellingen en de samenvatting blijven");
  meld(json(gelezen.lijst[0].zoektocht) === json(zoektocht), "de zoektocht van een variant blijft", json(gelezen.lijst[0].zoektocht).slice(0, 200));
  meld(leesVarianten({ ...vsGa, zoek: { ...zoek, genetisch: undefined } }).zoek.methode === undefined, "genetisch zonder instellingen: het rooster");
  const project = { versie: PROJECT_FORMAAT_VERSIE, naam: "GA", gegevens: legeGegevens(), exemplaren: [{ id: "ex-1", naam: "Vloer", templateId: "", source: VLOER3, waarden: {}, elementen: [], varianten: vsGa }] };
  const terug = leesProjectBestand(bouwProjectBestand(project, null), "x").exemplaren[0].varianten;
  meld(json(terug) === json(gelezen), "opslaan en openen: dezelfde zoekopdracht, zoektocht en samenvatting", json(terug).slice(0, 200));
  meld(zetCel(vsGa, "var-1", "h", "410").lijst[0].zoektocht === undefined, "zelf een waarde typen laat de zoektocht vervallen");
  meld(zetCel(vsGa, "var-1", "h", "400").lijst[0].zoektocht !== undefined, "dezelfde waarde opnieuw typen niet");
  meld(zetGevonden(vsGa, "var-1", "h", "390").lijst[0].zoektocht !== undefined, "een gevonden waarde houdt hem");
  meld(zetVelden(vsGa, ["h", "s"]).lijst[0].zoektocht === undefined && zetVelden(vsGa, ["h", "s", "beton", "x"]).lijst[0].zoektocht !== undefined,
    "een veld van de zoektocht weghalen laat hem vervallen, een veld erbij niet");
  meld(zetZoektocht(vsGa, "var-1", undefined).lijst[0].zoektocht === undefined && vsGa.lijst[0].zoektocht === zoektocht, "zoektocht weghalen, het oude object blijft ongemoeid");
}

console.log("\nToetsen");
{
  const fixture = JSON.parse(readFileSync(new URL("./fixtures/toets-staal.json", import.meta.url), "utf8"));
  const bron = ["h = ?{3}*(m)", "@toets kolom = check_steel_beam", '  profile_name = "HEA200"', "  length_m = h", "@end", "UC_max = kolom.uc_max"].join("\n");
  const hashVan = (h) => evaluate(parse(bron), { h }, {}, { toetsModus: "vragen" }).find((n) => n.type === "toets").hash;
  const vast = (h) => ({
    tool: "check_steel_beam",
    verzoek: { profile_name: "HEA200", length_m: Number(h) },
    uitkomst: fixture.staal.structuredContent,
    datum: "2026-11-01T08:00:00.000Z",
    herkomst: { versie: "2026.44.2" },
  });
  const [h3, h4, h5, h6] = ["3", "4", "5", "6"].map(hashVan);
  meld(new Set([h3, h4, h5, h6]).size === 4, "elke invoer een eigen hash");
  const varianten = { velden: ["h"], uitkomsten: [], lijst: [
    { id: "a", naam: "V1", waarden: { h: "4" } },
    { id: "b", naam: "V2", waarden: { h: "5" } },
  ] };
  const ex = { id: "ex-1", naam: "Kolom", templateId: "", source: bron, waarden: { h: "3" }, elementen: [],
    toetsingen: { [h3]: vast("3"), [h4]: vast("4"), [h5]: vast("5"), [h6]: vast("6") } };
  meld(json(variantToetsHashes({ ...ex, varianten }, {}).sort()) === json([h4, h5].sort()), "de hashes van de varianten");
  meld(variantToetsHashes({ ...ex, source: "h = ?*(m)", varianten }, {}).length === 0 && variantToetsHashes(ex, {}).length === 0,
    "zonder @toets of zonder varianten: niets");
  const nodes = evaluate(parse(bron), ex.waarden, {}, { toetsModus: "lezen" });
  meld(Object.keys(gebruikteToetsingen(ex.toetsingen, { nodes }, [h4]) ?? {}).sort().join() === [h3, h4].sort().join(),
    "gebruikteToetsingen: wat de varianten gebruiken telt mee");
  const project = (e) => ({ versie: PROJECT_FORMAAT_VERSIE, naam: "Toets", gegevens: legeGegevens(), exemplaren: [e] });
  const opslaan = (p) => bouwProjectBestand(p, bladenVoorIfc(p));
  const terug = (tekst) => Object.keys(leesProjectBestand(tekst, "x").exemplaren[0].toetsingen ?? {}).sort().join();
  meld(terug(opslaan(project({ ...ex, varianten }))) === [h3, h4, h5].sort().join(), "opslaan met varianten: de antwoorden van blad en varianten blijven, de rest valt weg");
  meld(terug(opslaan(project(ex))) === h3, "zonder varianten: alleen die van het blad");

  // De worker heeft geen eigen cache: de antwoorden komen mee in de opties (variantRekenen.ts).
  const eigen = { toetsingen: { [h4]: alsAntwoord(vast("4")) }, toetsModus: "lezen" };
  const metAntwoord = rekenVariant(bron, { h: "4" }, {}, "Kolom", { evalOpties: eigen });
  meld(typeof metAntwoord.resultaat.uc === "number" && Math.abs(metAntwoord.getallen.UC_max - metAntwoord.resultaat.uc) < 1e-4,
    "meegegeven antwoorden gelden, ook zonder cache", json(metAntwoord.resultaat));
  const zonder = rekenVariant(bron, { h: "4" }, {}, "Kolom");
  meld(zonder.resultaat.uc === null || Number.isNaN(zonder.resultaat.uc) || zonder.getallen.kolom_uc_max === undefined,
    "zonder antwoord geen UC uit FEM Studio", json(zonder.getallen));

  // Een antwoord van deze sessie bij het blad vastleggen verandert niets aan de antwoorden:
  // dan geen nieuwe versie, anders rekent elke tabel met @toets bij elke vastlegging opnieuw.
  cache.wisSessie();
  cache.zetVastgelegd([]);
  cache.zetToetsAntwoord(h4, alsAntwoord(vast("4")), vast("4"));
  const v0 = cache.toetsVersie();
  cache.zetVastgelegd([{ [h4]: vast("4") }]);
  meld(cache.toetsVersie() === v0, "een sessieantwoord vastleggen: geen nieuwe versie");
  cache.zetVastgelegd([{ [h4]: vast("4"), [h5]: vast("5") }]);
  meld(cache.toetsVersie() > v0, "een vastgelegd antwoord dat de sessie niet had: wel een nieuwe versie");
  cache.wisSessie();
  cache.zetVastgelegd([]);

  // De sleutel van een kolom hangt alleen af van de antwoorden die hij gebruikt.
  const voor = toetsDeel(bron, [h4], { [h4]: alsAntwoord(vast("4")) });
  meld(toetsDeel("h = ?*(m)", [h4], {}) === "", "zonder @toets: geen toetsdeel in de sleutel");
  meld(toetsDeel(bron, undefined, {}) !== toetsDeel(bron, [h4], {}), "nog niet doorgerekend: een eigen deel");
  meld(toetsDeel(bron, [h4], { [h4]: alsAntwoord(vast("4")), [h5]: alsAntwoord(vast("5")) }) === voor, "een antwoord voor een andere invoer verandert de sleutel niet");
  meld(toetsDeel(bron, [h4], {}) !== voor && toetsDeel(bron, [h4], { [h4]: { ok: false, melding: "x" } }) !== voor, "een nieuw of mislukt antwoord voor deze invoer wel");
}

console.log("\nDe tab");
{
  const velden = variantVelden(parse([
    "# 1. Materiaal",
    '@select materiaal "Materiaal"',
    "  Hout = 1",
    "  Staal = 2",
    "@end",
    "#if materiaal ≡ 1",
    "    b = ?*(mm)', breedte<span class=\"kolom-3\"></span>'",
    "#end if",
    "#if materiaal ≡ 1",
    "    L_1 = ?*(m)', lengte van de uitkraging'",
    "#else",
    "    L_1 = ?*(m)', veld 1'",
    "    L_1 = ?*(m)', veld 1'",
    "#end if",
    "# 2. Belasting",
    "q_1,e = ?*(kN/m)', in b (0 in een van beide: driehoek)<span class=\"alleen-scherm\"></span>'",
    "N = ?*(kN)",
    "'Normale kracht",
  ].join("\n")));
  meld(json(velden.map((v) => v.naam)) === json(["materiaal", "b", "L_1", "q_1_e", "N"]), "alle velden, ook in een #if-tak", json(velden.map((v) => v.naam)));
  const per = Object.fromEntries(velden.map((v) => [v.naam, v]));
  meld(per.b.label === "breedte" && per.b.kop === "1. Materiaal" && per.b.eenheid === "mm", "het label naast het veld, de kop erboven en de eenheid", json(per.b));
  meld(per.materiaal.label === "Materiaal" && per.materiaal.soort === "keuze", "een keuzelijst met zijn label");
  meld(per.q_1_e.label === "in b (0 in een van beide: driehoek)" && per.q_1_e.kop === "2. Belasting", "uitleg zonder html en zonder komma vooraan", per.q_1_e.label);
  meld(per.N.label === "", "een tekstregel op een eigen regel is geen label", per.N.label);
  meld(per.L_1.label === "lengte van de uitkraging / veld 1", "een veld in meer takken: elk ander label één keer", per.L_1.label);

  // Elke vaste sleutel t("varianten.…") in de tab bestaat in beide talen.
  const map = new URL("../packages/desktop/src/components/calc/varianten/", import.meta.url);
  const bronnen = readdirSync(map).filter((f) => f.endsWith(".tsx")).map((f) => readFileSync(new URL(f, map), "utf8"));
  bronnen.push(readFileSync(new URL("../packages/desktop/src/App.tsx", import.meta.url), "utf8"));
  const sleutels = new Set(bronnen.flatMap((b) => [...b.matchAll(/\bt\(\s*["'`](varianten\.[\w.]+)["'`]/g)].map((m) => m[1])));
  const taal = (code) => JSON.parse(readFileSync(new URL(`../packages/desktop/src/i18n/locales/${code}/werkruimte.json`, import.meta.url), "utf8"));
  const heeft = (obj, pad) => {
    const delen = pad.split(".");
    const laatste = delen.pop();
    let o = obj;
    for (const d of delen) o = o?.[d];
    return o !== undefined && (laatste in o || `${laatste}_one` in o);
  };
  for (const code of ["en", "nl", "lt"]) {
    const ontbreekt = [...sleutels].filter((s) => !heeft(taal(code), s));
    meld(sleutels.size > 20 && ontbreekt.length === 0, `elke tekst van de tab in ${code} (${sleutels.size} sleutels)`, ontbreekt.join(", "));
  }
  const menu = ["bekijk", "overnemen", "alsBlad", "kopie", "hernoem", "verwijder"];
  meld(["en", "nl"].every((c) => menu.every((a) => taal(c).varianten?.menu?.[a])), "het menu van een variant, ook met een berekende sleutel");

  // Een cel leest wat je typt zoals een invoerveld, maar weigert een getal dat twee kanten op kan.
  const mm = { naam: "h", soort: "invoer", beginwaarde: "0", eenheid: "mm", keuzes: [] };
  const m = { naam: "L", soort: "invoer", beginwaarde: "0", eenheid: "m", keuzes: [] };
  meld(json(leesCel(m, "4500 mm")) === json({ waarde: "4.5" }) && json(leesCel(m, "4,5")) === json({ waarde: "4,5" }), "een eenheid erachter en een komma");
  meld(json(leesCel(m, "#2.L_1")) === json({ waarde: "#2.L_1" }), "een verwijzing naar een ander blad");
  for (const t of ["5.000", "12.500", "1.234,5", "1,234.5", "5,000"]) {
    meld(leesCel(mm, t).fout === DUBBELZINNIG, `"${t}" is dubbelzinnig (duizendtal of decimaal) en wordt niet opgeslagen`, json(leesCel(mm, t)));
  }
  meld(json(leesCel(mm, "0.125")) === json({ waarde: "0.125" }) && json(leesCel(mm, "5000")) === json({ waarde: "5000" }) && json(leesCel(mm, "12,5")) === json({ waarde: "12,5" }),
    "0.125, 5000 en 12,5 zijn gewoon getallen");
  meld("fout" in leesCel(mm, "3 kN"), "een eenheid die niet past");
  const keuzeVeld = { naam: "k", soort: "keuze", beginwaarde: "2", eenheid: "", keuzes: [{ text: "C24", value: "2" }, { text: "C30", value: "3" }] };
  meld(json(leesCel(keuzeVeld, "c30")) === json({ waarde: "3" }) && json(leesCel(keuzeVeld, "2")) === json({ waarde: "2" }) && "fout" in leesCel(keuzeVeld, "C99"),
    "een keuzelijst neemt de tekst of de waarde van een keuze");

  // Het oordeel van een kolom: een regel met een fout is nooit "voldoet".
  const r = (voldoet, extra = {}) => ({ resultaat: { titel: "", norm: "", uc: 0.5, voldoet }, ...extra });
  meld(oordeelVan(r(true)) === "voldoet" && oordeelVan(r(false)) === "voldoetNiet" && oordeelVan(r(null)) === "geen", "voldoet, voldoet niet, geen oordeel");
  meld(oordeelVan(r(true, { fout: "Error: x" })) === "nietGetoetst", "voldoet met een fout in het blad: niet getoetst");
  meld(oordeelVan({ resultaat: { titel: "", norm: "", uc: null, voldoet: null, nietGetoetst: true } }) === "nietGetoetst" && oordeelVan(null) === "geen", "niet getoetst, en geen uitkomst");
}

console.log("\nPapier");
{
  const velden = [
    { naam: "h", soort: "invoer", beginwaarde: "225", eenheid: "mm", keuzes: [] },
    { naam: "L_1", soort: "invoer", beginwaarde: "0", eenheid: "m", keuzes: [] },
    { naam: "q_1", soort: "invoer", beginwaarde: "0", eenheid: "kN/m", keuzes: [] },
  ];
  const lijst = Array.from({ length: 11 }, (_, i) => ({ id: `v${i}`, naam: `V${i + 1}`, waarden: i === 0 ? { q_1: "3,0", weg: "1" } : { h: String(200 + 25 * i) } }));
  const vs = { velden: ["h", "L_1", "q_1", "weg"], uitkomsten: [], lijst };
  const tabellen = papierTabellen(velden, vs, { h: "225", L_1: "4", q_1: "3" }, 8);
  meld(tabellen.length === 2 && tabellen[0].kolommen.length === 9 && tabellen[1].kolommen.length === 4,
    "11 varianten, 8 per tabel: twee tabellen met 9 en 4 kolommen", json(tabellen.map((t) => t.kolommen.length)));
  meld(tabellen.every((t) => t.kolommen[0] === null) && tabellen[1].kolommen[1]?.naam === "V9", "elke tabel begint met de kolom Blad, daarna de varianten op volgorde");
  meld(json(tabellen[0].rijen) === json(["h"]) && json(tabellen[1].rijen) === json(["h"]),
    "alleen de velden waarin een variant verschilt: q_1 = 3,0 is 3, L_1 heeft niemand, een veld dat het blad niet heeft valt weg", json(tabellen[0].rijen));
  meld(papierTabellen(velden, { ...vs, lijst: [] }, {}, 8).length === 0, "zonder varianten geen tabel");
}

console.log("\nPapier: samenvatting met grafiek");
{
  /** Een eenvoudige controle op welgevormde XML: elke tag dicht, attributen tussen aanhalingstekens, geen losse &. */
  const welgevormd = (svg) => {
    const stapel = [];
    const tags = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g;
    let rest = svg;
    let m;
    while ((m = tags.exec(svg))) {
      const [, dicht, naam, , leeg] = m;
      if (dicht) {
        if (stapel.pop() !== naam) return `</${naam}> sluit niet wat open staat`;
      } else if (!leeg) stapel.push(naam);
    }
    rest = svg.replace(tags, "");
    if (/[<>]/.test(rest)) return "een < of > buiten een tag";
    if (/&(?!(amp|lt|gt|quot|#\d+);)/.test(svg)) return "een losse &";
    return stapel.length ? `open: ${stapel.join(",")}` : "";
  };
  const teksten = { titel: "K tegen de maatgevende UC", xAs: "Maatgevende UC", yAs: "K [€]", voldoet: "voldoet", voldoetNiet: "voldoet niet", variant: "blad of variant", optimum: "optimum", grens: "UC = 1,00" };
  const vs = {
    velden: ["h", "s", "beton"], uitkomsten: ["K"], opPapier: true, samenvatting: true,
    zoek: { veld: "h", van: "200", tot: "450", stap: "10", grens: 1, doel: "K" },
    lijst: [
      { id: "v1", naam: "V1", waarden: { ...OPTIMUM }, zoektocht: { methode: "genetisch", doel: "K", grens: 1, velden: ["h", "s", "beton"], punten: gaUitkomst.punten, optimum: gaUitkomst.optimum, generaties: gaUitkomst.generaties, zaad: 1 } },
      { id: "v2", naam: "V<2>&", waarden: { h: "200", s: "6" } },
    ],
  };
  const kolommen = new Map([["", vloer3({})], ["v1", vloer3(OPTIMUM)], ["v2", vloer3({ h: "200", s: "6" })]]);
  meld(doelVan(vs, kolommen.get("")) === "K" && doelVan({ ...vs, zoek: undefined, lijst: [] }, kolommen.get("")) === "K" && doelVan({ ...vs, zoek: undefined, lijst: [], uitkomsten: [] }, kolommen.get("")) === undefined,
    "het doel: van de zoekopdracht, anders een uitkomst in de tabel met een getal");
  const g = grafiekGegevens(vs, kolommen, "K", "Blad");
  const zoekPunten = gaUitkomst.punten.filter((p) => Number.isFinite(p.uc) && Number.isFinite(p.doel)).length;
  meld(g.punten.length === zoekPunten + 3 && g.punten.filter((p) => p.soort === "variant").map((p) => p.label).join() === "Blad,V1,V<2>&",
    "de punten: elke doorgerekende combinatie, het blad en de varianten", json([g.punten.length, zoekPunten]));
  const opt = g.punten[g.optimum];
  meld(opt.soort === "variant" && opt.label === "V1" && dichtbij(opt.doel, 82.24, 0.005) && opt.voldoet, "het optimum is V1: de goedkoopste die voldoet, de variant boven dezelfde combinatie", json(opt));
  meld(g.punten.find((p) => p.label === "V<2>&").voldoet === false && g.punten.find((p) => p.label === "Blad").voldoet === true, "V2 voldoet niet (UC 4,21), het blad wel (UC 0,97)");
  meld(g.punten.every((p) => !p.voldoet || p.doel >= opt.doel), "niets dat voldoet is goedkoper dan het optimum");

  const svg = spreidingSvg(g, teksten, "nl");
  meld(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 300"') && svg.endsWith("</svg>"), "de grafiek is een SVG met een viewBox");
  meld(welgevormd(svg) === "", "welgevormd: elke tag dicht, alles netjes geschreven", welgevormd(svg));
  meld(!/NaN|undefined|Infinity/.test(svg), "zonder NaN, undefined of Infinity");
  meld((svg.match(/data-punt="zoek"/g) ?? []).length === zoekPunten && (svg.match(/data-punt="variant"/g) ?? []).length === 3,
    "een rondje per doorgerekende combinatie, een vierkantje per variant en het blad");
  meld(svg.includes('data-label="V1"') && svg.includes('data-label="Blad"') && svg.includes("V&lt;2&gt;&amp;") && !svg.includes("V<2>"),
    "de varianten met hun naam, tekst veilig geschreven");
  meld((svg.match(/data-voldoet="ja"/g) ?? []).length === g.punten.filter((p) => p.voldoet).length && svg.includes('data-voldoet="nee"'), "wat voldoet en wat niet");
  meld(/data-optimum="ja" data-doel="82\.24\d*"/.test(svg) && svg.includes("optimum: 82,24"), "het optimum gemarkeerd, met zijn kosten in de taal van de afdruk");
  meld(svg.includes('data-grens="1"') && svg.includes("UC = 1,00") && svg.includes("Maatgevende UC") && svg.includes("K [€]"), "de streeplijn bij de grens en de astitels");
  meld(spreidingSvg(g, teksten, "en").includes("optimum: 82.24"), "in het Engels met een punt");
  meld(spreidingSvg({ doel: "K", grens: 1, punten: [] }, teksten, "nl") === "", "zonder punten geen grafiek");

  const verloop = verloopSvg(gaUitkomst.generaties, { titel: "Beste K per generatie (V1)", xAs: "Generatie", yAs: "Beste K [€]" }, "nl");
  const metBeste = gaUitkomst.generaties.filter((x) => x.beste !== null).length;
  meld(verloop.startsWith("<svg") && welgevormd(verloop) === "" && verloop.includes('data-verloop="ja"') && (verloop.match(/data-generatie=/g) ?? []).length === metBeste,
    "het verloop: een welgevormde SVG met een punt per generatie", welgevormd(verloop));
  meld(verloop.includes(">82,24<") && verloop.includes("Generatie"), "het verloop eindigt bij het optimum");
  meld(verloopSvg([{ beste: null, berekeningen: 24 }], { titel: "", xAs: "", yAs: "" }, "nl") === "", "zonder generatie die voldoet geen verloop");
  const as = asVerdeling(53.4, 160.2, 5);
  meld(as.stap === 20 && as.van === 40 && as.tot === 180 && as.decimalen === 0, "een mooie verdeling van de as: stappen van 20", json(as));

  // Elke tekst van de samenvatting op papier bestaat in elke taal.
  const afdruk = readFileSync(new URL("../packages/desktop/src/components/calc/varianten/VariantenAfdruk.tsx", import.meta.url), "utf8");
  const papierSleutels = [...new Set([...afdruk.matchAll(/\bt\(\s*"afdruk\.varianten\.([\w]+)"/g)].map((m) => m[1]))];
  for (const code of ["nl", "en", "lt"]) {
    const b = JSON.parse(readFileSync(new URL(`../packages/desktop/src/i18n/locales/${code}/beelden.json`, import.meta.url), "utf8")).afdruk.varianten;
    const ontbreekt = papierSleutels.filter((k) => !(k in b) && !(`${k}_one` in b));
    meld(papierSleutels.length >= 15 && ontbreekt.length === 0, `elke tekst van de samenvatting in ${code} (${papierSleutels.length} sleutels)`, ontbreekt.join(", "));
  }
  meld(afdruk.includes("spreidingSvg(") && afdruk.includes("verloopSvg(") && afdruk.includes("vs.samenvatting"), "de afdruk zet de grafieken eronder als de samenvatting aan staat");
}

console.log(fouten ? `\n${fouten} fout(en)` : "\nAlles in orde");
process.exit(fouten ? 1 : 0);
