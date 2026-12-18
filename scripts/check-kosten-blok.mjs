/**
 * Controle van het blok `@kosten` (packages/core/src/kostenBlok.ts): posten met een
 * hoeveelheid uit het blad, een eenheid en een prijs, opgeteld tot een totaal in euro.
 *
 * Toetst:
 *   • lezen: de kop met en zonder naam, regels met en zonder kostensoort, een `;` binnen
 *     haakjes en binnen aanhalingstekens, lege regels en commentaar, en wat er niet klopt;
 *   • rekenen: de bedragen en het totaal tegen de handberekening, een hoeveelheid met een
 *     eenheid die wordt omgerekend, een kaal getal, een telling, verder rekenen in het
 *     blad, een waarde uit een ander blad, het totaal per kostensoort;
 *   • de rekenkern van de begroting (kostenkern/): dezelfde posten geven daar hetzelfde
 *     bedrag, en afronden gaat half omhoog op centen;
 *   • de fouten: een eenheid die niet past, een eenheid bij een telling, een onbekende
 *     naam, een prijs met een eenheid, een ongeldige kop, een blok zonder `@end`; bij een
 *     fout bestaat geen enkele uitkomst;
 *   • de weergave: de kop, de tabel, de kostensoort, het totaal, Engels, `#hide`;
 *   • lezen, schrijven en weer lezen geeft hetzelfde;
 *   • de app: het totaal en de bedragen als uitkomsten van het blad, de editor, de
 *     vertalingen en de documentatie.
 *
 * Handberekening. Een vloer op palen, per m² vloer: h = 0,25 m, palen op 3,6 × 3,6 m,
 * wapening m_s = 22,5 kg per m².
 *
 *   beton        0,25 m · 1 m² = 0,25 m³         · 145,00 = 36,25
 *   wapening     22,5 kg                         ·   1,35 = 30,375   → 30,38
 *   vlechten     22,5 kg                         ·   0,45 = 10,125   → 10,13   (arbeid)
 *   paal         1 / (3,6 · 3,6) = 0,0771605 st  · 950,00 = 73,3025  → 73,30
 *   totaal       36,25 + 30,38 + 10,13 + 73,30 = 150,06
 *   materiaal    36,25 + 30,38 + 73,30 = 139,93;  arbeid 10,13
 *   120 m² vloer: 120 · 150,06 = 18 007,20
 *
 * Draaien:  node scripts/check-kosten-blok.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as kern from "../packages/core/dist/index.js";
import { recalculateItems, getKostprijs } from "../packages/core/dist/kostenkern/calculator.js";
import { roundHalfUp } from "../packages/core/dist/kostenkern/priceRounding.js";
import { leesGetallen } from "../packages/desktop/src/components/calc/bladLezen.ts";

const { parse, evaluateMetScope, render, KOSTEN_START_RE, KOSTENSOORTEN, leesKostenKop, leesKostenBlok, schrijfKostenBlok, kostenNamen } = kern;

let fouten = 0;
function meld(ok, tekst, detail = "") {
  console.log(`  ${ok ? "✓" : "✗"}  ${tekst}${ok || !detail ? "" : "  -> " + detail}`);
  if (!ok) fouten++;
}
/** Een deel van de controle dat omvalt, telt als één fout. */
function deel(titel, doe) {
  console.log(`\n${titel}`);
  try {
    doe();
  } catch (e) {
    meld(false, "dit deel van de controle draait", e?.message ?? String(e));
  }
}

const hier = dirname(fileURLToPath(import.meta.url));
const dichtbij = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const gelijk = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const alle = (nodes, uit = []) => {
  for (const n of nodes) {
    uit.push(n);
    if (n.children) alle(n.children, uit);
  }
  return uit;
};
const kostenVan = (nodes) => alle(nodes).find((n) => n.type === "kosten");
const reken = (bron, opties = {}, scope = {}) => evaluateMetScope(parse(bron), {}, scope, opties);
const blokHtml = (html) => html.match(/<div class="calc-kosten[^]*?<\/table><\/div>|<div class="calc-kosten[^]*?<\/div>/)?.[0] ?? "";

