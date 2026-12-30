/**
 * Controlescript voor het verdelen van een uitdraai over A4-vellen
 * (packages/desktop/src/components/calc/paginering.ts).
 *
 * Alleen het rekenwerk: `verdeelInPaginas` en `verdeelPerSectie` krijgen
 * blokken met een hoogte en geven vellen terug. Het meten zelf (`meetBlokken`)
 * leest de DOM en valt buiten dit script; welk blok als kop telt
 * (`houdtBijVolgende`) wel, met nagebootste elementen.
 *
 * Draaien:  node scripts/check-paginering.mjs
 */
import {
  MATEN,
  SPELING,
  matenVoor,
  paginaRegels,
  papierNu,
  zetPapier,
  houdtBijVolgende,
  paginaVanAnkers,
  veranderdeBlokken,
  verdeelInPaginas,
  verdeelPerSectie,
  zelfdeIndeling,
} from "../packages/desktop/src/components/calc/paginering.ts";
import { papierVan } from "../packages/desktop/src/store/projectGegevens.ts";

let fouten = 0;
function toets(naam, ok, detail = "") {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK    " : "FOUT  "} ${naam}${ok || !detail ? "" : `   (kreeg ${detail})`}`);
}

const blok = (hoogte, sectie = "rpa-sectie", nieuwePagina = false, houdBijVolgende = false, ankers = []) =>
  ({ el: null, hoogte, nieuwePagina, houdBijVolgende, sectie, wikkels: [], ankers });
/** "2+1": twee blokken op het eerste vel, één op het tweede. */
const vorm = (paginas) => paginas.map((p) => p.length).join("+");

// Maten: de bladen zoals ze waren, het rapport zoals gemeten aan de referentie.
const { bladen, rapport } = MATEN;
toets("bladen: bladspiegel 178 × 253 mm", bladen.inhoud.breedte === 178 && bladen.inhoud.hoogte === 253);
toets("bladen: rekenhoogte = bladspiegel min de speling", bladen.inhoud.vulhoogte === bladen.inhoud.hoogte - SPELING);
toets("rapport: breedte = A4 min de zijmarges",
  Math.abs(rapport.inhoud.breedte - (210 - rapport.marge.links - rapport.marge.rechts)) < 1e-9);
toets("rapport: hoogte = A4 min boven- en ondermarge",
  Math.abs(rapport.inhoud.hoogte - (297 - rapport.marge.boven - rapport.marge.onder)) < 1e-9);
toets("rapport: precies 41 regels van 6,6 mm, zonder speling",
  Math.abs(rapport.inhoud.hoogte - 41 * 6.6) < 1e-9 && rapport.inhoud.vulhoogte === rapport.inhoud.hoogte);

// Papier: A4 is de standaard; Letter is een projectinstelling (`papierformaat`).
//   Letter is 8,5 × 11 inch = 215,9 × 279,4 mm.
//   bladen:  215,9 − 16 − 16 = 183,9 mm breed, 279,4 − 24 − 20 = 235,4 mm hoog, 231,4 mm om op te verdelen.
//   rapport: 38 regels van 6,6 mm = 250,8 mm; ondermarge 279,4 − 6,6 − 250,8 = 22,0 mm;
//            breed 215,9 − 9,9 − 9,85 = 196,15 mm.
const bijna = (a, b) => Math.abs(a - b) < 1e-9;
const letter = matenVoor("letter");
toets("papier: zonder keuze is het papier A4, en MATEN geeft de A4-maten",
  papierNu() === "a4" && MATEN.bladen === matenVoor("a4").bladen && MATEN.rapport === matenVoor("a4").rapport);
toets("papier: Letter, bladen 183,9 × 235,4 mm, om te verdelen 231,4 mm",
  bijna(letter.bladen.inhoud.breedte, 183.9) && bijna(letter.bladen.inhoud.hoogte, 235.4) && bijna(letter.bladen.inhoud.vulhoogte, 231.4),
  JSON.stringify(letter.bladen.inhoud));
