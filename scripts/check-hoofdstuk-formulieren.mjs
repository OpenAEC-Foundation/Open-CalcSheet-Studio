/**
 * De hoofdstukbladen met een formulier (rapport/hoofdstukPlek.ts, components/calc/HoofdstukBlad.tsx
 * en HoofdstukInvoer.tsx).
 *
 * Een hoofdstukblad houdt geen kopie van wat het rapport toonde, maar een plek die uit de
 * gegevens van het rapport wordt gevuld. Het invoerscherm van het blad is het formulier van
 * dat hoofdstuk. Met een neutraal voorbeeldproject:
 *   - de plek, de secties en de blokken van een canvasblad (zonder React);
 *   - omzetten: een hoofdstuk met een formulier krijgt een plek, de rest een kopie;
 *   - het formulier invullen: de tekst staat in het blad;
 *   - omzetten: het formulier toont wat het rapport toonde;
 *   - een kopie van vóór de plek: gelijk aan het formulier wordt hij stil een plek.
 *
 * Draaien:  node scripts/check-hoofdstuk-formulieren.mjs
 */
import { JSDOM } from "jsdom";
import {
  HOOFDSTUKKEN_MET_FORMULIER, alsPlekBlad, alsPlekCanvas, zelfdeBlokken, blokkenVan, heeftHoofdstukPlek, hoofdstukMetFormulier, hoofdstukPlek,
  htmlVanTekstregels, letterlijkHoofdstuk, plekkenIn, sectiesVan, vulHoofdstukPlekken, zelfdeInhoud,
} from "../packages/desktop/src/rapport/hoofdstukPlek.ts";
import { hoofdstukkenUitAfdruk, invoerVan, verwachteInvoer } from "../packages/desktop/src/rapport/hoofdstukkenAlsBladen.ts";
import { leesEenheden, schrijfEenheden } from "../packages/desktop/src/store/canvasBlad.ts";
import { andereTaalVan, metTekst, taalVanTekst } from "../packages/desktop/src/rapport/taalwissel.ts";
import { bureauVerschil } from "../packages/desktop/src/rapport/bureau.ts";

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};
const gelijk = (wat, kreeg, verwacht) => meld(JSON.stringify(kreeg) === JSON.stringify(verwacht), wat, `${JSON.stringify(kreeg)} ≠ ${JSON.stringify(verwacht)}`);
const lezer = new (new JSDOM("").window.DOMParser)();

