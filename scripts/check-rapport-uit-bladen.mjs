/**
 * Het rapport opgebouwd uit de bladen (Rapport.uitBladen, rapport/uitBladen.ts en opzet.ts).
 *
 * Voorbeeld: vijf bladen in de projectboom.
 *   Inleiding            hoofdstuk               → 1
 *   Uitgangspunten       hoofdstuk, koppen: Bouwwerk, Materialen → 2, met 2.1 en 2.2
 *   Belastingen wind     paragraaf               → 2.3 (telt door na de koppen)
 *   Losse paragraaf      hoofdstuk               → 3
 *   Ligger               geen rol                → bijlage A.1
 *
 * Draaien:  node scripts/check-rapport-uit-bladen.mjs
 */
import { koppenUitBron, titelUitBron, uitwerkingInRapport, kopAnker } from "../packages/desktop/src/rapport/uitBladen.ts";
import { bouwOpzet, bijlagen, bladenInBijlage, inhoudsopgave, inhoudVoorPaneel, heeftBerekeningen } from "../packages/desktop/src/rapport/opzet.ts";
import { standaardRapport, normaliseerRapport } from "../packages/desktop/src/rapport/model.ts";
import { plekVanBlad } from "../packages/desktop/src/rapport/plek.ts";
import { INHOUD_PLEK, bijlageBladen, heeftEigenVoorblad, ingebedInHoofdstuk, inhoudHtml, inhoudVanBladen } from "../packages/desktop/src/rapport/inhoudVanBladen.ts";
import { VOORBLAD_PLEK, heeftVoorbladPlek, voorbladInvul, vulVoorblad } from "../packages/desktop/src/rapport/voorbladPlek.ts";
import { VOORBLAD, hoofdstukkenUitAfdruk } from "../packages/desktop/src/rapport/hoofdstukkenAlsBladen.ts";
import { BEREKENINGEN, HOOFDSTUKKEN_MET_FORMULIER, UIT_PLEK, UITWERKING_VAN, hoofdstukPlek, vulHoofdstukPlekken } from "../packages/desktop/src/rapport/hoofdstukPlek.ts";
import { NIEUW_VEL, sectiesVanRapportBlad } from "../packages/desktop/src/rapport/rapportBladSecties.ts";

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};
const gelijk = (wat, kreeg, verwacht) => meld(JSON.stringify(kreeg) === JSON.stringify(verwacht), wat, `${JSON.stringify(kreeg)} ≠ ${JSON.stringify(verwacht)}`);

console.log("Koppen uit de rekentekst");
const bron = '"Uitgangspunten — NEN-EN 1990\n\'Tekst met een # hekje\n# Bouwwerk\nCC = 2\n@svg\n# geen kop\n@end\n## Subkop\n# Materialen\n#if CC > 1\n#end if\n#global x = 1';
gelijk("koppenUitBron: alleen `# Kop`, niet in @svg, geen opdrachten", koppenUitBron(bron), ["Bouwwerk", "Materialen"]);
gelijk("titelUitBron", titelUitBron(bron), "Uitgangspunten — NEN-EN 1990");
gelijk("zonder titelregel: leeg", titelUitBron("# Kop\nx = 1"), "");

console.log("\nDe uitwerking in het rapport");
const html = "<h1>Uitgangspunten — NEN-EN 1990</h1><p>a</p><h1>Bouwwerk</h1><h2>Subkop</h2><h1>Materialen</h1><h1>Extra</h1>";
const genummerd = [
  { nummer: "2.1", titel: "Bouwwerk", anker: kopAnker("ex-2", 0) },
  { nummer: "2.2", titel: "Materialen", anker: kopAnker("ex-2", 1) },
];
const uit = uitwerkingInRapport(html, "Uitgangspunten — NEN-EN 1990", genummerd);
meld(!uit.includes("Uitgangspunten"), "de titelregel vervalt", uit);
meld(uit.includes('<h2 class="rpa-h2" data-inhoud="ex-2-kop-1">2.1 Bouwwerk</h2>'), "een kop krijgt zijn nummer en zijn anker", uit);
meld(uit.includes("<h2>Subkop</h2>"), "een subkop blijft zoals hij is");
meld(uit.includes('<h3 class="rpa-h3">Extra</h3>'), "een kop buiten de lijst blijft zonder nummer staan");
meld(uitwerkingInRapport("<h1>Kop</h1>", "", [{ nummer: "", titel: "Kop", anker: "a" }]) === '<h3 class="rpa-h3" data-inhoud="a">Kop</h3>',
  "in een paragraafblad: een kop zonder nummer");

