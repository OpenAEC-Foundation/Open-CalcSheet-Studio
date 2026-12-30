/**
 * Controlescript voor de module Verankerings- en overlappingslengte
 * (templates/laplengte.ts). Toepassing en aannames staan in docs/laplengte.md.
 *
 * Geen referentieberekening: de gevallen zijn fictief en met de hand uitgewerkt, in het
 * commentaar, buiten het blad om. Daarnaast een tweede weg: dit script rekent dezelfde
 * artikelen zelf na (`naReken`, zonder de rekenkern) en legt dat over alle keuzes van het
 * blad naast de uitkomst. Een verwachting alleen aanpassen met een handberekening die
 * aantoont dat de nieuwe waarde juist is.
 *
 *   1. Handberekeningen: vier gevallen, stap voor stap.
 *   2. De ondergrenzen: l_b,min, l_0,min, α_2·α_3·α_5 ≥ 0,7 en de grenzen van α_2 en α_5.
 *   3. Tweede weg: alle betonklassen, diameters en keuzes, met wisselende c, a, benutting en p.
 *   4. De maat om toe te passen: naar boven, op 10 mm.
 *   5. De tabel per diameter.
 *   6. Ongeldige invoer: een melding, geen NaN en geen lengte.
 *   7. Papier, taal, catalogus en vertalingen.
 *
 * Draaien:  node scripts/check-laplengte.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { readFileSync } from "node:fs";
import { parse, evaluate, evaluateMetScope, render } from "../packages/core/dist/index.js";
import { laadTemplate } from "./lib/refcheck.mjs";

const { leesResultaat, leesGetallen } = await import("../packages/desktop/src/components/calc/bladLezen.ts");
const { bronVoorUitvoer, vertalingVoor } = await import("../packages/desktop/src/templates/vertalingen.ts");
const { leesNbKeuzes } = await import("../packages/desktop/src/components/calc/nbKeuzes.ts");

const tpl = laadTemplate("laplengte.ts").replace(/\r\n/g, "\n");
const SCOPE = { CC: 2, RC: 2, K_FI: 1, DesignLife: 50, rekenwijze: 1 };
const REKEN_FOUT = ["Error", "Undefined symbol", "NaN", "niet gedefinieerd", "Unexpected type", "Infinity", "is not defined"];

let fouten = 0;
let getest = 0;
const waar = (wat, ok, detail = "") => {
  getest++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK    " : "FOUT  "} ${wat}${ok || !detail ? "" : ` — ${detail}`}`);
};
/** Dichtbij, relatief; bij een verwachting van 0 absoluut met `abs`. */
const gelijk = (a, b, tol = 1e-3, abs = 1e-6) => Number.isFinite(a) && Math.abs(a - b) <= Math.max(tol * Math.abs(b), abs);

