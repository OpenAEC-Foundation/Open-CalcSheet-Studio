/**
 * Het eisenblad: store/eisenBlad.ts, rekenen/eisUitkomsten.ts en het projectbestand.
 *
 * Wat er moet gelden:
 *   - een eis met een grens toetst de genoemde uitkomst van zijn rekenblad: kleiner of gelijk,
 *     groter of gelijk, gelijk (binnen de afronding van een getypt getal);
 *   - "UC" als uitkomst is de maatgevende unity check van het blad;
 *   - "blad voldoet" neemt het oordeel van het blad over;
 *   - een eis zonder blad, zonder uitkomst of zonder grens staat open, met de reden; een blad
 *     dat weg is ook. Een blad dat niet rekent of de naam niet kent: niet getoetst;
 *   - de lijst voldoet pas als elke eis voldoet, en voldoet niet zodra er één niet voldoet;
 *   - de lijst rekent mee: een andere invoer in het rekenblad geeft een ander oordeel;
 *   - een grens met een komma is een getal; tekst is dat niet;
 *   - de lijst gaat mee in het projectbestand (openaec::calcsheet::blad::eisen, soort eisen) en terug, en
 *     wat geen eis is valt bij het lezen weg;
 *   - een eisenblad is een los blad: geen rekentekst, geen invoer;
 *   - een rekenblad weet welke eisen het aantoont, uit alle eisenbladen van het project;
 *   - de eenheid van een eis rekent mee: de waarde uit het blad wordt ernaar omgerekend, en een
 *     eenheid die niet past geeft "niet getoetst";
 *   - de tools requirements_* en requirement_* maken, lezen en wijzigen de lijst via de
 *     store-acties, weigeren wat niet klopt en doen in de alleen-lezenstand niets.
 *
 * Draaien:  node scripts/check-eisen.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import {
  EISEN_BLAD, getalVan, isEisenBlad, leesEisenLijst, lijstOordeel, nieuweEis, telOordelen, toetsEis,
} from "../packages/desktop/src/store/eisenBlad.ts";
import { isLosBlad } from "../packages/desktop/src/store/spreadsheetBlad.ts";
import { bladUitkomst, eisenBijBlad, toetsLijst } from "../packages/desktop/src/rekenen/eisUitkomsten.ts";
import { bouwProjectBestand, leesProjectBestand, PROJECT_FORMAAT_VERSIE } from "../packages/desktop/src/store/projectBestand.ts";
import { legeGegevens } from "../packages/desktop/src/store/projectGegevens.ts";
import { bladSoort, geenPdfBlad } from "../packages/desktop/src/mcp/tools/hulp.ts";
import { MCP_TOOLS } from "../packages/desktop/src/mcp/tools.ts";
import { voerToolUit } from "../packages/desktop/src/mcp/uitvoeren.ts";
import { maakApp, maakContext } from "./lib/mcpproef.mjs";

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};
const gelijk = (wat, a, b) => meld(JSON.stringify(a) === JSON.stringify(b), wat, `${JSON.stringify(a)} in plaats van ${JSON.stringify(b)}`);

const eis = (deel) => ({ id: "e1", code: "", tekst: "", bron: "", blad: "a", grootheid: "", vergelijking: "<=", grens: "", eenheid: "", ...deel });

console.log("Getallen");
gelijk("komma en punt", [getalVan("0,004"), getalVan("1.5"), getalVan(" 12 "), getalVan("1e-3"), getalVan("-2,5")], [0.004, 1.5, 12, 0.001, -2.5]);
meld([getalVan(""), getalVan("L/250"), getalVan("1,2,3"), getalVan("12 mm")].every(Number.isNaN), "leeg, een formule of een getal met eenheid is geen grens");

console.log("\nEén eis, met een uitkomst die vaststaat");
const vast = { uc: 0.8, voldoet: true, getallen: { w: 12.5, R: 300, nul: 0 } };
const van = (u) => (id) => (id === "a" ? u : undefined);
gelijk("kleiner of gelijk: voldoet", toetsEis(eis({ grootheid: "w", grens: "20" }), van(vast)), { oordeel: "voldoet", waarde: 12.5 });
gelijk("kleiner of gelijk: voldoet niet", toetsEis(eis({ grootheid: "w", grens: "10" }), van(vast)), { oordeel: "voldoetNiet", waarde: 12.5 });
gelijk("precies op de grens voldoet", toetsEis(eis({ grootheid: "w", grens: "12,5" }), van(vast)).oordeel, "voldoet");
gelijk("groter of gelijk: voldoet", toetsEis(eis({ grootheid: "R", vergelijking: ">=", grens: "250" }), van(vast)).oordeel, "voldoet");
gelijk("groter of gelijk: voldoet niet", toetsEis(eis({ grootheid: "R", vergelijking: ">=", grens: "350" }), van(vast)).oordeel, "voldoetNiet");
gelijk("gelijk: binnen de afronding", toetsEis(eis({ grootheid: "R", vergelijking: "=", grens: "300.0000001" }), van(vast)).oordeel, "voldoet");
gelijk("gelijk: anders niet", toetsEis(eis({ grootheid: "R", vergelijking: "=", grens: "301" }), van(vast)).oordeel, "voldoetNiet");
gelijk("een uitkomst van nul is een waarde", toetsEis(eis({ grootheid: "nul", grens: "0" }), van(vast)), { oordeel: "voldoet", waarde: 0 });
gelijk("UC is de unity check van het blad", toetsEis(eis({ grootheid: "UC", grens: "1" }), van(vast)), { oordeel: "voldoet", waarde: 0.8 });
gelijk("UC boven de grens", toetsEis(eis({ grootheid: "UC", grens: "0,75" }), van(vast)).oordeel, "voldoetNiet");
gelijk("blad voldoet: het oordeel van het blad", toetsEis(eis({ vergelijking: "voldoet" }), van(vast)), { oordeel: "voldoet", waarde: 0.8 });
gelijk("blad voldoet niet", toetsEis(eis({ vergelijking: "voldoet" }), van({ ...vast, uc: 1.2, voldoet: false })), { oordeel: "voldoetNiet", waarde: 1.2 });

console.log("\nOpen en niet getoetst, met de reden");
gelijk("geen blad", toetsEis(eis({ blad: "" }), van(vast)), { oordeel: "open", waarde: null, reden: "geenBlad" });
gelijk("het blad is weg", toetsEis(eis({ blad: "weg", grootheid: "w", grens: "1" }), van(vast)), { oordeel: "open", waarde: null, reden: "bladWeg" });
gelijk("geen uitkomst gekozen", toetsEis(eis({ grens: "1" }), van(vast)), { oordeel: "open", waarde: null, reden: "geenGrootheid" });
gelijk("geen grens: de waarde staat er wel", toetsEis(eis({ grootheid: "w" }), van(vast)), { oordeel: "open", waarde: 12.5, reden: "geenGrens" });
gelijk("een naam die het blad niet kent", toetsEis(eis({ grootheid: "x", grens: "1" }), van(vast)), { oordeel: "nietGetoetst", waarde: null, reden: "onbekend" });
gelijk("het blad rekent niet", toetsEis(eis({ grootheid: "w", grens: "1" }), van({ uc: null, voldoet: null, getallen: {}, fout: "kapot" })), { oordeel: "nietGetoetst", waarde: null, reden: "rekenfout" });
gelijk("een blad zonder oordeel", toetsEis(eis({ vergelijking: "voldoet" }), van({ uc: null, voldoet: null, getallen: {} })), { oordeel: "nietGetoetst", waarde: null, reden: "geenOordeel" });
gelijk("een blad zonder maatgevende UC maar met een uitkomst UC: die telt", toetsEis(eis({ grootheid: "UC", grens: "1" }), van({ uc: null, voldoet: null, getallen: { UC: 0.4 } })), { oordeel: "voldoet", waarde: 0.4 });
gelijk("een blad zonder UC", toetsEis(eis({ grootheid: "UC", grens: "1" }), van({ uc: null, voldoet: null, getallen: {} })).reden, "geenOordeel");
gelijk("een blad dat zelf niet getoetst is", toetsEis(eis({ vergelijking: "voldoet" }), van({ ...vast, nietGetoetst: true })).reden, "bladNietGetoetst");

console.log("\nDe lijst als geheel");
const u = (oordeel) => ({ oordeel, waarde: null });
gelijk("een lege lijst heeft geen oordeel", lijstOordeel([]), null);
gelijk("alles voldoet", lijstOordeel([u("voldoet"), u("voldoet")]), "voldoet");
gelijk("één voldoet niet", lijstOordeel([u("voldoet"), u("open"), u("voldoetNiet")]), "voldoetNiet");
gelijk("één open: nog niet rond", lijstOordeel([u("voldoet"), u("open")]), "open");
gelijk("één niet getoetst", lijstOordeel([u("voldoet"), u("open"), u("nietGetoetst")]), "nietGetoetst");
gelijk("de telling", telOordelen([u("voldoet"), u("voldoet"), u("open"), u("voldoetNiet")]), { voldoet: 2, voldoetNiet: 1, nietGetoetst: 0, open: 1 });

console.log("\nMet echte rekenbladen");
/** Een ligger: doorbuiging en moment uit de overspanning, met een unity check. */
const LIGGER = `"Ligger — proef
L = ?{6}*m
q = ?{8}*(kN/m)
M_Ed = q*L^2/8
M_Rd = 50*kN*m
UC_max = M_Ed/M_Rd
`;
const ligger = { id: "a", ref: "1", naam: "Ligger", templateId: "leeg", source: LIGGER, waarden: {}, elementen: [] };
const kapot = { id: "k", ref: "2", naam: "Kapot", templateId: "leeg", source: "x = onbekend_ding*3\n", waarden: {}, elementen: [] };
const gegevens = legeGegevens();
const ua = bladUitkomst(ligger, gegevens, [ligger, kapot]);
meld(ua.fout === undefined && Math.abs((ua.uc ?? 0) - 0.72) < 1e-9 && ua.voldoet === true, "het rekenblad geeft zijn UC en oordeel", JSON.stringify({ uc: ua.uc, voldoet: ua.voldoet, fout: ua.fout }));
const namen = Object.keys(ua.getallen);
meld(namen.includes("M_Ed") && namen.includes("M_Rd"), "en zijn uitkomsten op naam", namen.join(","));
meld(bladUitkomst(ligger, gegevens, [ligger, kapot]) === ua, "een blad dat niet veranderde rekent niet opnieuw");