toets("papier: Letter, rapport 38 regels van 6,6 mm, ondermarge 22 mm, breed 196,15 mm",
  bijna(letter.rapport.inhoud.hoogte, 38 * 6.6) && bijna(letter.rapport.inhoud.hoogte, 250.8)
    && bijna(letter.rapport.marge.boven + letter.rapport.inhoud.hoogte + letter.rapport.marge.onder, 279.4)
    && bijna(letter.rapport.inhoud.breedte, 196.15)
    && bijna(letter.rapport.marge.links + letter.rapport.inhoud.breedte + letter.rapport.marge.rechts, 215.9),
  JSON.stringify(letter.rapport));
zetPapier("letter");
toets("papier: na de keuze Letter geeft MATEN de Letter-maten", MATEN.bladen === letter.bladen && MATEN.rapport === letter.rapport);
zetPapier("a4");
toets("papier: terug op A4", MATEN.bladen === matenVoor("a4").bladen);
toets("papier: de projectgegevens kiezen Letter of anders A4",
  papierVan({ papierformaat: "letter" }) === "letter" && papierVan({ papierformaat: "a4" }) === "a4"
    && papierVan({}) === "a4" && papierVan({ papierformaat: "iets anders" }) === "a4");
const regels = paginaRegels("letter");
toets("papier: Letter zet het papier van de pagina's en de marges van het rapport",
  regels.includes("@page { size: letter portrait; }") && regels.includes("@page rapportvel { size: letter portrait; }")
    && regels.includes("@page rapport { size: letter portrait; margin: 6.6mm 9.9mm 22mm 9.85mm; }"), regels);
toets("papier: een tekenblad houdt op Letter zijn eigen formaat",
  regels.includes("@page tekenvel-a4-staand { size: 210mm 297mm; }") && regels.includes("@page tekenvel-a3-liggend { size: 420mm 297mm; }")
    && regels.indexOf("tekenvel-") > regels.indexOf("@page { size: letter"), regels);
toets("papier: A4 laat de opmaakbestanden hun gang gaan", paginaRegels("a4") === "");

// Afronding: gemeten hoogtes tellen een fractie van een pixel te veel op.
const px = 3.7795; // px per mm bij 96 dpi
const regel = 6.6 * px;
const vol = Array.from({ length: 41 }, (_, i) => blok(regel + (i === 0 ? 0.4 : 0), "rpa-sectie", i === 0));
const eenVel = vorm(verdeelInPaginas(vol, rapport.inhoud.vulhoogte * px));
toets("41 regels met 0,4 px afronding passen op één vel", eenVel === "41", eenVel);
const tweeVel = vorm(verdeelInPaginas([...vol, blok(regel)], rapport.inhoud.vulhoogte * px));
toets("de 42e regel gaat naar het volgende vel", tweeVel === "41+1", tweeVel);

// Per sectie een eigen bladhoogte.
const gemengd = [
  blok(40, "rpa-sectie", true), blok(40), blok(40),
  blok(30, "print-blad", true), blok(30, "print-blad"),
];
const perSectie = vorm(verdeelPerSectie(gemengd, (s) => (s === "print-blad" ? 50 : 100)));
toets("rapportsectie op 100 px, rekenblad op 50 px", perSectie === "2+1+1+1", perSectie);

// Een kop onderaan een sectie blijft in die sectie: de volgende begint op een eigen vel.
const kopAchteraan = [blok(50, "rpa-sectie", true), blok(40, "rpa-sectie", false, true), blok(50, "rpa-sectie", true)];
const kopVorm = vorm(verdeelPerSectie(kopAchteraan, () => 100));
toets("een kop schuift niet door naar de volgende sectie", kopVorm === "2+1", kopVorm);

// Binnen een sectie schuift een kop die onderaan achterblijft wél door.
const kopBinnen = [blok(60, "rpa-sectie", true), blok(30, "rpa-sectie", false, true), blok(50)];
const binnenVorm = vorm(verdeelPerSectie(kopBinnen, () => 100));
toets("binnen een sectie gaat een kop mee naar het volgende vel", binnenVorm === "1+2", binnenVorm);