console.log("De plek van een hoofdstuk");
{
  gelijk("de plek", hoofdstukPlek("inleiding"), '<div data-hoofdstuk="inleiding"></div>');
  gelijk("de plek van een blok", hoofdstukPlek("belastingen", "sneeuw"), '<div data-hoofdstuk="belastingen" data-stuk="sneeuw"></div>');
  const bron = `'<div class="rpa-wortel rpa-in-blad" style="--x: 1">\n'${hoofdstukPlek("inleiding")}\n'</div>\n`;
  gelijk("de plekken in een blad", plekkenIn(bron), [{ anker: "inleiding" }]);
  meld(heeftHoofdstukPlek(bron) && !heeftHoofdstukPlek("q = 5"), "een blad met een plek, een rekenblad zonder");
  gelijk("het formulier van het blad", hoofdstukMetFormulier(bron), { anker: "inleiding", letterlijk: false });
  meld(["inleiding", "projectgegevens", "constructie", "uitgangspunten", "belastingen"].every((a) => HOOFDSTUKKEN_MET_FORMULIER.includes(a)), "H1 tot en met H5 hebben een formulier");

  const stukken = [
    { sleutel: "inleiding", html: '<div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="inleiding">1 Inleiding</h1></div>', nieuwePagina: true },
    { sleutel: "doel", html: '<div class="rpa-vlak"><p class="rpa-tekst">Tekst</p></div>', nieuwePagina: false },
    { sleutel: "bijlage", html: '<div class="rpa-vlak"><p>Ander vel</p></div>', nieuwePagina: true },
  ];
  gelijk("de stukken in secties: een nieuw vel begint een sectie", sectiesVan(stukken),
    '<section class="rpa-sectie"><div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="inleiding">1 Inleiding</h1></div><div class="rpa-vlak"><p class="rpa-tekst">Tekst</p></div></section>'
    + '<section class="rpa-sectie"><div class="rpa-vlak"><p>Ander vel</p></div></section>');
  const gevuld = vulHoofdstukPlekken(`<div class="rpa-in-blad">${hoofdstukPlek("inleiding")}</div>`, (a) => (a === "inleiding" ? stukken : undefined));
  meld(gevuld.includes("1 Inleiding") && gevuld.includes("Ander vel") && !gevuld.includes("data-hoofdstuk"), "de plek gevuld met het hoofdstuk", gevuld);
  gelijk("een hoofdstuk dat het rapport niet heeft: een lege plek", vulHoofdstukPlekken(`<div>${hoofdstukPlek("weg")}</div>`, () => undefined), "<div></div>");

  // Een canvasblad: een plek per blok; een stuk zonder blok komt achter het laatste blok.
  const blokken = blokkenVan([`'${hoofdstukPlek("b", "inleiding")}\n'${hoofdstukPlek("b", "doel")}`]);
  const los = (stuk) => vulHoofdstukPlekken(hoofdstukPlek("b", stuk), () => stukken, blokken);
  gelijk("een blok: zijn eigen sectie", los("inleiding"), `<section class="rpa-sectie">${stukken[0].html}</section>`);
  gelijk("het laatste blok krijgt het stuk zonder blok erachter, op een nieuw vel",
    los("doel"), `<section class="rpa-sectie">${stukken[1].html}</section><section class="rpa-sectie" data-nieuw-vel>${stukken[2].html}</section>`);
}

console.log("\nEen blad van vóór de plek: de opmaak als kopie");
{
  const kopie = [
    `'<div class="rpa-wortel rpa-in-blad" style="--x: 1">`,
    `'<section class="rpa-sectie">`,
    `'<div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="inleiding">1 Inleiding</h1><p class="rpa-tekst">Tekst van het rapport</p></div>`,
    `'</section>`,
    `'</div>`,
  ].join("\n") + "\n";
  gelijk("het hoofdstuk van de kopie", letterlijkHoofdstuk(kopie), "inleiding");
  gelijk("met een formulier, als kopie", hoofdstukMetFormulier(kopie), { anker: "inleiding", letterlijk: true });
  gelijk("een kopie van een hoofdstuk zonder formulier (een eigen hoofdstuk): geen formulier",
    hoofdstukMetFormulier(kopie.replace('data-inhoud="inleiding"', 'data-inhoud="eigen-hoofdstuk"')), null);
  gelijk("een kopie van H6 Berekeningen: met formulier",
    hoofdstukMetFormulier(kopie.replace('data-inhoud="inleiding"', 'data-inhoud="berekeningen"')), { anker: "berekeningen", letterlijk: true });
  gelijk("koppelen: de wortel blijft, de kopie wordt een plek", alsPlekBlad(kopie, "inleiding"),
    `'<div class="rpa-wortel rpa-in-blad" style="--x: 1">\n'${hoofdstukPlek("inleiding")}\n'</div>\n`);
  const zelfde = [{ sleutel: "inleiding", nieuwePagina: true, html: '<div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="inleiding">1 Inleiding</h1><p class="rpa-tekst">Tekst van het rapport</p></div>' }];
  meld(zelfdeInhoud(kopie, zelfde, lezer), "dezelfde tekst, beelden en vellen: zelfde inhoud");
  meld(!zelfdeInhoud(kopie.replace("Tekst van", "Met de hand aangepaste tekst van"), zelfde, lezer), "een met de hand aangepaste kopie niet");
  meld(!zelfdeInhoud(kopie, [...zelfde, { sleutel: "x", nieuwePagina: true, html: "<p>meer</p>" }], lezer), "een hoofdstuk dat meer toont niet");
  // H4: een getal dat het rapport uitrekent, staat in de kopie als naam voor de rekentaal.
  const h4 = `#hide\nK_FI = 1\n#show\n'<div class="rpa-wortel rpa-in-blad">\n'<section class="rpa-sectie"><div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="uitgangspunten">4 Uitgangspunten</h1><span class="rpa-cel">'K_FI:F2'</span></div></section>\n'</div>\n`;
  const h4Stuk = (waarde) => [{ sleutel: "uitgangspunten", nieuwePagina: true, html: `<div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="uitgangspunten">4 Uitgangspunten</h1><span class="rpa-cel"><span data-reken="K_FI" data-format="F2">${waarde}</span></span></div>` }];
  gelijk("H4 als kopie, met rekenregels erboven", hoofdstukMetFormulier(h4), { anker: "uitgangspunten", letterlijk: true });
  meld(zelfdeInhoud(h4, h4Stuk("1,00"), lezer), "een uitgerekend getal telt op zijn naam: zelfde inhoud");
  meld(!zelfdeInhoud(h4.replace("'K_FI:F2'", "'β:F1'"), h4Stuk("1,00"), lezer), "een ander getal niet");
  gelijk("koppelen laat de rekenregels weg: het hoofdstuk rekent zelf", alsPlekBlad(h4, "uitgangspunten"),
    `'<div class="rpa-wortel rpa-in-blad">\n'${hoofdstukPlek("uitgangspunten")}\n'</div>\n`);
}

