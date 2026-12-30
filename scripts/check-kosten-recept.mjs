/**
 * Controle van de prijslijst en de recepten bij het blok `@kosten`
 * (packages/core/src/prijslijst.ts, kostenBlok.ts): een regel `artikel code; hoeveelheid`
 * haalt zijn omschrijving, eenheid, prijs en kostensoort uit de prijslijst van het project,
 * en een recept is een rekentaalbestand met zo'n blok dat een blad invoegt met `#include`.
 *
 * Toetst:
 *   • een prijsbibliotheek inlezen: de eenheden in de schrijfwijze van de rekentaal, de
 *     kostensoort, het artikel-ID, een indicatie die geen prijs is, wat wegvalt, en wat
 *     geen bibliotheek is;
 *   • de lijst in het project: lezen, zoeken op code en op ID, een nieuwe versie van een
 *     bibliotheek die een vastgestelde prijs laat staan;
 *   • het blok: een artikelregel lezen en schrijven, rekenen tegen de handberekening,
 *     gewone regels ernaast, en de fouten (geen lijst, een onbekend artikel, een artikel
 *     zonder prijs, een eenheid die niet past);
 *   • het recept van de vloer op palen via `#include`, en de prijs die in de lijst
 *     verandert en daarmee in het blad;
 *   • de API (MCP en REST) en de IFCX-export: die rekenen met de prijslijst van het project,
 *     net als het scherm, en een verwijzing naar een blad met een artikelregel ook;
 *   • de app: de lijst in de projectgegevens, in het projectbestand, bij de rekenkern en
 *     bij een variant, de vertalingen en de documentatie.
 *
 * Handberekening. Een vloer op palen, per m² vloer: h = 0,25 m, palen op 3,6 × 3,6 m,
 * wapening 22,5 kg per m², palen van 18 m. Prijzen uit docs/voorbeelden/prijsbibliotheek.json,
 * met voor de paal de indicatie van 42 als prijs overgenomen.
 *
 *   beton       0,25 m · 1 m² = 0,25 m³            · 145,00 =  36,25
 *   wapening    22,5 kg                            ·   1,35 =  30,375   →  30,38
 *   paal        18 m / (3,6 · 3,6) = 1,388889 m    ·  42,00 =  58,3333  →  58,33
 *   heien       1,388889 m                         ·  77,00 = 106,9444  → 106,94   (onderaannemer)
 *   totaal      36,25 + 30,38 + 58,33 + 106,94 = 231,90
 *   met de paal op 45,00: 1,388889 · 45 = 62,50, totaal 236,07
 *
 * Draaien:  node scripts/check-kosten-recept.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as kern from "../packages/core/dist/index.js";
import { RECEPTEN, ingebouwdeIncludes } from "../packages/desktop/src/templates/rekentaal-includes.ts";
import { PRIJSLIJST_VELD, prijslijstTekst, prijslijstVan, prijzenVoorRekenen } from "../packages/desktop/src/store/projectPrijzen.ts";
import { evalOptiesVan } from "../packages/desktop/src/store/projectEenheden.ts";
import { legeGegevens } from "../packages/desktop/src/store/projectGegevens.ts";
import { bouwProjectBestand, leesProjectBestand, PROJECT_FORMAAT_VERSIE } from "../packages/desktop/src/store/projectBestand.ts";
import { rekenVariant } from "../packages/desktop/src/rekenen/varianten.ts";
import { rekenBlad } from "../packages/desktop/src/mcp/tools/hulp.ts";
import { rekenDoor, prijzenVan } from "../packages/desktop/src/mcp/rekenen.ts";
import { bladenVoorIfc } from "../packages/desktop/src/store/projectIfcx.ts";

const { parse, evaluateMetScope, render, leesKostenBlok, schrijfKostenBlok, leesPrijsbibliotheek, leesPrijslijst, voegPrijzenSamen, zoekArtikel, eenheidUitBibliotheek } = kern;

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
const lees = (pad) => readFileSync(join(hier, "..", pad), "utf8");
const dichtbij = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const json = (x) => JSON.stringify(x);
const alle = (nodes, uit = []) => {
  for (const n of nodes) {
    uit.push(n);
    if (n.children) alle(n.children, uit);
  }
  return uit;
};
const kostenVan = (nodes) => alle(nodes).find((n) => n.type === "kosten");
const reken = (bron, prijzen, scope = {}) => evaluateMetScope(parse(bron, { includes: ingebouwdeIncludes }), {}, scope, prijzen ? { prijzen } : {});

const VOORBEELD = lees("docs/voorbeelden/prijsbibliotheek.json");
const bibliotheek = leesPrijsbibliotheek(VOORBEELD);
const zoals = bibliotheek.ok ? bibliotheek.artikelen : [];
/** De lijst van het voorbeeld, met de indicatie van de paal als prijs overgenomen. */
const PRIJZEN = zoals.map((a) => (a.prijs === null && a.indicatie !== undefined ? { ...a, prijs: a.indicatie } : a));

