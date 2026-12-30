/**
 * Controlescript voor de module Pons (templates/pons.cpd) en voor de normlabels van de
 * modules in het scherm "Module toevoegen" en in modules_list.
 *
 * Geen referentieberekening beschikbaar: de gevallen zijn met de hand uitgewerkt volgens
 * NEN-EN 1992-1-1, 6.4, hieronder in de code buiten het blad om. Een verwachting alleen
 * aanpassen met een handberekening die aantoont dat de nieuwe waarde juist is.
 *
 *   1. Standaardinvoer: plaat 220 mm, Ø12-150 in x en y, C30/37, ronde paal Ø400 binnen
 *      in de plaat, V_Ed = 400 kN. Zonder ponswapening te zwak, met ponswapening goed.
 *   2. Zonder ponswapening goed (V_Ed = 200 kN) en te zwaar bij het steunvlak (hoek).
 *   3. Rechthoekig steunvlak aan een rand en in een hoek: u_0 en u_1 volgens 6.4.5(3)
 *      en figuur 6.15.
 *   4. Alle takken rekenen zonder fout, met een 3D-beeld zonder meldingen.
 *   5. De app leest kop, UC en oordeel; in het Engels dezelfde getallen.
 *   6. De module zit in de app: sjabloon, catalogus, namen, beeld, MCP.
 *   7. Normlabels: elke rekenmodule heeft ze, de normen staan in de rekentekst, en
 *      normLabels splitst en ordent ze.
 *
 * Draaien:  node scripts/check-pons.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parse, evaluate, render } from "../packages/core/dist/index.js";
import { laadTemplate } from "./lib/refcheck.mjs";

const { leesResultaat, leesGetallen } = await import("../packages/desktop/src/components/calc/bladLezen.ts");
const { bronVoorUitvoer } = await import("../packages/desktop/src/templates/vertalingen.ts");
const { moduleCatalogus, modulesPerTemplate, normLabels, NB } = await import("../packages/desktop/src/components/calc/projectTree.ts");

const hier = dirname(fileURLToPath(import.meta.url));
const TEMPLATES = join(hier, "../packages/desktop/src/templates");
const PONS = readFileSync(join(TEMPLATES, "pons.cpd"), "utf8").replace(/\r\n/g, "\n");
const SCOPE = { CC: 2, RC: 2, K_FI: 1, DesignLife: 50 };

let fouten = 0;
let aantal = 0;
const meld = (ok, wat, detail = "") => {
  aantal++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : `\n         ${detail}`}`);
};
/**
 * Binnen een relatieve marge, of absoluut bij kleine getallen. leesGetallen geeft een naam
 * met een komma met een liggend streepje: v_Ed,1 is v_Ed_1.
 */
const dicht = (a, b, rel = 0.002) => Number.isFinite(a) && Math.abs(a - b) <= Math.max(rel * Math.abs(b), 1e-6);
const toets = (got, verwacht, wat, rel) => meld(dicht(got, verwacht, rel), `${wat} = ${verwacht.toPrecision(4)}`, `blad: ${got}`);

const plat = (l) => l.flatMap((n) => [n, ...plat(n.children ?? [])]);
function reken(invoer, bron = PONS, opties) {
  const nodes = evaluate(parse(bron), invoer, SCOPE, opties);
  return { nodes, g: leesGetallen(nodes), r: leesResultaat(nodes, "x"), alle: plat(nodes) };
}

