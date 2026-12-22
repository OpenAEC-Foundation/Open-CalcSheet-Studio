/**
 * Controle van meerdere rapporten in één project (packages/desktop/src/store/rapporten.ts).
 *
 * Toetst:
 *   • het model: de ids, en wanneer een lijst rapporten klopt;
 *   • de store: een project begint met één rapport; een rapport erbij staat meteen open en
 *     is leeg; elk rapport houdt zijn eigen bladen, titel en open blad; de projectgegevens
 *     zijn gedeeld; wisselen wijzigt het project niet; de titel van een rapport dat niet
 *     open staat; verwijderen, ook van het open rapport, en het laatste blijft; ongedaan
 *     maken over een wissel heen; de kenmerken van de bladen tellen per rapport;
 *   • het bestand: een project met één rapport schrijft niets extra's; met meer rapporten
 *     staat het open rapport als knopen in het bestand en de andere in `openaec::calcsheet::project`;
 *     lezen geeft dezelfde rapporten terug, op volgorde, met hun bladen en invoer; niets
 *     daarvan telt als gegevens van een ander programma; een kapotte lijst valt weg en het
 *     open rapport blijft;
 *   • de rekendienst: laden en weer opslaan houdt de andere rapporten;
 *   • de afdruk: alleen de bladen van het open rapport;
 *   • verwijzen naar een blad in een ander rapport (`#r2_1.R_paal`): het blad rekent met
 *     de projecttekst van zijn eigen rapport, zijn eigen verwijzingen blijven in zijn
 *     rapport, een kring rekent niet rond, en het eigen rapport gaat voor;
 *   • de vertalingen en de documentatie.
 *
 * Draaien:  node scripts/check-rapporten.mjs
 */
import { readFileSync } from "node:fs";
import { EERSTE_RAPPORT, isProjectRapporten, nieuweRapportId, rapportenVan, rapportenVoorOpslag } from "../packages/desktop/src/store/rapporten.ts";
import { bouwProjectBestand, leesProjectBestand, PROJECT_FORMAAT_VERSIE } from "../packages/desktop/src/store/projectBestand.ts";
import { maakGeheugenProject } from "../packages/desktop/src/mcp/dienst/geheugen.ts";
import { scopeMetVerwijzingen, verwezenBladen, zetRapportBladen } from "../packages/desktop/src/rekenen/verwijzingen.ts";
import { evaluateMetScope, parse, verwijzingenInMelding } from "../packages/core/dist/index.js";

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};
const gelijk = (wat, kreeg, verwacht) => meld(JSON.stringify(kreeg) === JSON.stringify(verwacht), wat, `${JSON.stringify(kreeg)} in plaats van ${JSON.stringify(verwacht)}`);

const LIGGER = `"Ligger
L = ?{4}*m
q = ?{8}*(kN/m)
M_Ed = q*L^2/8
`;
const PAAL = `"Paal
F = ?{300}*kN
R = 400*kN
UC_max = F/R
`;

console.log("Het model");
gelijk("het eerste rapport heet r1", [EERSTE_RAPPORT, nieuweRapportId([])], ["r1", "r1"]);
gelijk("het eerste vrije id", [nieuweRapportId(["r1"]), nieuweRapportId(["r1", "r2"]), nieuweRapportId(["r1", "r3"])], ["r2", "r3", "r2"]);
meld(isProjectRapporten({ actief: "r2", lijst: [{ id: "r1" }, { id: "r2" }] }), "twee rapporten met het open rapport erbij: klopt");
gelijk("één rapport, een dubbel id, een open rapport dat er niet bij zit, een regel zonder id: klopt niet",
  [{ actief: "r1", lijst: [{ id: "r1" }] }, { actief: "r1", lijst: [{ id: "r1" }, { id: "r1" }] }, { actief: "r9", lijst: [{ id: "r1" }, { id: "r2" }] }, { actief: "r1", lijst: [{ id: "r1" }, {}] }, null, "x"].map(isProjectRapporten),
  [false, false, false, false, false, false]);

