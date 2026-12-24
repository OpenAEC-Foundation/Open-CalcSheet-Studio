/**
 * Controlescript voor het lesblad Drijvende woning (packages/desktop/src/insluiten/voorbeelden/),
 * dat de webversie insluit op een leerpagina (docs/insluiten.md).
 *
 * De verwachtingen zijn met de hand uitgerekend, hieronder in het commentaar, buiten het blad
 * om. Een verwachting alleen aanpassen met een handberekening die de nieuwe waarde aantoont.
 *
 *   1. De standaardinvoer: gewicht, diepgang, vrijboord, stabiliteit en scheefstand.
 *   2. Dezelfde hoek in elke hoekeenheid van de app (rad, deg, gra).
 *   3. Een smalle bak met een hoge woning: GM negatief, de melding instabiel, geen hoek.
 *   4. Een te zware woning: de bak zinkt.
 *   5. Het 3D-beeld bij de scheefstand.
 *   6. De wapening: zonder Open FEM Studio de melding, nooit een uitkomst.
 *      De wanden: de waterdruk met de hand, en het model van de hele bak dat het blad verstuurt.
 *   7. Het Engelse blad rekent hetzelfde als het Nederlandse.
 *
 * Draaien:  node scripts/check-insluiten.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, evaluate, evaluateMetScope, render, setAngleMode } from "../packages/core/dist/index.js";

const { leesGetallen } = await import("../packages/desktop/src/components/calc/bladLezen.ts");

const MAP = join(dirname(fileURLToPath(import.meta.url)), "../packages/desktop/src/insluiten/voorbeelden");
const bron = (bestand) => {
  const s = readFileSync(join(MAP, bestand), "utf8").replace(/\r\n/g, "\n");
  return s.slice(s.indexOf("`") + 1, s.lastIndexOf("`"));
};
const NL = bron("drijvende-woning.ts");
const EN = bron("drijvende-woning.en.ts");
const REKEN_FOUT = ["Error", "Undefined symbol", "NaN", "niet gedefinieerd", "Unexpected type", "Infinity", "is not defined"];

let fouten = 0;
let getest = 0;
const waar = (wat, ok, detail = "") => {
  getest++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK    " : "FOUT  "} ${wat}${ok || !detail ? "" : ` — ${detail}`}`);
};
const gelijk = (a, b, tol = 1e-3) => Number.isFinite(a) && Math.abs(a - b) <= tol * Math.abs(b);

function doorreken(tekst, waarden = {}) {
  // De projectgegevens die het blad leest: gevolgklasse CC2.
  const nodes = evaluate(parse(tekst), waarden, { CC: 2 });
  const html = render(nodes);
  const tekstUit = html.replace(/<annotation[\s\S]*?<\/annotation>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  return { uit: leesGetallen(nodes), tekst: tekstUit, html };
}
function toets(r, verwacht) {
  for (const [naam, doel] of Object.entries(verwacht)) {
    const ons = r.uit[naam];
    waar(`${naam.padEnd(7)} blad ${ons === undefined ? "—" : Number(ons.toPrecision(6))}   hand ${doel}`, ons !== undefined && gelijk(ons, doel));
  }
}
function geenFouten(r, wat) {
  const f = REKEN_FOUT.find((s) => r.tekst.includes(s));
  waar(`${wat}: geen rekenfout`, !f, f);
}

// 1. Standaardinvoer: L 12 m, B 7 m, H 2 m, wanden 200 mm, bodem 250 mm, beton 25 kN/m³,
//    woning 350 kN op 3,2 m, vloerlast 1 kN/m², P 20 kN op 3 m, zoet water.
//    V_bak = 12·7·0,25 + 2·0,2·(12 + 7 − 0,4)·(2 − 0,25) = 21 + 13,02 = 34,02 m³
//    G_bak = 25 · 34,02 = 850,5 kN;  Q = 1 · 84 = 84 kN;  W = 850,5 + 350 + 84 + 20 = 1304,5 kN
//    γ_w = 1000 · 9,81 = 9,81 kN/m³;  T = 1304,5 / (9,81 · 84) = 1,58305 m;  f = 0,41695 m
//    z_bak = (21 · 0,125 + 13,02 · 1,125) / 34,02 = 0,50772 m
//    KG = (850,5 · 0,50772 + 350 · 3,2 + 104 · 2) / 1304,5 = 1,34903 m
//    KB = 0,79153 m;  I_w = 12 · 7³ / 12 = 343 m⁴;  V_w = 84 · 1,58305 = 132,977 m³;  BM = 2,57940 m
//    GM = 0,79153 + 2,57940 − 1,34903 = 2,02190 m
//    tan φ = 20 · 3 / (1304,5 · 2,02190) = 0,022748;  φ = 1,3032°;  f_laag = 0,41695 − 3,5 · 0,022748 = 0,33733 m
console.log("1. Standaardinvoer");
setAngleMode("rad");
const std = doorreken(NL);
geenFouten(std, "standaard");
toets(std, { V_bak: 34.02, G_bak: 850.5, W: 1304.5, T: 1.58305, f: 0.41695, z_bak: 0.50772, KG: 1.34903, KB: 0.79153, BM: 2.5794, GM: 2.0219, t_φ: 0.022748, φ: 1.3032, f_laag: 0.33733 });

// 2. De hoek hangt niet af van de hoekeenheid van de app.
console.log("2. Hoekeenheid");
for (const modus of ["deg", "gra"]) {
  setAngleMode(modus);
  waar(`φ in modus ${modus}`, gelijk(doorreken(NL).uit.φ, 1.3032));
}
setAngleMode("rad");

// 3. B = 4,5 m en de woning hoog (z_op = 4,2 m):
//    V_bak = 13,5 + 0,4 · 16,1 · 1,75 = 24,77 m³; W = 619,25 + 350 + 54 + 20 = 1043,25 kN;
//    T = 1043,25 / (9,81 · 54) = 1,96936 m; I_w = 12 · 4,5³ / 12 = 91,125 m⁴; V_w = 106,345 m³; BM = 0,85688 m;
//    z_bak = (13,5 · 0,125 + 11,27 · 1,125) / 24,77 = 0,57999 m; KG = (619,25 · 0,57999 + 1470 + 148) / 1043,25 = 1,89519 m
//    GM = 0,98468 + 0,85688 − 1,89519 = −0,05363 m: instabiel.
console.log("3. Smalle bak, hoge woning");
const smal = doorreken(NL, { B: "4.5", z_op: "4.2" });
geenFouten(smal, "smal");
toets(smal, { T: 1.96936, GM: -0.05363 });
waar("melding instabiel", smal.tekst.includes("instabiel"));
// Alleen het 3D-beeld van de wapening, niet dat van de scheefstand.
waar("geen hellingshoek en geen 3D-beeld van de scheefstand", smal.uit.φ === undefined && (smal.html.match(/class="calc-3d"/g) ?? []).length === 1);

// 4. Woning van 2000 kN: W = 850,5 + 2000 + 84 + 20 = 2954,5 kN; T = 3,58538 m > H = 2 m.
console.log("4. Te zware woning");
const zwaar = doorreken(NL, { G_op: "2000" });
geenFouten(zwaar, "zwaar");
toets(zwaar, { T: 3.58538 });
waar("melding zinkt", zwaar.tekst.includes("zinkt"));
waar("geen stabiliteit en geen wapening", zwaar.uit.GM === undefined && !zwaar.tekst.includes("FEM-model"));

// 5. Het 3D-beeld bij de scheefstand: er, en zonder meldingen over onleesbare regels.
console.log("5. 3D-beeld");
waar("3D-beeld bij de scheefstand", std.html.includes("calc-3d"));
const scene = /data-scene="([^"]*)"/.exec(std.html)?.[1]?.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
let sc = null;
try { sc = scene ? JSON.parse(scene) : null; } catch { sc = null; }
waar("scène gelezen, met de bak, de woning, het water en de last", !!sc && (sc.elementen?.length ?? 0) >= 8, `elementen: ${sc?.elementen?.length}`);
const melding = /calc-3d-melding">([^<]*)/.exec(std.html)?.[1];
waar("geen meldingen bij het 3D-beeld", !melding, melding);

// 6. De wapening van de bodem: het model gaat naar Open FEM Studio. Hier is die er niet, dus het blad
//    zegt dat het nog niet gerekend is en geeft geen uitkomst. γ_Gd = max(1,35; 1,2) en γ_Q = 1,5 bij CC2.
//    p_G = (850,5 + 350) / 84 = 14,2917 kN/m²; p_Q = (84 + 20) / 84 = 1,2381 kN/m².
//    De uitkomst met Open FEM Studio staat in docs/insluiten.md.
console.log("6. Wapening (zonder Open FEM Studio)");
toets(std, { γ_Gd: 1.35, γ_Q: 1.5, p_G: 14.2917, p_Q: 1.2381 });
waar("FEM-model in het blad zonder fouten in de regels", std.tekst.includes("FEM-model") && !/regel \d+:/.test(std.tekst));
waar("melding nog niet gerekend", std.tekst.includes("Nog niet gerekend"));
waar("geen benutting zonder antwoord", std.uit.UC_wap === undefined);

// De wanden. Waterdiepte aan de lage kant d_l = 1,58305 + 3,5 · 0,022748 = 1,66267 m;
//    p_vd = 1,35 · 14,2917 + 1,5 · 1,2381 = 21,1509 kN/m²; p_w = 21,1509 · 1,66267 / 1,58305 = 22,2147 kN/m².
//    Een kwart van de bak op de harten van de platen: 5,9 × 3,4 m, wand 1,875 m boven het hart van de bodem.
//    Vanaf dat hart (0,125 m) is de waterdruk per meter wand ½ · (22,2147 / 1,66267) · (1,66267 − 0,125)² = 15,7955 kN/m.
//    Lange wand: 15,7955 · 5,9 = 93,193 kN in +y; korte wand: 15,7955 · 3,4 = 53,705 kN in −x.
//    Verticaal: (21,1509 − 1,35 · 25 · 0,25) · 5,9 · 3,4 − 1,35 · 25 · 0,2 · 1,875 · (5,9 + 3,4) = 137,33 kN omhoog.
console.log("6b. Wanden (zonder Open FEM Studio)");
toets(std, { d_l: 1.66267, p_vd: 21.1509, p_w: 22.2147 });
const verzoekVan = (tekst, waarden = {}) => {
  const uit = [];
  const gezien = new Set();
  const zoek = (x) => {
    if (!x || typeof x !== "object" || gezien.has(x)) return;
    gezien.add(x);
    if (typeof x.hash === "string" && x.argumenten?.shellElements) uit.push(x.argumenten);
    else Object.values(x).forEach(zoek);
  };
  zoek(evaluateMetScope(parse(tekst), waarden, { CC: 2 }, { toetsModus: "vragen", toetsingen: {} }).nodes);
  return uit[0];
};
{
  const m = verzoekVan(NL);
  waar("het blad verstuurt het model van bodem en wanden", !!m);
  const p = new Map(m.nodes.map((n) => [n.id, n]));
  waar("knopen doorgenummerd, elke knoop op een eigen plek", m.nodes.every((n, i) => n.id === i + 1) && new Set(m.nodes.map((n) => [n.x, n.y, n.z].map((v) => v.toFixed(6)).join())).size === m.nodes.length);
  const opp = new Map();
  for (const e of m.shellElements) {
    const [a, b, , d] = e.nodeIds.map((i) => p.get(i));
    const lengte = (q) => Math.hypot(q.x - a.x, q.y - a.y, q.z - a.z);
    opp.set(e.plateId, (opp.get(e.plateId) ?? 0) + lengte(b) * lengte(d));
  }
  const som = (as) => m.surfaceLoads.reduce((s, l) => s + l[as] * opp.get(l.plateId), 0);
  waar("waterdruk op de lange wand 93,19 kN naar binnen", gelijk(som("qyKnPerM2"), 93.193), som("qyKnPerM2"));
  waar("waterdruk op de korte wand 53,70 kN naar binnen", gelijk(som("qxKnPerM2"), -53.705), som("qxKnPerM2"));
  waar("verticaal 137,33 kN omhoog", gelijk(som("qzKnPerM2"), 137.33), som("qzKnPerM2"));
  const boven = (mm) => mm.supports.filter((s) => Math.abs(p.get(s.nodeId).z - 1.875) < 1e-6);
  waar("bovenrand vrij: horizontaal alleen de symmetrie vast", boven(m).filter((s) => s.ux || s.uy).length === 2 && boven(m).every((s) => s.uz));
  waar("bovenrand gesteund: elke knoop horizontaal vast", boven(verzoekVan(NL, { wandkop: "1" })).every((s) => s.ux || s.uy));
  waar("Engels: hetzelfde model", JSON.stringify({ ...verzoekVan(EN), materials: 0 }) === JSON.stringify({ ...m, materials: 0 }));
  waar("wapening van de wanden zoals de bodem", /buiten: liggend ø ?12 – ?100 mm \( ?1131 mm²\/m\) en staand ø ?12 – ?100 mm \( ?1131 mm²\/m\)/.test(std.tekst));
  const eigen = doorreken(NL, { wap_wand: "2", ø_h: "10", s_h: "150", ø_v: "8", s_v: "100" });
  geenFouten(eigen, "eigen wandwapening");
  waar("eigen wapening van de wanden: 524 en 503 mm²/m", /liggend ø ?10 – ?150 mm \( ?524 mm²\/m\) en staand ø ?8 – ?100 mm \( ?503 mm²\/m\)/.test(eigen.tekst));
  // Netten: 4 · (35 + 9 + 3) = 188 mm past in 200 mm, niet in 180 mm.
  waar("een te dunne wand: melding en geen model", doorreken(NL, { t_w: "180" }).tekst.includes("passen niet in de wand") && !verzoekVan(NL, { t_w: "180" }));
}

// 7. Het Engelse blad: dezelfde uitkomsten onder zijn eigen namen.
console.log("7. Engels blad");
const en = doorreken(EN);
geenFouten(en, "Engels");
for (const [nl, eng] of [["V_bak", "V_hull"], ["W", "W"], ["T", "T"], ["f", "f"], ["KG", "KG"], ["GM", "GM"], ["φ", "φ"], ["f_laag", "f_low"], ["p_G", "p_G"], ["p_Q", "p_Q"]]) {
  waar(`${eng} gelijk aan ${nl}`, gelijk(en.uit[eng], std.uit[nl], 1e-9));
}
waar("Engels: twee 3D-beelden (scheefstand en wapening)", (en.html.match(/class="calc-3d"/g) ?? []).length === 2);
waar("Engels: melding not calculated", en.tekst.includes("Not calculated yet"));
const enSmal = doorreken(EN, { B: "4.5", z_h: "4.2" });
waar("Engels: melding unstable", enSmal.tekst.includes("unstable"));


// 8. Netten of maatwerkstaven: de aanwezige wapening per richting, en de 3D-beelden zonder meldingen.
//    Net ø12-100: 1000 · π · 12² / (4 · 100) = 1130,97 mm²/m in beide richtingen.
//    Maatwerk ø16-200 in x en ø10-150 in y: 1005,31 en 523,60 mm²/m.
console.log("8. Netten en maatwerkstaven");
// a_s staat achter #hide; het blad noemt hem afgerond in de regel over de wapening.
waar("netten ø12-100: 1131 mm²/m", std.tekst.includes("dat is 1131 mm²/m"));
waar("netten: 2 3D-beelden zonder meldingen", (std.html.match(/class="calc-3d"/g) ?? []).length === 2 && !std.html.includes("calc-3d-melding"));
const maat = doorreken(NL, { wap_soort: "2", ø_x: "16", s_x: "200", ø_y: "10", s_y: "150" });
geenFouten(maat, "maatwerk");
waar("maatwerk: 1005 en 524 mm²/m", maat.tekst.includes("1005 mm²/m)") && maat.tekst.includes("524 mm²/m)"));
waar("maatwerk: 3D zonder meldingen", !maat.html.includes("calc-3d-melding"));
const net8 = doorreken(NL, { net: "8150" });
waar("net ø8-150: 335 mm²/m", net8.tekst.includes("dat is 335 mm²/m"));
const enMaat = doorreken(EN, { reinf_type: "2", ø_x: "16", s_x: "200", ø_y: "10", s_y: "150" });
waar("Engels maatwerk: 1005 en 524 mm²/m", enMaat.tekst.includes("1005 mm²/m)") && enMaat.tekst.includes("524 mm²/m)"));


// 9. Het component <ocs-blad> (public/ocs-blad.js) in een pagina, met jsdom: het frame en zijn
//    adres, vanaf de map van het script of uit `bron`, en de attributen.
console.log("9. Het component <ocs-blad>");
{
  const { JSDOM } = await import("jsdom");
  const code = readFileSync(join(MAP, "../../../public/ocs-blad.js"), "utf8");
  const dom = new JSDOM(`<!doctype html><body></body>`, { url: "https://academy.example/les/1.html", runScripts: "outside-only" });
  const w = dom.window;
  // Zoals <script src="/calcsheet/ocs-blad.js">: document.currentScript wijst naar die map.
  Object.defineProperty(w.document, "currentScript", { configurable: true, get: () => ({ src: "https://academy.example/calcsheet/ocs-blad.js" }) });
  w.eval(code);
  const maak = (html) => {
    w.document.body.innerHTML = html;
    const el = w.document.body.firstElementChild;
    return { el, frame: el.shadowRoot?.querySelector("iframe") };
  };
  const a = maak(`<ocs-blad voorbeeld="drijvende-woning" taal="nl"></ocs-blad>`);
  waar("een frame in het element", !!a.frame);
  waar("adres naast het script, in de stand insluiten", a.frame?.getAttribute("src") === "https://academy.example/calcsheet/index.html?insluiten&voorbeeld=drijvende-woning&taal=nl", a.frame?.getAttribute("src"));
  waar("standaardhoogte 760px en de naam als titel", a.frame?.style.height === "760px" && a.frame?.title === "drijvende-woning");
  a.el.setAttribute("taal", "en");
  waar("een attribuut wijzigen laadt het frame opnieuw", a.frame?.getAttribute("src").endsWith("taal=en"), a.frame?.getAttribute("src"));
  const b = maak(`<ocs-blad module="balklaag" code hoogte="80vh" titel="Balklaag" bron="https://open-calculations-studio.open-aec.com"></ocs-blad>`);
  waar("bron, module en code", b.frame?.getAttribute("src") === "https://open-calculations-studio.open-aec.com/index.html?insluiten&module=balklaag&code=ja", b.frame?.getAttribute("src"));
  waar("hoogte en titel", b.frame?.style.height === "80vh" && b.frame?.title === "Balklaag");
  w.eval(code);
  waar("het script twee keer laden geeft geen fout", true);
}

// 10. De webversie voor de release: relatieve paden en het component erin.
console.log("10. De webversie voor de release");
{
  const pakket = JSON.parse(readFileSync(join(MAP, "../../../package.json"), "utf8"));
  waar("build:web bouwt met --base ./ naar dist-web", /vite build --base \.\/ --outDir dist-web/.test(pakket.scripts["build:web"] ?? ""), pakket.scripts["build:web"]);
  const klaar = readFileSync(join(MAP, "../../../../../scripts/release/assets-klaarzetten.sh"), "utf8");
  waar("een release eist de zip van de webversie", klaar.includes('"_${VERSIE}_web.zip"'));
  const wf = readFileSync(join(MAP, "../../../../../.github/workflows/desktop-ondertekend.yml"), "utf8");
  waar("de bouw levert hem als artifact open-calcsheet-studio-web", wf.includes("name: open-calcsheet-studio-web") && wf.includes("node scripts/bouw-web.mjs"));
}

console.log(`\n${getest - fouten}/${getest} geslaagd`);
process.exit(fouten ? 1 : 0);