// De handberekening, los van het blad (NEN-EN 1992-1-1, 6.4).
function hand({ h = 220, c = 30, fck = 30, ox = 12, sx = 150, oy = 12, sy = 150, D = 400, V = 400, β = 1.15, osw = 10 } = {}) {
  const dx = h - c - ox / 2;
  const dy = h - c - ox - oy / 2;
  const d = (dx + dy) / 2;
  const ρx = (Math.PI * ox ** 2 / 4 * 1000 / sx) / (1000 * dx);
  const ρy = (Math.PI * oy ** 2 / 4 * 1000 / sy) / (1000 * dy);
  const ρ = Math.min(Math.sqrt(ρx * ρy), 0.02);
  const k = Math.min(1 + Math.sqrt(200 / d), 2);
  const fcd = fck / 1.5;
  const u0 = Math.PI * D;
  const u1 = 2 * Math.PI * (D / 2 + 2 * d);
  const vEd0 = β * V * 1e3 / (u0 * d);
  const vRdmax = 0.4 * 0.6 * (1 - fck / 250) * fcd;
  const vEd1 = β * V * 1e3 / (u1 * d);
  const vmin = 0.035 * k ** 1.5 * Math.sqrt(fck);
  const vRdc = Math.max(0.18 / 1.5 * k * (100 * ρ * fck) ** (1 / 3), vmin);
  // Ponswapening (6.52): s_r = 0,75·d, f_ywd,ef = 250 + 0,25·d ≤ f_yd.
  const sr = 0.75 * d;
  const fywd = Math.min(250 + 0.25 * d, 500 / 1.15);
  const Asw = (vEd1 - 0.75 * vRdc) * u1 * sr / (1.5 * fywd);
  const Astaaf = Math.PI * osw ** 2 / 4;
  const nst = Math.max(Math.ceil(Asw / Astaaf), Math.ceil(u1 / (1.5 * d)));
  const vRdcs = 0.75 * vRdc + 1.5 * d / sr * nst * Astaaf * fywd / (u1 * d);
  const uout = β * V * 1e3 / (vRdc * d);
  const aout = uout / (2 * Math.PI) - D / 2;
  const nom = Math.max(1, Math.ceil((aout - 2 * d) / sr) + 1);
  const Astmin = 0.08 * Math.sqrt(fck) / 500 * sr * d;
  return { d, ρ, k, u0, u1, vEd0, vRdmax, vEd1, vRdc, UC0: vEd0 / vRdmax, UC1: vEd1 / vRdc, Asw, nst, vRdcs, UCcs: vEd1 / vRdcs, uout, aout, nom, UCst: Astmin / Astaaf };
}
const ru = (u) => Math.ceil(u * 100) / 100;

// ── 1. Standaardinvoer ──────────────────────────────────────────────────────
console.log("\n1. Standaardinvoer: ronde paal Ø400 binnen in de plaat, V_Ed = 400 kN");
{
  const v = hand();
  const { g, r, alle } = reken({});
  toets(g.d, v.d, "d [mm]");
  toets(g["ρ_l"], v.ρ, "ρ_l");
  toets(g.k, v.k, "k");
  toets(g.u_0, v.u0, "u_0 [mm]");
  toets(g.u_1, v.u1, "u_1 [mm]");
  toets(g.v_Ed_0, v.vEd0, "v_Ed,0 [N/mm²]");
  toets(g.v_Rd_max, v.vRdmax, "v_Rd,max [N/mm²]");
  toets(g.v_Ed_1, v.vEd1, "v_Ed,1 [N/mm²]");
  toets(g.v_Rd_c, v.vRdc, "v_Rd,c [N/mm²]");
  toets(g.UC_0, v.UC0, "UC_0");
  toets(g.UC_1, v.UC1, "UC_1 zonder ponswapening");
  meld(v.UC1 > 1 && v.UC0 <= 1, "zonder ponswapening te zwak, bij het steunvlak goed");
  toets(g.A_sw, v.Asw, "A_sw per omtrek [mm²]");
  meld(g.n_st === v.nst, `n_st = ${v.nst} staven per omtrek`, `blad: ${g.n_st}`);
  toets(g.v_Rd_cs, v.vRdcs, "v_Rd,cs [N/mm²]");
  toets(g.UC_cs, v.UCcs, "UC_cs met ponswapening");
  toets(g.u_out, v.uout, "u_out [mm]");
  toets(g.a_out, v.aout, "a_out [mm]", 0.005);
  meld(g.n_om === v.nom, `n_om = ${v.nom} omtrekken`, `blad: ${g.n_om}`);
  toets(g.UC_max, ru(Math.max(v.UC0, v.UCcs, v.UCst)), "UC_max (naar boven afgerond)");
  meld(r.voldoet === true && r.uc === g.UC_max, "de app leest: voldoet, met UC_max", JSON.stringify(r));
  const tekst = alle.filter((n) => n.type === "text").map((n) => n.text).join(" ");
  meld(/Pons voldoet met ponswapening/.test(tekst) && /3 omtrekken van 14 × Ø10/.test(tekst), "het oordeel noemt de omtrekken en de staven");
  console.log(`         UC_0 = ${g.UC_0}, UC_1 = ${g.UC_1} (zonder), UC_cs = ${g.UC_cs} (met), UC_max = ${g.UC_max}`);
}