console.log("\nH5 als canvasblad: een plek per blok");
{
  const wortel = `'<div class="rpa-wortel rpa-in-blad" style="--x: 1">`;
  const blok = (inhoud) => [wortel, `'<section class="rpa-sectie">`, `'${inhoud}`, "'</section>", "'</div>"].join("\n");
  const kopie = schrijfEenheden([
    { id: "invoer", x: 0, y: 0, tekst: "#pre\nqk1 = ?{5}\n#post\n#hide\n#global\nq_k1 = qk1\n#end global\n#show" },
    { id: "h1", x: 0, y: 30, tekst: blok('<div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="belastingen">5 Belastingen</h1></div>') },
    { id: "h2", x: 0, y: 60, tekst: blok('<div class="rpa-vlak"><p class="rpa-tekst">q = \'qk1:F2\'</p></div>') },
    { id: "last", x: 100, y: 60, tekst: "@last\nq_k1\n@end" },
  ]) + "\n";
  const stukken = [
    { sleutel: "belastingen", nieuwePagina: true, html: '<div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="belastingen">5 Belastingen</h1></div>' },
    { sleutel: "veranderlijk", nieuwePagina: false, html: '<div class="rpa-vlak"><p class="rpa-tekst">q = <span data-reken="qk1" data-format="F2">5,00</span></p></div>' },
  ];
  gelijk("een kopie van H5 heeft het formulier van H5", hoofdstukMetFormulier(kopie), { anker: "belastingen", letterlijk: true });
  meld(zelfdeBlokken(kopie, stukken, lezer), "elk blok toont zijn stuk: zelfde inhoud");
  meld(!zelfdeBlokken(kopie, stukken.slice(0, 1), lezer), "een stuk minder: niet gelijk");
  const nieuw = leesEenheden(alsPlekCanvas(kopie, "belastingen", stukken.map((s) => s.sleutel)));
  gelijk("koppelen: de blokken op hun plek, met een plek per stuk; de invoer vervalt, een lastblok blijft",
    nieuw.map((e) => [e.id, e.x, e.y, plekkenIn(e.tekst).map((p) => p.stuk).join("")]),
    [["belastingen", 0, 30, "belastingen"], ["veranderlijk", 0, 60, "veranderlijk"], ["last", 100, 60, ""]]);
  // De invoer van een kopie: gelijk aan wat het rapport nu zou geven, anders blijft hij staan.
  gelijk("de invoervelden van een kopie", invoerVan(kopie), { qk1: "5" });
  const verwacht = verwachteInvoer("belastingen", { gebouwhoogte: "8", coefficienten: ["0,4"] });
  gelijk("de invoer die het rapport nu zou geven: de gebouwhoogte", verwacht, { z: "8" });
  gelijk("H4 heeft geen invoer", verwachteInvoer("uitgangspunten", { gebouwhoogte: "8", coefficienten: [] }), {});
  const dom = new JSDOM(`<div class="rpa-wortel"><section class="rpa-sectie"><div class="rpa-vlak" data-stuk="belastingen"><h1 class="rpa-h1" data-inhoud="belastingen">5 Belastingen</h1></div><div class="rpa-vlak" data-stuk="sneeuw"><p>Sneeuw</p></div></section></div>`);
  const [h5] = hoofdstukkenUitAfdruk(dom.window.document.querySelector(".rpa-wortel"));
  gelijk("omzetten: een canvasblad met een plek per stuk, zonder invoer en rekenregels",
    [h5.canvas, leesEenheden(h5.bron).map((e) => [e.id, plekkenIn(e.tekst)[0]?.stuk])], [true, [["belastingen", "belastingen"], ["sneeuw", "sneeuw"]]]);
}