const VOOR = "h = 0.25 m\nL_x = 3.6 m\nL_y = 3.6 m\nm_wap = 22.5 kg/m^2\nl_paal = 18 m\n";
const BLOK = `@kosten K "Vloer op palen, per m² vloer"
  artikel NL.BOUW.B.002; h*1 m^2
  artikel NL.BOUW.B.003; m_wap*1 m^2
  artikel NL.BOUW.B.010; l_paal*1 m^2/(L_x*L_y)
  artikel NL.BOUW.OA.001; l_paal*1 m^2/(L_x*L_y)
@end`;

deel("Een prijsbibliotheek inlezen", () => {
  meld(bibliotheek.ok && bibliotheek.artikelen.length === 5 && bibliotheek.overgeslagen === 0, "het voorbeeld: vijf artikelen", json(bibliotheek));
  meld(bibliotheek.naam === "Voorbeeld: prijzen voor een vloer op palen", "de naam van de bibliotheek");
  const beton = zoals[0];
  meld(json(beton) === json({ code: "NL.BOUW.B.002", id: "voorbeeld-prijzen:nl-bouw-B.002", omschrijving: "Beton C30/37 (gestort)", eenheid: "m^3", prijs: 145, soort: "materiaal", bron: "Voorbeeld (verzonnen)", peildatum: "2026-01-01", bibliotheek: "Voorbeeld: prijzen voor een vloer op palen" }),
    "een artikel: code, ID met de catalogus ervoor, m3 als m^3, de prijs, de bron en de peildatum", json(beton));
  meld(zoals[2].prijs === null && zoals[2].indicatie === 42, "een referentieprijs is een indicatie, geen prijs", json(zoals[2]));
  meld(zoals[3].soort === "onderaannemer" && zoals[4].soort === "arbeid" && zoals[4].eenheid === "h", "de kostensoort; uur is h", json([zoals[3].soort, zoals[4]]));
  meld(eenheidUitBibliotheek("m²") === "m^2" && eenheidUitBibliotheek("M3") === "m^3" && eenheidUitBibliotheek("m1") === "m" && eenheidUitBibliotheek("stuk") === "st" && eenheidUitBibliotheek("kg") === "kg" && eenheidUitBibliotheek("post") === "post",
    "de eenheden: m², M3, m1 en stuk in de schrijfwijze van de rekentaal; de rest blijft");
  const rommel = leesPrijsbibliotheek({
    name: "Rommel",
    resources: [
      { code: "A", description: "Goed", unit: "kg", resourceType: "overig", defaultUnitPrice: 2 },
      { code: "A", description: "Dubbel", unit: "kg", defaultUnitPrice: 3 },
      { code: "B", description: "", unit: "kg" },
      { code: "C", description: "Zonder eenheid" },
      { code: "D", description: "Dollars", unit: "kg", currency: "USD", defaultUnitPrice: 1 },
      { id: "e-1", description: "Alleen een id", unit: "st", defaultUnitPrice: -4, referenceUnitPrice: "9" },
      "geen object",
    ],
  });
  meld(rommel.ok && rommel.artikelen.length === 2 && rommel.overgeslagen === 5, "wat wegvalt: een dubbele code, geen omschrijving, geen eenheid, een andere valuta, geen object", json(rommel));
  meld(rommel.ok && rommel.artikelen[0].soort === "stelpost" && rommel.artikelen[0].id === "Rommel:A", "overig is een stelpost; zonder id van de bibliotheek geldt haar naam");
  meld(rommel.ok && json(rommel.artikelen[1]) === json({ code: "e-1", id: "Rommel:e-1", omschrijving: "Alleen een id", eenheid: "st", prijs: null, soort: "materiaal", bibliotheek: "Rommel" }),
    "zonder code geldt het id; een negatieve prijs en een indicatie als tekst tellen niet", json(rommel.ok && rommel.artikelen[1]));
  meld(leesPrijsbibliotheek("﻿" + VOORBEELD).ok, "een bestand met een BOM");
  meld(leesPrijsbibliotheek("geen json").fout?.soort === "geenJson", "geen JSON");
  meld(leesPrijsbibliotheek("[1, 2]").fout?.soort === "geenBibliotheek" && leesPrijsbibliotheek({ name: "x" }).fout?.soort === "geenBibliotheek", "JSON zonder resources");
  meld(json(leesPrijsbibliotheek({ currency: "inr", resources: [{ code: "A", description: "a", unit: "kg" }] }).fout) === json({ soort: "valuta", valuta: "INR" }), "een bibliotheek in een andere valuta wordt geweigerd");
  meld(leesPrijsbibliotheek({ resources: [{ code: "A" }] }).fout?.soort === "leeg", "geen enkel bruikbaar artikel");
  meld(leesPrijsbibliotheek({ resources: [{ code: "A", description: "a", unit: "kg" }] }, "eigen prijzen.json").naam === "eigen prijzen", "zonder naam geldt de bestandsnaam");
});