const VOOR = "h = 0.25 m\nL_x = 3.6 m\nL_y = 3.6 m\nm_s = 22.5 kg\n";
const BLOK = `@kosten K "Vloer op palen, per m² vloer"
  "Beton C30/37"; h*1 m^2; m^3; 145

  // de wapening, los van het vlechten
  "Wapening B500B"; m_s; kg; 1.35
  "Vlechten"; m_s; kg; 0.45; arbeid
  "Prefab paal"; 1 m^2/(L_x*L_y); st; 950
@end`;

deel("Lezen: de kop", () => {
  meld(gelijk(leesKostenKop('@kosten K "Vloer op palen"'), { symbool: "K", naam: "Vloer op palen", fouten: [] }), "symbool en naam");
  meld(gelijk(leesKostenKop("@kosten K_vloer"), { symbool: "K_vloer", naam: "", fouten: [] }), "zonder naam");
  meld(KOSTEN_START_RE.test("@kosten K") && KOSTEN_START_RE.test("@Kosten") && !KOSTEN_START_RE.test("@kostenpost K") && !KOSTEN_START_RE.test("'@kosten K"), "KOSTEN_START_RE herkent de kopregel, niet @kostenpost of een tekstregel");
  const mis = (kop, stuk) => leesKostenKop(kop).fouten.some((f) => f.startsWith("kop:") && f.includes(stuk));
  meld(mis("@kosten", "het symbool ontbreekt") && mis('@kosten "Vloer"', "het symbool ontbreekt"), "zonder symbool: een melding");
  meld(mis('@kosten 1K "x"', "geen naam in de rekentaal") && mis("@kosten K-1", "geen naam in de rekentaal"), "een symbool dat geen naam is");
  meld(mis('@kosten K "Vloer', "niet afgesloten") && mis('@kosten K "Vloer" extra', "hoort er niet"), "een naam zonder sluitend aanhalingsteken, en iets achter de naam");
  meld(gelijk(kostenNamen("K", 2), { totaal: "K", posten: ["K_1", "K_2"] }) && gelijk(kostenNamen("K_v", 2), { totaal: "K_v", posten: ["K_v,1", "K_v,2"] }), "de namen van de uitkomsten: K_1 en K_2, of K_v,1 en K_v,2");
});

deel("Lezen: de regels", () => {
  const b = leesKostenBlok(BLOK);
  meld(b.symbool === "K" && b.naam === "Vloer op palen, per m² vloer" && b.fouten.length === 0, "de kop van het blok", JSON.stringify(b.fouten));
  meld(b.regels.length === 4, "vier posten: lege regels en commentaar tellen niet", String(b.regels.length));
  meld(gelijk(b.regels[0], { omschrijving: "Beton C30/37", hoeveelheid: "h*1 m^2", eenheid: "m^3", prijs: "145", soort: "materiaal" }), "omschrijving, hoeveelheid, eenheid en prijs; zonder soort materiaal", JSON.stringify(b.regels[0]));
  meld(b.regels[2].soort === "arbeid", "een vijfde deel is de kostensoort");
  meld(gelijk(KOSTENSOORTEN, ["materiaal", "arbeid", "materieel", "onderaannemer", "stelpost"]), "de vijf kostensoorten");
  const lastig = leesKostenBlok('@kosten K\n  "Paal; type A (350)"; max(2; 3); st; 950\n@end');
  meld(lastig.fouten.length === 0 && lastig.regels[0].omschrijving === "Paal; type A (350)" && lastig.regels[0].hoeveelheid === "max(2; 3)", "een ; binnen aanhalingstekens en binnen haakjes splitst niet", JSON.stringify(lastig));
  const mis = (regel, stuk) => leesKostenBlok(`@kosten K\n  ${regel}\n@end`).fouten.some((f) => f.startsWith("regel 1:") && f.includes(stuk));
  meld(mis("0.25; m^3; 145", "de omschrijving tussen aanhalingstekens ontbreekt"), "zonder omschrijving");
  meld(mis('"Beton"; 0.25; m^3', "een hoeveelheid, een eenheid en een prijs") && mis('"Beton"; ; m^3; 145', "een hoeveelheid, een eenheid en een prijs"), "een deel te weinig, of een leeg deel");
  meld(mis('"Beton"; 0.25; m^3; 145; materiaal; nog iets', "te veel delen"), "te veel delen");
  meld(mis('"Beton"; 0.25; m^3; 145; hout', "de kostensoort is"), "een onbekende kostensoort");
  meld(mis("#if h > 1", "werkt niet in een @kosten-blok"), "#if werkt niet in het blok");
  meld(leesKostenBlok('@kosten K\n  "Beton"; 1; m^3; 145').fouten.includes("@kosten-blok zonder @end"), "een blok zonder @end");
  meld(leesKostenBlok("K = 3").fouten.length === 1, "tekst die geen blok is");
});