const mEd = ua.getallen.M_Ed;
const lijst = {
  eisen: [
    eis({ id: "e1", code: "E-001", tekst: "Het moment blijft onder de weerstand", grootheid: "UC", grens: "1,0" }),
    eis({ id: "e2", code: "E-002", grootheid: "M_Ed", grens: String(mEd * 0.9) }),
    eis({ id: "e3", code: "E-003", vergelijking: "voldoet" }),
    eis({ id: "e4", code: "E-004", blad: "k", grootheid: "x", grens: "1" }),
    eis({ id: "e5", code: "E-005", blad: "" }),
  ],
};
const uit = toetsLijst(lijst, gegevens, [ligger, kapot]);
gelijk("per eis het oordeel", uit.map((x) => x.oordeel), ["voldoet", "voldoetNiet", "voldoet", "nietGetoetst", "open"]);
gelijk("de lijst voldoet niet", lijstOordeel(uit), "voldoetNiet");
const zwaarder = { ...ligger, waarden: { q: "12" } };
const uit2 = toetsLijst(lijst, gegevens, [zwaarder, kapot]);
gelijk("een zwaardere last: de UC-eis en het blad voldoen niet meer", [uit2[0].oordeel, uit2[2].oordeel], ["voldoetNiet", "voldoetNiet"]);
meld(Math.abs(uit2[0].waarde - 1.08) < 1e-9, "met de nieuwe waarde", String(uit2[0].waarde));
const eisenblad = { id: "eis", naam: "Eisen", templateId: EISEN_BLAD, source: "", waarden: {}, elementen: [], eisen: lijst };
gelijk("een eis die naar een eisenblad wijst: geen oordeel", toetsLijst({ eisen: [eis({ blad: "eis", vergelijking: "voldoet" })] }, gegevens, [ligger, eisenblad])[0].reden, "geenOordeel");

