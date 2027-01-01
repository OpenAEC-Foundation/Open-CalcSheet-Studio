/**
 * Hoofdstuk 5 en de rekenbladen blijven gelijk (packages/desktop/src/rapport/bladKoppeling.ts), en
 * een rapport uit de wizard heeft zijn gewichten en belastingklassen (store/moduleRapport.ts).
 *
 * Het voorbeeld: een dak van 0,10 + 0,50 = 0,60 kN/m², een muur van 100 mm × 18,5 kN/m³ = 1,85 kN/m²,
 * een vloer cat. A met q_k 1,75 en 0,80 voor lichte wanden, en een hoogte van 3,2 m.
 *
 * Draaien:  node scripts/check-rapport-volgt.mjs
 */
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { gewichtVelden, metSom, trekGelijk, trekTekstenGelijk } from "../packages/desktop/src/rapport/bladKoppeling.ts";
import { huisstijlVariabelen, leesbaarOp, normaliseerRapport, STANDAARD_HUISSTIJL, standaardRapport } from "../packages/desktop/src/rapport/model.ts";
import { vlakOpbouw } from "../packages/desktop/src/rapport/opbouw.ts";
import { klasseQk, metSymbolen } from "../packages/desktop/src/rapport/belastingBronnen.ts";
import { moduleRapportenSamen, moduleRapportFout, vulRapport } from "../packages/desktop/src/store/moduleRapport.ts";

// Een rekenblad met `?raw` is in Node gewoon zijn tekst; een import zonder extensie is TypeScript.
registerHooks({
  resolve(naam, bij, verder) {
    try { return verder(naam, bij); } catch (err) { if (naam.startsWith(".")) return verder(`${naam}.ts`, bij); throw err; }
  },
  load(url, bij, verder) {
    return url.endsWith("?raw") ? { format: "module", shortCircuit: true, source: `export default ${JSON.stringify(readFileSync(new URL(url.slice(0, -4)), "utf8"))}` } : verder(url, bij);
  },
});
const { ingebouwdeRapporten, ingebouwdeComponenten } = await import("../packages/desktop/src/templates/onderdelen.ts");

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};
const gelijk = (wat, kreeg, verwacht) => meld(JSON.stringify(kreeg) === JSON.stringify(verwacht), wat, `${JSON.stringify(kreeg)} in plaats van ${JSON.stringify(verwacht)}`);
const T = (nl, en = nl) => ({ nl, en });
const som = (o) => Math.round(vlakOpbouw(o.lagen).som * 1000) / 1000;

const MODULE = {
  titel: T("Aanbouw", "Extension"), gevolgklasse: "1", soortBouwwerk: T("Eengezinswoning"), gebouwhoogte: "h_geb",
  klassen: [{ categorie: "A-vloer", symbool: "q_k1", qk: "@q_v", lichteScheidingswanden: "@q_s" }, { categorie: "H-dak", symbool: "q_k2", dakhelling: "@α", qlast: "2,0" }],
  opbouwen: [
    { groep: "vloerenDaken", naam: T("Plat dak", "Flat roof"), veld: "g_d", lagen: [{ naam: T("bitumen"), p: "0,10" }, { naam: T("toeslag"), p: "0,50" }] },
    { groep: "wanden", naam: T("Muur", "Wall"), lagen: [{ naam: T("metselwerk"), d: "@t", rho: "@ρ_m" }] },
  ],
};
const BRON = `"Aanbouw\nt = ?{100}*(mm)', dikte\nα = ?{0}*(deg)', helling\ng_d = ?{0.6}*(kN/m^2)', dak\nρ_m = ?{18.5}*(kN/m^3)', muur\nq_v = ?{1.75}*(kN/m^2)', vloer\nq_s = ?{0.8}*(kN/m^2)', wanden\nh_geb = ?{3.2}*(m)', hoogte\n`;
const blad = (id, waarden = {}, source = BRON) => ({ id, source, waarden });
const maak = (modules, bladen) => {
  const r = vulRapport(standaardRapport("01-01-2027", {}, "nl"), moduleRapportenSamen(modules.map((m) => m.rapport)), modules);
  return { ...r, belastingen: trekGelijk(r.belastingen, bladen, "nl")?.belastingen ?? r.belastingen };
};