console.log("\nDe indeling uit de bladen");
const bladen = [
  { id: "ex-1", naam: "Inleiding", rapportKoppen: [] },
  { id: "ex-2", naam: "Uitgangspunten", rapportKoppen: ["Bouwwerk", "Materialen"] },
  { id: "ex-3", naam: "Belastingen wind", rapportKoppen: ["Stuwdruk"] },
  { id: "ex-4", naam: "Losse paragraaf", rapportKoppen: [] },
  { id: "ex-5", naam: "Ligger", rapportKoppen: [] },
];
const basis = standaardRapport("2026-11-27", {}, "nl");
const r = { ...basis, uitBladen: true, bladRol: { "ex-1": "hoofdstuk", "ex-2": "hoofdstuk", "ex-3": "paragraaf", "ex-4": "hoofdstuk", "ex-5": "onzin" } };
const knopen = bouwOpzet(r, bladen);
gelijk("hoofdstukken in de volgorde van de boom", knopen.map((k) => [k.nummer, k.titel, k.niveau]), [["1", "Inleiding", 1], ["2", "Uitgangspunten", 1], ["3", "Losse paragraaf", 1]]);
gelijk("de koppen van een hoofdstuk zijn zijn eerste paragrafen", knopen[1].blad.genummerd.map((k) => [k.nummer, k.titel]), [["2.1", "Bouwwerk"], ["2.2", "Materialen"]]);
gelijk("een paragraafblad telt door", knopen[1].kinderen.map((k) => [k.nummer, k.titel]), [["2.3", "Belastingen wind"]]);
gelijk("en zijn koppen hebben geen nummer", knopen[1].kinderen[0].blad.genummerd.map((k) => k.nummer), [""]);
meld(knopen.every((k) => k.blad?.vult && k.blad.bijlage === ""), "elk hoofdstuk toont de uitwerking van zijn blad");
gelijk("een blad zonder (geldige) rol staat in bijlage A", bladenInBijlage(r, bladen).map((b) => [b.blad.id, b.nummer]), [["ex-5", "A.1"]]);
gelijk("bijlage A bestaat", bijlagen(r, bladen).map((b) => b.letter), ["A"]);
meld(!heeftBerekeningen(r) && !knopen.some((k) => k.inhoud), "geen vast hoofdstuk Berekeningen en geen formulieronderdelen");
gelijk("de inhoudsopgave", inhoudsopgave(knopen, true).map((i) => `${i.nummer} ${i.titel}`),
  ["1 Inleiding", "2 Uitgangspunten", "2.1 Bouwwerk", "2.2 Materialen", "2.3 Belastingen wind", "3 Losse paragraaf"]);
const paneel = inhoudVoorPaneel(r, bladen);
gelijk("in het zijpaneel opent elk hoofdstuk zijn blad", paneel.filter((p) => p.bladId).map((p) => [p.nummer, p.bladId]),
  [["1", "ex-1"], ["2", "ex-2"], ["2.3", "ex-3"], ["3", "ex-4"], ["A.1", "ex-5"]]);
gelijk("de plek van een paragraafblad", plekVanBlad(paneel, "ex-3").map((s) => s.nummer), ["2.3"]);
gelijk("een paragraaf zonder hoofdstuk erboven is zelf een hoofdstuk",
  bouwOpzet({ ...r, bladRol: { "ex-1": "paragraaf" } }, bladen).map((k) => [k.nummer, k.niveau]), [["1", 1]]);
gelijk("geen blad met een rol: alles in bijlage A", [bouwOpzet({ ...r, bladRol: {} }, bladen).length, bladenInBijlage({ ...r, bladRol: {} }, bladen).length], [0, 5]);