console.log("\nEenheden");
{
  const met = { uc: null, voldoet: null, getallen: { N_Rd: 1410000, w: 15, M: 36, n: 4, sigma: 235 }, eenheden: { N_Rd: "N", w: "mm", M: "kN m", sigma: "N / mm^2" } };
  gelijk("zonder eenheid bij de eis: de waarde in de eenheid van het blad", toetsEis(eis({ grootheid: "N_Rd", vergelijking: ">=", grens: "1000000" }), van(met)), { oordeel: "voldoet", waarde: 1410000, eenheid: "N" });
  const inKn = toetsEis(eis({ grootheid: "N_Rd", vergelijking: ">=", grens: "1400", eenheid: "kN" }), van(met));
  meld(inKn.oordeel === "voldoet" && Math.abs(inKn.waarde - 1410) < 1e-9 && inKn.eenheid === "kN", "N naar kN: 1 410 000 N is 1 410 kN, en voldoet aan 1 400 kN", JSON.stringify(inKn));
  gelijk("zonder omrekenen zou dezelfde grens niet kloppen: 1 500 kN voldoet niet", toetsEis(eis({ grootheid: "N_Rd", vergelijking: ">=", grens: "1500", eenheid: "kN" }), van(met)).oordeel, "voldoetNiet");
  const inM = toetsEis(eis({ grootheid: "w", grens: "0,02", eenheid: "m" }), van(met));
  meld(inM.oordeel === "voldoet" && Math.abs(inM.waarde - 0.015) < 1e-12 && inM.eenheid === "m", "mm naar m", JSON.stringify(inM));
  gelijk("dezelfde eenheid anders geschreven: kNm is kN m", toetsEis(eis({ grootheid: "M", grens: "40", eenheid: "kNm" }), van(met)), { oordeel: "voldoet", waarde: 36, eenheid: "kN m" });
  const mpa = toetsEis(eis({ grootheid: "sigma", grens: "235", eenheid: "MPa" }), van(met));
  meld(mpa.oordeel === "voldoet" && Math.abs(mpa.waarde - 235) < 1e-9 && mpa.eenheid === "MPa", "N/mm² naar MPa", JSON.stringify(mpa));
  gelijk("N/mm² met een kwadraatteken geschreven", toetsEis(eis({ grootheid: "sigma", grens: "235", eenheid: "N/mm²" }), van(met)).oordeel, "voldoet");
  gelijk("een eenheid die niet past: niet getoetst, met de waarde van het blad", toetsEis(eis({ grootheid: "w", grens: "20", eenheid: "kN" }), van(met)), { oordeel: "nietGetoetst", waarde: 15, eenheid: "mm", reden: "eenheid" });
  gelijk("een eenheid die niet bestaat: ook niet getoetst", toetsEis(eis({ grootheid: "w", grens: "20", eenheid: "flurp" }), van(met)).reden, "eenheid");
  gelijk("een kaal getal met een eenheid bij de eis: de eenheid staat erbij, er wordt niets omgerekend", toetsEis(eis({ grootheid: "n", grens: "5", eenheid: "st" }), van(met)), { oordeel: "voldoet", waarde: 4, eenheid: "st" });
  gelijk("de UC heeft geen eenheid", toetsEis(eis({ grootheid: "UC", grens: "1" }), van({ ...vast, eenheden: { UC: "mm" } })), { oordeel: "voldoet", waarde: 0.8 });
  gelijk("zonder grens staat de omgerekende waarde er al", toetsEis(eis({ grootheid: "N_Rd", eenheid: "kN" }), van(met)).eenheid, "kN");

  const kolom = { id: "c", ref: "3", naam: "Kolom", templateId: "leeg", waarden: {}, elementen: [], source: "\"Kolom\nA = 6000*mm^2\nfy = 235*N/mm^2\nN_Rd = A*fy\nw = 5*mm + 0.01*m\n" };
  const uk = bladUitkomst(kolom, gegevens, [kolom]);
  gelijk("een echt blad geeft bij elke uitkomst zijn eenheid", [uk.eenheden.N_Rd, uk.eenheden.w, uk.getallen.N_Rd, uk.getallen.w], ["N", "mm", 1410000, 15]);
  const echt = toetsLijst({ eisen: [
    eis({ id: "e1", blad: "c", grootheid: "N_Rd", vergelijking: ">=", grens: "1400", eenheid: "kN" }),
    eis({ id: "e2", blad: "c", grootheid: "w", grens: "0,01", eenheid: "m" }),
  ] }, gegevens, [kolom]);
  gelijk("en de lijst toetst in de eenheid van de eis", echt.map((x) => [x.oordeel, Math.round(x.waarde * 1e6) / 1e6, x.eenheid]), [["voldoet", 1410, "kN"], ["voldoetNiet", 0.015, "m"]]);
}