deel("De lijst van het project", () => {
  meld(json(leesPrijslijst(JSON.parse(json(PRIJZEN)))) === json(PRIJZEN), "lezen wat er geschreven is, geeft hetzelfde");
  const half = leesPrijslijst([{ code: "", omschrijving: "", eenheid: "", prijs: null, soort: "materiaal" }, 3, { code: "X", prijs: "5", soort: "iets" }]);
  meld(half.length === 2 && half[1].prijs === null && half[1].soort === "materiaal", "een regel die nog wordt ingevuld blijft staan; rommel valt weg", json(half));
  meld(leesPrijslijst("x").length === 0 && leesPrijslijst(undefined).length === 0, "geen lijst is een lege lijst");
  meld(zoekArtikel(PRIJZEN, "NL.BOUW.B.003")?.prijs === 1.35 && zoekArtikel(PRIJZEN, " NL.BOUW.B.003 ")?.prijs === 1.35, "zoeken op code");
  meld(zoekArtikel(PRIJZEN, "voorbeeld-prijzen:nl-bouw-B.003")?.code === "NL.BOUW.B.003", "zoeken op het artikel-ID");
  meld(zoekArtikel(PRIJZEN, "nl.bouw.b.003") === undefined && zoekArtikel(PRIJZEN, "") === undefined && zoekArtikel(undefined, "A") === undefined && zoekArtikel(half, "") === undefined,
    "hoofdletters tellen; een lege code en een lege lijst vinden niets");
  const eigen = PRIJZEN.map((a) => (a.code === "NL.BOUW.B.010" ? { ...a, prijs: 45, bron: "Offerte", peildatum: "2026-11-01" } : a));
  const samen = voegPrijzenSamen(eigen, [...zoals.map((a) => (a.code === "NL.BOUW.B.002" ? { ...a, prijs: 150 } : a)), { code: "NIEUW", omschrijving: "Nieuw", eenheid: "st", prijs: 1, soort: "materiaal" }]);
  meld(samen.toegevoegd === 1 && samen.bijgewerkt === 5 && samen.lijst.length === 6, "een nieuwe versie: vijf bijgewerkt, één erbij", json([samen.toegevoegd, samen.bijgewerkt]));
  meld(samen.lijst[0].prijs === 150 && samen.lijst[5].code === "NIEUW", "een nieuwe prijs komt op de plaats van de oude");
  meld(samen.lijst[2].prijs === 45 && samen.lijst[2].bron === "Offerte" && samen.lijst[2].peildatum === "2026-11-01" && samen.lijst[2].indicatie === 42,
    "een vastgestelde prijs blijft staan als de nieuwe versie alleen een indicatie heeft", json(samen.lijst[2]));
  meld(eigen[2].prijs === 45 && PRIJZEN[2].prijs === 42, "de oude lijst blijft ongemoeid (ongedaan maken)");
});

