/**
 * Controle van het ontwerp in het scherm Model (packages/desktop/src/model/ontwerp.ts): welke
 * onderdelen er staan, wanneer het geheel voldoet, wanneer de maten opnieuw gekozen worden en
 * waar een gesleepte maat op springt. Zie docs/parametrisch-model.md.
 *
 * Draaien:  node scripts/check-ontwerp.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { geheelVan, maakPassend, ontwerpRijen, ontwerpSleutel, oordeelVan, opStap, SLEEP_FIJN, SLEEP_STAP, topVan } from "../packages/desktop/src/model/ontwerp.ts";
import { overigeVelden, modelVelden, veldenInGebruik } from "../packages/desktop/src/model/rekenModel.ts";

let fouten = 0;
const gelijk = (wat, kreeg, verwacht) => {
  const ok = JSON.stringify(kreeg) === JSON.stringify(verwacht);
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok ? "" : `  -> ${JSON.stringify(kreeg)} in plaats van ${JSON.stringify(verwacht)}`}`);
};

const blad = (ref, ouder, naam, source, waarden = {}) => ({ id: `b${ref}`, ref: String(ref), ...(ouder ? { ouder: String(ouder) } : {}), naam, source, waarden });
const BLADEN = [
  blad(1, 0, "Schuur", `L = ?{4}*(m)', lengte'\nb_f = ?{400}*(mm)', strook'\ng_d = ?{0.6}*(kN/m^2)', dak'`),
  blad(2, 1, "Dakbalk", `L = ?{4}*(m)', lengte'\nb = ?{71}*(mm)', breedte'\nh = ?{171}*(mm)', hoogte'\n//@maten b h = 46 146; 71 171; 71 196`, { L: "#1.L" }),
  blad(3, 2, "Toets dakbalk", `b = ?{71}*(mm)`, { b: "#2.b" }),
  blad(4, 1, "Strook", `b = ?{400}*(mm)', breedte'\n//@maten b = 300; 400; 500`, { b: "#1.b_f" }),
  blad(5, 1, "Oplegging", `F = ?{4}*(kN)`),
  blad(6, 5, "Toets oplegging", `F = ?{4}*(kN)`, { F: "#5.F" }),
  blad(7, 1, "3D-model", `L = ?{4}*(m)', lengte'\nx_0 = ?{0}*(m)', plaats'\n@3d\nmodel "Schuur"\n@end`, { L: "#1.L" }),
  blad(8, 0, "Los blad", `a = ?{1}`),
];
const [top] = BLADEN;
const met = (id, waarden) => BLADEN.map((b) => (b.id === id ? { ...b, waarden: { ...b.waarden, ...waarden } } : b));

console.log("De onderdelen");
gelijk("het bovenste blad bij het modelblad", topVan(BLADEN, BLADEN[6]).id, "b1");
gelijk("een los modelblad is zijn eigen top", topVan(BLADEN, BLADEN[7]).id, "b8");
gelijk("elk onderdeel één rij, met zijn toetsblad erbij; het modelblad en andere berekeningen niet",
  ontwerpRijen(BLADEN, top).map((r) => [r.naam, r.toetsen, r.kiesbaar]),
  [["Dakbalk", ["b2", "b3"], true], ["Strook", ["b4"], true], ["Oplegging", ["b5", "b6"], false]]);
const maten = modelVelden(BLADEN, BLADEN[6]);
const KAP = '@select kap "Kap"\n  gordingen = 1\n  sporen = 2\n@end\n#if kap ≠ 2\n@select mat "Gording"\n  hout = 1\n  staal = 2\n@end\n#end if\nL = ?{4}*(m)';
gelijk("een keuze in een tak die niet meedoet, valt weg", [{}, { kap: "2" }].map((w) => [...veldenInGebruik(KAP, w, {})]), [["kap", "mat", "L"], ["kap", "L"]]);
gelijk("de maten van het model en de rest van de invoer overlappen niet", [maten.map((v) => v.veld.naam), overigeVelden(BLADEN, top, maten).map((v) => v.veld.naam)], [["L", "x_0"], ["b_f", "g_d"]]);

console.log("Het oordeel");
const t = (uc, voldoet = uc === null ? null : uc <= 1, rest = {}) => ({ uc, voldoet, ...rest });
gelijk("de hoogste UC van de toetsen telt", oordeelVan([t(0.4), t(0.9)]), { staat: "goed", uc: 0.9 });
gelijk("één afkeuring is genoeg", oordeelVan([t(0.4), t(0.8, false)]), { staat: "fout", uc: 0.8 });
gelijk("een UC boven 1 voldoet niet, ook zonder oordeel", oordeelVan([t(1.01, null)]), { staat: "fout", uc: 1.01 });
gelijk("een blad dat nog niet gerekend is: geen oordeel", oordeelVan([t(0.4), null]), { staat: "rekent", uc: null });
gelijk("zonder UC is er niets getoetst", oordeelVan([t(null)]), { staat: "open", uc: null });
gelijk("een toets die nog openstaat, is geen goedkeuring", oordeelVan([t(0.4), t(null, null, { nietGetoetst: true })]), { staat: "open", uc: 0.4 });
gelijk("een onderdeel dat vervalt, telt niet mee", oordeelVan([t(2, false, { vervalt: true })]), { staat: "vervalt", uc: null });
const g = (staat, uc) => ({ staat, uc });
gelijk("het geheel is goed als alles goed is, met de maatgevende rij", geheelVan([g("goed", 0.5), g("goed", 0.9), g("vervalt", null)]), { staat: "goed", uc: 0.9, maatgevend: 1 });
gelijk("een open toets houdt het geheel open", geheelVan([g("goed", 0.5), g("open", null)]).staat, "open");
gelijk("een afkeuring gaat voor op wat nog rekent", geheelVan([g("fout", 1.2), g("rekent", null)]).staat, "fout");
gelijk("zonder enige UC geen goedkeuring", geheelVan([g("vervalt", null)]).staat, "open");

console.log("Opnieuw maten kiezen");
const sleutel = (bladen, gegevens = { CC: "1" }) => ontwerpSleutel(bladen, bladen[0], gegevens);
const nu = sleutel(BLADEN);
gelijk("een andere maat van het geheel: opnieuw", sleutel(met("b1", { L: "5" })) === nu, false);
gelijk("een andere last: opnieuw", sleutel(met("b1", { g_d: "0.8" })) === nu, false);
gelijk("een andere gevolgklasse: opnieuw", sleutel(BLADEN, { CC: "2" }) === nu, false);
gelijk("een gekozen maat zelf: niet opnieuw", sleutel(met("b2", { b: "46", h: "146" })) === nu, true);
gelijk("een gekozen maat die in het bovenste blad staat: niet opnieuw", sleutel(met("b1", { b_f: "300" })) === nu, true);
gelijk("de plaats van het model: niet opnieuw", sleutel(met("b7", { x_0: "10" })) === nu, true);
gelijk("een ander blad van het project: niet opnieuw", sleutel(met("b8", { a: "2" })) === nu, true);

console.log("Slepen");
gelijk("op 5 cm", opStap(3.4712, SLEEP_STAP), 3.45);
gelijk("fijn op 1 cm", opStap(3.4712, SLEEP_FIJN), 3.47);
gelijk("nooit nul of kleiner", [opStap(-2, SLEEP_STAP), opStap(0.01, SLEEP_FIJN)], [0.05, 0.05]);

console.log("Passend maken");
const vast = (naam, waarde, eenheid = "m") => ({ bladId: "b1", waarde, veld: { naam, soort: "invoer", eenheid } });
const getal = (bladen, n) => Number(bladen[0].waarden[n]);
const start = met("b1", { B: "3", P: "4", H: "2.4" });
const velden = [vast("B", "3"), vast("P", "4"), vast("H", "2.4"), vast("t", "100", "mm")];
const kort = (w) => w?.map((x) => [x.veld.veld.naam, x.waarde]) ?? null;
gelijk("de pui wordt net smal genoeg, de rest blijft staan", kort(maakPassend(start, velden, (b) => getal(b, "P") <= 2.6 && getal(b, "B") === 3)), [["P", "2.6"]]);
gelijk("met één maat lukt het niet: twee tegelijk", kort(maakPassend(start, velden, (b) => getal(b, "P") <= 3.3 && getal(b, "H") <= 2)), [["P", "3.2"], ["H", "1.9"]]);
gelijk("past het nooit, dan verandert er niets", maakPassend(start, velden, () => false), null);

console.log(fouten ? `\n${fouten} fout(en)` : "\nAlles goed");
process.exit(fouten ? 1 : 0);