console.log("\nDe eisen bij een rekenblad");
const tweede = { id: "eis2", naam: "Eisen bestek", templateId: EISEN_BLAD, source: "", waarden: {}, elementen: [], eisen: { eisen: [eis({ id: "e1", code: "B-01", grootheid: "M_Ed", grens: "10" }), eis({ id: "e2", code: "B-02", blad: "k", vergelijking: "voldoet" })] } };
const bij = eisenBijBlad("a", gegevens, [ligger, kapot, eisenblad, tweede]);
gelijk("uit elke lijst de eisen van dit blad, in volgorde", bij.map((b) => `${b.lijstNaam}:${b.eis.code}:${b.uitkomst.oordeel}`),
  ["Eisen:E-001:voldoet", "Eisen:E-002:voldoetNiet", "Eisen:E-003:voldoet", "Eisen bestek:B-01:voldoetNiet"]);
gelijk("een blad zonder eisen", eisenBijBlad("niemand", gegevens, [ligger, kapot, eisenblad, tweede]), []);
gelijk("het andere blad", eisenBijBlad("k", gegevens, [ligger, kapot, eisenblad, tweede]).map((b) => b.eis.code), ["E-004", "B-02"]);

console.log("\nDe bladsoort");
meld(isEisenBlad(eisenblad) && isLosBlad(eisenblad) && !isEisenBlad(ligger), "een eisenblad is een los blad");
gelijk("de API noemt het requirements", bladSoort(eisenblad), "requirements");
meld(geenPdfBlad(eisenblad) !== null && geenPdfBlad(ligger) === null, "het heeft geen rekentekst of invoer");
const nieuw = nieuweEis(lijst);
meld(nieuw.id === "e6" && nieuw.vergelijking === "<=" && nieuw.blad === "", "een nieuwe eis krijgt een vrij id", JSON.stringify(nieuw));

