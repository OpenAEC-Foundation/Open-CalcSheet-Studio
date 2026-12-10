/**
 * Een tekstblok op het canvas (packages/desktop/src/store/tekstBlok.ts): een eenheid met alleen
 * tekstregels, die je op het vel zelf bewerkt in plaats van in de html.
 *
 *   - welke eenheid een tekstblok is, en welke rekentekst blijft om te typen;
 *   - de html voor de bewerker, met een uitdrukking van de rekentaal als vast vakje;
 *   - terug naar rekentekst: een regel per alinea en per rij, de opmaak van de tabel behouden,
 *     een getypte apostrof als teken, de uitdrukkingen terug tussen apostrofs;
 *   - heen en terug zonder wijziging geeft twee keer dezelfde rekentekst.
 *
 * Draaien:  node scripts/check-tekstblok.mjs
 */
import { JSDOM } from "jsdom";
import { blokHtml, isTekstBlok, nieuweTabelHtml, regelsUitHtml, UITDRUKKING } from "../packages/desktop/src/store/tekstBlok.ts";
import { deelOp, isGemengdBlok, kopRegel, leesKop, voegSamen } from "../packages/desktop/src/store/gemengdBlok.ts";
import { readFileSync } from "node:fs";

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};
const gelijk = (wat, kreeg, verwacht) => meld(JSON.stringify(kreeg) === JSON.stringify(verwacht), wat, `${JSON.stringify(kreeg)} ≠ ${JSON.stringify(verwacht)}`);

const dom = new JSDOM("<!doctype html><body></body>");
const { document } = dom.window;
/** De bewerker met een blok erin, zoals de app hem vult. */
const bewerker = (tekst) => {
  const el = document.createElement("div");
  el.innerHTML = blokHtml(tekst);
  return el;
};

const CEL = "padding:3px 8px;border:1px solid #bbb";
const TABEL = [
  "'<b>Belasting</b> op de vloer",
  "'<table style=\"border-collapse:collapse\">",
  `'<tr><th style="${CEL};background:#48b5a7;color:#fff">Onderdeel</th><th style="${CEL};background:#48b5a7;color:#fff">Uitkomst</th></tr>`,
  `'<tr><td style="${CEL}">Dikte</td><td style="${CEL}">'h:F0' mm</td></tr>`,
  "'</table>",
].join("\n");

console.log("Wat een tekstblok is");
{
  meld(isTekstBlok(TABEL), "een alinea met een tabel");
  meld(isTekstBlok("'Een gewone zin met 'a + b' erin."), "een zin met een uitdrukking");
  meld(!isTekstBlok("a = 2 m"), "een formule niet");
  meld(!isTekstBlok("'Uitleg\na = 2 m"), "tekst met een formule eronder niet");
  meld(!isTekstBlok(""), "een leeg blok niet");
  meld(!isTekstBlok("'<div class=\"rpa-wortel rpa-in-blad\">\n'<div data-hoofdstuk=\"inleiding\"></div>\n'</div>"), "de plek van een hoofdstuk niet");
  meld(!isTekstBlok("'<svg viewBox=\"0 0 10 10\"><rect width=\"5\" height=\"5\"/></svg>"), "een tekening niet");
  meld(!isTekstBlok("'<input data-var=\"a\">"), "een invoerveld niet");
  meld(!isTekstBlok("'<td width='b'>x</td>"), "een uitdrukking binnen een element niet");
  meld(!isTekstBlok("'Dit is Jan's tekst"), "een apostrof die niet sluit niet");
  meld(!isTekstBlok("'<p onclick=\"x()\">a</p>"), "een element met een handeling niet");
}

console.log("In de bewerker");
{
  const el = bewerker(TABEL);
  gelijk("de alinea en de tabel", [el.children[0].localName, el.children[1].localName], ["p", "table"]);
  gelijk("twee rijen van twee cellen", [...el.querySelectorAll("tr")].map((r) => r.children.length), [2, 2]);
  const vak = el.querySelector(`.${UITDRUKKING}`);
  gelijk("de uitdrukking is een vakje", [vak?.getAttribute("data-uitdrukking"), vak?.textContent], ["h:F0", "h:F0"]);
  gelijk("de opmaak van de cel blijft", el.querySelector("td").getAttribute("style"), CEL);
}

