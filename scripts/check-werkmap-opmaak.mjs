/**
 * Controle van de opmaak van een gekoppeld werkmapbereik (packages/desktop/src/store/werkmapTabel.ts).
 *
 * De werkmap komt uit scripts/lib/opmaak-werkmap.mjs: een titelbalk over samengevoegde
 * cellen in een themakleur, ongelijke kolommen, randen, terugloop, uitlijning en
 * getalnotaties. Zij wordt met dezelfde kern als in de app gelezen. Toetst:
 *
 *   1  de tabel: samenvoegingen, kolombreedtes in verhouding, kleuren (vast, thema en
 *      palet), letter, randen, uitlijning, terugloop, centreren over de selectie,
 *      getalnotatie met haar kleur, verborgen rijen en kolommen, nooit breder dan de werkmap;
 *   2  dezelfde opmaak op het scherm en op papier, na de opschoning van de app;
 *   3  niets uit de werkmap komt als opmaak of element in de html terecht;
 *   4  DOCX en ODT: kolombreedtes, samenvoegingen, achtergrond, randen en letter;
 *   5  een kopie van vóór de opmaak blijft openen en wordt eenmaal opnieuw gelezen.
 *
 * Draaien:  node scripts/check-werkmap-opmaak.mjs
 */
import { readFileSync, readdirSync } from "node:fs";
import createDOMPurify from "dompurify";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { JSDOM } from "jsdom";
import { initWasm, openWorkbook } from "../node_modules/@betteroffice/xlsx/dist/index.js";
import { maakOpmaakWerkmap, OPMAAK_BEREIK } from "./lib/opmaak-werkmap.mjs";
import { leesBereik, tabelVoorBlad } from "../packages/desktop/src/store/werkmapBereik.ts";
import { notatieKleur, werkmapTabel } from "../packages/desktop/src/store/werkmapTabel.ts";
import { controleerKoppeling, inhoudHash } from "../packages/desktop/src/store/koppeling.ts";
import { leesMarkdownBestand } from "../packages/desktop/src/store/markdownBlad.ts";
import { maakOpschoner } from "../packages/desktop/src/components/calc/uitwerkingRegels.ts";
import { markdownVoorPapier, markdownVoorScherm } from "../packages/desktop/src/components/calc/markdownRegels.ts";
import { leesAfdruk } from "../packages/desktop/src/rapport/document/uitAfdruk.ts";
import { bouwDocx } from "../packages/desktop/src/rapport/document/docx.ts";
import { bouwOdt } from "../packages/desktop/src/rapport/document/odt.ts";

let fouten = 0;
function meld(ok, tekst, detail) {
  if (!ok) fouten++;
  console.log(`  ${ok ? "✓" : "✗"}  ${tekst}${ok || detail === undefined ? "" : `   (${String(JSON.stringify(detail)).slice(0, 300)})`}`);
}
const kop = (t) => console.log(`\n${t}`);