// Een kop houdt minstens het eerste blok eronder bij zich, ook als het
// volgende vel al vol zou zijn: achteraf doorschuiven lukte dan niet meer.
const volgendVol = [blok(60, "rpa-sectie", true), blok(30, "rpa-sectie", false, true), blok(70), blok(30)];
const volVorm = vorm(verdeelPerSectie(volgendVol, () => 100));
toets("een kop begint een nieuw vel als hij met zijn vervolg niet meer past", volVorm === "1+2+1", volVorm);
toets("  en geen vel wordt daardoor voller dan de bladspiegel",
  verdeelPerSectie(volgendVol, () => 100).every((p) => p.reduce((s, b) => s + b.hoogte, 0) <= 100), volVorm);

// Past de kop met zijn vervolg wel, dan blijft alles staan waar het stond.
const pastNog = vorm(verdeelPerSectie([blok(40, "rpa-sectie", true), blok(20, "rpa-sectie", false, true), blok(40)], () => 100));
toets("een kop met een vervolg dat nog past blijft op het vel", pastNog === "3", pastNog);

// Koppen onder elkaar (hoofdstuk, paragraaf) gaan samen met het eerste blok inhoud.
const koppen = [blok(50, "rpa-sectie", true), blok(20, "rpa-sectie", false, true), blok(20, "rpa-sectie", false, true), blok(40)];
const koppenVorm = vorm(verdeelPerSectie(koppen, () => 100));
toets("twee koppen onder elkaar gaan samen met hun inhoud naar het volgende vel", koppenVorm === "1+3", koppenVorm);

// Een blok zonder hoogte (naast het vorige, of leeg) telt niet als vervolg.
const leegErna = [blok(50, "rpa-sectie", true), blok(20, "rpa-sectie", false, true), blok(0), blok(40)];
const leegVorm = vorm(verdeelPerSectie(leegErna, () => 100));
toets("een blok zonder hoogte na de kop telt niet als vervolg", leegVorm === "1+3", leegVorm);

// Is het vervolg hoger dan een heel vel, dan helpt doorschuiven niet.
const teHoog = vorm(verdeelPerSectie([blok(50, "rpa-sectie", true), blok(20, "rpa-sectie", false, true), blok(120)], () => 100));
toets("een kop met een vervolg hoger dan een vel blijft staan", teHoog === "2+1", teHoog);

// De nummers van de inhoudsopgave: uit de verdeling zelf, dus gelijk aan de vellen.
// Vel 1: voorblad. Vel 2: kop a en een blok van 80 (samen 100). Vel 3: kop b met 90,
// want op vel 2 past niets meer. Vel 4: het volgende blad, dat op een nieuw vel begint.
const metAnkers = [
  blok(50, "rpa-sectie", true),
  blok(20, "rpa-sectie", true, true, ["a"]), blok(80),
  blok(10, "rpa-sectie", false, true, ["b", "b#0"]), blok(90),
  blok(30, "print-blad", true, false, ["c"]),
];
const vellen = verdeelPerSectie(metAnkers, () => 100);
const nummers = paginaVanAnkers(vellen);
toets("elk anker staat op het vel waar de verdeling het legt",
  [...nummers].join(";") === "a,2;b,3;b#0,3;c,4", [...nummers].join(";"));
toets("een blok zonder anker telt niet mee", nummers.size === 4);
const tweeKeer = paginaVanAnkers([[blok(1, "s", true, false, ["x"])], [blok(1, "s", true, false, ["x"])]]);
toets("staat een anker er twee keer, dan telt het eerste vel", tweeKeer.get("x") === 1);
// Elke ingevoegde pagina is een eigen vel: het volgende anker schuift mee op.
const pdfBlad = (n) => [
  blok(20, "print-blad", true, true, ["pdf"]),
  ...Array.from({ length: n }, (_, i) => blok(60, "print-blad", i > 0)),
  blok(20, "print-blad", true, true, ["erna"]),
];
const naPdf = (n) => paginaVanAnkers(verdeelPerSectie(pdfBlad(n), () => 100));
toets("een PDF van vier pagina's schuift het volgende blad vier vellen op", naPdf(4).get("erna") - naPdf(4).get("pdf") === 4, naPdf(4).get("erna"));

