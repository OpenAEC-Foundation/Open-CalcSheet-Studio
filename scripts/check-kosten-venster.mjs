/**
 * Controle van het venster Kosten: het recept van een `@kosten`-blok lezen uit de bladtekst,
 * bewerken en terugschrijven (packages/desktop/src/store/kostenRecept.ts), en de regel met
 * het bedrag en de knop waarmee het blok op het scherm staat (kostenBlok.ts).
 *
 *   1. het blok vinden in de bladtekst, ook ingesprongen en met een tweede blok ernaast;
 *   2. terugschrijven verandert alleen het blok: de rest van het blad blijft letter voor letter;
 *   3. een post erbij rekent mee in het totaal; een post die niet af is, gaat niet naar het blad;
 *   4. recepten bewaren, laden en vergeten;
 *   5. op het scherm: het bedrag en de knop, alleen op het scherm; op papier de tabel;
 *   6. een nieuw blok in een blad zonder kosten;
 *   7. in het model van het project: elk blok als begroting met een kostenpost per regel.
 *
 * Draaien:  node scripts/check-kosten-venster.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parse, evaluate, render, generateProjectIfcx } from "../packages/core/dist/index.js";

const { leesGetallen } = await import("../packages/desktop/src/components/calc/bladLezen.ts");
const R = await import("../packages/desktop/src/store/kostenRecept.ts");

const hier = dirname(fileURLToPath(import.meta.url));
let fouten = 0;
let getest = 0;
const meld = (ok, wat, detail = "") => {
  getest++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK    " : "FOUT  "} ${wat}${ok || !detail ? "" : ` — ${detail}`}`);
};
const json = (x) => JSON.stringify(x);
const reken = (bron) => {
  const nodes = evaluate(parse(bron), {}, {});
  return { uit: leesGetallen(nodes), html: render(nodes) };
};

const BLAD = [
  '"Proefvloer',
  "h = ?{250}*(mm)', dikte'",
  "A = ?{120}*(m^2)', oppervlak'",
  "m_s = 22.5 kg",
  '@kosten K "Vloer, per m²"',
  '  "Beton"; h*1 m^2; m^3; 150',
  '  "Wapening"; m_s; kg; 1.5',
  "@end",
  "K_tot = K*A/(1 m^2)",
  '    @kosten K_2 "Tweede blok"',
  '      "Pomp"; 1; st; 375; materieel',
  "    @end",
  "'Slot",
].join("\n");

console.log("1. Het blok in de bladtekst");
{
  const p = R.vindKostenBlok(BLAD, "K");
  meld(p?.begin === 4 && p.eind === 7 && p.inspringing === "" && p.blok.naam === "Vloer, per m²" && p.blok.regels.length === 2, "het eerste blok: regels 5 tot en met 8, twee posten", json(p));
  meld(p?.blok.regels[0].hoeveelheid === "h*1 m^2" && p.blok.regels[0].eenheid === "m^3" && p.blok.regels[0].prijs === "150", "de hoeveelheid blijft een formule");
  const q = R.vindKostenBlok(BLAD, "K_2");
  meld(q?.begin === 9 && q.inspringing === "    " && q.blok.regels[0].soort === "materieel", "het tweede blok, ingesprongen, met zijn kostensoort");
  meld(R.vindKostenBlok(BLAD, "K_9") === null, "een blok dat er niet is: niets");
  meld(json(R.kostenSymbolen(BLAD)) === json(["K", "K_2"]), "de symbolen van het blad in volgorde");
}

console.log("\n2. Terugschrijven");
{
  const p = R.vindKostenBlok(BLAD, "K");
  const zelfde = R.zetKostenBlok(BLAD, "K", { regels: p.blok.regels });
  meld(zelfde === BLAD, "dezelfde posten terugschrijven geeft dezelfde bladtekst");
  const q = R.vindKostenBlok(BLAD, "K_2");
  meld(R.zetKostenBlok(BLAD, "K_2", { regels: q.blok.regels }) === BLAD, "ook bij het ingesprongen blok");
  const crlf = BLAD.replace(/\n/g, "\r\n");
  meld(R.zetKostenBlok(crlf, "K", { regels: p.blok.regels }) === crlf, "een blad met Windows-regeleinden houdt ze");
  meld(R.zetKostenBlok(BLAD, "K_9", { regels: [] }) === BLAD, "een onbekend blok: het blad verandert niet");
}

console.log("\n3. Een post erbij");
{
  // Beton 0,25 m³ à 150 = 37,50; wapening 22,5 kg à 1,5 = 33,75; samen 71,25. Afwerken 1 m² à 11 erbij: 82,25.
  const voor = reken(BLAD);
  meld(Math.abs(voor.uit.K - 71.25) < 0.005 && Math.abs(voor.uit.K_tot - 8550) < 0.01, "het blad voor de wijziging: 71,25 per m², 8550 voor 120 m²", json({ K: voor.uit.K, K_tot: voor.uit.K_tot }));
  const p = R.vindKostenBlok(BLAD, "K");
  const half = { ...R.legePost(), omschrijving: "" };
  meld(!R.postIsAf(half) && R.postIsAf({ ...R.legePost(), omschrijving: "Afwerken" }) && R.postIsAf(R.artikelPost("NL.1")) && !R.postIsAf(R.artikelPost("")), "een post zonder omschrijving of een artikel zonder code is niet af");
  const regels = [...p.blok.regels, { omschrijving: "Afwerken", hoeveelheid: "1 m^2", eenheid: "m^2", prijs: "11", soort: "arbeid" }, half];
  const na = R.zetKostenBlok(BLAD, "K", { naam: "Vloer, per m² vloer", regels: regels.filter(R.postIsAf) });
  const r = reken(na);
  meld(Math.abs(r.uit.K - 82.25) < 0.005 && Math.abs(r.uit.K_3 - 11) < 0.005 && Math.abs(r.uit.K_tot - 9870) < 0.01, "met de post Afwerken: 82,25 per m², de rest van het blad rekent mee", json({ K: r.uit.K, K_tot: r.uit.K_tot }));
  meld(na.includes('@kosten K "Vloer, per m² vloer"') && na.includes('  "Afwerken"; 1 m^2; m^2; 11; arbeid') && na.endsWith("'Slot") && na.includes('    @kosten K_2 "Tweede blok"'), "de nieuwe naam en de post staan in de bladtekst; het tweede blok en het slot blijven");
  // Een hoeveelheid met een naam uit het blad.
  const metA = R.zetKostenBlok(BLAD, "K_2", { regels: [{ omschrijving: "Pomp", hoeveelheid: "1", eenheid: "st", prijs: "375", soort: "materieel" }, { omschrijving: "Nabehandelen", hoeveelheid: "A", eenheid: "m^2", prijs: "0.5", soort: "materiaal" }] });
  meld(Math.abs(reken(metA).uit.K_2 - 435) < 0.005, "een hoeveelheid gekoppeld aan het invoerveld A: 375 + 120 × 0,5 = 435", String(reken(metA).uit.K_2));
}

console.log("\n4. Recepten");
{
  const p = R.vindKostenBlok(BLAD, "K");
  let lijst = R.metRecept([], { naam: "Vloer", blok: p.blok.naam, regels: p.blok.regels });
  lijst = R.metRecept(lijst, { naam: "Balklaag", blok: "", regels: [] });
  lijst = R.metRecept(lijst, { naam: "Vloer", blok: "nieuw", regels: p.blok.regels.slice(0, 1) });
  meld(json(lijst.map((r) => r.naam)) === json(["Balklaag", "Vloer"]) && lijst[1].regels.length === 1, "bewaren: op naam gesorteerd, dezelfde naam vervangt");
  const terug = R.leesRecepten(JSON.stringify(lijst));
  meld(json(terug) === json(lijst), "bewaard en teruggelezen: hetzelfde");
  meld(R.leesRecepten("geen json").length === 0 && R.leesRecepten('[{"naam":"","regels":[]},{"naam":"x"},7]').length === 0 && R.leesRecepten(null).length === 0, "een kapotte of lege opslag is een lege lijst");
  meld(R.leesRecepten('[{"naam":"a","regels":[{"omschrijving":"p","hoeveelheid":"1","eenheid":"st","prijs":"2","soort":"vreemd"}]}]')[0].regels[0].soort === "materiaal", "een onbekende kostensoort wordt materiaal");
  meld(json(R.zonderRecept(lijst, "Vloer").map((r) => r.naam)) === json(["Balklaag"]), "vergeten haalt het recept weg");
  // Laden in een ander blad: de posten komen in het blok, met de namen van dat blad.
  const ander = ["h = 0.3 m", "m_s = 30 kg", '@kosten K "Leeg"', "@end"].join("\n");
  const geladen = R.zetKostenBlok(ander, "K", { regels: p.blok.regels });
  meld(Math.abs(reken(geladen).uit.K - (0.3 * 150 + 30 * 1.5)) < 0.005, "het recept in een ander blad: 0,3 × 150 + 30 × 1,5 = 90", String(reken(geladen).uit.K));
  meld(R.bewaardeRecepten().length === 0, "buiten de app is er geen opslag: een lege lijst, geen fout");
}

console.log("\n5. Op het scherm en op papier");
{
  const { html } = reken(BLAD);
  meld(html.includes('<button type="button" class="calc-kosten-open alleen-scherm" data-kosten-open="K">Kosten openen</button>'), "de knop Kosten openen, met het symbool van het blok, alleen op het scherm");
  meld(/<p class="calc-kosten-regel alleen-scherm"><span class="calc-kosten-som">€ <span class="calc-waarde">71[.,]25<\/span><\/span>/.test(html), "het bedrag van het blok op één regel", html.match(/calc-kosten-regel[^]{0,160}/)?.[0]);
  meld(html.includes('data-kosten-open="K_2"') && (html.match(/calc-kosten-tabel/g) ?? []).length === 2, "elk blok zijn eigen knop; de tabel blijft in de uitwerking voor papier");
  const css = readFileSync(join(hier, "../packages/desktop/src/components/calc/KostenVenster.css"), "utf8");
  meld(css.includes(".calc-preview .calc-kosten:not(.calc-kosten-fout) .calc-kosten-tabel { display: none; }"), "in de uitwerking op het scherm is de tabel verborgen");
  const fout = reken(BLAD.replace('"Wapening"; m_s; kg; 1.5', '"Wapening"; onbekend; kg; 1.5')).html;
  meld(fout.includes("NIET GEREKEND") && fout.includes('data-kosten-open="K"'), "een blok dat niet rekent houdt zijn melding en zijn knop");
  const en = render(evaluate(parse(BLAD), {}, {}, { taal: "en" }));
  meld(en.includes(">Open costs</button>"), "in het Engels: Open costs");
}

console.log("\n6. Een nieuw blok");
{
  const leeg = R.voegKostenBlokToe("a = 2 m\n", "Kosten");
  meld(leeg.symbool === "K" && leeg.bron === 'a = 2 m\n\n@kosten K "Kosten"\n@end\n', "een blad zonder kosten krijgt het blok K onderaan", json(leeg.bron));
  const tweede = R.voegKostenBlokToe(BLAD, "Nog een");
  meld(tweede.symbool === "K_3" && R.vindKostenBlok(tweede.bron, "K_3")?.blok.naam === "Nog een", "is K bezet, dan het eerste vrije symbool", tweede.symbool);
  const metK = R.voegKostenBlokToe("K = 4\n", "Kosten");
  meld(metK.symbool === "K_2", "een naam K die het blad al gebruikt, wordt niet overschreven");
}

console.log("\n7. In het model");
{
  const doc = generateProjectIfcx([{ naam: "Proefvloer", nodes: evaluate(parse(BLAD), {}, {}) }]);
  const metKlasse = (code) => doc.data.filter((k) => k.attributes?.["bsi::ifc::class"]?.code === code);
  const begrotingen = metKlasse("IfcCostSchedule");
  const posten = metKlasse("IfcCostItem");
  meld(begrotingen.length === 2 && posten.length === 3, "twee begrotingen (IfcCostSchedule) en drie posten (IfcCostItem)", `${begrotingen.length} en ${posten.length}`);
  const k = begrotingen.find((b) => b.attributes["openaec::calcsheet::kosten"].symbool === "K");
  meld(k?.attributes["bsi::ifc::prop::Name"] === "Vloer, per m²" && k.attributes["openaec::calcsheet::kosten"].totaal === 71.25 && k.attributes["openaec::calcsheet::kosten"].valuta === "EUR" && k.attributes["openaec::calcsheet::kosten"].materiaal === 71.25 && k.attributes["openaec::calcsheet::kosten"].arbeid === 0,
    "de begroting K: de naam, het totaal 71,25 in euro en het bedrag per kostensoort", json(k?.attributes));
  const kinderen = Object.values(k?.children ?? {}).map((pad) => doc.data.find((x) => x.path === pad));
  const beton = kinderen[0]?.attributes;
  // Hoeveelheid en prijs staan in de gedeelde begrippen van het OpenAEC-schema.
  const prijs = beton?.["openaec::cost::estimateItem"] ?? {};
  const hoeveelheid = doc.data.find((x) => x.path === prijs.quantity)?.attributes["openaec::quantity"] ?? {};
  meld(kinderen.length === 2 && beton?.["bsi::ifc::prop::Name"] === "Beton" && Math.abs(hoeveelheid.value - 0.25) < 1e-9 && hoeveelheid.unit === "m^3" && prijs.unit === "EUR/m^3" && prijs.rate === 150 && prijs.total === 37.5 && beton["openaec::calcsheet::kostenpost"].naam === "K_1",
    "de post Beton hangt onder zijn begroting: 0,25 m³ à 150 = 37,50, met de naam K_1 uit het blad", json(beton));
  const blad = doc.data.find((x) => Object.values(x.children ?? {}).includes(k?.path));
  meld(blad?.attributes?.["openaec::calcsheet::blad"] !== undefined, "de begroting hangt onder het blad");
  meld(doc.schemas?.["openaec::calcsheet::kosten"] !== undefined && doc.schemas?.["openaec::calcsheet::kostenpost"] !== undefined, "het document beschrijft de twee attributen");
  const fout = generateProjectIfcx([{ naam: "Fout", nodes: evaluate(parse(BLAD.replace('"Wapening"; m_s; kg; 1.5', '"Wapening"; onbekend; kg; 1.5')), {}, {}) }]);
  meld(fout.data.filter((x) => x.attributes?.["openaec::calcsheet::kosten"]).length === 1, "een blok dat niet rekent, staat niet als begroting in het model");
}

console.log(`\nVenster Kosten: ${getest} controles, ${fouten} fout(en).`);
process.exit(fouten ? 1 : 0);