console.log("Terug naar rekentekst");
{
  gelijk("zonder wijziging dezelfde regels", regelsUitHtml(bewerker(TABEL)), TABEL);
  gelijk("en nog een keer heen en terug", regelsUitHtml(bewerker(regelsUitHtml(bewerker(TABEL)))), TABEL);

  const el = bewerker(TABEL);
  el.querySelector("td").textContent = "Dikte van Jan's vloer";
  const rij = el.querySelectorAll("tr")[1].cloneNode(true);
  for (const c of rij.children) c.innerHTML = "<br>";
  rij.children[0].textContent = "Beton";
  el.querySelector("tbody").append(rij);
  const uit = regelsUitHtml(el).split("\n");
  gelijk("een regel per rij erbij", uit.length, TABEL.split("\n").length + 1);
  meld(uit[3].includes("Jan&#39;s vloer") && uit[3].includes("'h:F0' mm"), "een getypte apostrof is een teken, de uitdrukking blijft", uit[3]);
  gelijk("de nieuwe rij met de opmaak van zijn buur", uit[4], `'<tr><td style="${CEL}">Beton</td><td style="${CEL}"><br></td></tr>`);
  meld(isTekstBlok(uit.join("\n")), "wat eruit komt is weer een tekstblok");
  gelijk("elke regel is een tekstregel", uit.every((r) => r.startsWith("'") && !r.includes("\n")), true);

  const leeg = bewerker("'eerste\n'tweede");
  leeg.children[0].after(document.createElement("p"));
  gelijk("een lege alinea blijft een regel", regelsUitHtml(leeg), "'eerste\n'&nbsp;\n'tweede");

  const kop = bewerker("'<table>\n'<thead>\n'<tr><th>a</th></tr>\n'</thead>\n'<tr><td>1</td></tr>\n'</table>");
  gelijk("een koprij in een eigen deel blijft daar", regelsUitHtml(kop), "'<table>\n'<thead>\n'<tr><th>a</th></tr>\n'</thead>\n'<tr><td>1</td></tr>\n'</table>");
}

console.log("Alinea's met eigen opmaak");
{
  const ALINEAS = [
    `'<p style="margin:2px 0">Wind: stuwdruk 0,79 kN/m² op 8 m hoogte.</p>`,
    `'<h4 style="border:0;margin:8px 0 2px 0">Uitkomsten</h4>`,
    `'<p style="margin:2px 0">De kolom is 'h:F0' mm hoog.</p>`,
  ].join("\n");
  meld(isTekstBlok(ALINEAS), "alinea's en een kop met een stijl zijn een tekstblok");
  const el = bewerker(ALINEAS);
  gelijk("elke regel is één element in de bewerker", [...el.children].map((c) => c.localName), ["p", "h4", "p"]);
  gelijk("zonder wijziging dezelfde regels, met de stijl en zonder lege regels ertussen", regelsUitHtml(el), ALINEAS);
  el.children[0].prepend("Proef: ");
  const uit = regelsUitHtml(el).split("\n");
  gelijk("na typen houdt de alinea zijn stijl", uit[0], `'<p style="margin:2px 0">Proef: Wind: stuwdruk 0,79 kN/m² op 8 m hoogte.</p>`);
  gelijk("en blijven het drie regels", uit.length, 3);
}

console.log("Een nieuwe tabel");
{
  const el = document.createElement("div");
  el.innerHTML = nieuweTabelHtml();
  gelijk("twee bij twee, met een koprij", [...el.querySelectorAll("tr")].map((r) => [...r.children].map((c) => c.localName).join()), ["th,th", "td,td"]);
  meld(isTekstBlok(regelsUitHtml(el)), "als rekentekst een tekstblok");
}