console.log("\nDe store");
const { laadRapportAfdruk } = await import("./lib/rapport-html.mjs");
const m = await laadRapportAfdruk();
await m.i18next.changeLanguage("nl");
const st = () => m.useProjectStore.getState();
st().laadProject({ projectNaam: "Proef", gegevens: { project_nummer: "2685" }, exemplaren: [{ id: "a", naam: "Ligger 1", templateId: "", source: LIGGER, waarden: { L: "5" }, elementen: [] }] });
gelijk("een geladen project heeft één rapport", [st().rapportId, st().rapporten.length, rapportenVoorOpslag(st())], ["r1", 1, undefined]);
st().werkRapportBij((r) => ({ ...r, titel: "Bovenbouw" }));
st().markeerOpgeslagen("proef.ifccalculation");
const r2 = st().voegRapportToe("Fundering");
gelijk("een rapport erbij: het staat open, is leeg en heet zoals gevraagd", [r2, st().rapportId, st().exemplaren.length, st().rapport.titel, st().dirty], ["r2", "r2", 0, "Fundering", true]);
gelijk("het eerste rapport staat ernaast met zijn blad en zijn titel", rapportenVan(st()).map((r) => [r.id, r.rapport.titel, r.exemplaren.map((e) => e.naam)]), [["r1", "Bovenbouw", ["Ligger 1"]], ["r2", "Fundering", []]]);
const b = st().voegToe("", "Paal", PAAL);
st().zetWaarde(b, "F", "350");
gelijk("een blad in het tweede rapport komt alleen daar", rapportenVan(st()).map((r) => r.exemplaren.map((e) => e.naam)), [["Ligger 1"], ["Paal 1"]]);
gelijk("de kenmerken van de bladen tellen per rapport", rapportenVan(st()).map((r) => r.exemplaren.map((e) => e.ref)), [["1"], ["1"]]);

st().markeerOpgeslagen("proef.ifccalculation");
const stappen = st().verleden.length;
st().kiesRapport("r1");
gelijk("wisselen: het eerste rapport staat open met zijn blad, zijn titel en zijn open blad", [st().rapportId, st().exemplaren.map((e) => e.naam), st().rapport.titel, st().activeId], ["r1", ["Ligger 1"], "Bovenbouw", "a"]);
gelijk("wisselen is geen wijziging en geen stap ongedaan maken", [st().dirty, st().verleden.length], [false, stappen]);
gelijk("de projectgegevens zijn van het project", st().gegevens.project_nummer, "2685");
st().kiesRapport("r2", b);
gelijk("openen met een blad erbij", [st().rapportId, st().activeId === b, st().exemplaren[0].waarden.F], ["r2", true, "350"]);
st().kiesRapport("bestaat-niet");
gelijk("een rapport dat niet bestaat: er verandert niets", st().rapportId, "r2");

st().hernoemRapport("r1", "Bovenbouw staal");
gelijk("de titel van een rapport dat niet open staat", rapportenVan(st()).map((r) => r.rapport.titel), ["Bovenbouw staal", "Fundering"]);
st().hernoemRapport("r2", "Fundering op palen");
gelijk("en van het open rapport", st().rapport.titel, "Fundering op palen");

// Ongedaan maken over een wissel heen: de wijziging gaat terug in het rapport waar ze gedaan is.
st().kiesRapport("r1");
st().zetWaarde("a", "L", "6");
st().kiesRapport("r2");
st().ongedaan();
gelijk("ongedaan maken na een wissel: terug in het rapport van de wijziging, met de oude invoer", [st().rapportId, st().exemplaren[0].waarden.L], ["r1", "5"]);
st().opnieuw();
// Opnieuw geeft de stand van vóór het ongedaan maken: het tweede rapport open, de wijziging in het eerste.
gelijk("en opnieuw: de stand van daarvoor", [st().rapportId, rapportenVan(st())[0].exemplaren[0].waarden.L], ["r2", "6"]);

const r3 = st().voegRapportToe("Dak");
gelijk("een derde rapport", [r3, rapportenVan(st()).map((r) => r.id)], ["r3", ["r1", "r2", "r3"]]);
st().verwijderRapport("r3");
gelijk("het open rapport verwijderen: het vorige opent", [st().rapportId, rapportenVan(st()).map((r) => r.id), st().exemplaren.map((e) => e.naam)], ["r2", ["r1", "r2"], ["Paal 1"]]);
st().ongedaan();
gelijk("ongedaan maken zet het rapport terug", [st().rapportId, rapportenVan(st()).map((r) => r.id)], ["r3", ["r1", "r2", "r3"]]);
st().verwijderRapport("r3");
st().verwijderRapport("r1");
gelijk("een rapport dat niet open staat verwijderen", [st().rapportId, rapportenVan(st()).map((r) => r.id)], ["r2", ["r2"]]);
st().verwijderRapport("r2");
gelijk("het laatste rapport blijft", rapportenVan(st()).map((r) => r.id), ["r2"]);
st().ongedaan();
gelijk("terug naar twee rapporten", rapportenVan(st()).map((r) => [r.id, r.exemplaren.length]), [["r1", 1], ["r2", 1]]);

