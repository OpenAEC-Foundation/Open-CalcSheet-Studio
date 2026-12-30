/**
 * Een verzonnen belastingtabel als .xlsx, hier zelf opgebouwd, met de opmaak die een
 * gekoppeld bereik moet overnemen (scripts/check-werkmap-opmaak.mjs): een titelbalk
 * over samengevoegde cellen in een themakleur, een kop met een kleur uit het palet,
 * ongelijke kolommen, randen, terugloop, uitlijning en getalnotaties.
 */
import { zipSync, strToU8 } from "fflate";

const X = `<?xml version="1.0" encoding="UTF-8"?>`;
const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Office-kleurenthema: 4 = accent1 (blauw), 5 = accent2 (oranje). */
const THEMA = `${X}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F497D"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2><a:accent1><a:srgbClr val="4F81BD"/></a:accent1><a:accent2><a:srgbClr val="C0504D"/></a:accent2><a:accent3><a:srgbClr val="9BBB59"/></a:accent3><a:accent4><a:srgbClr val="8064A2"/></a:accent4><a:accent5><a:srgbClr val="4BACC6"/></a:accent5><a:accent6><a:srgbClr val="F79646"/></a:accent6><a:hlink><a:srgbClr val="0000FF"/></a:hlink><a:folHlink><a:srgbClr val="800080"/></a:folHlink></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln/><a:ln/><a:ln/></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;

const FONTS = [
  `<font><sz val="11"/><name val="Arial"/></font>`,
  `<font><b/><sz val="14"/><color theme="0"/><name val="Arial"/></font>`, // 1 titel
  `<font><b/><sz val="11"/><color rgb="FF1F497D"/><name val="Arial"/></font>`, // 2 kop
  `<font><i/><sz val="9"/><color indexed="23"/><name val="Arial"/></font>`, // 3 toelichting
  `<font><b/><u/><sz val="11"/><name val="Arial"/></font>`, // 4 totaal
  `<font><strike/><sz val="11"/><color rgb="FFC00000"/><name val="Arial"/></font>`, // 5 vervallen
];
const solid = (kleur) => `<fill><patternFill patternType="solid"><fgColor ${kleur}/><bgColor indexed="64"/></patternFill></fill>`;
const FILLS = [
  `<fill><patternFill patternType="none"/></fill>`,
  `<fill><patternFill patternType="gray125"/></fill>`,
  solid(`theme="4"`), // 2 titelbalk
  solid(`theme="4" tint="0.7999816888943144"`), // 3 kop
  solid(`indexed="43"`), // 4 totaal
];
const lijn = (kant, stijl, kleur = "") => stijl ? `<${kant} style="${stijl}">${kleur}</${kant}>` : `<${kant}/>`;
const rand = (l, r, t, b, kleur = `<color rgb="FF808080"/>`) => `<border>${lijn("left", l, kleur)}${lijn("right", r, kleur)}${lijn("top", t, kleur)}${lijn("bottom", b, kleur)}<diagonal/></border>`;
const BORDERS = [
  `<border/>`,
  rand("thin", "thin", "thin", "thin"), // 1 rooster
  rand("thin", "thin", "medium", "medium", `<color theme="4"/>`), // 2 kop
  rand("thin", "thin", "thin", "double"), // 3 totaal
];
const NOTATIES = { 164: '#,##0.00', 165: '0.00" kN/m²"', 166: '#,##0.0;[Red]-#,##0.0', 167: '0%' };

/** [numFmtId, fontId, fillId, borderId, uitlijning] */
const STIJLEN = [
  [0, 0, 0, 0, ""],
  [0, 1, 2, 0, `horizontal="center" vertical="center"`], // 1 titel
  [0, 2, 3, 2, `horizontal="center" vertical="center" wrapText="1"`], // 2 kop
  [0, 0, 0, 1, `vertical="top" wrapText="1"`], // 3 omschrijving
  [165, 0, 0, 1, `vertical="top"`], // 4 belasting met eenheid
  [164, 0, 0, 1, `vertical="top"`], // 5 getal
  [167, 0, 0, 1, `horizontal="center" vertical="top"`], // 6 procent
  [166, 0, 0, 1, `vertical="top"`], // 7 negatief rood
  [0, 0, 0, 1, `horizontal="center" vertical="center"`], // 8 gecentreerd, verticaal samen
  [0, 4, 4, 3, ""], // 9 totaal tekst
  [165, 4, 4, 3, ""], // 10 totaal getal
  [0, 3, 0, 0, `horizontal="centerContinuous"`], // 11 toelichting over selectie
  [0, 5, 0, 1, `vertical="top"`], // 12 doorgehaald
  [14, 0, 0, 1, `horizontal="left" vertical="top"`], // 13 datum
];

const STYLES = `${X}<styleSheet xmlns="${NS}"><numFmts count="${Object.keys(NOTATIES).length}">${Object.entries(NOTATIES).map(([id, c]) => `<numFmt numFmtId="${id}" formatCode="${esc(c)}"/>`).join("")}</numFmts><fonts count="${FONTS.length}">${FONTS.join("")}</fonts><fills count="${FILLS.length}">${FILLS.join("")}</fills><borders count="${BORDERS.length}">${BORDERS.join("")}</borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${STIJLEN.length}">${STIJLEN.map(([n, f, v, b, u]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${v}" borderId="${b}" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${u ? ` applyAlignment="1"><alignment ${u}/></xf>` : "/>"}`).join("")}</cellXfs></styleSheet>`;