console.log("\nDe melding over de taal van een tekst");
{
  const nl = "{adviseur} treedt op als hoofdconstructeur en verzorgt de berekeningen en de tekeningen van het project.";
  const en = "{adviseur} acts as the structural engineer and provides the calculations and the drawings for this project.";
  gelijk("een Nederlandse alinea", taalVanTekst(nl), "nl");
  gelijk("een Engelse alinea", taalVanTekst(en), "en");
  gelijk("een Litouwse alinea", taalVanTekst("Projektas yra pagal standartą ir apima skaičiavimus bei brėžinius."), "lt");
  gelijk("te weinig tekst: geen oordeel", taalVanTekst("Hoofdconstructeur"), null);
  // Getypt toen het rapport Engels was, maar de tekst is Nederlands: in een Nederlands rapport geen melding.
  const rapport = { taal: "nl", teksten: { rol: nl, ander: en }, tekstTaal: { rol: "en", ander: "en" } };
  gelijk("een Nederlandse tekst in een Nederlands rapport: geen melding, ook al is hij getypt in een Engels rapport", andereTaalVan(rapport, "rol"), null);
  gelijk("een Engelse tekst in een Nederlands rapport: wel", andereTaalVan(rapport, "ander"), "en");
  const getypt = metTekst({ taal: "en", teksten: {}, tekstTaal: {}, template: null }, "rol", nl);
  gelijk("Nederlands typen in een Engels rapport: vastgelegd als Nederlands", getypt.tekstTaal.rol, "nl");
}

console.log("\nOmzetten: een hoofdstuk met een formulier krijgt een plek");
{
  const dom = new JSDOM(`<div class="rpa-wortel" style="--rpa-hoofd: #123456">
    <section class="rpa-sectie"><div class="rpa-vlak" data-stuk="inleiding"><h1 class="rpa-h1" data-inhoud="inleiding">1 Inleiding</h1><p class="rpa-tekst">Voorbeeldtekst</p></div></section>
    <section class="rpa-sectie"><div class="rpa-vlak" data-stuk="projectgegevens"><h1 class="rpa-h1" data-inhoud="projectgegevens">2 Projectgegevens</h1></div><div class="rpa-vlak" data-stuk="omschrijving"><h2 class="rpa-h2" data-inhoud="omschrijving">2.1 Omschrijving</h2></div></section>
    <section class="rpa-sectie"><div class="rpa-vlak" data-stuk="constructie"><h1 class="rpa-h1" data-inhoud="constructie">3 Constructie</h1></div></section>
  </div>`);
  const [h1, h2, h3] = hoofdstukkenUitAfdruk(dom.window.document.querySelector(".rpa-wortel"));
  gelijk("H1: de wortel met de huisstijl en de plek, geen kopie", h1.bron,
    `'<div class="rpa-wortel rpa-in-blad" style="--rpa-hoofd: #123456">\n'${hoofdstukPlek("inleiding")}\n'</div>\n`);
  meld(!h2.bron.includes("Omschrijving") && plekkenIn(h2.bron)[0]?.anker === "projectgegevens", "H2 ook", h2.bron);
  meld(heeftHoofdstukPlek(h3.bron) && !h3.bron.includes("3 Constructie"), "H3 ook");
  const zonderSleutel = new JSDOM(`<div class="rpa-wortel"><section class="rpa-sectie"><div class="rpa-vlak"><h1 class="rpa-h1" data-inhoud="inleiding">1 Inleiding</h1></div></section></div>`);
  meld(!heeftHoofdstukPlek(hoofdstukkenUitAfdruk(zonderSleutel.window.document.querySelector(".rpa-wortel"))[0].bron),
    "een stuk zonder sleutel: een kopie, want het blad weet niet welk stuk het is");
  meld(leesEenheden !== undefined, "canvasblad leesbaar");
}