function doorreken(waarden, bron = tpl, namen) {
  const nodes = evaluate(parse(bron), waarden, SCOPE);
  const html = render(nodes, namen ? { namen } : undefined);
  const tekst = html.replace(/<annotation[\s\S]*?<\/annotation>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  return { uit: leesGetallen(nodes), tekst, html, r: leesResultaat(nodes, "x"), nodes };
}
function toets(r, verwacht, tol = 1e-3) {
  for (const [naam, doel] of Object.entries(verwacht)) {
    const ons = r.uit[naam];
    const ok = ons !== undefined && gelijk(ons, doel, tol);
    getest++;
    if (!ok) fouten++;
    console.log(`  ${ok ? "OK    " : "FOUT  "} ${naam.padEnd(9)} blad ${String(ons === undefined ? "—" : Number(ons.toPrecision(6))).padStart(10)}   hand ${doel}`);
  }
}
function geenFouten(r, wat) {
  const s = REKEN_FOUT.find((f) => r.tekst.includes(f));
  waar(`${wat}: geen foutmelding of NaN`, !s, s ? r.tekst.slice(Math.max(0, r.tekst.indexOf(s) - 80), r.tekst.indexOf(s) + 80) : "");
}

// ── De tweede weg ───────────────────────────────────────────────────────────
// NEN-EN 1992-1-1, 8.4.2 t/m 8.4.4 en 8.7.3, in mm en N/mm². Los van het blad geschreven.
const F_CTK = { 20: 1.5, 25: 1.8, 30: 2.0, 35: 2.2, 40: 2.5, 45: 2.7, 50: 2.9 }; // tabel 3.1, f_ctk;0,05
const ALFA_6 = { 1: 1.0, 2: 1.15, 3: 1.4, 4: 1.5 }; // tabel 8.3: < 25 %, 33 %, 50 %, > 50 %
const klem = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
function naReken({ betonklasse = 30, diameter = 16, aanhechting = 1, belasting = 1, vorm = 1, gestoten = 1, c = 35, a = 100, u_s = 1, p = 0 }) {
  const d = Number(diameter);
  const trek = Number(belasting) === 1;
  const haak = Number(vorm) === 2;
  const fctd = (1.0 * F_CTK[betonklasse]) / 1.5; // 3.1.6(2): α_ct = 1,0 en γ_c = 1,5
  const eta1 = Number(aanhechting) === 1 ? 1.0 : 0.7; // 8.4.2(2)
  const eta2 = d <= 32 ? 1.0 : (132 - d) / 100;
  const fbd = 2.25 * eta1 * eta2 * fctd; // (8.2)
  const sigma = (Number(u_s) * 500) / 1.15;
  const lrqd = (d / 4) * (sigma / fbd); // (8.3)
  const cd = Math.min(Number(a) / 2, Number(c)); // figuur 8.3
  // Tabel 8.2. Op druk zijn α_1, α_2 en α_5 gelijk aan 1,0.
  const a1 = trek && haak && cd > 3 * d ? 0.7 : 1.0;
  const a2 = trek ? klem(1 - (0.15 * (cd - (haak ? 3 * d : d))) / d, 0.7, 1.0) : 1.0;
  const a5 = trek ? klem(1 - 0.04 * Number(p), 0.7, 1.0) : 1.0;
  const a6 = ALFA_6[gestoten];
  const a235 = Math.max(a2 * 1.0 * a5, 0.7); // (8.5), met α_3 = 1,0
  const lbmin = Math.max((trek ? 0.3 : 0.6) * lrqd, 10 * d, 100); // (8.6) en (8.7)
  const lbd = Math.max(a1 * a235 * 1.0 * lrqd, lbmin); // (8.4), met α_4 = 1,0
  const l0min = Math.max(0.3 * a6 * lrqd, 15 * d, 200); // (8.11)
  const l0 = Math.max(a1 * a235 * a6 * lrqd, l0min); // (8.10)
  return { fbd, lrqd, cd, a1, a2, a5, a6, a235, lbmin, lbd, l0min, l0 };
}
/** Naar boven op 10 mm, zonder dat een afrondfout in de laatste cijfers een stap van 10 mm kost. */
const op10 = (l) => Math.ceil(Math.round(l * 1000) / 1000 / 10) * 10;
const alsTekst = (g) => Object.fromEntries(Object.entries(g).map(([k, v]) => [k, String(v)]));

// ── 1. Handberekeningen ─────────────────────────────────────────────────────
console.log("\n1. Handberekeningen");
console.log("  Geval 1: C30/37, ø16, goede aanhechting, trek, recht, volle benutting, c = 35, a = 100, minder dan 25 % gestoten");
const G1 = { betonklasse: "30", diameter: "16", aanhechting: "1", belasting: "1", vorm: "1", gestoten: "1", c: "35", a: "100", u_s: "1", p: "0" };
{
  const r = doorreken(G1);
  geenFouten(r, "geval 1");
  toets(r, {
    // f_ctd = 1,0·2,0/1,5 = 1,3333; f_bd = 2,25·1,0·1,0·1,3333 = 3,000.
    f_ctk: 2.0, f_ctd: 1.33333, "η_1": 1, "η_2": 1, f_bd: 3.0,
    // f_yd = 500/1,15 = 434,78; l_b,rqd = 16/4·434,78/3,000 = 579,71.
    f_yd: 434.783, "σ_sd": 434.783, l_b_rqd: 579.710,
    // c_d = min(100/2; 35) = 35; α_2 = 1 − 0,15·(35 − 16)/16 = 1 − 0,1781 = 0,8219; α_1 = α_5 = 1; α_6 = 1.
    c_d: 35, "α_1": 1, "α_2": 0.821875, "α_3": 1, "α_4": 1, "α_5": 1, "α_6": 1, "α_235": 0.821875,
    // l_b,min = max(0,3·579,71 = 173,9; 160; 100) = 173,9; l_bd = 0,8219·579,71 = 476,45 → 480.
    l_b_min: 173.913, l_bd: 476.449, l_bd_toe: 480,
    // l_0,min = max(173,9; 15·16 = 240; 200) = 240; l_0 = 0,8219·1,0·579,71 = 476,45 → 480.
    l_0_min: 240, l_0: 476.449, l_0_toe: 480,
  });
}
console.log("  Geval 2: C25/30, ø20, slechte aanhechting, trek, recht, volle benutting, c = 30, a = 60, 50 % gestoten");
const G2 = { betonklasse: "25", diameter: "20", aanhechting: "2", belasting: "1", vorm: "1", gestoten: "3", c: "30", a: "60", u_s: "1", p: "0" };
{
  const r = doorreken(G2);
  geenFouten(r, "geval 2");
  toets(r, {
    // f_ctd = 1,8/1,5 = 1,200; f_bd = 2,25·0,7·1,0·1,200 = 1,890.
    f_ctk: 1.8, f_ctd: 1.2, "η_1": 0.7, "η_2": 1, f_bd: 1.89,
    // l_b,rqd = 20/4·434,78/1,890 = 1150,22.
    l_b_rqd: 1150.22,
    // c_d = min(30; 30) = 30; α_2 = 1 − 0,15·(30 − 20)/20 = 0,925; α_6 = 1,4.
    c_d: 30, "α_2": 0.925, "α_6": 1.4, "α_235": 0.925,
    // l_b,min = max(345,1; 200; 100) = 345,1; l_bd = 0,925·1150,22 = 1063,95 → 1070.
    l_b_min: 345.066, l_bd: 1063.95, l_bd_toe: 1070,
    // l_0,min = max(0,3·1,4·1150,22 = 483,1; 300; 200) = 483,1; l_0 = 0,925·1,4·1150,22 = 1489,53 → 1490.
    l_0_min: 483.092, l_0: 1489.53, l_0_toe: 1490,
  });
}
console.log("  Geval 3: C35/45, ø40, goede aanhechting, druk, recht, benutting 0,8, c = 40, a = 80, meer dan 50 % gestoten");
const G3 = { betonklasse: "35", diameter: "40", aanhechting: "1", belasting: "2", vorm: "1", gestoten: "4", c: "40", a: "80", u_s: "0.8", p: "0" };
{
  const r = doorreken(G3);
  geenFouten(r, "geval 3");
  toets(r, {
    // η_2 = (132 − 40)/100 = 0,92; f_ctd = 2,2/1,5 = 1,4667; f_bd = 2,25·1,0·0,92·1,4667 = 3,036.
    f_ctk: 2.2, f_ctd: 1.46667, "η_2": 0.92, f_bd: 3.036,
    // σ_sd = 0,8·434,78 = 347,83; l_b,rqd = 40/4·347,83/3,036 = 1145,67.
    "σ_sd": 347.826, l_b_rqd: 1145.67,
    // Op druk: α_1 = α_2 = α_5 = 1,0, ook al is c_d = min(40; 40) = 40 = ø. α_6 = 1,5.
    c_d: 40, "α_1": 1, "α_2": 1, "α_5": 1, "α_6": 1.5, "α_235": 1,
    // l_b,min = max(0,6·1145,67 = 687,4; 400; 100) = 687,4; l_bd = 1145,67 → 1150.
    l_b_min: 687.403, l_bd: 1145.67, l_bd_toe: 1150,
    // l_0,min = max(0,3·1,5·1145,67 = 515,6; 15·40 = 600; 200) = 600; l_0 = 1,5·1145,67 = 1718,51 → 1720.
    l_0_min: 600, l_0: 1718.51, l_0_toe: 1720,
  });
}
console.log("  Geval 4: C50/60, ø12, goede aanhechting, trek, haak, benutting 0,2, c = 50, a = 100, p = 5 N/mm²");
const G4 = { betonklasse: "50", diameter: "12", aanhechting: "1", belasting: "1", vorm: "2", gestoten: "1", c: "50", a: "100", u_s: "0.2", p: "5" };
{
  const r = doorreken(G4);
  geenFouten(r, "geval 4");
  toets(r, {
    // f_ctd = 2,9/1,5 = 1,9333; f_bd = 2,25·1,9333 = 4,350; σ_sd = 0,2·434,78 = 86,96; l_b,rqd = 3·86,96/4,350 = 59,97.
    f_bd: 4.35, "σ_sd": 86.9565, l_b_rqd: 59.9700,
    // c_d = min(50; 50) = 50 > 3·12 = 36: α_1 = 0,7. α_2 = 1 − 0,15·(50 − 36)/12 = 0,825. α_5 = 1 − 0,04·5 = 0,8.
    // α_2·α_3·α_5 = 0,825·1·0,8 = 0,66 < 0,7, dus 0,7.
    c_d: 50, "α_1": 0.7, "α_2": 0.825, "α_5": 0.8, "α_235": 0.7,
    // 0,7·0,7·59,97 = 29,4 < l_b,min = max(18,0; 120; 100) = 120: l_bd = 120, en die blijft 120.
    l_b_min: 120, l_bd: 120, l_bd_toe: 120,
    // l_0,min = max(18,0; 180; 200) = 200: l_0 = 200, en die blijft 200.
    l_0_min: 200, l_0: 200, l_0_toe: 200,
  });
  waar("bij een haak zegt het blad dat de lengte langs de hartlijn loopt", /hartlijn/.test(r.tekst));
}

// ── 2. De ondergrenzen ──────────────────────────────────────────────────────
console.log("\n2. De ondergrenzen");
{
  // ø8 in C50/60, volle benutting, c = 35, a = 100: l_b,rqd = 2·434,78/4,35 = 199,90.
  // α_2 = 1 − 0,15·(35 − 8)/8 = 0,494, dus 0,7. l_b,min = max(59,97; 80; 100) = 100 mm: de derde term.
  // l_bd = 0,7·199,90 = 139,93 → 140. l_0,min = max(59,97; 120; 200) = 200 > 139,93: l_0 = 200.
  const r = doorreken({ ...G1, betonklasse: "50", diameter: "8" });
  toets(r, { l_b_rqd: 199.900, "α_2": 0.7, l_b_min: 100, l_bd: 139.930, l_bd_toe: 140, l_0_min: 200, l_0: 200, l_0_toe: 200 });

  // Zonder benutting: l_b,rqd = 0, en dan gelden alleen 10ø en 100 mm, en 15ø en 200 mm.
  const nul = doorreken({ ...G1, u_s: "0" });
  geenFouten(nul, "benutting 0");
  toets(nul, { l_b_rqd: 0, l_bd: 160, l_0: 240 });
  const nul6 = doorreken({ ...G1, u_s: "0", diameter: "6" });
  toets(nul6, { l_bd: 100, l_0: 200 });
  const nul25 = doorreken({ ...G1, u_s: "0", diameter: "25", belasting: "2" });
  toets(nul25, { l_bd: 250, l_0: 375 });

  // Op druk 0,6·l_b,rqd in plaats van 0,3: ø16, C30/37, benutting 0,25: l_b,rqd = 144,93.
  // Trek: max(43,5; 160; 100) = 160. Druk: max(86,96; 160; 100) = 160. Met ø16 en benutting 1 op druk: 0,6·579,71 = 347,8.
  toets(doorreken({ ...G1, belasting: "2" }), { l_b_min: 347.826, l_bd: 579.710, l_0: 579.710 });

  // α_2 naar boven begrensd op 1,0: c_d = min(20/2; 35) = 10 < ø: 1 − 0,15·(10 − 16)/16 = 1,056, dus 1,0.
  const krap = doorreken({ ...G1, a: "20" });
  toets(krap, { c_d: 10, "α_2": 1, l_bd: 579.710 });
  // en naar onder op 0,7: c_d = min(200/2; 80) = 80: 1 − 0,15·(80 − 16)/16 = 0,4, dus 0,7.
  toets(doorreken({ ...G1, c: "80", a: "200" }), { c_d: 80, "α_2": 0.7, l_bd: 405.797 });
  // Haak met c_d = 3ø precies: niet groter dan 3ø, dus α_1 = 1,0; α_2 = 1 − 0 = 1,0.
  toets(doorreken({ ...G1, vorm: "2", c: "48" }), { c_d: 48, "α_1": 1, "α_2": 1 });
  // Haak met c_d = 50 > 48: α_1 = 0,7 en α_2 = 1 − 0,15·(50 − 48)/16 = 0,98125: l_bd = 0,7·0,98125·579,71 = 398,19.
  toets(doorreken({ ...G1, vorm: "2", c: "50" }), { "α_1": 0.7, "α_2": 0.98125, l_bd: 398.188 });
  // Haak op druk: geen reductie.
  toets(doorreken({ ...G1, vorm: "2", c: "50", belasting: "2" }), { "α_1": 1, "α_2": 1, l_bd: 579.710 });

  // α_5: p = 5 geeft 0,8; p = 10 geeft 1 − 0,4 = 0,6, dus 0,7; op druk 1,0.
  toets(doorreken({ ...G1, a: "20", p: "5" }), { "α_5": 0.8, "α_235": 0.8, l_bd: 463.768 });
  toets(doorreken({ ...G1, a: "20", p: "10" }), { "α_5": 0.7, "α_235": 0.7 });
  toets(doorreken({ ...G1, p: "10", belasting: "2" }), { "α_5": 1 });
  // Het product: α_2 = 0,8219 en α_5 = 0,8 geven 0,6575, dus 0,7.
  toets(doorreken({ ...G1, p: "5" }), { "α_2": 0.821875, "α_5": 0.8, "α_235": 0.7, l_bd: 405.797 });

  // α_6 uit tabel 8.3, en η_2 boven ø32.
  for (const [keuze, a6] of [["1", 1.0], ["2", 1.15], ["3", 1.4], ["4", 1.5]]) toets(doorreken({ ...G1, gestoten: keuze }), { "α_6": a6, l_0: Math.max(0.821875 * a6 * 579.710, 240) });
  toets(doorreken({ ...G1, diameter: "32" }), { "η_2": 1 });
  toets(doorreken({ ...G1, diameter: "40" }), { "η_2": 0.92 });

  // De waarschuwing bij een te kleine vrije afstand: kleiner dan ø of 20 mm.
  waar("a = 15 bij ø16: het blad waarschuwt (8.2(2))", /Let op: de vrije afstand is kleiner/.test(doorreken({ ...G1, a: "15" }).tekst));
  waar("a = 18 bij ø8: het blad waarschuwt (kleiner dan 20 mm)", /Let op: de vrije afstand is kleiner/.test(doorreken({ ...G1, diameter: "8", a: "18" }).tekst));
  waar("a = 20 bij ø16: geen waarschuwing", !/Let op/.test(doorreken({ ...G1, a: "20" }).tekst));
}

// ── 3. Tweede weg ───────────────────────────────────────────────────────────
console.log("\n3. Tweede weg: alle keuzes van het blad, naast een eigen uitwerking");
{
  // Een vaste reeks, zodat een fout altijd op hetzelfde geval valt.
  let zaad = 20261203;
  const kans = () => ((zaad = (zaad * 1103515245 + 12345) % 2147483648) / 2147483648);
  const NAMEN = { fbd: "f_bd", lrqd: "l_b_rqd", cd: "c_d", a1: "α_1", a2: "α_2", a5: "α_5", a6: "α_6", a235: "α_235", lbmin: "l_b_min", lbd: "l_bd", l0min: "l_0_min", l0: "l_0" };
  let n = 0;
  const mis = [];
  let onveilig = 0;
  for (const betonklasse of [20, 25, 30, 35, 40, 45, 50]) {
    for (const diameter of [6, 8, 10, 12, 16, 20, 25, 32, 40]) {
      for (const aanhechting of [1, 2]) for (const belasting of [1, 2]) for (const vorm of [1, 2]) for (const gestoten of [1, 2, 3, 4]) {
        const g = {
          betonklasse, diameter, aanhechting, belasting, vorm, gestoten,
          c: Math.round(15 + kans() * 85), a: Math.round(20 + kans() * 230),
          u_s: Math.round(kans() * 20) / 20, p: kans() < 0.5 ? 0 : Math.round(kans() * 100) / 10,
        };
        const r = doorreken(alsTekst(g));
        const hand = naReken(g);
        n++;
        for (const [k, naam] of Object.entries(NAMEN)) {
          if (!gelijk(r.uit[naam], hand[k], 1e-9, 1e-9)) mis.push(`${JSON.stringify(g)}: ${naam} blad ${r.uit[naam]} tegen ${hand[k]}`);
        }
        // Een lengte met eenheid komt uit de rekenkern met een afrondfout in het laatste cijfer (2010,0000000000002).
        if (!gelijk(r.uit.l_bd_toe, op10(hand.lbd), 1e-12) || !gelijk(r.uit.l_0_toe, op10(hand.l0), 1e-12)) mis.push(`${JSON.stringify(g)}: toe te passen ${r.uit.l_bd_toe}/${r.uit.l_0_toe} tegen ${op10(hand.lbd)}/${op10(hand.l0)}`);
        // Nooit korter dan de rekenwaarde, en die nooit korter dan de ondergrens.
        if (r.uit.l_bd_toe < r.uit.l_bd - 1e-6 || r.uit.l_0_toe < r.uit.l_0 - 1e-6 || r.uit.l_bd < r.uit.l_b_min - 1e-6 || r.uit.l_0 < r.uit.l_0_min - 1e-6) onveilig++;
        if (REKEN_FOUT.some((f) => r.tekst.includes(f))) mis.push(`${JSON.stringify(g)}: foutmelding in het blad`);
      }
    }
  }
  waar(`${n} gevallen: f_bd, l_b,rqd, c_d, de factoren, de ondergrenzen, l_bd en l_0 gelijk aan de eigen uitwerking`, mis.length === 0, `${mis.length} afwijkingen, de eerste: ${mis.slice(0, 3).join(" | ")}`);
  waar("in geen geval een maat onder de rekenwaarde of een rekenwaarde onder de ondergrens", onveilig === 0, String(onveilig));
}

// ── 4. De maat om toe te passen ─────────────────────────────────────────────
console.log("\n4. De maat om toe te passen: naar boven, op 10 mm");
{
  const reeks = [G1, G2, G3, G4, { ...G1, diameter: "25" }, { ...G1, betonklasse: "20", aanhechting: "2" }, { ...G2, u_s: "0.65" }, { ...G3, belasting: "1" }];
  let ok = true;
  for (const g of reeks) {
    const u = doorreken(g).uit;
    for (const [l, toe] of [[u.l_bd, u.l_bd_toe], [u.l_0, u.l_0_toe]]) {
      if (!(Math.abs(toe - Math.round(toe / 10) * 10) < 1e-9 && toe >= l - 1e-6 && toe - l < 10)) ok = false;
    }
  }
  waar(`${reeks.length} gevallen: een veelvoud van 10 mm, niet korter dan de rekenwaarde en minder dan 10 mm langer`, ok);
  // Een rekenwaarde die al een veelvoud is, blijft staan: 10ø = 160 en 15ø = 240.
  const u = doorreken({ ...G1, u_s: "0" }).uit;
  waar("160 blijft 160 en 240 blijft 240", u.l_bd_toe === 160 && u.l_0_toe === 240, `${u.l_bd_toe} en ${u.l_0_toe}`);
  // 476,45 wordt 480 en niet 470.
  waar("476,45 wordt 480", doorreken(G1).uit.l_bd_toe === 480);
}

// ── 5. De tabel per diameter ────────────────────────────────────────────────
console.log("\n5. De tabel per diameter: volle benutting, dezelfde betonklasse en omstandigheden");
/** De rijen van de tabel: ø, l_b,rqd, l_bd en l_0. */
function tabel(html) {
  const rijen = [...html.matchAll(/<tr style="border-bottom:1px solid #e5e7eb;">([\s\S]*?)<\/tr>/g)];
  return rijen.map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => Number(c[1].replace(/<[^>]+>/g, "").trim().replace(",", "."))));
}
{
  const DIAMETERS = [8, 10, 12, 16, 20, 25, 32];
  // Geval 1 met de hand, voor ø8, ø16 en ø32 (C30/37, goed, trek, recht, c_d = 35, f_yd/f_bd = 144,93):
  //   ø8:  l_b,rqd = 2·144,93 = 289,9; α_2 = 1 − 0,15·27/8 → 0,7; l_bd = 202,9 → 210; l_0 = max(202,9; 200) → 210.
  //   ø16: zie geval 1: 579,7; 480; 480.
  //   ø32: l_b,rqd = 8·144,93 = 1159,4; α_2 = 1 − 0,15·3/32 = 0,9859; l_bd = 1143,1 → 1150; l_0 → 1150.
  const t1 = tabel(doorreken(G1).html);
  waar("zeven rijen, van ø8 tot ø32", t1.length === 7 && t1.map((r) => r[0]).join() === DIAMETERS.join(), JSON.stringify(t1));
  waar("geval 1, ø8: 290, 210 en 210", t1[0]?.join() === "8,290,210,210", String(t1[0]));
  waar("geval 1, ø16: 580, 480 en 480", t1[3]?.join() === "16,580,480,480", String(t1[3]));
  waar("geval 1, ø32: 1159, 1150 en 1150", t1[6]?.join() === "32,1159,1150,1150", String(t1[6]));

  // De tabel tegen de eigen uitwerking en tegen het blad zelf met die diameter en volle benutting.
  const reeks = [G1, G2, G3, G4, { ...G1, vorm: "2", c: "60", a: "150" }, { ...G2, belasting: "2", gestoten: "4" }, { ...G1, betonklasse: "45", p: "4", gestoten: "2" }];
  const mis = [];
  for (const g of reeks) {
    const t = tabel(doorreken(g).html);
    for (const [i, d] of DIAMETERS.entries()) {
      const vol = { ...g, diameter: String(d), u_s: "1" };
      const hand = naReken(Object.fromEntries(Object.entries(vol).map(([k, v]) => [k, Number(v)])));
      const blad = doorreken(vol).uit;
      const verwacht = [d, Math.round(hand.lrqd), op10(hand.lbd), op10(hand.l0)];
      if (t[i]?.join() !== verwacht.join()) mis.push(`ø${d} ${JSON.stringify(g)}: tabel ${t[i]} tegen ${verwacht}`);
      if (!gelijk(blad.l_bd_toe, t[i]?.[2], 1e-12) || !gelijk(blad.l_0_toe, t[i]?.[3], 1e-12)) mis.push(`ø${d}: tabel ${t[i]} tegen het blad ${blad.l_bd_toe}/${blad.l_0_toe}`);
    }
  }
  waar(`${reeks.length} gevallen × 7 diameters: de tabel is gelijk aan de eigen uitwerking en aan het blad met die diameter`, mis.length === 0, mis.slice(0, 3).join(" | "));
  // De benutting van het blad telt niet in de tabel: die staat op volle benutting.
  waar("de tabel hangt niet af van de benutting of de gekozen diameter", JSON.stringify(tabel(doorreken({ ...G1, u_s: "0.3", diameter: "40" }).html)) === JSON.stringify(t1));
}