console.log("\nLezen");
gelijk("geen object: geen lijst", [leesEisenLijst(null), leesEisenLijst([]), leesEisenLijst({}), leesEisenLijst("x")], [undefined, undefined, undefined, undefined]);
const gelezen = leesEisenLijst({ eisen: [
  { id: "e1", code: "A", tekst: "t", bron: "b", blad: "a", grootheid: "w", vergelijking: ">=", grens: "1", eenheid: "mm" },
  "geen eis", null,
  { id: "e1", code: "B", vergelijking: "onzin", grens: 5 },
  { id: "<script>", code: "C" },
] });
gelijk("wat geen eis is valt weg", gelezen.eisen.length, 3);
gelijk("de eerste blijft zoals hij was", gelezen.eisen[0], { id: "e1", code: "A", tekst: "t", bron: "b", blad: "a", grootheid: "w", vergelijking: ">=", grens: "1", eenheid: "mm" });
meld(new Set(gelezen.eisen.map((e) => e.id)).size === 3 && gelezen.eisen.every((e) => /^[A-Za-z0-9_-]+$/.test(e.id)), "een dubbel of vreemd id krijgt een nieuw", gelezen.eisen.map((e) => e.id).join(","));
gelijk("een onbekende vergelijking wordt kleiner of gelijk; een grens die geen tekst is, is leeg", [gelezen.eisen[1].vergelijking, gelezen.eisen[1].grens], ["<=", ""]);