// ── 2. Zonder ponswapening goed, en te zwaar bij het steunvlak ───────────────
console.log("\n2. Zonder ponswapening en bij het steunvlak");
{
  const v = hand({ V: 200 });
  const { g, r } = reken({ V_Ed: "200" });
  toets(g.UC_1, v.UC1, "V_Ed = 200 kN: UC_1");
  meld(r.voldoet === true && r.uc === ru(Math.max(v.UC0, v.UC1)), "voldoet zonder ponswapening, UC_max = max(UC_0; UC_1)", JSON.stringify(r));
  meld(g.A_sw === undefined && g.n_st === undefined && g.UC_cs === undefined, "geen ponswapening in de uitwerking");

  // In een hoek, rond Ø400: u_0 = min(3d; c_1 + c_2) = 534 mm, β = 1,5.
  const h = reken({ ligging: "3" });
  const d = hand().d;
  toets(h.g.u_0, Math.min(3 * d, 800), "hoek: u_0 = min(3d; c_1 + c_2)");
  toets(h.g.UC_0, 1.5 * 400e3 / (Math.min(3 * d, 800) * d) / hand().vRdmax, "hoek: UC_0 met β = 1,5");
  meld(h.r.voldoet === false && h.g.UC_0 > 1 && h.g.A_sw === undefined, "hoek: te zwaar bij het steunvlak, ponswapening helpt niet", JSON.stringify(h.r));

  // Te dunne staaf: Ø4 onder de minimumwapening per staaf (9.11), dan voldoet het blad niet.
  const dun = reken({ "ø_sw": "4" });
  meld(dun.g.UC_cs <= 1 && dun.r.voldoet === false && dun.r.uc > 1, "Ø4 dunner dan de minimumwapening: voldoet niet", JSON.stringify(dun.r));
}

// ── 3. Rechthoekig steunvlak aan een rand en in een hoek ─────────────────────
console.log("\n3. Rechthoekig steunvlak 300 × 400, aan een rand en in een hoek (figuur 6.15)");
{
  const d = hand().d;
  const c1 = 300, c2 = 400;
  const rand = reken({ vorm: "2", c_1: "300", c_2: "400", ligging: "2", V_Ed: "250" });
  toets(rand.g.u_0, Math.min(c2 + 3 * d, c2 + 2 * c1), "rand: u_0 = min(c_2 + 3d; c_2 + 2c_1)");
  toets(rand.g.u_1, c2 + 2 * c1 + 2 * Math.PI * d, "rand: u_1 = c_2 + 2c_1 + 2πd");
  toets(rand.g.v_Ed_1, 1.4 * 250e3 / ((c2 + 2 * c1 + 2 * Math.PI * d) * d), "rand: v_Ed,1 met β = 1,4");
  const hoek = reken({ vorm: "2", c_1: "300", c_2: "400", ligging: "3", V_Ed: "150" });
  toets(hoek.g.u_0, Math.min(3 * d, c1 + c2), "hoek: u_0 = min(3d; c_1 + c_2)");
  toets(hoek.g.u_1, c1 + c2 + Math.PI * d, "hoek: u_1 = c_1 + c_2 + πd");
  const binnen = reken({ vorm: "2", c_1: "300", c_2: "400" });
  toets(binnen.g.u_0, 2 * (c1 + c2), "binnen: u_0 = 2(c_1 + c_2)");
  toets(binnen.g.u_1, 2 * (c1 + c2) + 4 * Math.PI * d, "binnen: u_1 = 2(c_1 + c_2) + 4πd");
  // Een last binnen u_1 gaat er binnen in de plaat af: A_1 = c_1c_2 + 4d(c_1 + c_2) + 4πd².
  const q = reken({ vorm: "2", c_1: "300", c_2: "400", q_Ed: "20" });
  const A1 = (c1 * c2 + 4 * d * (c1 + c2) + 4 * Math.PI * d * d) / 1e6;
  toets(q.g["ΔV_Ed"], 20 * A1, "ΔV_Ed = q_Ed·A_1 [kN]");
}