deel("Het blok lezen en schrijven", () => {
  const b = leesKostenBlok(BLOK);
  meld(b.fouten.length === 0 && b.regels.length === 4, "vier artikelregels", json(b.fouten));
  meld(json(b.regels[0]) === json({ omschrijving: "", hoeveelheid: "h*1 m^2", eenheid: "", prijs: "", soort: "materiaal", artikel: "NL.BOUW.B.002" }), "een artikelregel: de code en de hoeveelheid", json(b.regels[0]));
  meld(leesKostenBlok('@kosten K\n  Artikel "MAT 01"; 2\n  artikel voorbeeld-prijzen:nl-bouw-B.002; f(1; 2)\n@end').regels.map((r) => r.artikel).join("|") === "MAT 01|voorbeeld-prijzen:nl-bouw-B.002",
    "een code tussen aanhalingstekens, en een artikel-ID met een dubbele punt");
  const mis = (regel, stuk) => leesKostenBlok(`@kosten K\n  ${regel}\n@end`).fouten.some((f) => f.startsWith("regel 1:") && f.includes(stuk));
  meld(mis("artikel", "de code van het artikel ontbreekt") && mis("artikel ; 2", "de code van het artikel ontbreekt"), "zonder code: een melding");
  meld(mis("artikel A", "de hoeveelheid ontbreekt") && mis("artikel A;", "de hoeveelheid ontbreekt"), "zonder hoeveelheid: een melding");
  meld(mis("artikel A; 2; m^3; 145", "te veel delen"), "een eenheid en een prijs horen er niet bij: die komen uit de lijst");
  meld(leesKostenBlok('@kosten K\n  "artikel"; 2; st; 5\n  artikelen; 2\n@end').fouten.length === 1, "een omschrijving die artikel heet is een gewone post; artikelen is geen artikelregel");
  const gemengd = `@kosten K "Vloer"\n  artikel NL.BOUW.B.002; h*1 m^2\n  "Vlechten"; m_s; kg; 0.45; arbeid\n@end`;
  meld(schrijfKostenBlok(leesKostenBlok(gemengd)) === gemengd, "lezen en schrijven geeft dezelfde tekst");
  meld(json(leesKostenBlok(schrijfKostenBlok(leesKostenBlok(BLOK)))) === json(leesKostenBlok(BLOK)), "lezen, schrijven en weer lezen geeft hetzelfde");
});

deel("Rekenen met de prijslijst", () => {
  const uit = reken(VOOR + BLOK, PRIJZEN);
  const k = kostenVan(uit.nodes);
  meld(k?.status === "klaar", "het blok rekent", k?.melding);
  meld(json(k.rijen.map((r) => r.bedrag)) === json([36.25, 30.38, 58.33, 106.94]), "de bedragen: 36,25, 30,38, 58,33 en 106,94", json(k.rijen.map((r) => r.bedrag)));
  meld(dichtbij(k.totaal.waarde, 231.9) && dichtbij(uit.scope.K, 231.9) && dichtbij(uit.scope.K_3, 58.33), "het totaal 231,90, ook als K en K_3 in het blad", json([k.totaal.waarde, uit.scope.K]));
  meld(json(k.rijen.map((r) => [r.omschrijving, r.eenheid, r.prijs, r.soort, r.artikel])) === json([
    ["Beton C30/37 (gestort)", "m^3", 145, "materiaal", "NL.BOUW.B.002"],
    ["Wapeningsstaal B500B", "kg", 1.35, "materiaal", "NL.BOUW.B.003"],
    ["Prefab heipaal 250x250", "m", 42, "materiaal", "NL.BOUW.B.010"],
    ["Heiwerkzaamheden (compleet)", "m", 77, "onderaannemer", "NL.BOUW.OA.001"],
  ]), "omschrijving, eenheid, prijs en kostensoort komen uit de lijst", json(k.rijen));
  meld(dichtbij(k.rijen[2].hoeveelheid, 18 / 12.96), "de hoeveelheid is omgerekend naar de eenheid van het artikel: 1,3889 m paal per m²", String(k.rijen[2].hoeveelheid));
  meld(dichtbij(k.perSoort.materiaal, 124.96) && dichtbij(k.perSoort.onderaannemer, 106.94), "per kostensoort: materiaal 124,96, onderaannemer 106,94", json(k.perSoort));
  const html = render(uit.nodes);
  meld(html.includes('Beton C30/37 (gestort) <span class="calc-kosten-artikel">NL.BOUW.B.002</span>') && html.includes(">231.90<"), "de tabel noemt de code van het artikel achter de omschrijving");

  const gemengd = kostenVan(reken(`${VOOR}@kosten K\n  artikel NL.BOUW.B.002; h*1 m^2\n  "Vlechten"; m_wap*1 m^2; kg; 0.45; arbeid\n  artikel NL.BOUW.A.010; 0.5\n@end`, PRIJZEN).nodes);
  meld(gemengd?.status === "klaar" && json(gemengd.rijen.map((r) => r.bedrag)) === json([36.25, 10.13, 24]) && dichtbij(gemengd.totaal.waarde, 70.38) && gemengd.rijen[1].artikel === undefined,
    "artikelen en gewone posten door elkaar: 36,25 + 10,13 + 24,00 = 70,38", json(gemengd?.rijen?.map((r) => r.bedrag) ?? gemengd?.melding));
  const uren = kostenVan(reken("@kosten K\n  artikel NL.BOUW.A.010; 90 minute\n@end", PRIJZEN).nodes);
  meld(uren?.status === "klaar" && dichtbij(uren.totaal.waarde, 72), "uren met een eenheid: 90 minuten is 1,5 uur, 72,00", json(uren?.totaal ?? uren?.melding));
  const opId = kostenVan(reken(`${VOOR}@kosten K\n  artikel voorbeeld-prijzen:nl-bouw-B.002; h*1 m^2\n@end`, PRIJZEN).nodes);
  meld(opId?.status === "klaar" && dichtbij(opId.totaal.waarde, 36.25), "verwijzen met het artikel-ID");
});