deel("Rekenen: de handberekening", () => {
  const { nodes, scope } = reken(`${VOOR}${BLOK}\nK_vloer = K*120`);
  const k = kostenVan(nodes);
  meld(k?.status === "klaar", "het blok rekent", k?.melding);
  meld(gelijk(k.rijen.map((r) => r.bedrag), [36.25, 30.38, 10.13, 73.3]), "de bedragen: 36,25, 30,38, 10,13 en 73,30", JSON.stringify(k.rijen.map((r) => r.bedrag)));
  meld(dichtbij(k.totaal.waarde, 150.06) && k.totaal.tekst === "150.06", "het totaal: 150,06", String(k.totaal.waarde));
  meld(dichtbij(k.rijen[0].hoeveelheid, 0.25) && dichtbij(k.rijen[3].hoeveelheid, 1 / 12.96), "de hoeveelheden: 0,25 m³ beton en 0,0772 paal per m²");
  meld(scope.K === k.totaal.waarde && gelijk([scope.K_1, scope.K_2, scope.K_3, scope.K_4], [36.25, 30.38, 10.13, 73.3]), "in de scope: K en K_1 tot en met K_4, als getallen");
  meld(dichtbij(Number(scope.K_vloer), 18007.2), "het blad rekent ermee verder: 120 m² is 18 007,20", String(scope.K_vloer));
  meld(dichtbij(k.perSoort.materiaal, 139.93) && dichtbij(k.perSoort.arbeid, 10.13) && k.perSoort.materieel === 0, "per kostensoort: materiaal 139,93 en arbeid 10,13", JSON.stringify(k.perSoort));
});

deel("Rekenen: eenheden", () => {
  const een = (regel, voor = "") => kostenVan(reken(`${voor}@kosten K\n  ${regel}\n@end`).nodes);
  meld(dichtbij(een('"Beton"; 250 mm*1 m^2; m^3; 145').rijen[0].hoeveelheid, 0.25), "250 mm · 1 m² is 0,25 m³");
  meld(dichtbij(een('"Beton"; 250 mm*1 m^2; m³; 145').rijen[0].bedrag, 36.25), "de eenheid met een kwadraat- of derdemachtsteken geschreven");
  meld(dichtbij(een('"Staal"; 1.2 tonne; kg; 2').rijen[0].hoeveelheid, 1200), "ton naar kg");
  meld(dichtbij(een('"Bekisting"; 12; m^2; 30').rijen[0].bedrag, 360), "een kaal getal geldt in de eenheid van de post");
  meld(dichtbij(een('"Palen"; 16; st; 950').rijen[0].bedrag, 15200), "een telling: 16 st");
  meld(dichtbij(een('"Palen"; n; st; p', "n = 16\np = 950\n").rijen[0].bedrag, 15200), "de prijs als naam uit het blad");
  const ander = reken('@kosten K\n  "Palen"; #2.n_palen; st; 950\n@end', {}, { ref__2__n_palen: 8 });
  meld(dichtbij(kostenVan(ander.nodes).totaal.waarde, 7600), "een waarde uit een ander blad: #2.n_palen", kostenVan(ander.nodes).melding);
  const twee = reken('@kosten K_v "Vloer"\n  "Beton"; 2; m^3; 145\n  "Staal"; 100; kg; 1.35\n@end\nx = K_v,1 + K_v,2');
  meld(dichtbij(Number(twee.scope.x), 425) && dichtbij(twee.scope.K_v, 425), "een symbool met een liggend streepje: K_v,1 en K_v,2", String(twee.scope.x));
});

