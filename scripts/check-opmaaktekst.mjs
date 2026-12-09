/**
 * Een rapporttekst met opmaak (packages/desktop/src/rapport/opmaaktekst.ts).
 *
 *   - gewone tekst blijft gewone tekst: dezelfde rijen als tekstRegels, en terug dezelfde tekst;
 *   - opmaak die gewone tekst niet kan zeggen, wordt html, en komt er zo weer uit;
 *   - wat de editor of het klembord aanlevert, houdt alleen de opmaak die het rapport kent:
 *     een script, een stijl of een onbekend element komt er niet door;
 *   - de taal van een tekst met opmaak wordt herkend aan zijn woorden, niet aan zijn elementen.
 *
 * Draaien:  node scripts/check-opmaaktekst.mjs
 */
import {
  htmlVan, isOpmaak, opslagVan, platVan, platteTekst, rijenVan, rijenVanHtml, voorloop,
} from "../packages/desktop/src/rapport/opmaaktekst.ts";
import { taalVanTekst } from "../packages/desktop/src/rapport/taalwissel.ts";

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};
const gelijk = (wat, kreeg, verwacht) => meld(JSON.stringify(kreeg) === JSON.stringify(verwacht), wat, `${JSON.stringify(kreeg)} ≠ ${JSON.stringify(verwacht)}`);

console.log("Gewone tekst");
{
  const plat = "Fundering:\nDe fundering bestaat uit palen.\n\n- prefab betonpalen\n- funderingsbalken";
  meld(!isOpmaak(plat), "gewone tekst is geen opmaak");
  gelijk("de rijen", rijenVan(plat, true).map((r) => r.soort), ["kop", "alinea", "leeg", "punt", "punt"]);
  gelijk("zonder subkoppen is de korte regel een alinea", rijenVan(plat, false)[0].soort, "alinea");
  gelijk("het streepje staat niet in de tekst van het punt", rijenVan(plat, true)[3].delen, [{ tekst: "prefab betonpalen" }]);
  gelijk("terug dezelfde tekst", opslagVan(rijenVan(plat, true), true), plat);
  gelijk("ook zonder subkoppen", opslagVan(rijenVan(plat, false), false), plat);
  gelijk("via de editor en terug", opslagVan(rijenVanHtml(htmlVan(rijenVan(plat, true), "<br>")), true), plat);
  gelijk("een invulveld blijft staan", opslagVan(rijenVanHtml("<p>{adviseur} heeft opdracht.</p>"), true), "{adviseur} heeft opdracht.");
  gelijk("een leeg veld is leeg", opslagVan(rijenVanHtml("<p><br></p>"), true), "");
  gelijk("lege rijen aan de randen vallen weg", opslagVan(rijenVanHtml("<p><br></p><p>a</p><p><br></p>"), true), "a");
}