// Welke blokken als kop tellen.
const el = (tagName, ...klassen) => ({ tagName, classList: { contains: (k) => klassen.includes(k) } });
toets("h1 tot en met h6 zijn koppen", ["H1", "H2", "H3", "H4", "H5", "H6"].every((t) => houdtBijVolgende(el(t))));
toets("het kopblok van een rekenblad is een kop", houdtBijVolgende(el("HEADER", "print-blad-kop")));
toets("de sectiekop op het voorblad en de kopregel van een rapporttabel zijn koppen",
  houdtBijVolgende(el("P", "print-sectiekop")) && houdtBijVolgende(el("DIV", "rpa-rij", "rpa-houd")));
toets("de kopregel van de inhoud op het voorblad is een kop, een regel van die inhoud niet",
  houdtBijVolgende(el("DIV", "print-inhoud-rij", "print-inhoud-kop")) && !houdtBijVolgende(el("DIV", "print-inhoud-rij")));
toets("gewone regels zijn geen kop",
  !houdtBijVolgende(el("P", "calc-text")) && !houdtBijVolgende(el("DIV", "calc-line")) && !houdtBijVolgende(el("H7")));

// Bijwerken zonder opnieuw opbouwen (AfdrukVoorbeeld.tsx). Een blok is hier een
// element; de indeling vergelijkt welke elementen op welk vel staan.
const knoop = (ouder = null) => ({ parentNode: ouder });
const metEl = (el, hoogte = 10, nieuw = false) => ({ ...blok(hoogte, "print-blad", nieuw), el });
const [p, q, r] = [knoop(), knoop(), knoop()];
const indeling = [[metEl(p, 10, true), metEl(q)], [metEl(r, 10, true)]];
toets("dezelfde blokken op dezelfde vellen: dezelfde indeling",
  zelfdeIndeling(indeling, [[metEl(p, 12, true), metEl(q, 30)], [metEl(r, 10, true)]]));
toets("een blok naar het volgende vel: een andere indeling",
  !zelfdeIndeling(indeling, [[metEl(p, 10, true)], [metEl(q), metEl(r, 10, true)]]));
toets("een vel erbij: een andere indeling",
  !zelfdeIndeling(indeling, [...indeling, [metEl(knoop(), 10, true)]]));
toets("een ander blok op dezelfde plek: een andere indeling",
  !zelfdeIndeling(indeling, [[metEl(p, 10, true), metEl(knoop())], [metEl(r, 10, true)]]));

// Welke blokken een verandering raakt: het blok waar de knoop in zit.
const wortel = knoop();
const wikkel = knoop(wortel);
const blokA = knoop(wikkel);
const blokB = knoop(wikkel);
const diep = knoop(knoop(blokA));
const raak = veranderdeBlokken([diep, blokB, knoop(blokB)], new Set([blokA, blokB]), wortel);
toets("een knoop diep in een blok raakt dat blok", raak.veranderd.has(blokA));
toets("het blok zelf en een kind ervan raken hetzelfde blok, één keer",
  raak.veranderd.has(blokB) && raak.veranderd.size === 2, raak.veranderd.size);
toets("niets buiten de blokken", raak.buiten.length === 0, raak.buiten.length);
const erbuiten = veranderdeBlokken([wikkel, wortel], new Set([blokA, blokB]), wortel);
toets("een wikkel of de wortel zelf valt buiten elk blok",
  erbuiten.buiten.length === 2 && erbuiten.veranderd.size === 0, `${erbuiten.buiten.length} buiten`);
const los = knoop(knoop());
toets("een knoop die niet meer in de uitdraai staat, valt erbuiten",
  veranderdeBlokken([los], new Set([blokA]), wortel).buiten.length === 1);

if (fouten > 0) {
  console.error(`\nPaginering: ${fouten} afwijking(en).`);
  process.exit(1);
}
console.log("\nPaginering: maten, afronding en verdeling per sectie kloppen.");