// ── 4. Alle takken zonder fout ──────────────────────────────────────────────
console.log("\n4. Alle takken zonder fout");
const GEVALLEN = [
  {}, { V_Ed: "200" }, { V_Ed: "700" }, { V_Ed: "1500" }, { ligging: "2" }, { ligging: "3" }, { q_Ed: "20" },
  { vorm: "2" }, { vorm: "2", ligging: "2", V_Ed: "300" }, { vorm: "2", ligging: "3", V_Ed: "200" }, { "ø_sw": "4" },
  { betonklasse: "20" }, { betonklasse: "45", h: "300" },
];
{
  const fout = [];
  for (const invoer of GEVALLEN) {
    const { nodes, alle } = reken(invoer);
    const html = render(nodes);
    const drie = alle.find((n) => n.type === "3d");
    if (/Error|NaN|undefined|Infinity/.test(html)) fout.push(`${JSON.stringify(invoer)}: ${html.match(/.{0,60}(?:Error|NaN|undefined|Infinity).{0,60}/)?.[0]}`);
    if (!drie || drie.meldingen.length || drie.scene.elementen.length < 20) fout.push(`${JSON.stringify(invoer)}: 3D ${JSON.stringify(drie?.meldingen)}`);
    if ((html.match(/<svg/g) ?? []).length < 2) fout.push(`${JSON.stringify(invoer)}: plattegrond of doorsnede ontbreekt`);
  }
  meld(fout.length === 0, `${GEVALLEN.length} gevallen: geen fout, plattegrond, doorsnede en 3D-beeld`, fout.join("\n         "));
}

// ── 5. Kop, oordeel en de Engelse uitvoer ────────────────────────────────────
console.log("\n5. Kop, oordeel en de Engelse uitvoer");
{
  const { r } = reken({});
  meld(r.titel === "Pons" && /EN 1992-1-1/.test(r.norm), "kop en norm", `${r.titel} / ${r.norm}`);
  const en = bronVoorUitvoer(PONS, "en");
  meld(en.bron !== PONS && en.bron.startsWith('"Punching shear — slab on a column or pile to EN 1992-1-1'), "de Engelse kop");
  for (const invoer of [{}, { V_Ed: "200" }, { ligging: "3" }, { vorm: "2", ligging: "2", V_Ed: "300" }]) {
    const a = reken(invoer);
    const b = reken(invoer, en.bron, { taal: "en" });
    const verschil = Object.keys({ ...a.g, ...b.g }).filter((k) => a.g[k] !== b.g[k]);
    meld(verschil.length === 0 && b.r.uc === a.r.uc && b.r.voldoet === a.r.voldoet && /Punching shear/.test(b.r.titel),
      `${JSON.stringify(invoer)}: in het Engels dezelfde getallen en hetzelfde oordeel (${b.r.voldoet ? "OK" : "not OK"})`, `${verschil.join(", ")} ${JSON.stringify(b.r)}`);
  }
}