console.log("Opmaak wordt html");
{
  const vet = rijenVanHtml("<p>De <b>fundering</b> bestaat uit <i>palen</i>.</p>");
  gelijk("vet en cursief in de regel", vet[0].delen, [
    { tekst: "De " }, { tekst: "fundering", vet: true }, { tekst: " bestaat uit " }, { tekst: "palen", cursief: true }, { tekst: "." },
  ]);
  gelijk("gewone tekst kan dat niet zeggen", platVan(vet, true), null);
  const opslag = opslagVan(vet, true);
  gelijk("het wordt html", opslag, "<p>De <b>fundering</b> bestaat uit <i>palen</i>.</p>");
  meld(isOpmaak(opslag), "en wordt als opmaak herkend");
  gelijk("en komt er zo weer uit", opslagVan(rijenVan(opslag, true), true), opslag);

  gelijk("een kop die geen subkop zou zijn", opslagVan(rijenVanHtml("<h4>Een lange kop van meer dan vijf woorden</h4><p>tekst</p>"), true),
    "<h4>Een lange kop van meer dan vijf woorden</h4><p>tekst</p>");
  gelijk("een korte regel op een dubbele punt die geen kop is", opslagVan(rijenVanHtml("<p>Fundering:</p><p>tekst</p>"), true), "<p>Fundering:</p><p>tekst</p>");
  gelijk("dezelfde regel als kop blijft gewone tekst", opslagVan(rijenVanHtml("<h4>Fundering:</h4><p>tekst</p>"), true), "Fundering:\ntekst");
  gelijk("een kop zonder subkoppen in het rapport", opslagVan(rijenVanHtml("<h4>Fundering:</h4>"), false), "<h4>Fundering:</h4>");

  const lijst = rijenVanHtml("<ol><li>eerst</li><li>dan</li></ol><ul><li>los</li></ul>");
  gelijk("een nummering telt", lijst.map((r) => voorloop(r) + r.delen[0].tekst), ["1. eerst", "2. dan", "- los"]);
  gelijk("een nummering is html", opslagVan(lijst, true), "<ol><li>eerst</li><li>dan</li></ol><ul><li>los</li></ul>");
  gelijk("hoog en laag", opslagVan(rijenVanHtml("<p>f<sub>ck</sub> in N/mm<sup>2</sup></p>"), true), "<p>f<sub>ck</sub> in N/mm<sup>2</sup></p>");
  gelijk("onderstreept, met tekens die html betekenen", opslagVan(rijenVanHtml("<p><u>a &lt; b &amp; c</u></p>"), true), "<p><u>a &lt; b &amp; c</u></p>");
  gelijk("als tekst gelezen", platteTekst("<p>a <b>b</b></p><ul><li>c</li></ul><ol><li>d</li></ol>"), "a b\n- c\n1. d");
}

console.log("Wat de editor en het klembord aanleveren");
{
  gelijk("strong en em zijn vet en cursief", opslagVan(rijenVanHtml("<div><strong>a</strong> <em>b</em></div>"), true), "<p><b>a</b> <i>b</i></p>");
  gelijk("een regeleinde begint een rij", rijenVanHtml("<p>a<br>b</p>").map((r) => r.delen[0].tekst), ["a", "b"]);
  gelijk("een alinea in een punt hoort bij het punt", rijenVanHtml("<ul><li><p>a</p></li><li><p>b</p></li></ul>").map((r) => r.soort + ":" + r.delen[0].tekst), ["punt:a", "punt:b"]);
  gelijk("losse tekst is een alinea", rijenVanHtml("los <b>vet</b>").map((r) => r.soort), ["alinea"]);
  const vuil = rijenVanHtml('<html><head><style>p{color:red}</style></head><body><!-- x --><p onclick="x()" style="color:red">a<script>alert(1)</script><img src=x onerror=alert(1)> <span style="font-weight:bold">b</span><a href="javascript:x">c</a></p></body></html>');
  const schoon = htmlVan(vuil);
  gelijk("alleen de tekst en de bekende opmaak", schoon, "<p>a bc</p>");
  meld(!/script|style|onclick|onerror|href|img|alert|color/.test(schoon), "geen script, stijl, attribuut of link in de uitkomst", schoon);
  gelijk("een element dat als tekst is getypt blijft tekst", htmlVan(rijenVanHtml("<p>&lt;script&gt;x&lt;/script&gt; <b>y</b></p>")), "<p>&lt;script&gt;x&lt;/script&gt; <b>y</b></p>");
  gelijk("witruimte van de opmaak telt niet", opslagVan(rijenVanHtml("<p>\n  a\n  <b> b </b>\n</p>\n<p>c</p>"), true), "<p>a <b>b</b></p><p>c</p>");
}

console.log("De taal van een tekst met opmaak");
{
  gelijk("Nederlands", taalVanTekst("<p>De <b>fundering</b> van het gebouw wordt op palen gezet, en de vloer is een <i>breedplaatvloer</i>.</p>"), "nl");
  gelijk("Engels", taalVanTekst("<p>The <b>foundation</b> of the building and the floors are designed for these loads.</p>"), "en");
}

console.log(fouten === 0 ? "\nAlles in orde." : `\n${fouten} fout(en).`);
process.exit(fouten === 0 ? 0 : 1);
