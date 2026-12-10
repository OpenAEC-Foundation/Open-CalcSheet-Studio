/**
 * De naam voor een invoerveld (`L_x = ?{5} m`) staat als formule, zoals de regel
 * eronder: L met een subscript x, niet de letters "L_x". Een naam met een komma in het
 * subscript (`F_v,Rd`) krijgt het subscript v,Rd, en een enkele letter blijft een letter.
 *
 * Draaien:  node scripts/check-invoerlabel.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { JSDOM } from "jsdom";
import { parse, evaluate, render } from "../packages/core/dist/index.js";

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};

const html = render(evaluate(parse("L_x = ?{5} m\nF_v,Rd = ?{3} kN\nb = ?{2} m"), {}));
const doc = new JSDOM(`<body>${html}</body>`).window.document;
const velden = [...doc.querySelectorAll(".calc-input-prompt")];
const tex = (veld) => veld.querySelector(".calc-input-label annotation[encoding='application/x-tex']")?.textContent ?? "";

console.log("De naam bij een invoerveld");
meld(velden.length === 3, "drie invoervelden", String(velden.length));
const [lx, fvrd, b] = velden;
meld(!!lx.querySelector(".calc-input-label .msupsub"), "L_x heeft een subscript", lx.querySelector(".calc-input-label")?.textContent);
meld(tex(lx) === "{L_{\\text{x}}} =", "L_x staat als L met subscript x, gevolgd door =", tex(lx));
meld(tex(fvrd) === "{F_{\\text{v,Rd}}} =", "F_v,Rd staat als F met subscript v,Rd", tex(fvrd));
meld(!b.querySelector(".calc-input-label .msupsub") && tex(b) === "b =", "een enkele letter blijft een letter", tex(b));
meld(!velden.some((v) => /L_x|F_v/.test(v.querySelector(".calc-input-label").textContent.replace(/\s+/g, ""))), "nergens de letters met een liggend streepje");
// Het veld zelf blijft zoals het was: sleutel, startwaarde en eenheid.
const veld = lx.querySelector("input.calc-input-value");
meld(veld?.getAttribute("data-prompt") === "L_x" && veld.getAttribute("placeholder") === "5" && lx.querySelector(".calc-input-unit")?.textContent === "m",
  "het veld houdt zijn sleutel, standaardwaarde en eenheid");

console.log(fouten === 0 ? "\nAlle controles geslaagd." : `\n${fouten} controle(s) gezakt.`);
process.exit(fouten === 0 ? 0 : 1);