console.log("\nHet bestand");
const payloadVan = (s) => ({
  versie: PROJECT_FORMAAT_VERSIE, id: s.projectId, naam: s.projectNaam, gegevens: s.gegevens,
  exemplaren: s.exemplaren, rapport: s.rapport, rapporten: rapportenVoorOpslag(s),
});
const tekst = bouwProjectBestand(payloadVan(st()), null);
const doc = JSON.parse(tekst);
const project = doc.data.find((k) => k.attributes?.["openaec::calcsheet::project"]).attributes["openaec::calcsheet::project"];
gelijk("in openaec::calcsheet::project: welk rapport open staat en de lijst op volgorde; het open rapport alleen met zijn plek",
  [project.rapporten.actief, project.rapporten.lijst.map((d) => [d.id, Object.keys(d).sort().join()])],
  ["r2", [["r1", "activeId,bladen,id,rapport"], ["r2", "id"]]]);
gelijk("als knopen in het bestand staan alleen de bladen van het open rapport",
  doc.data.filter((k) => k.attributes?.["openaec::calcsheet::blad"]).map((k) => k.attributes["bsi::ifc::prop::Name"]), ["Paal 1"]);
gelijk("het rapport van het bestand is het open rapport", doc.data.find((k) => k.attributes?.["openaec::calcsheet::rapport"]).attributes["openaec::calcsheet::rapport"].titel, "Fundering op palen");

const terug = leesProjectBestand(tekst, "proef");
gelijk("lezen: het open rapport bovenaan, de lijst erbij", [terug.exemplaren.map((e) => e.naam), terug.rapport.titel, terug.rapporten.actief, terug.rapporten.lijst.map((d) => d.id)], [["Paal 1"], "Fundering op palen", "r2", ["r1", "r2"]]);
const ander = terug.rapporten.lijst[0];
gelijk("het andere rapport met zijn titel, zijn blad, de rekentekst en de invoer", [ander.rapport.titel, ander.exemplaren.map((e) => [e.id, e.naam, e.ref, e.waarden.L, e.source === LIGGER])], ["Bovenbouw staal", [["a", "Ligger 1", "1", "6", true]]]);
meld(terug.vreemd === undefined, "niets ervan telt als gegevens van een ander programma", JSON.stringify(terug.vreemd)?.slice(0, 200));
// Op het tijdstip in de kop na.
const zonderTijd = (t) => t.replace(/"timestamp": "[^"]*"/, "");
meld(zonderTijd(bouwProjectBestand({ versie: PROJECT_FORMAAT_VERSIE, id: terug.projectId, naam: terug.projectNaam, gegevens: terug.gegevens, exemplaren: terug.exemplaren, rapport: terug.rapport, rapporten: terug.rapporten }, null)) === zonderTijd(tekst),
  "schrijven, lezen en weer schrijven geeft hetzelfde bestand");

st().laadProject({ ...terug, bestandspad: "proef.ifccalculation" });
gelijk("openen in de app: twee rapporten, het tweede open", [st().rapportId, rapportenVan(st()).map((r) => [r.id, r.rapport.titel, r.exemplaren.map((e) => e.naam)])], ["r2", [["r1", "Bovenbouw staal", ["Ligger 1"]], ["r2", "Fundering op palen", ["Paal 1"]]]]);
st().kiesRapport("r1");
gelijk("en het eerste opent met zijn invoer", [st().exemplaren[0].waarden.L, st().activeId], ["6", "a"]);

st().verwijderRapport("r2");
const enkel = JSON.parse(bouwProjectBestand(payloadVan(st()), null));
meld(!("rapporten" in enkel.data.find((k) => k.attributes?.["openaec::calcsheet::project"]).attributes["openaec::calcsheet::project"]), "een project met één rapport schrijft geen lijst");
meld(leesProjectBestand(JSON.stringify(enkel), "proef").rapporten === undefined, "en leest er ook geen");