console.log("\nHet formulier en het blad, met het echte rapport (jsdom)");
{
  const { laadRapportAfdruk } = await import("./lib/rapport-html.mjs");
  const app = await laadRapportAfdruk();
  const { useProjectStore, teken, hoofdstukkenNu, tekenInvoer, flushSync } = app;
  await app.i18next.changeLanguage("nl");
  const s = () => useProjectStore.getState();
  s().nieuwProject?.();
  s().zetGegeven("project_naam", "Voorbeeldhal");
  s().zetGegeven("opdrachtgever", "Opdrachtgever Voorbeeld");
  const tekst = "Dit is een neutrale proeftekst voor {projectnaam}, in opdracht van {opdrachtgever}.";
  s().zetRapportVeld("teksten.inleiding", tekst);

  // Omzetten: het rapport zoals de afdruk het tekent, gelezen zoals de knop het doet.
  const plek = document.createElement("div");
  plek.innerHTML = teken();
  const hoofdstukken = hoofdstukkenUitAfdruk(plek.querySelector(".rpa-wortel"));
  const h1 = hoofdstukken.find((h) => h.anker === "inleiding");
  meld(h1 && heeftHoofdstukPlek(h1.bron) && !h1.bron.includes("proeftekst"), "omzetten: H1 krijgt een plek, zonder kopie van de tekst", h1?.bron);
  // Wat de rekenkern van de tekstregels maakt, met de plek gevuld.
  const blad = () => vulHoofdstukPlekken(htmlVanTekstregels(h1.bron), (a) => hoofdstukkenNu().get(a));
  meld(blad().includes("Dit is een neutrale proeftekst voor Voorbeeldhal, in opdracht van Opdrachtgever Voorbeeld."),
    "het blad toont de tekst van het formulier, met de projectgegevens ingevuld", blad().slice(0, 400));

  // Gelijk aan het rapport: dezelfde secties als de afdruk van het hoofdstuk.
  const afdruk = [...plek.querySelectorAll(".rpa-wortel > section")].filter((sec) => sec.querySelector('[data-inhoud="inleiding"]')).map((sec) => sec.textContent).join("");
  const uitBlad = new JSDOM(blad()).window.document.body.textContent;
  gelijk("het blad toont wat het rapport toont", uitBlad.replace(/\s+/g, ""), afdruk.replace(/\s+/g, ""));

  // Het formulier: omzetten vult het, en invullen staat meteen in het blad.
  const scherm = tekenInvoer(h1.bron);
  const vak = scherm.plek.querySelector(".rapport-tekstveld .opmaak-tekst");
  gelijk("omzetten: het tekstvak van het formulier heeft de tekst van het rapport", vak?.textContent, tekst);
  const velden = [...scherm.plek.querySelectorAll("input[type=text]")].map((i) => i.value);
  meld(velden.includes("Voorbeeldhal") && velden.includes("Opdrachtgever Voorbeeld"), "en de projectgegevens die de tekst invult", JSON.stringify(velden));
  const zet = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
  flushSync(() => {
    zet.call(vak, "Een andere zin uit het formulier.");
    vak.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  gelijk("invullen in het formulier: in het rapport", s().rapport.teksten.inleiding, "Een andere zin uit het formulier.");
  meld(blad().includes("Een andere zin uit het formulier.") && !blad().includes("proeftekst"), "en meteen in het blad");
  const projectVeld = [...scherm.plek.querySelectorAll("input[type=text]")].find((i) => i.value === "Voorbeeldhal");
  const zetInput = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
  flushSync(() => {
    zetInput.call(projectVeld, "Andere hal");
    projectVeld.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  gelijk("een projectgegeven op het hoofdstukblad schrijft naar de projectgegevens, geen kopie", s().gegevens.project_naam, "Andere hal");
  scherm.weg();

  // Een kopie van vóór de plek, gelijk aan het formulier: zelfde inhoud.
  const kopie = [`'<div class="rpa-wortel rpa-in-blad">`, ...[...plek.querySelectorAll(".rpa-wortel > section")]
    .filter((sec) => sec.querySelector('[data-inhoud="inleiding"]')).map((sec) => `'${sec.outerHTML.replace(/\n/g, " ")}`), "'</div>"].join("\n");
  meld(!zelfdeInhoud(kopie, hoofdstukkenNu().get("inleiding"), lezer), "een kopie van vóór een wijziging is niet gelijk: die blijft staan");
  plek.innerHTML = teken();
  const nieuweKopie = [`'<div class="rpa-wortel rpa-in-blad">`, ...[...plek.querySelectorAll(".rpa-wortel > section")]
    .filter((sec) => sec.querySelector('[data-inhoud="inleiding"]')).map((sec) => `'${sec.outerHTML.replace(/\n/g, " ")}`), "'</div>"].join("\n");
  meld(zelfdeInhoud(nieuweKopie, hoofdstukkenNu().get("inleiding"), lezer), "een kopie die toont wat het formulier toont, is gelijk: die wordt stil een plek");

  // Het Voorblad: de projectgegevens om in te vullen, en bijwerken naar het bureauprofiel.
  const { useBureauStore } = app;
  const klik = (el) => flushSync(() => el.dispatchEvent(new window.MouseEvent("click", { bubbles: true })));
  const profiel = structuredClone(useBureauStore.getState().profiel);
  const bureau = { ...profiel, naam: "Voorbeeldbureau", plaats: "Plaats", logo: "data:image/png;base64,b3Vk", constructeurs: [] };
  useBureauStore.setState({ profiel: bureau });
  s().werkRapportBij((r) => ({ ...r, bureau: structuredClone(bureau) }));
  const voorblad = tekenInvoer("'<div class=\"rpa-wortel rpa-in-blad\"><section class=\"rpa-sectie rpa-voorblad\"><div data-voorblad></div></section></div>");
  const knopVan = () => voorblad.plek.querySelector(".rapport-bureau-bijwerken > button");
  meld([...voorblad.plek.querySelectorAll("input[type=text]")].some((i) => i.value === "Andere hal"), "het Voorblad toont de projectnaam als veld om in te vullen");
  meld(knopVan().disabled && knopVan().textContent === "Gelijk aan het bureauprofiel", "kopie en profiel gelijk: de knop kan niet", knopVan().textContent);
  useBureauStore.setState({ profiel: { ...bureau, plaats: "Andere plaats", logo: "data:image/png;base64,bmlldXc=" } });
  flushSync(() => {});
  meld(!knopVan().disabled && knopVan().textContent === "Bijwerken naar bureauprofiel", "het profiel wijkt af: de knop kan");
  klik(knopVan());
  const rijen = [...voorblad.plek.querySelectorAll(".rapport-verschil tbody tr")];
  gelijk("vooraf: wat er verandert, per veld", rijen.map((r) => r.querySelector("th").textContent), ["Plaats", "Logo"]);
  meld(rijen[1].querySelectorAll("img.rapport-miniatuur").length === 2, "een afbeelding als miniatuur, oud en nieuw");
  const stappen = s().verleden.length;
  klik([...voorblad.plek.querySelectorAll(".rapport-verschil button")].find((b) => b.textContent === "Bijwerken"));
  meld(s().rapport.bureau.plaats === "Andere plaats" && s().verleden.length === stappen + 1, "één klik: het profiel in het rapport, één stap in ongedaan maken");
  s().ongedaan();
  meld(s().rapport.bureau.plaats === "Plaats", "ongedaan maken zet de kopie terug");
  voorblad.weg();
}

console.log("\nHet Voorblad: bijwerken naar het bureauprofiel");
{
  const beeld = (kleur) => `data:image/png;base64,${Buffer.from(kleur).toString("base64")}`;
  const basis = {
    naam: "Voorbeeldbureau", adres: "Straat 1", postcode: "1234 AB", plaats: "Plaats", telefoon: "", email: "",
    logo: beeld("oud"), logoInKop: false, voetafbeelding: "", kopTekst: "", voetTekst: "",
    huisstijl: { hoofdkleur: "#111111", accentkleur: "#222222", tabeltekst: "#333333", invoerkleur: "#444444", lettertype: "Inter" },
    constructeurs: [{ naam: "A. Voorbeeld", telefoon: "", email: "" }],
  };
  const profiel = {
    ...basis, plaats: "Andere plaats", logo: beeld("nieuw"), logoInKop: true, kopTekst: "{bureau}||{pagina}",
    huisstijl: { ...basis.huisstijl, hoofdkleur: "#abcdef" },
    constructeurs: [...basis.constructeurs, { naam: "B. Voorbeeld", telefoon: "", email: "" }],
  };
  gelijk("gelijk: geen verschil", bureauVerschil(basis, structuredClone(basis)), []);
  const verschil = bureauVerschil(basis, profiel);
  gelijk("per veld wat verandert, in de volgorde van het scherm", verschil.map((v) => v.veld),
    ["plaats", "logo", "logoInKop", "kopTekst", "huisstijl.hoofdkleur", "constructeurs"]);
  meld(verschil.find((v) => v.veld === "logo").beeld && !verschil.find((v) => v.veld === "plaats").beeld, "een afbeelding is een afbeelding, een tekst een tekst");
  gelijk("de constructeurs als regels", verschil.find((v) => v.veld === "constructeurs").nieuw, "A. Voorbeeld\nB. Voorbeeld");

  // De MCP-tool, met een eigen omgeving: droog alleen het verschil, anders het profiel in het rapport.
  const { MCP_TOOLS } = await import("../packages/desktop/src/mcp/tools.ts");
  const tool = MCP_TOOLS.find((t) => t.name === "report_update_bureau");
  let rapport = { bureau: structuredClone(basis) };
  let gezet = 0;
  const ctx = (metProfiel = true) => ({
    omgeving: {
      stand: () => ({ rapport }),
      ...(metProfiel ? { bureauProfiel: () => profiel } : {}),
      acties: { zetRapportDeel: (pad, waarde) => { gezet++; rapport = { ...rapport, [pad]: waarde }; } },
    },
  });
  const lees = (uit) => uit.data ?? uit;
  meld(!!tool, "de tool report_update_bureau bestaat");
  const droog = lees(await tool.handler({ dryRun: true }, ctx()));
  meld(droog.updated === false && droog.changes?.length === 6 && gezet === 0, "droog: alleen het verschil, niets gewijzigd", JSON.stringify(droog).slice(0, 300));
  meld(typeof droog.changes.find((c) => c.field === "logo").new.bytes === "number", "een afbeelding als grootte, niet als data");
  const echt = lees(await tool.handler({}, ctx()));
  meld(echt.updated === true && gezet === 1 && rapport.bureau.plaats === "Andere plaats", "anders: het profiel in het rapport", JSON.stringify(echt).slice(0, 200));
  const nogmaals = lees(await tool.handler({}, ctx()));
  meld(nogmaals.equal === true && gezet === 1, "daarna gelijk: niets meer te doen");
  const zonder = lees(await tool.handler({}, ctx(false)));
  meld(JSON.stringify(zonder).includes("NOT_AVAILABLE"), "zonder bureauprofiel (de rekendienst): niet beschikbaar", JSON.stringify(zonder).slice(0, 200));
}

console.log(fouten ? `\n${fouten} fout(en)` : "\nAlles in orde");
process.exit(fouten ? 1 : 0);