console.log("\nIn het projectbestand");
const bestand = bouwProjectBestand({ versie: PROJECT_FORMAAT_VERSIE, naam: "Proef", gegevens, exemplaren: [ligger, eisenblad] }, null);
meld(bestand.includes('"openaec::calcsheet::blad::eisen"'), "het attribuut openaec::calcsheet::blad::eisen staat erin");
meld(/"soort":\s*"eisen"/.test(bestand), "het blad heeft de soort eisen");
const terug = leesProjectBestand(bestand, "proef");
const terugBlad = terug.exemplaren.find((e) => e.templateId === EISEN_BLAD);
gelijk("opslaan en openen geeft dezelfde lijst", terugBlad?.eisen, lijst);
meld(terug.exemplaren.find((e) => e.id === "a")?.eisen === undefined, "een rekenblad krijgt geen lijst");
gelijk("en de lijst toetst na het openen hetzelfde", toetsLijst(terugBlad.eisen, terug.gegevens, terug.exemplaren).map((x) => x.oordeel).slice(0, 3), ["voldoet", "voldoetNiet", "voldoet"]);
const zonder = leesProjectBestand(bouwProjectBestand({ versie: PROJECT_FORMAAT_VERSIE, naam: "Proef", gegevens, exemplaren: [{ ...eisenblad, eisen: undefined }] }, null), "proef");
meld(isEisenBlad(zonder.exemplaren[0]) && zonder.exemplaren[0].eisen === undefined, "een eisenblad zonder lijst blijft een eisenblad");