// ── 6. Ongeldige invoer ─────────────────────────────────────────────────────
console.log("\n6. Ongeldige invoer");
for (const [wat, invoer] of [["dekking 0", { c: "0" }], ["vrije afstand 0", { a: "0" }], ["benutting boven 1", { u_s: "1.2" }], ["negatieve benutting", { u_s: "-0.1" }], ["negatieve dwarsdruk", { p: "-1" }]]) {
  const r = doorreken({ ...G1, ...invoer });
  geenFouten(r, wat);
  waar(`${wat}: een melding, geen lengte en 'niet getoetst'`, /Ongeldig:/.test(r.tekst) && r.uit.l_bd === undefined && r.uit.l_0 === undefined && r.r.nietGetoetst === true, JSON.stringify(r.r));
}
{
  const r = doorreken(G1);
  waar("geldige invoer: geen oordeel en geen UC, het blad geeft een lengte", r.r.voldoet === null && r.r.uc === null && !r.r.nietGetoetst, JSON.stringify(r.r));
  waar("de kop noemt de norm", r.r.titel === "Verankerings- en overlappingslengte" && /EN 1992-1-1/.test(r.r.norm), JSON.stringify(r.r));
  const leeg = doorreken({});
  geenFouten(leeg, "zonder invoer");
  waar("zonder invoer rekent het blad met zijn beginwaarden: geval 1", leeg.uit.l_bd_toe === 480 && leeg.uit.l_0_toe === 480, `${leeg.uit.l_bd_toe} en ${leeg.uit.l_0_toe}`);
}