deel("De rekenkern van de begroting", () => {
  const k = kostenVan(reken(`${VOOR}${BLOK}`).nodes);
  const post = (nr, aantal, prijs) => ({ id: `p${nr}`, parentId: null, sortOrder: nr, rowType: "begrotingspost", quantity: aantal, normUnitPrice: prijs, materialPrice: null, laborPrice: null, unitPrice: 0, total: 0 });
  const zelf = recalculateItems(k.rijen.map((r, i) => post(i + 1, r.hoeveelheid, r.prijs)), undefined, { line: 2, unitPrice: 2, total: 2 });
  meld(gelijk(zelf.map((p) => p.total), k.rijen.map((r) => r.bedrag)) && getKostprijs(zelf) === k.totaal.waarde, "dezelfde posten in een begroting: dezelfde bedragen en hetzelfde totaal");
  meld(roundHalfUp(30.375, 2) === 30.38 && roundHalfUp(10.125, 2) === 10.13 && roundHalfUp(0.7 * 18.35, 2) === 12.85, "afronden gaat half omhoog op centen, ook waar een double er net onder zit");
  const som = k.rijen.reduce((s, r) => s + r.bedrag, 0);
  meld(dichtbij(som, k.totaal.waarde) && !dichtbij(k.totaal.waarde, 36.25 + 30.375 + 10.125 + 73.3025), "het totaal is de som van de afgeronde bedragen, niet het afgeronde totaal");
});

deel("Fouten", () => {
  const fout = (regel, voor = "") => {
    const r = reken(`K = 1\nK_1 = 2\n${voor}@kosten K\n  ${regel}\n@end`);
    const k = kostenVan(r.nodes);
    return { k, scope: r.scope };
  };
  const mis = (regel, stuk, voor) => {
    const { k, scope } = fout(regel, voor);
    return k.status === "fout" && k.melding.includes(stuk) && !("K" in scope) && !("K_1" in scope) && k.rijen.length === 0;
  };
  meld(mis('"Beton"; 22.5 kg; m^3; 145', "niet om te rekenen naar m³"), "kg in een post in m³: niet om te rekenen", fout('"Beton"; 22.5 kg; m^3; 145').k.melding);
  meld(mis('"Palen"; 4 m; st; 950', "is een telling"), "een eenheid bij een telling");
  meld(mis('"Beton"; h_x*1 m^2; m^3; 145', "de naam h_x is niet bekend"), "een onbekende naam", fout('"Beton"; h_x*1 m^2; m^3; 145').k.melding);
  meld(mis('"Beton"; 1; m^3; 145 kg', "is geen getal"), "een prijs met een eenheid");
  meld(mis('"Beton"; 1/0; m^3; 145', "geen eindig getal"), "een hoeveelheid die niet eindig is");
  meld(mis('"Beton"; 1; m^3', "regel 1:"), "een fout bij het lezen: het regelnummer staat erbij, en de eerdere K en K_1 bestaan niet meer");
  const zonder = kostenVan(reken('@kosten K\n  "Beton"; 1; m^3; 145').nodes);
  meld(zonder.status === "fout" && zonder.melding.includes("zonder @end"), "een blok zonder @end");
  const na = reken('@kosten K\n  "Beton"; 1 kg; m^3; 145\n@end\ny = 2*3');
  meld(Number(na.scope.y) === 6, "na een fout rekent het blad door");
});