console.log("\nUit en weer aan");
const uitgezet = { ...r, uitBladen: undefined };
meld(bouwOpzet(uitgezet, bladen).some((k) => k.id === "uitgangspunten"), "uitgezet: de vaste hoofdstukken zijn terug");
gelijk("en de rollen blijven bewaard", uitgezet.bladRol["ex-3"], "paragraaf");
const terug = normaliseerRapport(JSON.parse(JSON.stringify(r)));
const gelezen = terug.rapport ?? terug;
gelijk("opslaan en openen", [gelezen.uitBladen, gelezen.bladRol["ex-2"]], [true, "hoofdstuk"]);
const oud = normaliseerRapport(JSON.parse(JSON.stringify(basis)));
gelijk("een rapport van vroeger: niet uit bladen", [(oud.rapport ?? oud).uitBladen ?? null, (oud.rapport ?? oud).bladRol], [null, {}]);

console.log("\nEen project met een eigen Voorblad: inhoudsopgave en bijlage A");
{
  const wortel = (binnen) => `'<div class="rpa-wortel rpa-in-blad">\n${binnen}\n'</div>\n`;
  const project = [
    { id: "v", naam: "Voorblad", source: wortel(`'<section class="rpa-sectie rpa-inhoud">\n'${INHOUD_PLEK}\n'</section>`) },
    { id: "h1", naam: "H1 Inleiding", source: wortel(`'<section class="rpa-sectie">\n'<div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="inleiding">1 Inleiding</h1><h2 class="rpa-h2" data-inhoud="doel">1.1 Doel</h2></div>\n'</section>`) },
    { id: "h6", naam: "H6 Berekeningen", source: wortel(`'<section class="rpa-sectie">\n'<div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="berekeningen">2 Berekeningen</h1></div>\n'<div class="rpa-vlak"><h2 class="rpa-hb" data-inhoud="ligger">2.1 Ligger</h2></div>\n'</section>`) },
    { id: "ligger", naam: "Ligger", source: "q = 5 kN/m" },
    { id: "kolom", naam: "Kolom", source: "N = 100 kN" },
    { id: "leeg", naam: "Leeg blad", source: "" },
    { id: "uitdraai", naam: "Uitdraai", source: "", templateId: "pdf" },
  ];
  const eigenSoort = (b) => b.templateId === "pdf";
  meld(heeftEigenVoorblad(project) && !heeftEigenVoorblad(project.slice(1)), "het Voorblad maakt van het project het rapport");
  gelijk("een blad dat al in een hoofdstuk staat", [...ingebedInHoofdstuk(project)], ["ligger"]);
  gelijk("bijlage A: de andere bladen, ook een PDF, geen leeg blad en geen blad uit een hoofdstuk",
    bijlageBladen(project, eigenSoort).map((b) => [b.nummer, b.blad.id]), [["A.1", "kolom"], ["A.2", "uitdraai"]]);
  const regels = inhoudVanBladen(project, "Uitwerking", (id) => `blad-${id}`, () => [], eigenSoort);
  gelijk("de inhoudsopgave", regels.map((r) => `${r.nummer} ${r.titel} > ${r.anker}`), [
    "1 Inleiding > inleiding", "1.1 Doel > doel", "2 Berekeningen > berekeningen", "2.1 Ligger > ligger",
    "A Uitwerking > bijlage-A", "A.1 Kolom > blad-kolom", "A.2 Uitdraai > blad-uitdraai",
  ]);
  const html = inhoudHtml(regels, "Inhoud", "Bijlage");
  meld(html.includes('<span class="rpa-cel rpa-vet" style="grid-column: 2 / span 1">Bijlage A</span>'), "de kop van de bijlage: Bijlage A, vet, in de kolom van de nummers", html);
  meld(html.includes('<div class="rpa-rij rpa-voor"><span class="rpa-cel rpa-vet"') && html.includes('data-inhoud-doel="bijlage-A"'), "met een lege regel ervoor en een paginanummer");
  meld(inhoudHtml(regels, "Contents", "Appendix").includes('<span class="rpa-cel rpa-vet rpa-rechts" style="grid-column: 1 / span 2">Appendix A</span>'), "een langer woord staat rechts tegen de titel");
  meld(html.includes('style="grid-column: 2 / span 1">2.1</span>'), "een paragraafnummer houdt zijn punt");
}