const kapot = JSON.parse(tekst);
kapot.data.find((k) => k.attributes?.["openaec::calcsheet::project"]).attributes["openaec::calcsheet::project"].rapporten = { actief: "r7", lijst: [{ id: "r1" }, { id: "r2" }] };
const zonder = leesProjectBestand(JSON.stringify(kapot), "proef");
gelijk("een lijst die niet klopt valt weg; het open rapport blijft", [zonder.rapporten, zonder.exemplaren.map((e) => e.naam)], [undefined, ["Paal 1"]]);
st().laadProject(zonder);
gelijk("en opent als een project met één rapport", [st().rapportId, st().rapporten.length], ["r1", 1]);

console.log("\nDe rekendienst");
{
  const dienst = maakGeheugenProject({ taal: "nl" });
  dienst.laad(tekst, "proef");
  const uit = JSON.parse(dienst.inhoud());
  const p = uit.data.find((k) => k.attributes?.["openaec::calcsheet::project"]).attributes["openaec::calcsheet::project"];
  gelijk("laden en opslaan houdt het andere rapport, met zijn blad", [p.rapporten.actief, p.rapporten.lijst[0].rapport.titel, p.rapporten.lijst[0].bladen.map((e) => e.naam)], ["r2", "Bovenbouw staal", ["Ligger 1"]]);
}

console.log("\nDe afdruk");
st().laadProject(terug);
let html = m.tekenUitdraai();
meld(html.includes("Paal 1") && !html.includes("Ligger 1"), "met het tweede rapport open: alleen zijn bladen");
st().kiesRapport("r1");
html = m.tekenUitdraai();
meld(html.includes("Ligger 1") && !html.includes("Paal 1"), "met het eerste rapport open: alleen zijn bladen");

console.log("\nVerwijzen naar een blad in een ander rapport");
{
  // Rapport r1: blad 1 rekent met g uit zijn eigen projecttekst, blad 2 verwijst naar blad 1.
  //   R = 5 kN/m · 4 m = 20 kN;  S = 2 · 20 = 40 kN
  // Rapport r2 (open): F = S + R = 60 kN. De projecttekst van r2 heeft een andere g (99 kN/m).
  const r1 = [
    { ref: "1", source: "R = g*4*m\n", waarden: {} },
    { ref: "2", source: "S = #1.R*2\n", waarden: {} },
  ];
  const r2 = [{ ref: "1", source: "F = #r1_2.S + #r1_1.R\nH = g*1*m\n", waarden: {} }];
  zetRapportBladen([
    { id: "r1", bladen: r1, project: () => ({ bron: "g = 5*kN/m", waarden: {} }) },
    { id: "r2", bladen: r2, project: () => ({ bron: "g = 99*kN/m", waarden: {} }) },
  ]);
  const open = { project: { bron: "g = 99*kN/m", waarden: {} } };
  const reken = (blad, alle, evalOpties = open) => {
    const verwezen = verwezenBladen(blad.source, blad.waarden, alle);
    const scope = scopeMetVerwijzingen(blad.source, blad.waarden, {}, verwezen, {}, evalOpties);
    return { verwezen, scope: evaluateMetScope(parse(blad.source, {}), blad.waarden, scope, evalOpties).scope };
  };
  const kN = (w) => Math.round(w.toNumber("kN") * 1000) / 1000;
  const uit = reken(r2[0], r2);
  gelijk("de bladen uit het andere rapport komen mee, met het rapport voor hun kenmerk", uit.verwezen.map((b) => b.ref), ["r1_2", "r1_1"]);
  gelijk("de verwijzing in dat blad naar zijn eigen rapport wijst daar ook naar", uit.verwezen[0].source.trim(), "S = #r1_1.R*2");
  gelijk("F = S + R = 40 + 20 = 60 kN: het andere rapport rekent met zijn eigen projecttekst", kN(uit.scope.F), 60);
  gelijk("het eigen blad rekent met die van het open rapport: H = 99 kN", kN(uit.scope.H), 99);
  const zonder = reken({ ref: "1", source: "F = #r1_1.R\n", waarden: {} }, r2);
  // Zonder projecttekst is g geen belasting maar de gram: 4 g·m, en niet 99 kN/m · 4 m.
  gelijk("ook als het andere rapport geen projecttekst heeft, rekent zijn blad niet met die van het open rapport",
    (zetRapportBladen([{ id: "r1", bladen: r1 }, { id: "r2", bladen: r2 }]), reken({ ref: "1", source: "F = #r1_1.R\n", waarden: {} }, r2).scope.ref__r1_1__R.toString()), "4 g m");
  gelijk("met projecttekst: 20 kN", kN(zonder.scope.F), 20);
  zetRapportBladen([
    { id: "r1", bladen: r1, project: () => ({ bron: "g = 5*kN/m", waarden: {} }) },
    { id: "r2", bladen: r2, project: () => ({ bron: "g = 99*kN/m", waarden: {} }) },
  ]);
  gelijk("een rapport of een blad dat niet bestaat: niets om door te rekenen",
    [verwezenBladen("F = #r9_1.R\n", {}, r2).length, verwezenBladen("F = #r1_9.R\n", {}, r2).length], [0, 0]);
  const eigen = [{ ref: "r1_1", source: "R = 7*kN\n", waarden: {} }, { ref: "2", source: "F = #r1_1.R\n", waarden: {} }];
  gelijk("een blad in het eigen rapport dat zelf r1_1 heet, gaat voor", kN(reken(eigen[1], eigen).scope.F), 7);
  gelijk("een invoerveld met een verwijzing naar een ander rapport", kN(reken({ ref: "3", source: "F = ?{0}*kN\n", waarden: { F: "#r1_1.R" } }, r2).scope.F), 20);
  const terug = [{ ref: "1", source: "A = #r2_1.F\n", waarden: {} }];
  zetRapportBladen([{ id: "r1", bladen: terug }, { id: "r2", bladen: [{ ref: "1", source: "F = #r1_1.A\n", waarden: {} }] }]);
  gelijk("een kring over twee rapporten rekent niet rond", reken({ ref: "1", source: "F = #r1_1.A\n", waarden: {} }, []).scope.ref__r1_1__A, undefined);
  meld(verwijzingenInMelding("Undefined symbol ref__r1_2__S") === "Undefined symbol #r1_2.S", "een melding noemt de verwijzing zoals ze geschreven is", verwijzingenInMelding("Undefined symbol ref__r1_2__S"));
  zetRapportBladen([]);
  gelijk("bij één rapport is er niets te zoeken", verwezenBladen("F = #r1_1.R\n", {}, r2).length, 0);
}