console.log("\nDe tools (MCP en REST)");
{
  const app = maakApp();
  const ctx = () => maakContext(app.omgeving, { alleenLezen: false, gepauzeerd: false })();
  const tool = (naam) => MCP_TOOLS.find((t) => t.name === naam);
  const roep = (naam, args = {}) => voerToolUit(tool(naam), args, ctx());
  const NAMEN = ["requirements_add", "requirements_get", "requirements_for_sheet", "requirement_add", "requirement_update", "requirement_remove", "requirements_set"];
  meld(NAMEN.every((n) => tool(n)?.rest?.length >= 1), "de zeven tools bestaan, elk met een REST-route", NAMEN.filter((n) => !tool(n)).join());

  const blad = await roep("sheet_add", { name: "Ligger", source: LIGGER });
  const bladId = blad.data.id;
  const nieuwe = await roep("requirements_add", { name: "Eisen PvE" });
  const lijstId = nieuwe.data?.id;
  meld(nieuwe.ok && nieuwe.data.name === "Eisen PvE" && nieuwe.data.requirements.length === 0 && nieuwe.data.verdict === null, "requirements_add: een lege lijst, zonder oordeel", JSON.stringify(nieuwe));
  const soort = (await roep("sheets_list")).data.sheets.find((s) => s.id === lijstId)?.kind;
  gelijk("sheets_list noemt het requirements", soort, "requirements");

  const een = await roep("requirement_add", { id: lijstId, code: "E-001", text: "Moment onder de weerstand", source: "PvE 4.2", sheetId: bladId, result: "UC", comparison: "<=", limit: 1 });
  meld(een.ok && een.data.requirementId === "e1" && een.data.requirements[0].verdict === "met" && Math.abs(een.data.requirements[0].value - 0.72) < 1e-9 && een.data.requirements[0].sheetName === "Ligger",
    "requirement_add: gekoppeld aan de UC, voldoet, met de waarde", JSON.stringify(een.data));
  const twee = await roep("requirement_add", { id: lijstId, code: "E-002", sheetId: bladId, result: "M_Ed", limit: "30" });
  gelijk("een tweede eis die niet voldoet: de lijst voldoet niet", [twee.data.requirements[1].verdict, twee.data.verdict, twee.data.counts], ["notMet", "notMet", { total: 2, met: 1, notMet: 1, notChecked: 0, open: 0 }]);
  const drie = await roep("requirement_add", { id: lijstId, code: "E-003" });
  gelijk("een eis zonder blad staat open, met de reden", [drie.data.requirements[2].verdict, drie.data.requirements[2].reason], ["open", "noSheet"]);

  const bij = await roep("requirement_update", { id: lijstId, requirementId: "e2", limit: "40", unit: "kNm" });
  gelijk("requirement_update: een andere grens, de rest blijft", [bij.data.requirements[1].verdict, bij.data.requirements[1].limit, bij.data.requirements[1].unit, bij.data.requirements[1].code, bij.data.requirements[1].result], ["met", "40", "kNm", "E-002", "M_Ed"]);
  const zelf = await roep("requirement_update", { id: lijstId, requirementId: "e3", sheetId: bladId, comparison: "passes" });
  gelijk("comparison passes: het oordeel van het blad", [zelf.data.requirements[2].comparison, zelf.data.requirements[2].verdict, zelf.data.verdict], ["passes", "met", "met"]);

  await roep("sheet_set_input", { id: bladId, values: { q: 12 } });
  const zwaar = await roep("requirements_get", { id: lijstId });
  gelijk("requirements_get rekent mee met het blad", zwaar.data.requirements.map((r) => r.verdict), ["notMet", "notMet", "notMet"]);
  const voor = await roep("requirements_for_sheet", { id: bladId });
  gelijk("requirements_for_sheet: de eisen van dat blad, met hun lijst", voor.data.requirements.map((r) => `${r.listName}:${r.code}:${r.verdict}`), ["Eisen PvE:E-001:notMet", "Eisen PvE:E-002:notMet", "Eisen PvE:E-003:notMet"]);

  const fout1 = await roep("requirement_add", { id: lijstId, sheetId: "bestaat-niet" });
  const fout2 = await roep("requirement_add", { id: lijstId, sheetId: lijstId });
  const fout3 = await roep("requirement_update", { id: lijstId, requirementId: "e9", code: "x" });
  const fout4 = await roep("requirements_get", { id: bladId });
  const fout5 = await roep("requirement_add", { id: lijstId, comparison: "<" });
  gelijk("fouten: onbekend blad, een blad dat niet rekent, onbekende eis, geen eisenblad, onbekende vergelijking",
    [fout1, fout2, fout3, fout4, fout5].map((r) => (r.ok ? "ok" : r.code)), ["VALIDATION", "VALIDATION", "NOT_FOUND", "VALIDATION", "VALIDATION"]);
  gelijk("na een fout is de lijst niet veranderd", (await roep("requirements_get", { id: lijstId })).data.requirements.length, 3);

  const weg = await roep("requirement_remove", { id: lijstId, requirementId: "e1" });
  gelijk("requirement_remove", weg.data.requirements.map((r) => r.id), ["e2", "e3"]);
  const gezet = await roep("requirements_set", { id: lijstId, requirements: [
    { code: "N-1", text: "Nieuw", sheetId: bladId, result: "M_Rd", comparison: ">=", limit: 40 },
    { id: "e2", limit: "60" },
    { id: "e2", code: "dubbel" },
  ] });
  gelijk("requirements_set: de volgorde van de aanroep; een bestaand id houdt zijn velden, een dubbel of nieuw krijgt een eigen id",
    gezet.data.requirements.map((r) => [r.id, r.code, r.result, r.limit, r.verdict]),
    [["e3", "N-1", "M_Rd", "40", "met"], ["e2", "E-002", "M_Ed", "60", "met"], ["e4", "dubbel", "", "", "open"]]);
  const stappen = app.omgeving.stand().stappenTerug;
  const lees = await voerToolUit(tool("requirement_add"), { id: lijstId, code: "X" }, maakContext(app.omgeving, { alleenLezen: true, gepauzeerd: false })());
  meld(!lees.ok && app.omgeving.stand().stappenTerug === stappen, "alleen-lezen: geen wijziging", JSON.stringify(lees));
  meld((await voerToolUit(tool("requirements_get"), { id: lijstId }, maakContext(app.omgeving, { alleenLezen: true, gepauzeerd: false })())).ok, "maar lezen mag");
}

console.log(fouten === 0 ? "\nAlles in orde" : `\n${fouten} fout(en)`);
process.exit(fouten === 0 ? 0 : 1);