console.log("\nH6 Berekeningen met een plek: welke bladen niet nog eens in bijlage A komen");
{
  const wortel = (binnen) => `'<div class="rpa-wortel rpa-in-blad">\n${binnen}\n'</div>\n`;
  const bladen = [
    { id: "v", naam: "Voorblad", source: wortel(`'<section class="rpa-sectie rpa-inhoud">\n'${INHOUD_PLEK}\n'</section>`) },
    { id: "h6", naam: "H6 Berekeningen", source: wortel(`'${hoofdstukPlek(BEREKENINGEN)}`) },
    { id: "ligger", naam: "Ligger", source: "q = 5 kN/m" },
    { id: "kolom", naam: "Kolom", source: "N = 100 kN" },
  ];
  // Volgens het rapport staat de ligger in het hoofdstuk, de kolom in de bijlage.
  const inH6 = (id) => id === "ligger";
  meld(HOOFDSTUKKEN_MET_FORMULIER.includes(BEREKENINGEN), "H6 heeft een formulier: zijn blad krijgt een plek");
  gelijk("de plek: de bladen die volgens het rapport in het hoofdstuk staan", [...ingebedInHoofdstuk(bladen, inH6)], ["ligger"]);
  gelijk("zonder die keuze: geen", [...ingebedInHoofdstuk(bladen)], []);
  gelijk("bijlage A: de kolom", bijlageBladen(bladen, () => false, inH6).map((b) => [b.nummer, b.blad.id]), [["A.1", "kolom"]]);
  // Gevuld: elk blad heeft een paragraaf, alleen de ligger zijn uitwerking.
  const stukken = [
    { sleutel: "berekeningen", nieuwePagina: true, html: '<div class="rpa-vlak" data-stuk="berekeningen"><h1 class="rpa-h1" data-inhoud="berekeningen">6 Berekeningen</h1></div>' },
    { sleutel: "ligger", nieuwePagina: false, html: `<div class="rpa-vlak" data-stuk="ligger"><h2 class="rpa-hb" data-inhoud="ligger">6.1 Ligger</h2><div class="rpa-vlak print-blad rpa-inline" ${UITWERKING_VAN}="ligger"><p>q = 5</p></div></div>` },
    { sleutel: "kolom", nieuwePagina: false, html: '<div class="rpa-vlak" data-stuk="kolom"><h2 class="rpa-hb" data-inhoud="kolom">6.2 Kolom</h2><p class="rpa-tekst">Zie bijlage A.1</p></div>' },
  ];
  const gevuld = bladen.map((b) => (b.id === "h6" ? { ...b, source: vulHoofdstukPlekken(b.source, (a) => (a === BEREKENINGEN ? stukken : undefined)) } : b));
  meld(gevuld[1].source.includes(`${UIT_PLEK}="${BEREKENINGEN}"`), "gevuld draagt elke sectie het hoofdstuk");
  gelijk("gevuld: alleen het blad met zijn uitwerking erin, niet het blad dat naar de bijlage wijst", [...ingebedInHoofdstuk(gevuld)], ["ligger"]);
  gelijk("de inhoudsopgave van het gevulde blad: de paragrafen, en de kolom in de bijlage",
    inhoudVanBladen(gevuld, "Uitwerking", (id) => `blad-${id}`, () => [], () => false, inH6).map((r) => `${r.nummer} ${r.titel}`),
    ["6 Berekeningen", "6.1 Ligger", "6.2 Kolom", "A Uitwerking", "A.1 Kolom"]);
}

console.log("\nDe secties van een blad in de opmaak van het rapport");
{
  const { JSDOM } = await import("jsdom");
  const lezer = new (new JSDOM("").window.DOMParser)();
  const blad = (sectie) => `<div class="ifc-calc"><div class="rpa-wortel rpa-in-blad" style="--x: 1">${sectie}</div></div>`;
  const een = sectiesVanRapportBlad([blad('<section class="rpa-sectie rpa-voorblad"><p>a</p></section><section class="rpa-sectie"><p>b</p></section>')], lezer);
  gelijk("een gewoon blad: zijn secties, zonder de wikkels van een rekenblad", een, '<section class="rpa-sectie rpa-voorblad"><p>a</p></section><section class="rpa-sectie"><p>b</p></section>');
  const canvas = sectiesVanRapportBlad([
    blad('<section class="rpa-sectie"><h1>Kop</h1></section>'),
    blad('<section class="rpa-sectie"><p>een</p></section>'),
    blad(`<section class="rpa-sectie" ${NIEUW_VEL}=""><p>twee</p></section>`),
    blad('<section class="rpa-sectie"><p>drie</p></section>'),
  ], lezer);
  gelijk("een canvasblad: de blokken lopen door in één sectie, tot een blok op een nieuw vel",
    canvas, `<section class="rpa-sectie"><h1>Kop</h1><p>een</p></section><section class="rpa-sectie" ${NIEUW_VEL}=""><p>twee</p><p>drie</p></section>`);
  gelijk("zonder blad in de opmaak van het rapport: niets", sectiesVanRapportBlad(["<p>los</p>"], lezer), "");
}