// ── 7. Papier, taal, catalogus en vertalingen ───────────────────────────────
console.log("\n7. Papier, taal, catalogus en vertalingen");
{
  const regels = tpl.split("\n");
  // Uitleg alleen op het scherm: elke cursieve regel is alleen-scherm, behalve de slotregel met wat er niet in zit.
  const cursief = regels.filter((l) => /^\s*'<i[ >]/.test(l));
  const opPapier = cursief.filter((l) => !/alleen-scherm/.test(l));
  waar("van de cursieve toelichtingen staat alleen de slotregel op papier", opPapier.length === 1 && /ook-afdruk/.test(opPapier[0]) && /α<sub>3<\/sub> = α<sub>4<\/sub> = 1,0/.test(opPapier[0]), opPapier.join(" | ").slice(0, 200));
  // Een regel met een formule staat alleen op het scherm; op papier staat de uitkomst in een kolom.
  const formule = regels.filter((l) => /^\s*[^'#@\s][^=']*=[^']*[*/(][^']*'/.test(l) && !/\?\{/.test(l));
  const zonder = formule.filter((l) => !/<span class="alleen-scherm"><\/span>'\s*$/.test(l));
  waar(`${formule.length} zichtbare formuleregels, elk alleen op het scherm`, formule.length >= 8 && zonder.length === 0, zonder.join(" | ").slice(0, 300));
  const r = doorreken(G1);
  waar("het blad zegt wat er niet in zit: geen bundels, geen gelaste verankeringen, geen regels van 8.8", /Geen bundels, geen gelaste verankeringen/.test(r.tekst) && /8\.8/.test(r.tekst));
  waar("en dat de aanbevolen waarden zijn gebruikt", /aanbevolen waarden/.test(r.tekst));
  const metScope = evaluateMetScope(parse(tpl), G1, SCOPE);
  const nb = leesNbKeuzes(tpl, metScope.nodes, metScope.scope).map((k) => `${k.naam} = ${k.waarde} (${k.artikel})`);
  waar("γ_c, γ_s en α_ct staan in de tabel met keuzes uit de nationale bijlage", nb.join("; ") === "γ_c = 1.5 (2.4.2.4(1)); γ_s = 1.15 (2.4.2.4(1)); α_ct = 1 (3.1.6(2))", nb.join("; "));

  // Engels: dezelfde getallen, de vertaalde kop en de namen.
  const v = bronVoorUitvoer(tpl, "en");
  waar("het blad heeft een Engelse vertaling", vertalingVoor(tpl, "en") !== null && v.bron !== tpl);
  for (const g of [G1, G2, G3, G4]) {
    const nl = doorreken(g).uit;
    const en = doorreken(g, v.bron, v.namen);
    const verschil = Object.keys({ ...nl, ...en.uit }).filter((k) => nl[k] !== en.uit[k]);
    waar(`${g.betonklasse}/ø${g.diameter}: in het Engels dezelfde getallen (${Object.keys(nl).length})`, verschil.length === 0 && Object.keys(nl).length > 15, verschil.join(", "));
  }
  const en = doorreken(G1, v.bron, v.namen);
  waar("de kop in het Engels", en.r.titel === "Anchorage and lap length" && /EN 1992-1-1/.test(en.r.norm), JSON.stringify(en.r));
  waar("'ongeldig' in het Engels", doorreken({ ...G1, c: "0" }, v.bron, v.namen).r.nietGetoetst === true);
  waar("l_bd,toe heet in het Engels l_bd,app", /app/.test(en.html) && !/\btoe\b/.test(en.tekst), en.tekst.slice(en.tekst.indexOf("4. Anchorage"), en.tekst.indexOf("4. Anchorage") + 200));

  const boom = readFileSync(new URL("../packages/desktop/src/components/calc/projectTree.ts", import.meta.url), "utf8");
  waar("de module staat in de catalogus, op 'controleren'", /templateId: "laplengte",[^}]*status: "controleren"/.test(boom));
  const index = readFileSync(new URL("../packages/desktop/src/templates/index.ts", import.meta.url), "utf8");
  waar("het blad staat in de templates", /"laplengte": laplengte,/.test(index));
  for (const taal of ["nl", "en", "lt"]) {
    const w = JSON.parse(readFileSync(new URL(`../packages/desktop/src/i18n/locales/${taal}/werkruimte.json`, import.meta.url), "utf8"));
    waar(`de naam in de catalogus (${taal})`, Boolean(w.catalogus.modules.laplengte));
  }
}

console.log(fouten === 0 ? `\nVerankerings- en overlappingslengte: ${getest} controles, alles in orde.` : `\n${fouten} van de ${getest} controles gezakt.`);
process.exit(fouten === 0 ? 0 : 1);