deel("De fouten", () => {
  const fout = (bron, prijzen, stuk) => {
    const uit = reken(bron, prijzen, { K: 1, K_1: 1 });
    const k = kostenVan(uit.nodes);
    return k?.status === "fout" && (k.melding ?? "").includes(stuk) && !("K" in uit.scope) && !("K_1" in uit.scope);
  };
  meld(fout(VOOR + BLOK, undefined, "regel 1: artikel NL.BOUW.B.002 staat niet in de prijslijst van het project"), "zonder prijslijst: het blok zegt welk artikel ontbreekt, en geen uitkomst bestaat");
  meld(fout(`${VOOR}@kosten K\n  artikel NL.BOUW.B.002; h*1 m^2\n  artikel ONBEKEND; 2\n@end`, PRIJZEN, "regel 2: artikel ONBEKEND staat niet in de prijslijst"), "een artikel dat niet in de lijst staat, met zijn regel");
  meld(fout(VOOR + BLOK, zoals, "regel 3: artikel NL.BOUW.B.010 (Prefab heipaal 250x250) heeft geen prijs in de prijslijst"), "een artikel met alleen een indicatie rekent niet: eerst een prijs vaststellen");
  meld(fout(`${VOOR}@kosten K\n  artikel NL.BOUW.B.002; h\n@end`, PRIJZEN, "regel 1: h is niet om te rekenen naar m³"), "een hoeveelheid die niet bij de eenheid van het artikel past");
  meld(fout("@kosten K\n  artikel NL.BOUW.B.002; x_onbekend\n@end", PRIJZEN, "regel 1: de naam x_onbekend is niet bekend"), "een onbekende naam in de hoeveelheid");
  const half = [{ code: "A", omschrijving: "Half", eenheid: "", prijs: 3, soort: "materiaal" }];
  meld(fout("@kosten K\n  artikel A; 2\n@end", half, "staat niet in de prijslijst"), "een regel van de lijst zonder eenheid telt nog niet mee");
});

