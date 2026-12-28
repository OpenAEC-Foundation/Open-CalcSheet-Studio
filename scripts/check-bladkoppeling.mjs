/**
 * Controlescript voor het koppelen van een invoerveld aan een uitkomst van een ander
 * rekenblad (invoer/InvoerPaneel.tsx, rekenen/bladUitkomsten.ts, docs/rekentaal.md).
 *
 *   1. De kern: een veld met `#1.L` neemt de waarde over, omgerekend naar zijn eenheid, en
 *      draagt de herkomst (`koppeling.bron`, `koppeling.waarde`).
 *   2. Niet gevonden: een melding, geen fout; het veld rekent met zijn standaardwaarde en het
 *      blad houdt zijn oordeel.
 *   3. De uitkomsten van een blad voor de kiezer: elke getoonde waarde met haar eenheid, ook
 *      de invoervelden; geen matrix en geen namen van de kern.
 *   4. Past de eenheid bij het veld: 12,5 m in een veld in mm is 12500, een oppervlak niet,
 *      een getal zonder eenheid alleen in een veld zonder eenheid.
 *   5. Welke bladen de kiezer toont: geen spreadsheet, geen tekstblad, en geen blad dat (via
 *      via) naar het eigen blad verwijst.
 *
 * Draaien:  node scripts/check-bladkoppeling.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { parse, evaluate, evaluateMetScope, verwijzingNaam } from "../packages/core/dist/index.js";

const { uitkomstenVan, inVeldEenheid, isKoppelBron, verwijstNaar } = await import("../packages/desktop/src/rekenen/bladUitkomsten.ts");
const { leesResultaat, knopen } = await import("../packages/desktop/src/components/calc/bladLezen.ts");

let fouten = 0;
let getest = 0;
const waar = (wat, ok, detail = "") => {
  getest++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK    " : "FOUT  "} ${wat}${ok || !detail ? "" : ` — ${detail}`}`);
};

const BAK = `"Bak

L_0 = ?{12}*(m)
B_0 = ?{7}*(m)
L = L_0 + 2*0.25 m
B = B_0 + 2*0.25 m
A = L*B to m^2
n = 4
M = [1; 2 | 3; 4]
`;
const LIGGER = `"Ligger

l = ?{5000}*(mm)
k = ?{2}
M = 10 kN/m*l^2/8 to kN*m
UC_max = M/(100 kN*m)
`;

const veld = (nodes, naam) => [...knopen(nodes)].find((n) => n.type === "input-prompt" && n.name === naam);

console.log("1. De kern: herkomst en omrekenen");
{
  // De waarde zoals de app hem van blad 1 in de scope zet: een grootheid met eenheid.
  const L = evaluateMetScope(parse("L = 12.5 m"), {}, {}).scope.L;
  const scope = { [verwijzingNaam("1", "L")]: L };
  const nodes = evaluate(parse(LIGGER), { l: "#1.L" }, scope);
  const v = veld(nodes, "l");
  waar("het veld draagt de herkomst #1.L", v?.koppeling?.bron === "#1.L", JSON.stringify(v?.koppeling));
  waar("de waarde is omgerekend naar mm: 12500 mm", /^12500\s*mm$/.test(v?.koppeling?.waarde ?? ""), v?.koppeling?.waarde);
  waar("geen fout en geen melding", v?.koppeling?.fout === undefined && v?.koppeling?.melding === undefined);
  const M = [...knopen(nodes)].find((n) => n.type === "assignment" && n.name === "M");
  // 10 kN/m · 12,5² m² / 8 = 195,3125 kNm
  waar("M rekent met 12,5 m: 195,3 kNm", Math.abs((M?.waarde ?? 0) - 195.3125) < 1e-6, String(M?.waarde));
}

console.log("2. Niet gevonden: melding, standaardwaarde, oordeel blijft");
{
  const nodes = evaluate(parse(LIGGER), { l: "#1.X" }, {});
  const v = veld(nodes, "l");
  waar("een melding", typeof v?.koppeling?.melding === "string" && v.koppeling.melding.includes("#1.X"), JSON.stringify(v?.koppeling));
  waar("geen fout (die maakt het blad niet getoetst)", v?.koppeling?.fout === undefined);
  const M = [...knopen(nodes)].find((n) => n.type === "assignment" && n.name === "M");
  // Standaardwaarde 5000 mm: 10 · 25 / 8 = 31,25 kNm
  waar("het veld rekent met de standaardwaarde: M = 31,25 kNm", Math.abs((M?.waarde ?? 0) - 31.25) < 1e-6, String(M?.waarde));
  const r = leesResultaat(nodes, "Ligger");
  waar("het blad houdt zijn oordeel", r.nietGetoetst !== true && r.uc !== null, JSON.stringify(r));
}

{
  const slot = (zin) => leesResultaat(evaluate(parse(`UC_max = 0.76\n'<b>Maatgevende UC = 'UC_max'</b> ${zin}\n`), {}, {}), "Blad");
  const half = slot("≤ 1,0, maar het blad is niet volledig getoetst: zie de tabel.");
  waar("niet volledig getoetst is geen afkeuring en geen goedkeuring", half.voldoet === null && half.nietGetoetst === true && half.uc === 0.76, JSON.stringify(half));
  waar("voldoet niet gaat voor", slot("maar niet volledig getoetst → voldoet niet").voldoet === false);
  waar("voldoet blijft voldoet", slot("≤ 1,0 → voldoet").voldoet === true);
}

console.log("3. De uitkomsten van een blad");
const bak = { id: "a", ref: "1", naam: "Bak", templateId: "leeg", source: BAK, waarden: {} };
const ligger = { id: "b", ref: "2", naam: "Ligger", templateId: "leeg", source: LIGGER, waarden: { l: "#1.L" } };
const alle = [bak, ligger];
const uit = uitkomstenVan(bak, alle, {});
const per = Object.fromEntries(uit.map((u) => [u.naam, u]));
waar("L_0, B_0, L, B, A en n, in die volgorde", uit.map((u) => u.naam).join(",") === "L_0,B_0,L,B,A,n", uit.map((u) => u.naam).join(","));
waar("L = 12,5 m", per.L?.waarde === 12.5 && per.L?.eenheid === "m", JSON.stringify(per.L));
waar("A = 93,75 m², in m^2", Math.abs((per.A?.waarde ?? 0) - 93.75) < 1e-9 && per.A?.eenheid === "m^2", JSON.stringify(per.A));
waar("L_0 is een invoerveld", per.L_0?.invoer === true && per.L?.invoer === false);
waar("geen matrix", per.M === undefined);
waar("met andere invoer: L_0 = 20 geeft L = 20,5 m", uitkomstenVan({ ...bak, waarden: { L_0: "20" } }, alle, {}).find((u) => u.naam === "L")?.waarde === 20.5);
const vanLigger = uitkomstenVan(ligger, alle, {});
waar("een blad met een verwijzing rekent die eerst: M van Ligger = 195,3 kNm", Math.abs((vanLigger.find((u) => u.naam === "M")?.waarde ?? 0) - 195.3) < 0.1, JSON.stringify(vanLigger));
waar("geen namen van de kern (ref__…) als uitkomst", !vanLigger.some((u) => u.naam.startsWith("ref__")));

console.log("4. Past de eenheid");
waar("12,5 m in een veld in mm: 12500", inVeldEenheid(per.L, "mm") === "12500", inVeldEenheid(per.L, "mm"));
waar("een oppervlak past niet in een veld in mm", inVeldEenheid(per.A, "mm") === null);
waar("een oppervlak in een veld in cm^2: 937500", inVeldEenheid(per.A, "cm^2") === "937500", inVeldEenheid(per.A, "cm^2"));
waar("een getal zonder eenheid past niet in een veld in mm", inVeldEenheid(per.n, "mm") === null);
waar("een getal zonder eenheid past in een veld zonder eenheid", inVeldEenheid(per.n, "") === "4");
waar("een lengte past niet in een veld zonder eenheid", inVeldEenheid(per.L, "") === null);

console.log("5. Welke bladen de kiezer toont");
waar("een rekenblad met kenmerk wel", isKoppelBron(bak));
waar("zonder kenmerk niet", !isKoppelBron({ ...bak, ref: undefined }));
waar("een leeg blad niet", !isKoppelBron({ ...bak, source: "  " }));
waar("een spreadsheet-blad niet", !isKoppelBron({ ...bak, templateId: "spreadsheet" }));
waar("Ligger verwijst naar Bak: een koppeling van Bak naar Ligger zou een kring zijn", verwijstNaar(ligger, "1", alle));
waar("Bak verwijst niet naar Ligger", !verwijstNaar(bak, "2", alle));
const derde = { id: "c", ref: "3", naam: "Derde", templateId: "leeg", source: `"Derde\n\nx = ?{1}*(m)\n`, waarden: { x: "#2.M" } };
waar("via via: Derde → Ligger → Bak", verwijstNaar(derde, "1", [...alle, derde]));

console.log(`\n${getest - fouten}/${getest} geslaagd`);
process.exit(fouten ? 1 : 0);