console.log("Een rapport uit de wizard");
gelijk("het voorbeeld klopt", moduleRapportFout(MODULE), null);
gelijk("een opbouw zonder lagen niet", moduleRapportFout({ ...MODULE, opbouwen: [{ groep: "wanden", naam: T("x"), lagen: [] }] }), "rapport: opbouwen");
const A = [blad("a")];
const r = maak([{ rapport: MODULE, bladId: "a" }], A);
const b = r.belastingen;
gelijk("5.5: het dak en de muur, met de som uit het blad", [b.vloerenDaken.map(som), b.wanden.map(som)], [[0.6], [1.85]]);
gelijk("5.5: de muur met zijn dikte en volumegewicht", [b.wanden[0].lagen[0].d, b.wanden[0].lagen[0].rho], ["0,100", "18,5"]);
gelijk("5.4: q_k met lichte wanden, en de dakhelling", [klasseQk(b.klassen[0]), b.klassen[0].lichteScheidingswanden, b.klassen[1].dakhelling], [2.55, "0,80", "0"]);
gelijk("5.2 en 4.1: de gebouwhoogte en de soort bouwwerk", [b.wind.gebouwhoogte, r.uitgangspunten.soortBouwwerk], ["3,2", "Eengezinswoning"]);
gelijk("de gewichten vraagt de wizard bij 5.5, de dikte bij het onderdeel", [...gewichtVelden(b, "a")].sort(), ["g_d", "ρ_m"]);

console.log("Het blad wijzigt");
const volg = (b0, van, naar) => trekGelijk(b0, naar, "nl", { belastingen: b0, bladen: van });
{
  const g = volg(b, A, [blad("a", { g_d: "0.85", t: "214", q_v: "2.5", α: "30", h_geb: "9" })]);
  gelijk("de toeslag vangt het verschil op", [g.belastingen.vloerenDaken[0].lagen.map((l) => l.p), g.waarden], [["0,10", "0,75"], {}]);
  gelijk("de muur krijgt de nieuwe dikte", [g.belastingen.wanden[0].lagen[0].d, som(g.belastingen.wanden[0])], ["0,214", 3.959]);
  gelijk("de klassen en de hoogte", [g.belastingen.klassen[0].qk, g.belastingen.klassen[1].dakhelling, g.belastingen.wind.gebouwhoogte], ["2,50", "30", "9"]);
  const licht = volg(b, A, [blad("a", { g_d: "0,05" })]);
  gelijk("lichter dan de vaste lagen: de som klopt toch", som(licht.belastingen.vloerenDaken[0]), 0.05);
  gelijk("daarna is er niets meer te doen", trekGelijk(g.belastingen, [blad("a", { g_d: "0.85", t: "214", q_v: "2.5", α: "30", h_geb: "9" })], "nl"), null);
  gelijk("een veld dat zelf uit een ander blad komt, blijft zoals het is", volg(b, A, [blad("a", { g_d: "#4.g" })]), null);
}

console.log("Hoofdstuk 5 wijzigt");
{
  const zwaar = { ...b, vloerenDaken: [{ ...b.vloerenDaken[0], lagen: [b.vloerenDaken[0].lagen[0], { ...b.vloerenDaken[0].lagen[1], p: "0,90" }] }], wanden: [{ ...b.wanden[0], lagen: [{ ...b.wanden[0].lagen[0], rho: "20,0" }] }] };
  const g = trekGelijk(zwaar, A, "nl", { belastingen: b, bladen: A });
  gelijk("de som gaat naar het blad", g.waarden, { a: { g_d: "1", "ρ_m": "20" } });
  gelijk("en 5.5 blijft zoals getypt", g.belastingen === zwaar, true);
}