deel("Het recept van de vloer op palen", () => {
  const recept = RECEPTEN.get("recept/vloer-op-palen.cpd") ?? "";
  meld(ingebouwdeIncludes.get("recept/vloer-op-palen.cpd") === recept && recept !== "", "de app levert het recept mee als recept/vloer-op-palen.cpd");
  const b = leesKostenBlok(recept);
  meld(b.fouten.length === 0 && b.symbool === "K" && b.regels.length === 4 && b.regels.every((r) => r.artikel?.startsWith("NL.BOUW.")), "het recept is een @kosten-blok met vier artikelen; commentaar telt niet", json(b));
  meld(!/\d+[.,]\d\d\b/.test(recept.replace(/NL\.BOUW\.[A-Z]+\.\d+/g, "")), "in het recept staat geen prijs");
  const BLAD = `${VOOR}#include recept/vloer-op-palen.cpd\nK_vloer = K*120`;
  const uit = reken(BLAD, PRIJZEN);
  const k = kostenVan(uit.nodes);
  meld(k?.status === "klaar" && dichtbij(k.totaal.waarde, 231.9), "een blad dat het recept invoegt: 231,90 per m²", json(k?.totaal ?? k?.melding));
  meld(dichtbij(uit.scope.K_vloer, 27828), "het blad rekent verder met K: 120 m² is 27 828,00", String(uit.scope.K_vloer));
  const duurder = PRIJZEN.map((a) => (a.code === "NL.BOUW.B.010" ? { ...a, prijs: 45 } : a));
  const k2 = kostenVan(reken(BLAD, duurder).nodes);
  meld(dichtbij(k2?.totaal?.waarde, 236.07) && k2.rijen[2].bedrag === 62.5, "een andere prijs in de lijst: de paal 62,50, het totaal 236,07, zonder het blad of het recept aan te raken", json(k2?.totaal));
  meld(kostenVan(reken(BLAD, undefined).nodes)?.status === "fout", "zonder prijslijst rekent het recept niet");
});

deel("De API en de export rekenen met de prijslijst van het project", () => {
  const g = { ...legeGegevens(), [PRIJSLIJST_VELD]: prijslijstTekst(PRIJZEN) };
  const blad = { id: "b1", ref: "1", naam: "Vloer", source: VOOR + BLOK, waarden: {} };
  const uit = rekenBlad(blad, g, [blad]);
  meld(uit.ok && dichtbij(uit.d.getallen.K, 231.9) && dichtbij(uit.d.getallen.K_3, 58.33), "sheet_evaluate: het blad rekent met de lijst, K = 231,90", uit.ok ? json(uit.d.getallen) : uit.fout);
  const zonder = rekenBlad(blad, legeGegevens(), [blad]);
  meld(!(zonder.ok && "K" in zonder.d.getallen), "zonder lijst in het project is er geen uitkomst K: een ontbrekende prijs wordt geen bedrag");
  const recept = { id: "b2", naam: "Recept", source: `h = 0.25 m\nL_x = 3.6 m\nL_y = 3.6 m\nm_wap = 22.5 kg/m^2\nl_paal = 18 m\n#include recept/vloer-op-palen.cpd`, waarden: {} };
  const viaRecept = rekenBlad(recept, g, [recept]);
  meld(viaRecept.ok && dichtbij(viaRecept.d.getallen.K, 231.9), "het recept van de vloer op palen rekent ook langs de API", viaRecept.ok ? json(viaRecept.d.getallen.K) : viaRecept.fout);
  const verwijst = { id: "b3", ref: "3", naam: "Som", source: "K_tot = #1.K * 100", waarden: {} };
  const viaVerwijzing = rekenBlad(verwijst, g, [blad, verwijst]);
  meld(viaVerwijzing.ok && dichtbij(viaVerwijzing.d.getallen.K_tot, 23190), "een blad dat naar het kostentotaal van een ander blad verwijst: 231,90 · 100 = 23190", viaVerwijzing.ok ? json(viaVerwijzing.d.getallen) : viaVerwijzing.fout);
  const los = rekenDoor(VOOR + BLOK, {}, {}, "", "lezen", prijzenVan(g));
  meld(dichtbij(los.getallen.K, 231.9), "calc_evaluate met de projectgegevens: dezelfde 231,90");
  const andere = rekenBlad(blad, { ...g, [PRIJSLIJST_VELD]: prijslijstTekst(PRIJZEN.map((a) => (a.code === "NL.BOUW.B.010" ? { ...a, prijs: 45 } : a))) }, [blad]);
  meld(andere.ok && dichtbij(andere.d.getallen.K, 236.07), "een andere prijs in de lijst geeft een andere uitkomst: 236,07", andere.ok ? json(andere.d.getallen.K) : andere.fout);
  const ifc = bladenVoorIfc({ exemplaren: [blad], gegevens: g });
  const kosten = ifc[0]?.nodes?.find((n) => n.type === "kosten");
  meld(kosten?.status === "klaar" && dichtbij(kosten.totaal.waarde, 231.9), "de IFCX-export bevat het gerekende kostenblok", json(kosten?.melding ?? kosten?.status ?? "geen blok"));
});