/** Per rij [waarde, stijl]; `null` is een lege cel zonder stijl. */
const kop = ["Onderdeel", "Omschrijving van de belasting", "Dikte (mm)", "q_k", "γ", "ψ0", "Verschil", "q_d"].map((t) => [t, 2]);
const regel = (onderdeel, tekst, dikte, q, g, psi, verschil, qd) => [
  [onderdeel, 8], [tekst, 3], [dikte, 5], [q, 4], [g, 5], [psi, 6], [verschil, 7], [qd, 4],
];
const RIJEN = [
  [["Belastingen verdiepingsvloer woning", 1], ...Array.from({ length: 7 }, () => ["", 1])],
  kop,
  regel("Vloer", "Kanaalplaatvloer met druklaag en afwerkvloer van cementgebonden mortel, inclusief leidingen", 260, 3.83, 1.2, 0, 0.25, 4.596),
  regel("", "Lichte scheidingswanden (verplaatsbaar)", 70, 1.2, 1.2, 0, -0.4, 1.44),
  regel("Gebruik", "Veranderlijke belasting woonfunctie, klasse A", "", 1.75, 1.5, 0.4, 0, 2.625),
  [["Totaal", 9], ["", 9], ["", 9], [6.78, 10], ["", 9], ["", 9], ["", 9], [8.661, 10]],
  [["Waarden volgens de uitgangspunten van het project", 11], ...Array.from({ length: 7 }, () => ["", 11])],
  [["Vervallen", 12], ["Oude afwerking", 12], [45293, 13], [0.9, 4], [1.2, 5], [1, 6], [1234.5, 5], [1.08, 4]],
];
const BREEDTES = [11, 34, 9, 13, 5, 6, 9, 13];
export const OPMAAK_BEREIK = "Belastingen";

export function maakOpmaakWerkmap() {
  const kolom = (k) => String.fromCharCode(65 + k);
  const cel = (c, r, k) => {
    if (!c) return "";
    const [w, s] = c;
    const ref = `${kolom(k)}${r + 1}`;
    if (w === "") return `<c r="${ref}" s="${s}"/>`;
    if (typeof w === "number") return `<c r="${ref}" s="${s}"><v>${w}</v></c>`;
    return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(w)}</t></is></c>`;
  };
  const merges = ["A1:H1", "A3:A4", "A6:B6"];
  const blad = `${X}<worksheet xmlns="${NS}"><cols>${BREEDTES.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${RIJEN.map((rij, r) => `<row r="${r + 1}"${r === 0 ? ` ht="26" customHeight="1"` : ""}>${rij.map((c, k) => cel(c, r, k)).join("")}</row>`).join("")}</sheetData><mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells></worksheet>`;
  const type = (deel, soort) => `<Override PartName="${deel}" ContentType="application/vnd.openxmlformats-officedocument.${soort}+xml"/>`;
  const rel = (id, soort, doel) => `<Relationship Id="${id}" Type="${R}/${soort}" Target="${doel}"/>`;
  const pakket = "http://schemas.openxmlformats.org/package/2006/relationships";
  const bestanden = {
    "[Content_Types].xml": `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${type("/xl/workbook.xml", "spreadsheetml.sheet.main")}${type("/xl/styles.xml", "spreadsheetml.styles")}${type("/xl/theme/theme1.xml", "theme")}${type("/xl/worksheets/sheet1.xml", "spreadsheetml.worksheet")}</Types>`,
    "_rels/.rels": `${X}<Relationships xmlns="${pakket}">${rel("rId1", "officeDocument", "xl/workbook.xml")}</Relationships>`,
    "xl/workbook.xml": `${X}<workbook xmlns="${NS}" xmlns:r="${R}"><sheets><sheet name="Lasten" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="${OPMAAK_BEREIK}">Lasten!$A$1:$H$8</definedName></definedNames></workbook>`,
    "xl/_rels/workbook.xml.rels": `${X}<Relationships xmlns="${pakket}">${rel("rId1", "worksheet", "worksheets/sheet1.xml")}${rel("rId2", "styles", "styles.xml")}${rel("rId3", "theme", "theme/theme1.xml")}</Relationships>`,
    "xl/styles.xml": STYLES,
    "xl/theme/theme1.xml": THEMA,
    "xl/worksheets/sheet1.xml": blad,
  };
  return zipSync(Object.fromEntries(Object.entries(bestanden).map(([k, v]) => [k, strToU8(v)])));
}