// ── 6. De module in de app ──────────────────────────────────────────────────
console.log("\n6. De module in de app");
{
  const index = readFileSync(join(TEMPLATES, "index.ts"), "utf8");
  meld(/import pons from "\.\/pons\.cpd\?raw";/.test(index) && /"pons": pons,/.test(index), "templates/index.ts levert pons.cpd als sjabloon pons");
  const info = modulesPerTemplate.pons;
  meld(info?.categorie === "Beton" && info.status === "controleren", "in de catalogus onder Beton, te controleren (toetsing staat er, nog niet op een referentieberekening)", JSON.stringify(info));
  for (const taal of ["nl", "en", "lt"]) {
    const w = JSON.parse(readFileSync(join(hier, `../packages/desktop/src/i18n/locales/${taal}/werkruimte.json`), "utf8"));
    meld(typeof w.catalogus.modules.pons === "string" && w.catalogus.modules.pons.length > 0, `de naam in de catalogus (${taal})`, w.catalogus.modules.pons);
    meld(["kop", "alle", "filter", "wis", "uitleg"].every((k) => typeof w.kiezer.normen?.[k] === "string") && w.kiezer.normen.filter.includes("{{norm}}"),
      `de teksten van de normlabels (${taal})`);
  }
  meld(existsSync(join(hier, "../packages/desktop/src/assets/module-beelden/pons.webp")), "een eigen beeld in de modulekiezer");

  const { MCP_TOOLS } = await import("../packages/desktop/src/mcp/tools.ts");
  const { maakApp, maakContext } = await import("./lib/mcpproef.mjs");
  const { verwerkMcpBericht } = await import("../packages/desktop/src/mcp/dispatcher.ts");
  const app = maakApp({ sjablonen: { pons: PONS, balklaag: laadTemplate("balklaag.ts") } });
  const deps = { tools: MCP_TOOLS, serverInfo: { name: "open-calcsheet-studio", version: "0.0.0-check" }, context: () => maakContext(app.omgeving, { alleenLezen: false, gepauzeerd: false })() };
  let nr = 0;
  const roep = async (name, args = {}) => JSON.parse(await verwerkMcpBericht(JSON.stringify({ jsonrpc: "2.0", id: ++nr, method: "tools/call", params: { name, arguments: args } }), deps)).result;
  const lijst = (await roep("modules_list")).structuredContent.modules;
  const pons = lijst.find((m) => m.templateId === "pons");
  meld(pons?.available === true && JSON.stringify(pons.standards) === JSON.stringify(["NEN-EN 1992-1-1", "NB"]), "modules_list: pons met de normen NEN-EN 1992-1-1 en NB", JSON.stringify(pons));
  const balk = lijst.find((m) => m.templateId === "balklaag");
  meld(JSON.stringify(balk?.standards) === JSON.stringify(["NEN-EN 1990", "NEN-EN 1991-1-1", "NEN-EN 1995-1-1", "NB"]), "modules_list: balklaag met haar normen", JSON.stringify(balk?.standards));
  meld(lijst.every((m) => Array.isArray(m.standards)), "modules_list: elke module heeft de lijst standards (soms leeg)");
  const toe = await roep("sheet_add", { templateId: "pons" });
  const id = toe?.structuredContent?.id;
  const uit = await roep("sheet_evaluate", { id });
  meld(!uit?.isError && dicht(uit?.structuredContent?.uc, 0.51, 0), "sheet_add en sheet_evaluate: UC 0,51", JSON.stringify(uit?.structuredContent ?? uit).slice(0, 300));
}