deel("De app", () => {
  const g = { ...legeGegevens(), [PRIJSLIJST_VELD]: prijslijstTekst(PRIJZEN) };
  meld(json(prijslijstVan(g)) === json(PRIJZEN) && prijslijstVan(legeGegevens()).length === 0 && prijslijstTekst([]) === "", "de lijst staat als tekst in de projectgegevens; een lege lijst is een leeg veld");
  meld(prijslijstVan({ ...legeGegevens(), [PRIJSLIJST_VELD]: "{kapot" }).length === 0, "een kapotte lijst is een lege lijst");
  const metHalf = { ...legeGegevens(), [PRIJSLIJST_VELD]: prijslijstTekst([...PRIJZEN, { code: "", omschrijving: "nog bezig", eenheid: "", prijs: null, soort: "materiaal" }]) };
  meld(prijslijstVan(metHalf).length === 6 && prijzenVoorRekenen(metHalf).length === 5, "een regel zonder code staat in het venster, niet bij de rekenkern");
  meld(json(evalOptiesVan(g).prijzen) === json(PRIJZEN) && !("prijzen" in evalOptiesVan(legeGegevens())), "de rekenkern krijgt de lijst mee met de andere opties van het project");

  const project = {
    versie: PROJECT_FORMAAT_VERSIE,
    gegevens: g,
    exemplaren: [{ id: "a", moduleId: "rekenblad", naam: "Vloer", source: `${VOOR}#include recept/vloer-op-palen.cpd`, waarden: {} }],
  };
  let terug = null;
  try {
    terug = leesProjectBestand(bouwProjectBestand(project, null), "x").gegevens;
  } catch (e) {
    meld(false, "het projectbestand schrijft en leest", e?.message ?? String(e));
  }
  if (terug) meld(json(prijslijstVan(terug)) === json(PRIJZEN), "het projectbestand bewaart de prijslijst");

  const v = rekenVariant(`h = ?{250}*(mm)', dikte'\nL_x = 3.6 m\nL_y = 3.6 m\nm_wap = 22.5 kg/m^2\nl_paal = 18 m\n#include recept/vloer-op-palen.cpd`, { h: "300" }, {}, "Vloer", { evalOpties: evalOptiesVan(g) });
  meld(dichtbij(v.getallen.K, 239.15), "een variant rekent met dezelfde lijst: h = 300 mm geeft 43,50 + 30,38 + 58,33 + 106,94 = 239,15", json(v.getallen.K ?? v.fout));

  for (const taal of ["nl", "en", "lt"]) {
    const t = JSON.parse(lees(`packages/desktop/src/i18n/locales/${taal}/werkruimte.json`)).gegevens?.prijslijst ?? {};
    const nodig = ["kop", "uitleg", "inlezen", "erbij", "zoek", "code", "omschrijving", "eenheid", "prijs", "soort", "indicatie", "indicatieUitleg", "dubbel", "meer", "kiesTitel", "kiesFilter", "ingelezen", "alleIndicaties_other", "overgeslagen_other", "zonderPrijs_other"];
    const mist = [...nodig.filter((s) => typeof t[s] !== "string"), ...["materiaal", "arbeid", "materieel", "onderaannemer", "stelpost"].filter((s) => typeof t.soorten?.[s] !== "string"), ...["lezen", "geenJson", "geenBibliotheek", "valuta", "leeg"].filter((s) => typeof t.fout?.[s] !== "string")];
    meld(mist.length === 0, `de vertalingen: ${taal}`, mist.join(", "));
  }
  const paneel = lees("packages/desktop/src/components/calc/ProjectGegevensPanel.tsx");
  meld(paneel.includes("<PrijslijstEditor />") && paneel.includes('t("gegevens.prijslijst.kop")'), "de prijslijst staat in het scherm met de projectgegevens");
  const doc = lees("docs/rekentaal.md");
  meld(doc.includes("### Artikelen uit de prijslijst") && doc.includes("### Recepten") && doc.includes("recept/vloer-op-palen.cpd") && lees("docs/CHANGELOG.md").includes("prijslijst"), "de documentatie en de wijzigingen");
});

console.log(`\n${fouten === 0 ? "Alle controles van de prijslijst en de recepten zijn groen." : `${fouten} controle(s) van de prijslijst en de recepten gezakt.`}`);
process.exit(fouten === 0 ? 0 : 1);