deel("De weergave", () => {
  const { nodes } = reken(`${VOOR}${BLOK}`);
  const html = blokHtml(render(nodes));
  meld(html.includes("<strong>Vloer op palen, per m² vloer</strong>") && html.includes("<var>K</var>"), "de kop: de naam en het symbool");
  meld(["Post", "Hoeveelheid", "Eenheid", "Prijs [€]", "Bedrag [€]", "Totaal"].every((w) => html.includes(w)), "de kolommen en het totaal");
  meld(html.includes(">36.25<") && html.includes(">30.38<") && html.includes(">150.06<") && html.includes(">145.00<"), "de bedragen op centen, de prijs ook");
  meld(html.includes("<td>m³</td>") && html.includes("<td>st</td>"), "de eenheid in beeld: m³");
  meld(html.includes('Vlechten <span class="calc-kosten-soort">arbeid</span>') && !html.includes(">materiaal<"), "de kostensoort staat erbij als het geen materiaal is");
  meld((html.match(/calc-waarde/g) ?? []).length === 14, "elk getal krijgt het decimaalteken van de taal, ook het bedrag op de regel met de knop", String((html.match(/calc-waarde/g) ?? []).length));
  const en = blokHtml(render(reken(`${VOOR}${BLOK}`, { taal: "en" }).nodes));
  meld(["Item", "Quantity", "Unit", "Price [€]", "Amount [€]", "Total", ">labour<"].every((w) => en.includes(w)) && !en.includes("Hoeveelheid"), "Engels");
  const foutHtml = blokHtml(render(reken('@kosten K "Vloer"\n  "Beton"; 1 kg; m^3; 145\n@end').nodes));
  meld(foutHtml.includes("NIET GEREKEND") && foutHtml.includes("regel 1") && !foutHtml.includes("<table"), "een fout: NIET GEREKEND met de reden, zonder tabel");
  const weg = reken(`${VOOR}#hide\n${BLOK}\n#show\nx = K`);
  meld(blokHtml(render(weg.nodes)) === "" && dichtbij(Number(weg.scope.x), 150.06), "#hide: het blok rekent mee en staat niet op het blad");
  const tekens = blokHtml(render(reken('@kosten K "A <b> & B"\n  "Post <i>"; 1; st; 1\n@end').nodes));
  meld(tekens.includes("A &lt;b&gt; &amp; B") && tekens.includes("Post &lt;i&gt;"), "tekens uit een naam of omschrijving zijn geen opmaak");
});

deel("Lezen, schrijven en weer lezen", () => {
  const b = leesKostenBlok(BLOK);
  const tekst = schrijfKostenBlok(b);
  meld(gelijk(leesKostenBlok(tekst), b), "dezelfde structuur", tekst);
  meld(tekst.split("\n")[3] === '  "Vlechten"; m_s; kg; 0.45; arbeid' && tekst.split("\n")[1] === '  "Beton C30/37"; h*1 m^2; m^3; 145', "de kostensoort staat er alleen als hij geen materiaal is");
  meld(schrijfKostenBlok({ symbool: "K", naam: 'Vloer "A"', regels: [] }) === "@kosten K \"Vloer 'A'\"\n@end", "een dubbel aanhalingsteken in de naam wordt een enkel");
});

deel("De app", () => {
  const { nodes } = reken(`${VOOR}${BLOK}\nK_vloer = K*120`);
  const g = leesGetallen(nodes);
  meld(g.K === 150.06 && g.K_1 === 36.25 && g.K_4 === 73.3 && dichtbij(g.K_vloer, 18007.2), "het totaal en de bedragen zijn uitkomsten van het blad (leesGetallen)", JSON.stringify(g));
  meld(!("K" in leesGetallen(reken('@kosten K\n  "Beton"; 1 kg; m^3; 145\n@end').nodes)), "bij een fout is er geen uitkomst");
  const lees = (pad) => readFileSync(join(hier, "..", pad), "utf8");
  const editor = lees("packages/desktop/src/components/calc/ifcCalcLanguage.ts");
  meld(editor.includes('label: "@kosten"') && editor.includes("@kosten\\b/, close") && editor.includes("kostenUitkomst"), "de editor: aanvullen, inklappen en het totaal als naam");
  for (const taal of ["nl", "en", "lt"]) {
    const t = JSON.parse(lees(`packages/desktop/src/i18n/locales/${taal}/rekentaal.json`));
    const tekst = JSON.stringify(t);
    meld(tekst.includes('"kostenBlok"') && tekst.includes('"kostenUitkomst"'), `de vertalingen: ${taal}`);
  }
  meld(lees("docs/rekentaal.md").includes("## De kosten van wat het blad uitrekent: `@kosten`") && lees("docs/CHANGELOG.md").includes("`@kosten`"), "de documentatie en de wijzigingen");
  for (const naam of ["calculator.ts", "priceRounding.ts", "costModel.ts"]) {
    meld(lees(`packages/core/src/kostenkern/${naam}`).includes(" * Overgenomen uit Open Calc Studio (OpenAEC Foundation, LGPL-3.0-only), stand "), `kostenkern/${naam} noemt waar het vandaan komt`);
  }
});

console.log(`\n${fouten === 0 ? "Alle controles van het kostenblok zijn groen." : `${fouten} controle(s) van het kostenblok gezakt.`}`);
process.exit(fouten === 0 ? 0 : 1);