console.log("Een gemengd blok: tekst en rekenregels door elkaar");
{
  const BLAD = ["# Toets vrije hoogte", "'Zin een.", "'Zin <b>twee</b> met 'a:F1' erin.", "", "h_eis = ?{2,6} m", "", "@tabel ruimten \"Hoogte\"", "  kolom naam", "", "'De laagste ruimte:", "UC_max = h_eis/h_min"].join("\n");
  const delen = deelOp(BLAD);
  gelijk("een kop, tekst, rekenregels, tekst en rekenregels", delen.map((d) => d.soort), ["kop", "tekst", "code", "tekst", "code"]);
  gelijk("de rekenregels lopen over een lege regel heen", delen[2].tekst, "h_eis = ?{2,6} m\n\n@tabel ruimten \"Hoogte\"\n  kolom naam");
  gelijk("ongewijzigd komt dezelfde rekentekst terug", voegSamen(delen), BLAD);
  gelijk("regeleinden van elders worden gewone", voegSamen(deelOp(BLAD.replace(/\n/g, "\r\n"))), BLAD);
  const anders = delen.map((d, i) => (i === 1 ? { ...d, tekst: "'Zin <i>een</i>." } : i === 3 ? { ...d, tekst: "" } : d));
  gelijk("een gewijzigd deel komt op zijn plek, een leeg deel valt weg", voegSamen(anders), ["# Toets vrije hoogte", "'Zin <i>een</i>.", "", "h_eis = ?{2,6} m", "", "@tabel ruimten \"Hoogte\"", "  kolom naam", "", "UC_max = h_eis/h_min"].join("\n"));
  meld(isGemengdBlok(BLAD), "een blad met kop, tekst en formules is een gemengd blok");
  meld(isGemengdBlok("# Kop\n'Alleen tekst"), "een kop met tekst ook");
  meld(!isGemengdBlok("a = 2 m\nb = a*3"), "alleen formules: rekentekst om te typen");
  meld(!isGemengdBlok("'Alleen tekst"), "alleen tekst: het tekstblok");
  meld(!isGemengdBlok("'<div data-hoofdstuk=\"h1\"></div>\na = 2"), "de plek van een hoofdstuk niet");
  gelijk("tekst met iets wat de bewerker niet kent, blijft rekentekst", deelOp("'<svg></svg>\n'Gewoon").map((d) => d.soort), ["code", "tekst"]);
  gelijk("een kop: het teken ervoor, het niveau en de tekst", [leesKop("## 2. Geometrie"), leesKop('"Titel'), leesKop("# met 'a' erin"), leesKop("#hide"), leesKop("# <b>vet</b>")], [{ voor: "## ", niveau: 2, tekst: "2. Geometrie" }, { voor: '"', niveau: 1, tekst: "Titel" }, null, null, null]);
  gelijk("een getypte kop is één regel zonder html of apostrof", kopRegel("## ", " Nieuwe\n kop <b>'x' "), "## Nieuwe kop bx");
  const vlak = readFileSync(new URL("../packages/desktop/src/components/calc/CanvasBladWeergave.tsx", import.meta.url), "utf8");
  meld(vlak.includes("isGemengdBlok(eenheid.tekst)") && vlak.includes("<GemengdBlokBewerker"), "het canvas opent een gemengd blok in de bewerker met opmaak");
  const bew = readFileSync(new URL("../packages/desktop/src/components/calc/GemengdBlokBewerker.tsx", import.meta.url), "utf8");
  meld(["bold", "italic", "underline", "subscript", "superscript"].every((o) => bew.includes(`opmaak("${o}")`)) && bew.includes("onAlsTekst"), "met vet, cursief, onderstreept, laag en hoog, en Als tekst");
  for (const taal of ["nl", "en", "lt"]) {
    const w = JSON.parse(readFileSync(new URL(`../packages/desktop/src/i18n/locales/${taal}/werkruimte.json`, import.meta.url), "utf8")).tekstblok;
    meld(!!w.kopLabel && !!w.codeLabel, `${taal}: de teksten van de bewerker`);
  }
}

console.log(fouten === 0 ? "\nAlles in orde." : `\n${fouten} fout(en).`);
process.exit(fouten === 0 ? 0 : 1);