console.log("\nHet voorblad: een plek die uit de projectgegevens wordt gevuld");
{
  const { JSDOM } = await import("jsdom");
  // Het rapport zoals de afdruk het opmaakt: voorblad, inhoud en één hoofdstuk.
  const dom = new JSDOM(`<div class="rpa-wortel" style="--rpa-hoofd: #123456">
    <section class="rpa-sectie rpa-voorblad"><div class="rpa-vlak"><h1 class="rpa-vb-titel">Constructieberekening</h1><p>Voorbeeldproject</p></div></section>
    <section class="rpa-sectie rpa-inhoud"><div class="rpa-vlak"><h1 class="rpa-h1">Inhoud</h1></div></section>
    <section class="rpa-sectie"><div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="inleiding">1 Inleiding</h1><p class="rpa-tekst">Algemeen <span></span></p></div></section>
  </div>`);
  const [voorblad, h1] = hoofdstukkenUitAfdruk(dom.window.document.querySelector(".rpa-wortel"));
  meld(voorblad.anker === VOORBLAD && voorblad.bron.includes(`'<section class="rpa-sectie rpa-voorblad">\n'${VOORBLAD_PLEK}\n'</section>`),
    "het blad Voorblad krijgt de plek, in de sectie van het voorblad", voorblad.bron);
  meld(!voorblad.bron.includes("Voorbeeldproject") && !voorblad.bron.includes("Constructieberekening"), "en geen kopie van wat het rapport toonde");
  meld(voorblad.bron.includes(INHOUD_PLEK) && heeftVoorbladPlek(voorblad.bron) && !heeftVoorbladPlek(h1.bron), "met daarna de plek voor de inhoudsopgave; een hoofdstuk heeft geen plek");
  const sectie = (naam) => `<section class="rpa-sectie rpa-voorblad"><div class="rpa-vlak"><p>${naam}</p></div></section>`;
  const blad = `<div class="rpa-wortel rpa-in-blad"><section class="rpa-sectie rpa-voorblad">${VOORBLAD_PLEK}</section></div>`;
  gelijk("de plek gevuld: alleen de inhoud van de sectie", vulVoorblad(blad, sectie("Voorbeeldproject")),
    '<div class="rpa-wortel rpa-in-blad"><section class="rpa-sectie rpa-voorblad"><div class="rpa-vlak"><p>Voorbeeldproject</p></div></section></div>');
  meld(vulVoorblad(blad, sectie("Andere naam")).includes("Andere naam"), "een andere projectnaam staat er meteen: het blad zelf houdt alleen de plek");
  gelijk("een blad zonder plek blijft zoals het is", vulVoorblad("<p>x</p>", sectie("a")), "<p>x</p>");
  const rapportGegevens = { verantwoordelijk: "A. Voorbeeld", uitvoerend: "B. Voorbeeld" };
  gelijk("de waarden uit de projectgegevens", voorbladInvul({ project_nummer: "1234", project_naam: "Voorbeeldproject", opdrachtgever: "Opdrachtgever X" }, "Bestandsnaam", rapportGegevens, "Bureau Y"),
    { adviseur: "Bureau Y", projectnummer: "1234", projectnaam: "Voorbeeldproject", opdrachtgever: "Opdrachtgever X", locatie: "", verantwoordelijk: "A. Voorbeeld", uitvoerend: "B. Voorbeeld" });
  gelijk("zonder projectnaam in de gegevens: de naam van het project", voorbladInvul({}, "Bestandsnaam", rapportGegevens, "").projectnaam, "Bestandsnaam");
}

console.log(fouten ? `\n${fouten} fout(en)` : "\nAlles in orde");
process.exit(fouten ? 1 : 0);