// ── 7. Normlabels ───────────────────────────────────────────────────────────
console.log("\n7. Normlabels");
{
  meld(JSON.stringify(normLabels(["NEN-EN 1992-1-1 + NB"])) === JSON.stringify(["NEN-EN 1992-1-1", NB]), "normLabels: \"+ NB\" wordt een eigen label");
  meld(JSON.stringify(normLabels(["NB", "NEN-EN 1995-1-1", "NEN-EN 1990", "NEN-EN 1990 + NB", "CUR-Aanbeveling 36"])) === JSON.stringify(["NEN-EN 1990", "NEN-EN 1995-1-1", "CUR-Aanbeveling 36", NB]),
    "normLabels: elke norm één keer, in vaste volgorde, NB achteraan", JSON.stringify(normLabels(["NB", "NEN-EN 1995-1-1", "NEN-EN 1990", "NEN-EN 1990 + NB", "CUR-Aanbeveling 36"])));
  meld(normLabels(undefined).length === 0 && normLabels([]).length === 0, "normLabels: zonder normen geen labels");

  // Elke rekenmodule heeft normen; de rapporthoofdstukken en de doorsnede (mechanica) niet.
  const ZONDER = new Set(["doorsnede-spanningen", "rapport-voorblad", "rapport-h1", "rapport-h2", "rapport-h3", "rapport-h4", "rapport-h5", "rapport-h6"]);
  /**
   * Een norm die het blad toepast zonder hem met naam te noemen: de belastingfactoren per
   * gevolgklasse (NEN-EN 1990) in de poeren en de vloer, de betonsterkte en voorspanning
   * (NEN-EN 1992-1-1) in de voorgespannen paal.
   */
  const ZONDER_NAAM = {
    tweepaalspoer: ["NEN-EN 1990"], meerpaalspoer: ["NEN-EN 1990"], "vloer-op-palen": ["NEN-EN 1990"],
    "voorgespannen-heipaal": ["NEN-EN 1992-1-1"],
  };
  const items = (l) => l.flatMap((n) => (n.kind === "item" ? [n] : items(n.children)));
  const bronVan = (tid) => {
    const cpd = join(TEMPLATES, `${tid}.cpd`);
    return existsSync(cpd) ? readFileSync(cpd, "utf8") : existsSync(join(TEMPLATES, `${tid}.ts`)) ? laadTemplate(`${tid}.ts`) : null;
  };
  const zonderNormen = [], vreemd = [], nietInTekst = [], ongesorteerd = [];
  for (const item of items(moduleCatalogus)) {
    if (ZONDER.has(item.templateId)) continue;
    const normen = item.normen ?? [];
    if (normen.length === 0) { zonderNormen.push(item.templateId); continue; }
    if (JSON.stringify(normLabels(normen)) !== JSON.stringify(normen)) ongesorteerd.push(item.templateId);
    for (const n of normen) if (n !== NB && !/^NEN-EN \d{3,5}(-\d+){0,2}$/.test(n)) vreemd.push(`${item.templateId}: ${n}`);
    const bron = bronVan(item.templateId);
    if (bron === null) continue;
    for (const n of normen) {
      if (n === NB || (ZONDER_NAAM[item.templateId] ?? []).includes(n)) continue;
      // "EN 1992-1-1" en niet een langer nummer als "EN 1992-1-10".
      if (!new RegExp(`EN ${n.replace("NEN-EN ", "").replace(/-/g, "\\-")}(?![\\d-])`).test(bron)) nietInTekst.push(`${item.templateId}: ${n}`);
    }
  }
  meld(zonderNormen.length === 0, "elke rekenmodule in de catalogus heeft normlabels", zonderNormen.join(", "));
  meld(vreemd.length === 0, "een label is een NEN-EN-norm of NB", vreemd.join(", "));
  meld(ongesorteerd.length === 0, "de labels staan in de volgorde van normLabels", ongesorteerd.join(", "));
  meld(nietInTekst.length === 0, "elke norm staat in de rekentekst van de module", nietInTekst.join(", "));
  meld(JSON.stringify(modulesPerTemplate.hoeklassen?.normen) === JSON.stringify(["NEN-EN 1993-1-1", "NEN-EN 1993-1-8", NB]), "modulesPerTemplate draagt de normen mee");

  // Het scherm Module toevoegen: labels op de tegel, een filter boven de lijst, zoeken op een norm.
  const kiezer = readFileSync(join(hier, "../packages/desktop/src/components/calc/ModuleKiezer.tsx"), "utf8");
  meld(/<NormLabels normen=\{item\.normen\}/.test(kiezer), "de tegel toont de normen als labels");
  meld(/<NormFilter normen=\{normen\} actief=\{filterNorm\} onNorm=\{kiesNorm\} \/>/.test(kiezer), "boven de lijst staat de normfilter");
  meld(/normLabels\(i\.normen\)\.includes\(norm\)/.test(kiezer) && /\.\.\.normLabels\(i\.normen\)\]\.some/.test(kiezer), "de filter en het zoekveld kennen de normen");
  const css = readFileSync(join(hier, "../packages/desktop/src/components/calc/ModuleKiezer.css"), "utf8");
  const labelCss = css.slice(css.indexOf(".mk-norm-labels"), css.indexOf(".mk-status {"));
  meld(labelCss.length > 0 && !/#[0-9a-f]{3,8}\b|rgb\(/i.test(labelCss), "de labels gebruiken alleen de kleuren van het thema");
}

console.log(fouten === 0 ? `\nPons en normlabels: ${aantal} controles, alles in orde.` : `\n${fouten} van ${aantal} controles gezakt.`);
process.exit(fouten === 0 ? 0 : 1);