console.log("Meer onderdelen in één rapport");
{
  const twee = [blad("a"), blad("b", { t: "214", h_geb: "9" })];
  const s = maak([{ rapport: MODULE, bladId: "a", naam: "Aanbouw" }, { rapport: MODULE, bladId: "b", naam: "Doorbraak" }], twee).belastingen;
  gelijk("hetzelfde dak staat er één keer, met beide bladen", [s.vloerenDaken.length, s.vloerenDaken[0].uit.map((u) => u.blad)], [1, ["a", "b"]]);
  gelijk("elke muur houdt zijn eigen dikte en naam", s.wanden.map((w) => [w.naam, w.lagen[0].d]), [["Muur", "0,100"], ["Muur, Doorbraak", "0,214"]]);
  gelijk("de klassen één keer, de hoogste hoogte telt", [s.klassen.length, s.wind.gebouwhoogte], [2, "9"]);
  const g = trekGelijk(s, [blad("a", { g_d: "0.7" }), twee[1]], "nl", { belastingen: s, bladen: twee });
  gelijk("een ander dak in het ene blad geldt ook voor het andere", [g.waarden, som(g.belastingen.vloerenDaken[0])], [{ b: { g_d: "0.7" } }, 0.7]);
  gelijk("de zwaarste gevolgklasse telt", moduleRapportenSamen([MODULE, { ...MODULE, gevolgklasse: "2" }]).gevolgklasse, "2");
}

console.log("Een opbouw bij een keuze");
{
  const M = { ...MODULE, opbouwen: [MODULE.opbouwen[0],
    { groep: "wanden", naam: T("Spouwmuur"), veld: "g_w", als: "wand=1", lagen: [{ naam: T("steen"), p: "3,50" }] },
    { groep: "wanden", naam: T("Houtskelet"), veld: "g_hsb", als: "wand=2", lagen: [{ naam: T("hout"), p: "0,60" }] }] };
  const B2 = `${BRON}@select wand "Gevel"\n  spouwmuur = 1\n  houtskelet = 2\n@end\ng_w = ?{3.5}*(kN/m^2)', a\ng_hsb = ?{0.6}*(kN/m^2)', b\n`;
  const eerst = [blad("a", {}, B2)];
  const s = maak([{ rapport: M, bladId: "a" }], eerst).belastingen;
  gelijk("de eerste keuze telt zonder invoer", [s.wanden.map((o) => o.naam), s.slapend.length], [["Spouwmuur"], 1]);
  const g = trekGelijk(s, [blad("a", { wand: "2", g_hsb: "0.8" }, B2)], "nl", { belastingen: s, bladen: eerst }).belastingen;
  gelijk("een andere keuze wisselt de opbouw, met de last uit het blad", [g.wanden.map((o) => [o.naam, som(o)]), g.slapend[0].opbouw.naam], [[["Houtskelet", 0.8]], "Spouwmuur"]);
  const terug = trekGelijk(g, eerst, "nl", { belastingen: g, bladen: [blad("a", { wand: "2" }, B2)] }).belastingen;
  gelijk("en terug", terug.wanden.map((o) => [o.naam, som(o)]), [["Spouwmuur", 3.5]]);
  const TWEE = { ...M, klassen: [{ categorie: "H-dak", symbool: "q_k2", dakhelling: "45", als: "wand=1|2 & dak=3" }] };
  const tw = (waarden) => trekGelijk(maak([{ rapport: TWEE, bladId: "a" }], [blad("a", {}, B2)]).belastingen, [blad("a", waarden, B2)], "nl")?.belastingen.klassen.length ?? 1;
  gelijk("een voorwaarde uit twee keuzes: allebei moeten kloppen", [tw({ wand: "2", dak: "3" }), tw({ wand: "2", dak: "1" })], [1, 0]);
  const K = { ...M, klassen: [{ categorie: "H-dak", symbool: "q_k2", dakhelling: "0", als: "wand=1" }, { categorie: "H-dak", symbool: "q_k2", dakhelling: "@α", als: "wand=2" }] };
  const kl = maak([{ rapport: K, bladId: "a" }], [blad("a", { α: "30" }, B2)]).belastingen;
  const kap = trekGelijk(kl, [blad("a", { α: "30", wand: "2" }, B2)], "nl").belastingen;
  gelijk("een klasse bij een keuze: 0° of de helling uit het blad", [kl.klassen.map((k) => k.dakhelling), kap.klassen.map((k) => k.dakhelling)], [["0"], ["30"]]);
  meld(isDeepStrictEqual(normaliseerRapport(JSON.parse(JSON.stringify({ ...r, belastingen: metSymbolen(kap) })), standaardRapport("01-01-2027", {}, "nl")).belastingen, metSymbolen(kap)), "de slapende klasse staat in het bestand");
  meld(isDeepStrictEqual(normaliseerRapport(JSON.parse(JSON.stringify({ ...r, belastingen: metSymbolen(s) })), standaardRapport("01-01-2027", {}, "nl")).belastingen, metSymbolen(s)), "ook de slapende staat in het bestand");
}