const { window } = new JSDOM("");
for (const naam of ["DOMParser", "Node", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLInputElement", "getComputedStyle"]) {
  globalThis[naam] = naam === "getComputedStyle" ? window.getComputedStyle.bind(window) : window[naam];
}
const schoon = maakOpschoner(createDOMPurify(window));
const lees = (html) => new window.DOMParser().parseFromString(html, "text/html");

const generated = new URL("../node_modules/@betteroffice/xlsx/dist/generated/", import.meta.url);
await initWasm(readFileSync(new URL(readdirSync(generated).find((f) => f.endsWith(".wasm")), generated)));

/** De werkmap als tabel, zoals de app hem in het blad zet. */
function tabelVan(bytes, verwijzing = OPMAAK_BEREIK) {
  const wb = openWorkbook(bytes);
  try {
    const bereik = leesBereik(wb, verwijzing);
    return { bereik, tekst: tabelVoorBlad({ tabelHtml: (...a) => werkmapTabel(wb, ...a) }, bereik) };
  } finally {
    wb.dispose();
  }
}

/** Dezelfde werkmap met een stuk van het werkblad vervangen. */
function aangepast(van, naar) {
  const delen = unzipSync(maakOpmaakWerkmap());
  const pad = "xl/worksheets/sheet1.xml";
  const blad = strFromU8(delen[pad]);
  if (!blad.includes(van)) throw new Error(`niet in het werkblad: ${van}`);
  delen[pad] = strToU8(blad.replace(van, naar));
  return zipSync(delen);
}

const cellen = (dom) => [...dom.querySelectorAll("td")];
const cel = (dom, tekst) => cellen(dom).find((c) => c.textContent === tekst);

kop("1. De tabel uit de werkmap");
const { bereik, tekst } = tabelVan(maakOpmaakWerkmap());
meld(bereik.ok && bereik.rijen.length === 8 && bereik.rijen[0].length === 8, "het benoemde bereik is A1:H8");
const dom = lees(tekst);
const titel = cel(dom, "Belastingen verdiepingsvloer woning");
meld(titel?.colSpan === 8, "de titelbalk loopt over alle kolommen", titel?.outerHTML);
meld(titel?.style.backgroundColor === "rgb(79, 129, 189)" && titel.style.color === "rgb(255, 255, 255)", "witte titel op de themakleur", titel?.getAttribute("style"));
meld(titel?.style.fontWeight === "bold" && titel.style.textAlign === "center" && titel.style.verticalAlign === "middle" && titel.dataset.pt === "14", "vet, gecentreerd, in het midden, 14 pt");
const breedtes = [...dom.querySelectorAll("col")].map((c) => parseFloat(c.style.width));
meld(breedtes.length === 8 && Math.abs(breedtes.reduce((a, b) => a + b, 0) - 100) < 0.1, "acht kolommen, samen 100%", breedtes);
meld(breedtes[1] > 5 * breedtes[4] && breedtes[1] > 2.5 * breedtes[0], "de omschrijving is veel breder dan de coëfficiënt", breedtes);
const omschrijving = cellen(dom).find((c) => c.textContent.startsWith("Kanaalplaatvloer"));
meld(omschrijving?.style.whiteSpace === "pre-wrap" && omschrijving.style.overflowWrap === "normal" && omschrijving.style.verticalAlign === "top", "terugloop zonder woorden te breken, bovenaan", omschrijving?.getAttribute("style"));
meld(cel(dom, "Vloer")?.rowSpan === 2 && cel(dom, "Totaal")?.colSpan === 2, "samengevoegd over rijen en over kolommen");
const koptekst = cel(dom, "Omschrijving van de belasting");
meld(koptekst?.style.backgroundColor === "rgb(220, 230, 242)" && koptekst.style.color === "rgb(31, 73, 125)", "kopregel: lichte themakleur en eigen letterkleur", koptekst?.getAttribute("style"));
meld(koptekst?.style.borderTop === "2px solid rgb(79, 129, 189)" && koptekst.style.borderLeft === "1px solid rgb(79, 129, 189)", "kopregel: dikke en dunne randen in kleur", koptekst?.getAttribute("style"));
const totaal = cel(dom, "6.78 kN/m²");
meld(totaal?.style.backgroundColor === "rgb(255, 255, 153)" && totaal.style.borderBottom === "3px double rgb(128, 128, 128)", "totaalregel: paletkleur en dubbele rand", totaal?.getAttribute("style"));
meld(totaal?.style.textDecoration === "underline" && cel(dom, "Vervallen")?.style.textDecoration === "line-through", "onderstreept en doorgehaald");
meld(cel(dom, "3.83 kN/m²")?.style.textAlign === "right" && omschrijving?.style.textAlign === "left", "algemeen uitgelijnd: getallen rechts, tekst links");
meld(cel(dom, "40%")?.style.textAlign === "center" && cel(dom, "1/2/24")?.style.textAlign === "left", "een ingestelde uitlijning gaat voor");
meld(cel(dom, "-0.4")?.style.color === "rgb(255, 0, 0)" && cel(dom, "0.3")?.style.color === "rgb(0, 0, 0)", "negatief rood volgens de getalnotatie");
meld(notatieKleur('0;0;[Blue]"-"', 0) === "#0000ff" && notatieKleur('"a;[Red]"0', -1) === undefined && notatieKleur(undefined, -1) === undefined, "kleur uit het deel voor nul; een `;` in tekst telt niet");
const toelichting = cel(dom, "Waarden volgens de uitgangspunten van het project");
meld(toelichting?.colSpan === 8 && toelichting.style.textAlign === "center" && toelichting.style.fontStyle === "italic", "centreren over de selectie", toelichting?.outerHTML);
const tabel = dom.querySelector("table");
meld(tabel.style.width === "100%" && parseFloat(tabel.style.maxWidth) > 400 && Number(tabel.dataset.mm) > 100, "nooit breder dan in de werkmap", tabel.getAttribute("style"));
meld(/min\(11pt,[\d.]+cqw\)/.test(tekst), "de letter krimpt mee met een smaller vel");

const verborgen = lees(tabelVan(aangepast('<col min="3" max="3"', '<col hidden="1" min="3" max="3"')).tekst);
meld(verborgen.querySelectorAll("col").length === 7 && !cel(verborgen, "Dikte (mm)") && cel(verborgen, "Belastingen verdiepingsvloer woning").colSpan === 7, "een verborgen kolom blijft weg");
const zonderRij = lees(tabelVan(aangepast('<row r="4"', '<row r="4" hidden="1"')).tekst);
meld(zonderRij.querySelectorAll("tr").length === 7 && cel(zonderRij, "Vloer").rowSpan === 1, "een verborgen rij blijft weg");

kop("2. Scherm en papier");
const scherm = lees(markdownVoorScherm(tekst, undefined, schoon));
const papier = lees(markdownVoorPapier({ tekst }, { id: "lasten", naam: "Lasten" }, schoon));
for (const [waar, d] of [["scherm", scherm], ["papier", papier]]) {
  meld(cellen(d).length === cellen(dom).length && cellen(d).every((c, i) => c.getAttribute("style") === cellen(dom)[i].getAttribute("style") && c.colSpan === cellen(dom)[i].colSpan), `${waar}: dezelfde cellen met dezelfde opmaak`);
}
const stukken = [...papier.querySelectorAll("table")];
meld(stukken.length > 3 && stukken.every((s) => s.classList.contains("md-tabel") && s.querySelectorAll("col").length === 8 && s.style.maxWidth === tabel.style.maxWidth), "papier: elk stuk houdt de kolommen en de breedte", stukken.length);
meld(!stukken[0].classList.contains("werkmap-vervolg") && stukken[1].classList.contains("werkmap-vervolg"), "papier: de randen van de stukken vallen over elkaar");

kop("3. Veiligheid");
const vijandig = lees(tabelVan(aangepast("Oude afwerking", "&lt;img src=x onerror=alert(1)&gt;")).tekst);
meld(!vijandig.querySelector("img") && !!cel(vijandig, "<img src=x onerror=alert(1)>"), "celtekst blijft tekst");
const nep = {
  cellRect: () => ({ w: 60, h: 20 }),
  mergedRanges: () => [],
  captureFormat: () => ({ formats: [{ font: {}, border: { top: { style: "Thin", color: { Rgb: "red;x:url(a)" } } }, alignment: { indent: "9;x" } }] }),
  selectionFormatting: () => ({ fontSize: "11;x:url(a)", fillColor: "url(http://x.invalid/a)", textColor: "red;position:fixed", borderColor: "expression(1)", fontFamily: "a');background:url(//x.invalid", verticalAlignment: "top;x" }),
};
const streng = werkmapTabel(nep, 0, "A1", [["x"]], [[{ kind: "text" }]]);
meld(!/url|position|expression|invalid|;x/.test(streng), "alleen gecontroleerde kleuren, maten en lettertypen", streng);

kop("4. DOCX en ODT");
const wortel = window.document.createElement("div");
wortel.innerHTML = `<div class="print-blad">${markdownVoorPapier({ tekst }, { id: "lasten", naam: "Lasten" }, schoon)}</div>`;
window.document.body.appendChild(wortel);
const { document: rapport } = await leesAfdruk(wortel, { titel: "Proef", taal: "nl", momentopname: "momentopname", voettekst: "", gemaakt: new Date(0) }, (s) => s);
const tabellen = rapport.blokken.filter((b) => b.soort === "tabel");
meld(tabellen.length === 1 && tabellen[0].rijen.length === 8, "de stukken zijn weer één tabel", tabellen.map((t) => t.rijen.length));
const docx = strFromU8(unzipSync(bouwDocx(rapport))["word/document.xml"]);
const kolommen = [...docx.matchAll(/<w:gridCol w:w="(\d+)"/g)].map((m) => Number(m[1]));
meld(kolommen.length === 8 && kolommen[1] > 5 * kolommen[4], "DOCX: kolommen in verhouding", kolommen);
meld(docx.includes('<w:gridSpan w:val="8"/>') && docx.includes('<w:vMerge w:val="restart"/>'), "DOCX: samengevoegde cellen");
meld(docx.includes('w:fill="4F81BD"') && docx.includes('w:fill="FFFF99"') && docx.includes('<w:color w:val="FFFFFF"/>'), "DOCX: achtergronden en witte letter");
meld(docx.includes('<w:top w:val="single" w:sz="12" w:space="0" w:color="4F81BD"/>') && docx.includes('w:val="double"') && docx.includes('<w:left w:val="nil"/>'), "DOCX: randen per kant");
meld(docx.includes("<w:strike/>") && docx.includes('<w:u w:val="single"/>') && docx.includes('<w:jc w:val="right"/>') && docx.includes('<w:vAlign w:val="center"/>'), "DOCX: strepen en uitlijning");
const odt = strFromU8(unzipSync(bouwOdt(rapport))["content.xml"]);
const odtKolommen = [...odt.matchAll(/style:column-width="([\d.]+)mm"/g)].map((m) => Number(m[1]));
meld(odtKolommen.length >= 6 && Math.max(...odtKolommen) > 5 * Math.min(...odtKolommen), "ODT: kolommen in verhouding", odtKolommen);
meld(odt.includes('fo:background-color="#4F81BD"') && odt.includes('table:number-columns-spanned="8"') && odt.includes('style:vertical-align="middle"'), "ODT: achtergrond, samenvoeging en uitlijning");
meld(odt.includes('fo:border-bottom="2.25pt double #808080"') && odt.includes('style:text-line-through-style="solid"') && !!new window.DOMParser().parseFromString(odt, "application/xml").documentElement && !new window.DOMParser().parseFromString(odt, "application/xml").querySelector("parsererror"), "ODT: randen, doorhaling en geldige XML");

kop("5. Een kopie van vóór de opmaak");
const bytes = maakOpmaakWerkmap();
const oud = leesMarkdownBestand({ bestandsnaam: "lasten.xlsx", tekst: "| a | b |\n| --- | --- |\n| 1 | 2 |\n", koppeling: { soort: "werkmapbereik", pad: "C:/p/lasten.xlsx", verwijzing: OPMAAK_BEREIK, gelezenOp: "2026-01-01T00:00:00Z", hash: `2:${inhoudHash(bytes)}` } });
meld(oud?.tekst.startsWith("| a | b |") && !!oud.koppeling, "opent met zijn eigen tabel");
const uitkomst = await controleerKoppeling(oud, {
  toegang: { wijzigingstijd: async () => 1, lees: async () => bytes },
  omzetten: async () => ({ ok: true, tekst }),
});
meld(uitkomst.staat === "bijgewerkt" && uitkomst.md.tekst === tekst, "en wordt eenmaal opnieuw gelezen, met opmaak", uitkomst.staat);

console.log(fouten ? `\n${fouten} fout(en).` : "\nAlles goed.");
process.exit(fouten ? 1 : 0);