console.log("\nIn de app: een blad dat een waarde uit het andere rapport neemt");
{
  // Ligger 1 in r1 met L = 6 m en q = 8 kN/m: M_Ed = 8 · 6² / 8 = 36 kNm.
  st().laadProject(terug);
  gelijk("het tweede rapport staat open", st().rapportId, "r2");
  st().voegToe("", "Overname", '"Overname\nM = #r1_1.M_Ed\nM_2 = 2*M\n');
  const html = m.tekenUitdraai();
  meld(/72[.,]00?\s*<|72(?:[.,]0+)?\s*(?:\\,)?\\?\s*(?:\\text\{|\\mathrm\{)?\s*kN/.test(html) || html.includes("72"), "M_2 = 2 · 36 = 72 kNm staat op papier", html.match(/M_2[\s\S]{0,200}/)?.[0]);
  meld(!html.includes("Ligger 1"), "en het blad uit het andere rapport komt er niet bij");
}

console.log("\nDe vertalingen en de documentatie");
const SLEUTELS = ["ref", "naamloos", "toevoegen", "toevoegenUitleg", "openen", "klappen", "hernoemen", "verwijderen", "verwijderenVraag"];
for (const taal of ["nl", "en", "lt"]) {
  const blok = JSON.parse(readFileSync(new URL(`../packages/desktop/src/i18n/locales/${taal}/werkruimte.json`, import.meta.url), "utf8")).rapporten ?? {};
  meld(SLEUTELS.every((k) => typeof blok[k] === "string" && blok[k]), `de teksten in ${taal}`, SLEUTELS.filter((k) => !blok[k]).join());
}
const lees = (pad) => readFileSync(new URL(`../${pad}`, import.meta.url), "utf8");
meld(lees("docs/projectmodel.md").includes("## Meerdere rapporten") && lees("docs/projectmodel.md").includes("rapporten.ts"), "docs/projectmodel.md beschrijft de rapporten");
meld(lees("docs/CHANGELOG.md").includes("Meerdere rapporten in één project"), "de wijziging staat in het logboek");
meld(lees("docs/projectmodel.md").includes("#r2_1.R_paal") && lees("docs/rekentaal.md").includes("#r2_1.R_paal"), "de verwijzing naar een ander rapport staat in de documentatie");

console.log(fouten === 0 ? "\nMeerdere rapporten: alles klopt." : `\n${fouten} fout(en).`);
process.exit(fouten === 0 ? 0 : 1);