console.log("Bewaren");
meld(isDeepStrictEqual(normaliseerRapport(JSON.parse(JSON.stringify(r)), standaardRapport("01-01-2027", {}, "nl")).belastingen, metSymbolen(b)), "de koppelingen staan in het bestand");
gelijk("een opbouw zonder koppeling verandert niet", metSom({ soort: "gevel", naam: "x", lagen: [] }, 3, "nl"), { soort: "gevel", naam: "x", lagen: [] });

console.log("De ingebouwde rapporten");
for (const [id, m] of Object.entries(ingebouwdeRapporten)) {
  const top = ingebouwdeComponenten[id].delen[0];
  const bl = [{ id: "t", source: top.blad, waarden: top.waarden ?? {} }];
  const x = maak([{ rapport: m, bladId: "t" }], bl).belastingen;
  meld(moduleRapportFout(m) === null && x.vloerenDaken.every((o) => som(o) > 0) && x.klassen.every((k) => Number.isFinite(klasseQk(k))), `${id}: elke opbouw heeft een som en elke klasse een q_k`, JSON.stringify(x.klassen));
}

console.log("\nTeksten die de keuzes volgen");
{
  const KEUZE = `"Aanbouw\n@select fundering "Fundering"\n  op palen = 2\n  op staal = 1\n@end\n`;
  const mod = { titel: T("Aanbouw"), bestaand: true, teksten: { wijziging: T("Algemeen.\n[fundering=1] Op staal.\n[fundering=2] Op palen."), inleiding: T("Vast.") } };
  const begin = vulRapport(standaardRapport("01-01-2027", {}, "nl"), mod, [{ rapport: mod, bladId: "a" }]);
  const palen = trekTekstenGelijk(begin, [blad("a", {}, KEUZE)]);
  gelijk("zonder invoer de eerste keuze", palen.teksten.wijziging, "Algemeen.\nOp palen.");
  const staal = trekTekstenGelijk(palen, [blad("a", { fundering: "1" }, KEUZE)]);
  gelijk("een andere keuze geeft de andere regel", staal.teksten.wijziging, "Algemeen.\nOp staal.");
  gelijk("een tekst zonder keuze blijft gewoon tekst", [staal.teksten.inleiding, staal.tekstBron.inleiding], ["Vast.", undefined]);
  const eigen = { ...staal, teksten: { ...staal.teksten, wijziging: "Zelf geschreven." } };
  gelijk("een eigen tekst blijft staan", trekTekstenGelijk(eigen, [blad("a", {}, KEUZE)]).teksten.wijziging, "Zelf geschreven.");
  const terug = normaliseerRapport(JSON.parse(JSON.stringify(staal)), "01-01-2027", {});
  gelijk("na opslaan en openen volgt hij nog", trekTekstenGelijk(terug, [blad("a", {}, KEUZE)]).teksten.wijziging, "Algemeen.\nOp palen.");
  gelijk("een verbouwing begint zonder archiefgegevens", begin.uitgangspunten.bestaand.berekeningBeschikbaar, "Nee");
}

console.log("\nDe tekst op een gekleurde tabelkop");
gelijk("de standaardhuisstijl: wit op groen", huisstijlVariabelen(STANDAARD_HUISSTIJL)["--rpa-op-accent"], "#ffffff");
gelijk("op een lichte kleur blijft de hoofdkleur", leesbaarOp("#dbeafe", "#1f3a5f"), "#1f3a5f");

console.log(fouten ? `\n${fouten} fout(en).` : "\nHoofdstuk 5 en de bladen lopen gelijk.");
process.exit(fouten ? 1 : 0);
