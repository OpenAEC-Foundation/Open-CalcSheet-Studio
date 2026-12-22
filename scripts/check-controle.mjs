/**
 * Controles uit een eerdere versie van de app (store/controle.ts): de app toont ze niet meer.
 *
 * Wat er moet gelden:
 *   - een projectbestand met vastgelegde controles (openaec::calcsheet::blad::controle) houdt ze bij opslaan;
 *   - een registratie met een kapotte hash valt weg, en een afgekeurd blad is nooit vrijgegeven;
 *   - op papier staat er niets van, en een kopie van een blad neemt ze niet mee.
 *
 * Draaien:  node scripts/check-controle.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { leesControle } from "../packages/desktop/src/store/controle.ts";
import { bouwProjectBestand, leesProjectBestand, PROJECT_FORMAAT_VERSIE } from "../packages/desktop/src/store/projectBestand.ts";
import { legeGegevens } from "../packages/desktop/src/store/projectGegevens.ts";
import { laadRapportAfdruk } from "./lib/rapport-html.mjs";

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};

const h = "a".repeat(64);
const hash = { rekentekst: h, invoer: h, uitkomst: h, totaal: h };
const vrij = { id: "c-1", controleur: "A. Controleur", datum: "2026-11-26", uitkomst: "akkoord", opmerkingen: "", vrijgegeven: true, tijd: "2026-11-26T10:00:00.000Z", rekenversie: "abc123", hash };
const af = { id: "c-2", controleur: "B", datum: "2026-11-27", uitkomst: "afgekeurd", opmerkingen: "Belasting ontbreekt", vrijgegeven: false, tijd: "2026-11-27T10:00:00.000Z", hash };

console.log("Lezen");
const gelezen = leesControle({ registraties: [{ ...af, vrijgegeven: true }, { ...vrij, hash: { totaal: "kapot" } }, null, vrij] });
meld(gelezen?.registraties.length === 2, "een registratie met een kapotte hash valt weg", String(gelezen?.registraties.length));
meld(gelezen?.registraties[0].vrijgegeven === false, "een afgekeurde registratie is nooit vrijgegeven");
meld(leesControle({ registraties: [] }) === undefined && leesControle("x") === undefined, "leeg of geen object: geen controle");

console.log("\nIn het projectbestand");
const ex = { id: "a", naam: "Ligger", templateId: "ligger", source: "x = 1\n", waarden: { L: "5" }, elementen: [], controle: { registraties: [vrij, af] } };
const bestand = bouwProjectBestand({ versie: PROJECT_FORMAAT_VERSIE, naam: "Proef", gegevens: legeGegevens(), exemplaren: [ex, { ...ex, id: "b", controle: undefined }] }, null);
const terug = leesProjectBestand(bestand, "proef");
meld(bestand.includes('"openaec::calcsheet::blad::controle"') && JSON.stringify(terug.exemplaren[0].controle) === JSON.stringify(ex.controle), "opslaan en openen geeft dezelfde registraties");
meld(terug.exemplaren[1].controle === undefined, "een blad zonder controle krijgt er geen");

console.log("\nIn de app en op papier");
const m = await laadRapportAfdruk();
await m.i18next.changeLanguage("nl");
m.useProjectStore.getState().laadProject({ projectNaam: "Proef", gegevens: legeGegevens(), exemplaren: [ex] });
const html = m.tekenUitdraai();
meld(html.includes("Ligger") && !html.includes("A. Controleur"), "op papier staat het blad, zonder de controle");
const kopie = m.useProjectStore.getState().dupliceer("a");
meld(m.useProjectStore.getState().exemplaren.find((e) => e.id === kopie)?.controle === undefined, "een kopie neemt de controle niet mee");

console.log(fouten === 0 ? "\nBewaarde controles: alles klopt." : `\n${fouten} fout(en).`);
process.exit(fouten === 0 ? 0 : 1);
