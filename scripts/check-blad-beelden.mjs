/**
 * Controle van de beelden van een blad (packages/core/src/bladBeeld.ts), het blok
 * `@fembeeld` (femBeeldBlok.ts) en het ophalen bij Open FEM Studio
 * (packages/desktop/src/rekenen/femBeeldenOphalen.ts), zonder FEM Studio: de FEM-brug is
 * nagebootst.
 *
 * Toetst:
 *   1. een beeld aannemen: PNG, JPEG en SVG aan hun bytes, een data-URL die liegt, een
 *      SVG met script, de grens van 8 MB, onleesbare base64;
 *   2. `beeld("naam" [; breedte])`: de figuur, de breedte, een fout in de regel, het
 *      invullen met het beeld, een ontbrekend beeld als nette melding, in het Nederlands
 *      en het Engels;
 *   3. het blok `@fembeeld`: lezen, fouten per regel, `#if`, zonder model, de views, de
 *      sleutel (zelfde model zelfde sleutel; een ander model, een andere factor van een
 *      gebruikte combinatie: een andere sleutel; een andere combinatie: dezelfde), de
 *      argumenten van `gui_render_views` (het model zonder lasten, de lasten per geval,
 *      alleen de gebruikte combinaties, in het schema van `solve_open_fem_3d`), en
 *      verouderd na een wijziging van het model;
 *      de lasten zoals een beeld ze tekent (`displayLoads`: vlakken en punten in plaats
 *      van knooplasten);
 *   4. ophalen met een nagebootste FEM-brug: eerst `gui_start_app { render_only: true }`
 *      (bij een oudere server zonder), dan alleen wat
 *      ontbreekt of verouderd is, de herkomst (bron, sleutel, versie), niets opnieuw zolang
 *      het beeld klopt, uit de sessie na ongedaan maken, een fout als melding zonder
 *      steeds opnieuw te vragen, de knop, buiten de desktop "niet beschikbaar", en wat de
 *      gebruiker kan doen als FEM Studio al zonder stuurkanaal draait;
 *   5. de drie tools van de API (sheet_set_image, sheet_get_images, sheet_remove_image):
 *      data, data-URL en pad, mime en grens, de naam, de lijst met en zonder bytes,
 *      ongedaan maken, niet opgeslagen, en de REST-routes;
 *   6. het projectbestand: opslaan en weer openen met de beelden, en wat geen beeld is,
 *      valt weg;
 *   7. de toegestane tools: de beelden hebben een eigen lijst, gelijk in Rust en in de
 *      kern, en een rekenblad mag `gui_*` nog steeds niet;
 *   8. de vloer op palen: de sectie met de keuze, de beelden met de namen van de gevallen
 *      en combinaties van het blad, Nederlands en Engels (met de vastgelegde antwoorden
 *      van scripts/fixtures/fem/vloer-op-palen-ifc.json.gz).
 *
 * Draaien:  node scripts/check-blad-beelden.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import {
  alsAntwoord,
  BLAD_BEELD_MAX_BYTES,
  evaluate,
  FEM_BEELD_TOOLS,
  femBeeldArgumenten,
  femBewaar,
  leesBladBeelden,
  maakBeeldData,
  parse,
  render,
  toetsToolToegestaan,
  vulBladBeelden,
} from "../packages/core/dist/index.js";
import * as ophalen from "../packages/desktop/src/rekenen/femBeeldenOphalen.ts";
import { verwerkMcpBericht } from "../packages/desktop/src/mcp/dispatcher.ts";
import { MCP_TOOLS } from "../packages/desktop/src/mcp/tools.ts";
import { verwerkRest } from "../packages/desktop/src/mcp/rest.ts";
import { bouwOpenApi } from "../packages/desktop/src/mcp/openapi.ts";
import { GEDEELD } from "../packages/desktop/src/mcp/dienst/tools.ts";
import { bouwProjectBestand, leesProjectBestand, PROJECT_FORMAAT_VERSIE } from "../packages/desktop/src/store/projectBestand.ts";
import { legeGegevens } from "../packages/desktop/src/store/projectGegevens.ts";
import { maakApp, maakContext } from "./lib/mcpproef.mjs";

const hier = dirname(fileURLToPath(import.meta.url));
let fouten = 0;
let aantal = 0;
const meld = (ok, wat, detail = "") => {
  aantal++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};
const vlak = (ns) => ns.flatMap((n) => [n, ...(n.children ? vlak(n.children) : [])]);

// Kleine echte beelden.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]).toString("base64");
const SVG = Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>').toString("base64");
const GIF = Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00\x00;", "latin1").toString("base64");
const pngUrl = `data:image/png;base64,${PNG}`;

// ── 1. Een beeld aannemen ────────────────────────────────────────────────────
console.log("\n1. Een beeld aannemen");
{
  const p = maakBeeldData(PNG);
  meld(p.mime === "image/png" && p.data === pngUrl && p.bytes === 70, "PNG als base64: een data-URL met de juiste soort en grootte", JSON.stringify(p).slice(0, 120));
  meld(maakBeeldData(pngUrl).data === pngUrl, "PNG als data-URL");
  meld(maakBeeldData(` data:image/png;base64,${PNG.slice(0, 20)}\n${PNG.slice(20)} `).data === pngUrl, "witruimte en regeleinden in de base64 vallen weg");
  meld(maakBeeldData(JPEG).mime === "image/jpeg", "JPEG aan de bytes");
  meld(maakBeeldData(`data:image/jpg;base64,${JPEG}`).mime === "image/jpeg", "image/jpg is image/jpeg");
  meld(maakBeeldData(SVG).mime === "image/svg+xml", "SVG met een XML-kop");
  meld(/Only PNG, JPEG and SVG/.test(maakBeeldData(GIF).fout ?? ""), "GIF geweigerd", maakBeeldData(GIF).fout);
  meld(/says image\/jpeg, but the bytes are image\/png/.test(maakBeeldData(`data:image/jpeg;base64,${PNG}`).fout ?? ""), "een data-URL die een andere soort noemt dan de bytes: geweigerd");
  meld(/base64 encoded/.test(maakBeeldData("data:image/svg+xml,<svg/>").fout ?? ""), "een data-URL zonder base64: geweigerd");
  meld(/not valid base64/.test(maakBeeldData("geen*base64!").fout ?? ""), "onleesbare base64: geweigerd");
  const metScript = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString("base64");
  const metOn = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="x()"></svg>').toString("base64");
  meld(/scripts/.test(maakBeeldData(metScript).fout ?? "") && /scripts/.test(maakBeeldData(metOn).fout ?? ""), "SVG met script of onload: geweigerd");
  // Net boven de grens: de grootte volgt uit de base64, zonder alles te lezen.
  const groot = PNG.slice(0, 12) + "A".repeat(Math.ceil(((BLAD_BEELD_MAX_BYTES + 3) * 4) / 3 / 4) * 4);
  meld(/at most 8 MB per image/.test(maakBeeldData(groot).fout ?? ""), "boven 8 MB: geweigerd", maakBeeldData(groot).fout);
  meld(BLAD_BEELD_MAX_BYTES === 8 * 1024 * 1024, "de grens is 8 MB");
  const gelezen = leesBladBeelden({
    goed: { data: pngUrl, bron: "api", datum: "2026-12-05", titel: "T" },
    extern: { data: "https://voorbeeld.invalid/x.png", bron: "api" },
    script: { data: "javascript:alert(1)" },
    "1fout": { data: pngUrl },
    gif: { data: `data:image/gif;base64,${GIF}` },
  });
  meld(JSON.stringify(Object.keys(gelezen ?? {})) === '["goed"]', "nalezen: alleen een geldige naam met een data-URL van PNG, JPEG of SVG", JSON.stringify(gelezen));
  meld(leesBladBeelden([{ naam: "a", data: pngUrl, bron: "onzin" }])?.a?.bron === "gebruiker", "nalezen: een lijst zoals in het bestand; een onbekende bron wordt gebruiker");
}

// ── 2. beeld("naam") ─────────────────────────────────────────────────────────
console.log("\n2. beeld(\"naam\")");
{
  const html = (bron, taal) => render(evaluate(parse(bron), {}, {}, taal ? { taal } : {}));
  const nl = html('beeld("vl_mxx")');
  meld(/<figure class="calc-blad-beeld calc-blad-beeld-leeg" data-beeld="vl_mxx">/.test(nl) && nl.includes("Beeld &quot;vl_mxx&quot; ontbreekt."), "zonder beeld: een figuur met een nette melding (NL)");
  const en = html('beeld("vl_mxx")', "en");
  meld(en.includes("Image &quot;vl_mxx&quot; is missing.") && !en.includes("ontbreekt"), "de melding in het Engels");
  meld(html('beeld("a"; 120)').includes('data-breedte="120"') && html('beeld("a"; 12 cm)').includes('data-breedte="120"'), "breedte in mm of cm");
  meld(html('beeld("a"; 5)').includes('data-breedte="30"') && html('beeld("a"; 900)').includes('data-breedte="180"'), "breedte begrensd tot 30–180 mm");
  meld(html('image("a")').includes('data-beeld="a"'), "Engels: image(\"naam\")");
  meld(/beeld\(\): &quot;1a&quot; is geen naam van een beeld/.test(html('beeld("1a")')), "een ongeldige naam: een melding op het blad, geen fout");
  meld(/beeld\(\): de breedte &quot;breed&quot;/.test(html('beeld("a"; breed)')), "een ongeldige breedte: een melding");
  const rest = html('a = 2\nbeeld("x")\nb = a*3\nb');
  meld(/calc-blad-beeld/.test(rest) && /6/.test(rest), "het blad rekent door na beeld()");
  meld(!html('#hide\nbeeld("x")\n#show').includes("calc-blad-beeld"), "achter #hide: niets");
  meld(html('x = 1\n#if x ≡ 1\nbeeld("ja")\n#else\nbeeld("nee")\n#end if').includes('data-beeld="ja"'), "in een #if-tak");

  const beelden = { vl: { data: pngUrl, bron: "api", datum: "2026-12-05", titel: "Moment <m_xx> & co" } };
  const gevuld = vulBladBeelden(html('beeld("vl"; 120)'), beelden, { taal: "nl" });
  meld(gevuld.includes(`<img src="${pngUrl}"`) && gevuld.includes("width:120mm") && gevuld.includes("<figcaption>Moment &lt;m_xx&gt; &amp; co</figcaption>"), "ingevuld: het beeld, de breedte en het onderschrift (ontsnapt)");
  meld(!gevuld.includes("ontbreekt"), "ingevuld: geen melding meer");
  const vals = vulBladBeelden(html('beeld("vl")'), { vl: { data: "javascript:alert(1)", bron: "api", datum: "" } });
  meld(!vals.includes("javascript:") && vals.includes("ontbreekt"), "een beeld zonder geldige data-URL komt niet als src in de pagina");
  meld(vulBladBeelden(html('beeld("weg")', "en"), beelden, { taal: "en" }).includes("Image &quot;weg&quot; is missing."), "ontbrekend na invullen: de melding blijft (EN)");
}

// ── 3. Het blok @fembeeld ────────────────────────────────────────────────────
console.log("\n3. Het blok @fembeeld");

/** Een klein plaatmodel met twee gevallen en drie combinaties. */
const MODEL = (q = "10 kN/m^2", f = "1.5", extra = "") => [
  "kies = 1",
  "@fem pl",
  "  materiaal 30 GPa; 0.2",
  "  maas 1 m",
  "  plaat 0; 0; 2 m; 2 m; 200 mm",
  "  veren 0; 0; 2; 2; 2 m; 2 m; 100 MN/m",
  "  geval G",
  `    vlaklast ${q}`,
  "  geval Q",
  "    puntlast 5 kN; 1 m; 1 m",
  `  combinatie U = 1.2*G + ${f}*Q`,
  "  combinatie U2 = 1.35*G",
  "  combinatie K = G + Q",
  "@end",
  'kc = "U|U2"',
  extra,
].join("\n");
const BLOK = [
  "@fembeeld pl",
  "  pl_last: lasten; G",
  "  #if kies ≡ 1",
  "  pl_lastQ: lasten; Q; boven",
  "  #else",
  "  pl_lastQ: lasten; U",
  "  #end if",
  '  pl_m: mxx; concat("max:"; kc)',
  '  pl_w: vervorming; K; "Doorbuiging, karakteristiek"',
  "  pl_vx: vx; G; zij",
  "@end",
].join("\n");

/** Antwoorden van een nagebootste FEM Studio op de gevallen: genoeg om het model te laten rekenen. */
function nepAntwoorden(bron) {
  const fem = vlak(evaluate(parse(bron), {}, {}, { toetsModus: "vragen" })).find((n) => n.type === "fem");
  const records = {};
  for (const v of fem.verzoeken ?? []) {
    const m = v.bewaar;
    const ruw = { displacements: m.x.map((_, i) => ({ nodeId: i + 1, uz: -1e-4 })), shellNodes: [] };
    for (let e = 0; e < m.pl.length; e++) {
      for (let c = 0; c < 4; c++) ruw.shellNodes.push({ nodeId: m.el[4 * e + c] + 1, plateId: m.pl[e] + 1, mxxKnmPerM: 1, myyKnmPerM: 2, mxyKnmPerM: 0.5, vxKnPerM: 1, vyKnPerM: 1 });
    }
    records[v.hash] = { tool: v.tool, verzoek: m, uitkomst: femBewaar(m, ruw), datum: "2026-12-05T00:00:00Z", herkomst: { versie: "2026.49.0" } };
  }
  return records;
}
const antwoordenVan = (records) => Object.fromEntries(Object.entries(records).map(([h, v]) => [h, alsAntwoord(v)]));
const blokVan = (bron, records, opties = {}) =>
  vlak(evaluate(parse(bron), opties.waarden ?? {}, {}, { toetsModus: "vragen", toetsingen: antwoordenVan(records), ...opties })).find((n) => n.type === "fembeeld");

{
  const lees = (regels) => vlak(evaluate(parse(`@fembeeld pl\n${regels}\n@end`))).find((n) => n.type === "fembeeld");
  meld(/onbekend "kleur"/.test(lees("  a: kleur; G").melding ?? ""), "een onbekend wat: een fout met de bekende");
  meld(/noemt geen geval/.test(lees("  a: mxx").melding ?? ""), "zonder bron: een fout");
  meld(/staat er al/.test(lees("  a: mxx; G\n  a: myy; G").melding ?? ""), "twee keer dezelfde naam: een fout");
  meld(/#if zonder #end if/.test(lees("  #if 1\n  a: mxx; G").melding ?? ""), "#if zonder #end if: een fout");
  meld(/twee titels/.test(lees('  a: mxx; G; "x"; "y"').melding ?? ""), "twee titels: een fout");
  const zonderModel = lees("  a: mxx; G");
  meld(zonderModel.status === "geen-model" && /niet gerekend/.test(zonderModel.melding), "zonder @fem-model: wacht op het model", zonderModel.status);
  const geenEind = vlak(evaluate(parse("@fembeeld pl\n  a: mxx; G"))).find((n) => n.type === "fembeeld");
  meld(/zonder @end/.test(geenEind.melding ?? ""), "zonder @end: een fout");
  meld(!render(evaluate(parse("a = 1\n@fembeeld pl\n  a: mxx; G\n@end\nb = 2\nb"))).includes("Error"), "een blok zonder model breekt het blad niet");

  const records = nepAntwoorden(MODEL());
  const blok = blokVan(MODEL() + "\n" + BLOK, records);
  meld(blok?.status === "klaar" && blok.vragen === true, "met het gerekende model: klaar, en in de werkruimte mag hij vragen", blok?.melding);
  const naam = (n) => blok.beelden.find((b) => b.naam === n);
  meld(JSON.stringify(blok.beelden.map((b) => b.naam)) === '["pl_last","pl_lastQ","pl_m","pl_w","pl_vx"]', "de beelden in de volgorde van het blok, met de #if-tak");
  meld(naam("pl_lastQ").view.case === "Q" && naam("pl_lastQ").view.view === "top", "#if: de ware tak telt");
  meld(naam("pl_last").view.show.loads === true && naam("pl_last").view.view === "iso" && naam("pl_last").view.case === "G", "lasten: iso, met de lasten van het geval");
  const m = naam("pl_m").view;
  meld(m.view === "top" && m.plate_result.quantity === "mxx" && JSON.stringify(m.plate_result.envelope) === '{"kind":"max","combinations":["U","U2"]}', "mxx: bovenaanzicht, omhullende uit een uitdrukking (concat met kc)");
  meld(naam("pl_w").view.show.deformation === true && naam("pl_w").view.combination === "K" && naam("pl_w").titel === "Doorbuiging, karakteristiek", "vervorming van een combinatie, met een eigen titel (een komma blijft)");
  meld(naam("pl_vx").view.view === "side" && naam("pl_vx").view.plate_result.case === "G", "vx van een geval, zijaanzicht");
  meld(blok.beelden.every((b) => !("title" in b.view)), "de view gaat zonder titel naar FEM Studio: het onderschrift maakt CalcSheet");
  meld(naam("pl_m").titel === "Moment m_xx [kNm/m] — omhullende (max) over U, U2, bovenaanzicht", "een onderschrift in het Nederlands", naam("pl_m").titel);
  const en = blokVan(MODEL() + "\n" + BLOK, records, { taal: "en" });
  meld(en.beelden.find((b) => b.naam === "pl_m").titel === "Moment m_xx [kNm/m] — envelope (max) over U, U2, top view", "en in het Engels", en.beelden.find((b) => b.naam === "pl_m").titel);
  meld(JSON.stringify(blok.combinaties) === '[{"name":"U","factors":{"G":1.2,"Q":1.5}},{"name":"U2","factors":{"G":1.35}},{"name":"K","factors":{"G":1,"Q":1}}]', "de gebruikte combinaties met hun factoren", JSON.stringify(blok.combinaties));
  const anders = blokVan(MODEL() + "\n" + BLOK, records, { waarden: { kies: "0" } });
  meld(anders === undefined || anders.beelden.find((b) => b.naam === "pl_lastQ"), "(een invoerwaarde in de rekentekst: kies is geen invoerveld)");
  const tak = blokVan(MODEL().replace("kies = 1", "kies = 0") + "\n" + BLOK, nepAntwoorden(MODEL().replace("kies = 1", "kies = 0")));
  meld(tak.beelden.find((b) => b.naam === "pl_lastQ").view.combination === "U", "#else: de andere tak");

  // Fouten per regel, het blok blijft staan.
  const fout = blokVan(MODEL() + "\n@fembeeld pl\n  a: lasten; max:U\n  b: mxx; max:G\n  c: mxx; X\n  d: myy; U\n@end", records);
  meld(/niet over een omhullende/.test(fout.beelden[0].fout ?? ""), "lasten over een omhullende: een fout op die regel");
  meld(/G is geen combinatie/.test(fout.beelden[1].fout ?? ""), "een geval in een omhullende: een fout", fout.beelden[1].fout);
  meld(/geen geval of combinatie "X"/.test(fout.beelden[2].fout ?? ""), "een onbekende naam: een fout met de namen die er zijn");
  meld(!fout.beelden[3].fout && fout.beelden[3].sleutel, "een goede regel ernaast heeft gewoon zijn sleutel");
  meld(render([fout]).includes("calc-blad-beeld-melding") && render([fout]).includes('data-beeld="d"'), "de fouten staan op het blad, de goede figuur ook");

  // De sleutel.
  const sleutel = (b, n) => b.beelden.find((x) => x.naam === n).sleutel;
  const nogEens = blokVan(MODEL() + "\n" + BLOK, records);
  meld(blok.beelden.every((b) => b.sleutel === sleutel(nogEens, b.naam)), "hetzelfde model: dezelfde sleutels");
  meld(sleutel(blok, "pl_m") === sleutel(en, "pl_m"), "de taal verandert de sleutel niet");
  const ander = MODEL("12 kN/m^2");
  const blokAnder = blokVan(ander + "\n" + BLOK, nepAntwoorden(ander));
  meld(blok.beelden.every((b) => b.sleutel !== sleutel(blokAnder, b.naam)), "een andere last: elke sleutel anders (het raster hangt van alles af)");
  const factor = MODEL("10 kN/m^2", "1.35");
  const blokFactor = blokVan(factor + "\n" + BLOK, nepAntwoorden(factor));
  meld(sleutel(blokFactor, "pl_m") !== sleutel(blok, "pl_m"), "een andere factor in U: het beeld van de omhullende over U is anders");
  meld(sleutel(blokFactor, "pl_w") === sleutel(blok, "pl_w") && sleutel(blokFactor, "pl_vx") === sleutel(blok, "pl_vx"), "maar de beelden zonder U houden hun sleutel");

  // De argumenten van gui_render_views.
  const modellen = blok.gevallen.map((g) => records[g.hash].verzoek);
  const arg = femBeeldArgumenten(blok, modellen, ["pl_m", "pl_last"]);
  meld(!("surfaceLoads" in arg.request) && !("nodalLoads" in arg.request) && arg.request.schemaVersion === 2 && arg.request.analysis === "linear", "request: het model zonder lasten, lineair");
  meld(JSON.stringify(arg.cases.map((c) => [c.name, c.surfaceLoads.length, c.nodalLoads.length])) === '[["G",1,0],["Q",0,1]]', "cases: per geval zijn lasten", JSON.stringify(arg.cases.map((c) => [c.name, c.surfaceLoads.length, c.nodalLoads.length])));
  meld(JSON.stringify(arg.views.map((v) => v.name)) === '["pl_last","pl_m"]', "views: alleen de gevraagde");
  meld(JSON.stringify(arg.combinations.map((c) => c.name)) === '["U","U2"]', "combinations: alleen wat de gevraagde views gebruiken");
  // De lasten zoals een beeld ze tekent: een vlaklast op een hele plaat blijft een vlaklast,
  // een vlaklast op een rechthoek en een puntlast worden een vlak en een punt.
  meld(arg.cases[0].displayLoads === undefined, "displayLoads: een vlaklast op de hele plaat blijft een gewone surfaceLoad");
  meld(JSON.stringify(arg.cases[1].displayLoads) === '[{"kind":"point","x_m":1,"y_m":1,"fz_kn":5}]', "displayLoads: de puntlast als punt, omlaag positief", JSON.stringify(arg.cases[1].displayLoads));
  meld(femBeeldArgumenten(blok, modellen, ["pl_m"]).cases.every((c) => !("displayLoads" in c)), "displayLoads alleen als een view de lasten toont");
  const RECHT = MODEL("10 kN/m^2", "1.5", "").replace("    puntlast 5 kN; 1 m; 1 m", "    vlaklast 3 kN/m^2; 0.5 m; 0; 1 m; 2 m\n    puntlast 4 kN; 2 m; 2 m");
  const blokR = blokVan(RECHT + "\n" + BLOK, nepAntwoorden(RECHT));
  const argR = femBeeldArgumenten(blokR, blokR.gevallen.map((g) => nepAntwoorden(RECHT)[g.hash].verzoek), ["pl_lastQ"]);
  const lastvlak = argR.cases[1].displayLoads;
  meld(lastvlak?.length === 2 && lastvlak[0].kind === "area" && JSON.stringify(lastvlak[0].polygon_m) === "[[0.5,0],[1.5,0],[1.5,2],[0.5,2]]" && lastvlak[0].qz_kn_per_m2 === 3 && lastvlak[0].label === undefined, "displayLoads: een vlaklast op een rechthoek als vlak met zijn hoekpunten", JSON.stringify(lastvlak));
  meld(argR.cases[1].nodalLoads.length > 2, "rekenen blijft op de knooplasten", String(argR.cases[1].nodalLoads.length));
  const alleenLast = (b, n) => b.beelden.find((x) => x.naam === n).sleutel;
  const RECHT2 = RECHT.replace("vlaklast 3 kN/m^2; 0.5 m", "vlaklast 3 kN/m^2; 0.6 m");
  const blokR2 = blokVan(RECHT2 + "\n" + BLOK, nepAntwoorden(RECHT2));
  meld(alleenLast(blokR, "pl_lastQ") !== alleenLast(blokR2, "pl_lastQ"), "een ander lastvlak: een andere sleutel voor het lastbeeld");
  const schemaPad = join(hier, "fixtures/fem/solve_open_fem_3d.schema.json");
  if (existsSync(schemaPad)) {
    const schema = JSON.parse(readFileSync(schemaPad, "utf8"));
    const fouten = [];
    for (const c of arg.cases) valideer(schema, { ...arg.request, surfaceLoads: c.surfaceLoads, ...(c.nodalLoads.length ? { nodalLoads: c.nodalLoads } : {}) }, "$", fouten);
    valideer(schema, arg.request, "$", fouten);
    meld(fouten.length === 0, "request, en request met de lasten van elk geval, passen in het schema van solve_open_fem_3d", fouten.slice(0, 3).join("; "));
  }

  // Verouderd: het beeld van het oude model bij het nieuwe blad.
  const opBlad = { pl_m: { data: pngUrl, bron: "fem-studio", sleutel: sleutel(blok, "pl_m"), datum: "2026-12-05", versie: "2026.49.0", titel: "oud" } };
  const nu = vulBladBeelden(render([blok]), opBlad, { taal: "nl" });
  meld(nu.includes(pngUrl) && !nu.includes("calc-blad-beeld-verouderd") && nu.includes("(Open FEM Studio 2026.49.0)"), "met de sleutel van nu: het beeld, niet verouderd, met de versie van FEM Studio");
  meld(nu.includes("<figcaption>Moment m_xx [kNm/m] — omhullende (max) over U, U2, bovenaanzicht"), "het onderschrift van nu (in de taal van het blad), niet dat van toen");
  const later = vulBladBeelden(render([blokFactor]), opBlad, { taal: "nl" });
  meld(later.includes("calc-blad-beeld-verouderd") && later.includes("Verouderd beeld: het model is veranderd"), "na een wijziging van het model: verouderd gemarkeerd (ook op papier)");
  meld(vulBladBeelden(render([blokFactor]), opBlad, { taal: "en" }).includes("Outdated image"), "verouderd in het Engels");
  // beeld("pl_m") elders in het blad, met het blok achter #hide: de sleutel geldt ook daar.
  const verborgen = blokVan(`${factor}\n#hide\n${BLOK}\n#show\nbeeld("pl_m")`, nepAntwoorden(factor));
  const elders = render(evaluate(parse(`${factor}\n#hide\n${BLOK}\n#show\nbeeld("pl_m")`), {}, {}, { toetsModus: "vragen", toetsingen: antwoordenVan(nepAntwoorden(factor)) }));
  meld(verborgen?.verborgen === true && !elders.includes('data-beeld="pl_last"'), "achter #hide toont het blok geen figuren");
  meld(vulBladBeelden(elders, opBlad).includes("calc-blad-beeld-verouderd"), "beeld(\"naam\") elders kent de sleutel van het verborgen blok: verouderd");
  const lezen = vlak(evaluate(parse(MODEL() + "\n" + BLOK), {}, {}, { toetsModus: "lezen", toetsingen: antwoordenVan(records) })).find((n) => n.type === "fembeeld");
  meld(lezen.status === "klaar" && !lezen.vragen && !render([lezen]).includes("data-fembeeld-ophalen"), "buiten de werkruimte (afdruk, API): geen vragen en geen knop");
  meld(render([blok]).includes('data-fembeeld-ophalen="pl"') && render([blok]).includes("alleen-scherm"), "in de werkruimte: de knop Beelden opnieuw ophalen, alleen op het scherm");
}

// ── 4. Ophalen met een nagebootste FEM-brug ──────────────────────────────────
console.log("\n4. Ophalen bij FEM Studio (nagebootst)");
{
  const records = nepAntwoorden(MODEL());
  const blok = blokVan(MODEL() + "\n" + BLOK, records);
  const modelVan = (h) => records[h]?.verzoek;
  const teksten = { geenDesktop: "niet beschikbaar buiten de desktop", geenBeeld: (n, r) => `geen beeld ${n}: ${r}`, geenModel: (m) => `geen model ${m}`, zonderKanaal: "zet het stuurkanaal aan" };
  const aanroepen = [];
  let antwoord = (tool, args) => (tool === "gui_start_app" ? { status: "draait" } : {
    versie: 1,
    images: args.views.map((v) => ({ name: v.name, mime: "image/png", base64: PNG, width_px: v.width_px, height_px: v.height_px })),
    meldingen: [],
  });
  const brug = { roep: async (tool, args) => { aanroepen.push({ tool, args }); return antwoord(tool, args); } };
  let blad = {};
  const leg = (bij) => { blad = { ...blad, ...bij }; };
  const femVersie = async () => "2026.49.3";
  await ophalen.haalFemBeelden({ blokken: ophalen.verzamelFemBeelden([blok]), huidige: blad, modelVan, brug, leg, teksten, femVersie });
  meld(aanroepen[0]?.tool === "gui_start_app" && aanroepen[1]?.tool === "gui_render_views" && aanroepen.length === 2, "eerst gui_start_app, dan één gui_render_views voor het blok", aanroepen.map((a) => a.tool).join());
  meld(aanroepen[0]?.args.render_only === true, "gui_start_app met render_only: een eigen app naast die van de gebruiker");
  meld(aanroepen[1]?.args.cases[1].displayLoads?.[0]?.kind === "point", "het lastbeeld krijgt de puntlast als punt (displayLoads)");
  meld(aanroepen[1]?.args.views.length === 5 && aanroepen[1].args.cases.length === 2 && Array.isArray(aanroepen[1].args.combinations), "alle vijf beelden in één aanroep, met de gevallen en de combinaties");
  const renderSchema = join(hier, "fixtures/fem/gui_render_views.schema.json");
  if (existsSync(renderSchema)) {
    // Zonder displayLoads: dat veld komt in een nieuwere FEM Studio; deze fixture is van daarvoor.
    const zonderWeergave = { ...aanroepen[1]?.args, cases: aanroepen[1]?.args.cases.map(({ displayLoads: _d, ...c }) => c) };
    const fouten = valideer(JSON.parse(readFileSync(renderSchema, "utf8")), zonderWeergave);
    meld(fouten.length === 0, "de argumenten passen in het schema van gui_render_views (scripts/fixtures/fem/gui_render_views.schema.json)", fouten.slice(0, 4).join("; "));
  }
  const b = blad.pl_m;
  meld(Object.keys(blad).length === 5 && b?.bron === "fem-studio" && b.sleutel === blok.beelden.find((x) => x.naam === "pl_m").sleutel && b.versie === "2026.49.3" && b.data === pngUrl && b.breedtePx === 1600, "vastgelegd: data-URL, bron fem-studio, de sleutel, de versie en de maat", JSON.stringify(b).slice(0, 160));
  meld(Object.keys(ophalen.beeldMeldingen()).length === 0, "geen meldingen meer na het ophalen");

  aanroepen.length = 0;
  await ophalen.haalFemBeelden({ blokken: [blok], huidige: blad, modelVan, brug, leg, teksten });
  meld(aanroepen.length === 0, "nog eens, met de beelden er al: niets naar FEM Studio");

  // Een ander model: alleen de beelden met een andere sleutel; de app draait al.
  const factor = MODEL("10 kN/m^2", "1.35");
  const rf = nepAntwoorden(factor);
  const blokF = blokVan(factor + "\n" + BLOK, rf);
  await ophalen.haalFemBeelden({ blokken: [blokF], huidige: blad, modelVan: (h) => rf[h]?.verzoek, brug, leg, teksten });
  meld(aanroepen.length === 1 && JSON.stringify(aanroepen[0].args.views.map((v) => v.name)) === '["pl_m"]', "een andere factor in U: alleen het verouderde beeld opnieuw (en gui_start_app niet nog eens)", aanroepen.map((a) => a.tool + ":" + (a.args.views?.map((v) => v.name).join("|") ?? "")).join());
  meld(blad.pl_m.sleutel === blokF.beelden.find((x) => x.naam === "pl_m").sleutel, "het nieuwe beeld heeft de nieuwe sleutel");

  // Na ongedaan maken: het blad mist de beelden weer, de sessie heeft ze nog.
  aanroepen.length = 0;
  const terug = {};
  await ophalen.haalFemBeelden({ blokken: [blok], huidige: {}, modelVan, brug, leg: (bij) => Object.assign(terug, bij), teksten });
  meld(aanroepen.length === 0 && Object.keys(terug).length === 5, "na ongedaan maken: uit de sessie terug, zonder FEM Studio");

  // Een fout van FEM Studio: een melding per beeld, en niet steeds opnieuw.
  ophalen.wisBeeldSessie();
  aanroepen.length = 0;
  antwoord = (tool) => { if (tool === "gui_render_views") throw new Error("de app reageert niet"); return {}; };
  await ophalen.haalFemBeelden({ blokken: [blok], huidige: {}, modelVan, brug, leg: () => {}, teksten });
  const m = ophalen.beeldMeldingen();
  const sl = blok.beelden.map((x) => x.sleutel);
  meld(sl.every((s) => m[s]?.soort === "fout" && m[s].tekst === "de app reageert niet"), "een fout: per beeld een melding");
  const metFout = vulBladBeelden(render([blok]), {}, { meldingen: m });
  meld(metFout.includes("de app reageert niet") && metFout.includes("ontbreekt"), "de melding staat op het scherm bij het beeld");
  const voor = aanroepen.length;
  await ophalen.haalFemBeelden({ blokken: [blok], huidige: {}, modelVan, brug, leg: () => {}, teksten });
  meld(aanroepen.length === voor, "na een fout niet bij elke ronde opnieuw");
  antwoord = (tool, args) => (tool === "gui_start_app" ? {} : { versie: "x", images: args.views.filter((v) => v.name !== "pl_vx").map((v) => ({ name: v.name, base64: v.name === "pl_w" ? GIF : PNG })), meldingen: ["vx kan niet"] });
  ophalen.vergeetMeldingen(sl);
  const na = {};
  await ophalen.haalFemBeelden({ blokken: [blok], huidige: {}, modelVan, brug, leg: (bij) => Object.assign(na, bij), teksten, opnieuw: true });
  const m2 = ophalen.beeldMeldingen();
  meld(Object.keys(na).sort().join() === "pl_last,pl_lastQ,pl_m", "de knop: opnieuw gevraagd; wat goed is, wordt vastgelegd", Object.keys(na).join());
  meld(/geen beeld pl_vx: vx kan niet/.test(m2[sl[4]]?.tekst ?? "") && /geen beeld pl_w: Only PNG, JPEG and SVG/.test(m2[sl[3]]?.tekst ?? ""), "een ontbrekend of ongeldig beeld van FEM Studio: een melding met de reden", JSON.stringify(m2));

  // Buiten de desktop: de brug zegt geenDesktop.
  ophalen.wisBeeldSessie();
  const geen = { roep: async () => { const e = new Error("no desktop app"); e.code = "geenDesktop"; throw e; } };
  await ophalen.haalFemBeelden({ blokken: [blok], huidige: {}, modelVan, brug: geen, leg: () => {}, teksten });
  meld(ophalen.beeldMeldingen()[sl[0]]?.tekst === "niet beschikbaar buiten de desktop", "buiten de desktop: netjes niet beschikbaar");

  // Een oudere server kent render_only niet: dan zonder.
  ophalen.wisBeeldSessie();
  const oud = [];
  const oudeBrug = {
    roep: async (tool, args) => {
      oud.push([tool, JSON.stringify(args).slice(0, 40)]);
      if (tool === "gui_start_app" && args.render_only !== undefined) throw new Error("Invalid params: additional property render_only is not allowed");
      if (tool === "gui_start_app") return {};
      return { versie: 1, images: args.views.map((v) => ({ name: v.name, base64: PNG })), meldingen: [] };
    },
  };
  const metOud = {};
  await ophalen.haalFemBeelden({ blokken: [blok], huidige: {}, modelVan, brug: oudeBrug, leg: (bij) => Object.assign(metOud, bij), teksten });
  meld(oud.length === 3 && oud[0][1].includes("render_only") && oud[1][1] === "{}" && Object.keys(metOud).length === 5, "een oudere server weigert render_only: opnieuw zonder, en de beelden komen", JSON.stringify(oud));

  // FEM Studio van de gebruiker draait zonder stuurkanaal.
  ophalen.wisBeeldSessie();
  const kanaal = { roep: async (tool) => { if (tool === "gui_start_app") { const e = new Error("De app draait al"); e.gestructureerd = { error_code: "APP_DRAAIT_ZONDER_KANAAL" }; throw e; } return {}; } };
  await ophalen.haalFemBeelden({ blokken: [blok], huidige: {}, modelVan, brug: kanaal, leg: () => {}, teksten });
  meld(ophalen.beeldMeldingen()[sl[0]]?.tekst === "zet het stuurkanaal aan", "APP_DRAAIT_ZONDER_KANAAL: een melding met wat de gebruiker kan doen");
  const i18n = (taal) => JSON.parse(readFileSync(join(hier, `../packages/desktop/src/i18n/locales/${taal}/werkruimte.json`), "utf8")).femBeeld?.zonderKanaal ?? "";
  meld(["nl", "en", "lt"].every((t) => i18n(t).length > 40) && /stuurkanaal/.test(i18n("nl")) && /control channel/.test(i18n("en")), "die melding in het Nederlands, Engels en Litouws");
  ophalen.wisBeeldSessie();
  await ophalen.haalFemBeelden({ blokken: [blok], huidige: {}, modelVan: () => undefined, brug, leg: () => {}, teksten });
  meld(ophalen.beeldMeldingen()[sl[0]]?.tekst === "geen model pl", "zonder vastgelegd rekenmodel: een melding, geen aanroep");
  ophalen.wisBeeldSessie();
  const lezen = vlak(evaluate(parse(MODEL() + "\n" + BLOK), {}, {}, { toetsModus: "lezen", toetsingen: antwoordenVan(records) }));
  meld(ophalen.verzamelFemBeelden(lezen).length === 0, "buiten de werkruimte vraagt een blok niets");
}

// ── 5. De tools van de API ───────────────────────────────────────────────────
console.log("\n5. De tools van de API");
{
  const app = maakApp();
  const vlaggen = { alleenLezen: false, gepauzeerd: false };
  const deps = { tools: MCP_TOOLS, serverInfo: { name: "open-calcsheet-studio", version: "0.0.0-check" }, context: () => maakContext(app.omgeving, vlaggen)() };
  let nr = 0;
  const roep = async (name, args = {}) => {
    const r = JSON.parse(await verwerkMcpBericht(JSON.stringify({ jsonrpc: "2.0", id: ++nr, method: "tools/call", params: { name, arguments: args } }), deps));
    return r.error ? { isError: true, data: { code: "RPC", message: r.error.message } } : { isError: r.result.isError, data: r.result.structuredContent };
  };
  const toegevoegd = await roep("sheet_add", { source: 'a = 1\nbeeld("schets")', name: "Blad" });
  const id = toegevoegd.data.id;
  meld(!!id, "een blad om beelden bij te zetten");
  const z1 = await roep("sheet_set_image", { id, name: "schets", data: PNG, title: "Schets" });
  meld(!z1.isError && z1.data.mime === "image/png" && z1.data.bytes === 70 && z1.data.replaced === false, "sheet_set_image: base64", JSON.stringify(z1.data));
  const opgeslagen = app.s.exemplaren.find((e) => e.id === id).beelden?.schets;
  meld(opgeslagen?.data === pngUrl && opgeslagen.bron === "api" && opgeslagen.titel === "Schets" && /^\d{4}-\d{2}-\d{2}T/.test(opgeslagen.datum), "het beeld staat bij het blad: data-URL, bron api, titel, datum");
  meld(app.s.dirty === true && app.acties.includes("zetBeeld"), "via een store-actie, en het project is niet opgeslagen");
  meld(!(await roep("sheet_set_image", { sheetId: id, name: "svg", data: `data:image/svg+xml;base64,${SVG}` })).isError, "sheet_set_image: data-URL van een SVG, met sheetId");
  const z2 = await roep("sheet_set_image", { id, name: "schets", data: `data:image/jpeg;base64,${JPEG}` });
  meld(!z2.isError && z2.data.replaced === true && z2.data.mime === "image/jpeg", "dezelfde naam: vervangen");
  meld((await roep("sheet_set_image", { id, name: "gif", data: GIF })).data.code === "VALIDATION", "een GIF: VALIDATION");
  meld((await roep("sheet_set_image", { id, name: "1x", data: PNG })).data.code === "VALIDATION", "een ongeldige naam: VALIDATION");
  meld((await roep("sheet_set_image", { id, name: "x" })).data.code === "VALIDATION" && (await roep("sheet_set_image", { id, name: "x", data: PNG, path: "a.png" })).data.code === "VALIDATION", "data of path, precies één");
  const groot = PNG.slice(0, 12) + "A".repeat(Math.ceil(((BLAD_BEELD_MAX_BYTES + 3) * 4) / 3 / 4) * 4);
  meld((await roep("sheet_set_image", { id, name: "groot", data: groot })).data.code === "VALIDATION", "boven 8 MB: VALIDATION");
  app.schijf.set("C:/beelden/plan.png", Buffer.from(PNG, "base64").toString("latin1"));
  const z3 = await roep("sheet_set_image", { id, name: "plan", path: "C:/beelden/plan.png" });
  meld(!z3.isError && z3.data.mime === "image/png", "sheet_set_image: een pad op deze computer", JSON.stringify(z3.data));
  meld((await roep("sheet_set_image", { id: "ex-999", name: "a", data: PNG })).data.code === "NOT_FOUND", "een onbekend blad: NOT_FOUND");

  const l1 = await roep("sheet_get_images", { id });
  const lijst = l1.data.images;
  meld(JSON.stringify(lijst.map((i) => i.name)) === '["plan","schets","svg"]' && lijst.every((i) => !("data" in i)), "sheet_get_images: de namen, zonder de bytes", JSON.stringify(lijst).slice(0, 200));
  const schets = lijst.find((i) => i.name === "schets");
  meld(schets.mime === "image/jpeg" && schets.bytes > 0 && schets.source === "api" && schets.key === null, "met soort, grootte en bron");
  const l2 = await roep("sheet_get_images", { id, name: "plan", includeData: true });
  meld(l2.data.images.length === 1 && l2.data.images[0].data === pngUrl, "includeData en name: één beeld met de bytes");
  meld((await roep("sheet_get_images", { id, name: "weg" })).data.code === "NOT_FOUND", "een onbekend beeld: NOT_FOUND");

  const stappen = app.s.exemplaren.length;
  const r1 = await roep("sheet_remove_image", { id, name: "plan" });
  meld(!r1.isError && !app.s.exemplaren.find((e) => e.id === id).beelden.plan, "sheet_remove_image");
  meld((await roep("sheet_remove_image", { id, name: "plan" })).data.code === "NOT_FOUND", "nog eens: NOT_FOUND");
  await roep("undo");
  meld(!!app.s.exemplaren.find((e) => e.id === id).beelden?.plan && app.s.exemplaren.length === stappen, "ongedaan maken: het beeld is terug");
  await roep("undo");
  meld(!app.s.exemplaren.find((e) => e.id === id).beelden?.plan, "nog eens ongedaan maken: het pad-beeld is weg");
  await roep("redo");
  meld(!!app.s.exemplaren.find((e) => e.id === id).beelden?.plan, "opnieuw: het beeld is er weer");

  vlaggen.alleenLezen = true;
  meld((await roep("sheet_set_image", { id, name: "x", data: PNG })).data.code === "READ_ONLY", "alleen lezen: READ_ONLY");
  meld(!(await roep("sheet_get_images", { id })).isError, "alleen lezen: de lijst mag wel");
  vlaggen.alleenLezen = false;

  // REST.
  const rest = (m, url, body = "") => verwerkRest(m, url, body, { tools: MCP_TOOLS, context: deps.context });
  const g = await rest("GET", `/api/v1/sheets/${id}/images`);
  meld(g.status === 200 && JSON.parse(g.body).images.length === 3, "REST: GET /sheets/{id}/images", g.body.slice(0, 120));
  const p = await rest("PUT", `/api/v1/sheets/${id}/images/rest_beeld`, JSON.stringify({ data: PNG, title: "via REST" }));
  meld(p.status === 200 && JSON.parse(p.body).name === "rest_beeld", "REST: PUT /sheets/{id}/images/{name}", p.body.slice(0, 160));
  const d = await rest("DELETE", `/api/v1/sheets/${id}/images/rest_beeld`);
  meld(d.status === 200, "REST: DELETE /sheets/{id}/images/{name}", d.body.slice(0, 160));
  const spec = bouwOpenApi(MCP_TOOLS, {});
  meld(!!spec.paths["/api/v1/sheets/{id}/images"]?.get && !!spec.paths["/api/v1/sheets/{id}/images/{name}"]?.put && !!spec.paths["/api/v1/sheets/{id}/images/{name}"]?.delete, "OpenAPI: de drie routes", Object.keys(spec.paths).filter((k) => k.includes("images")).join());
  meld(["sheet_set_image", "sheet_get_images", "sheet_remove_image"].every((n) => GEDEELD.includes(n)), "de rekendienst biedt de drie tools ook");

  // Opslaan en openen met de beelden.
  const ex = app.s.exemplaren.find((e) => e.id === id);
  const tekst = bouwProjectBestand({ versie: PROJECT_FORMAAT_VERSIE, naam: "Beelden", gegevens: legeGegevens(), exemplaren: app.s.exemplaren, rapport: app.s.rapport }, null);
  meld(tekst.includes('"openaec::calcsheet::blad::beelden"'), "het projectbestand heeft het attribuut openaec::calcsheet::blad::beelden");
  const doc = JSON.parse(tekst);
  meld(!!doc.schemas?.["openaec::calcsheet::blad::beelden"], "en zijn schema");
  const terug = leesProjectBestand(tekst, "Beelden").exemplaren.find((e) => e.id === id);
  const opNaam = (b) => JSON.stringify(Object.keys(b ?? {}).sort().map((k) => [k, b[k]]));
  meld(opNaam(terug?.beelden) === opNaam(ex.beelden), "openen: dezelfde beelden terug", `${Object.keys(terug?.beelden ?? {})} tegen ${Object.keys(ex.beelden)}`);
  const vervalst = tekst.replace(pngUrl, "data:text/html;base64,PHNjcmlwdD4=");
  const zonder = leesProjectBestand(vervalst, "Beelden").exemplaren.find((e) => e.id === id);
  meld(!zonder.beelden?.plan && !!zonder.beelden?.svg, "een beeld dat geen PNG, JPEG of SVG is, valt bij het openen weg");
  const ingevuld = vulBladBeelden(render(evaluate(parse(terug.source))), terug.beelden);
  meld(ingevuld.includes("<img src=\"data:image/jpeg;base64,") && ingevuld.includes("<figcaption>schets</figcaption>"), "na openen toont beeld(\"schets\") het bewaarde beeld");
}

// ── 6. Welke tools van FEM Studio ────────────────────────────────────────────
console.log("\n6. De tools voor beelden");
{
  const rust = readFileSync(join(hier, "../packages/desktop/src-tauri/fem-brug/src/lib.rs"), "utf8");
  const lijst = /pub const BEELD_TOOLS: \[&str; \d+\] = \[([^\]]*)\]/.exec(rust)?.[1].match(/"([^"]+)"/g)?.map((s) => s.slice(1, -1));
  meld(JSON.stringify(lijst) === JSON.stringify([...FEM_BEELD_TOOLS]), "BEELD_TOOLS in Rust is FEM_BEELD_TOOLS in de kern", `${lijst} tegen ${FEM_BEELD_TOOLS}`);
  meld(FEM_BEELD_TOOLS.every((t) => !toetsToolToegestaan(t)), "een rekenblad mag gui_status, gui_start_app en gui_render_views nog steeds niet");
  const tauri = readFileSync(join(hier, "../packages/desktop/src-tauri/src/fem_studio.rs"), "utf8");
  meld(/pub async fn fem_studio_beelden\b[\s\S]*?beeld_tool\(/.test(tauri) && /pub async fn fem_studio_aanroep\b[\s\S]*?proces\.tool\(/.test(tauri), "fem_studio_beelden gaat via beeld_tool, fem_studio_aanroep blijft via tool");
  const lib = readFileSync(join(hier, "../packages/desktop/src-tauri/src/lib.rs"), "utf8");
  meld(lib.includes("fem_studio::fem_studio_beelden"), "de opdracht staat in de invoke-handler");
}

// ── 7. De vloer op palen ─────────────────────────────────────────────────────
console.log("\n7. De vloer op palen");
{
  const { rekentaalIncludes, rekentaalIncludeStaat, rekentaalImageUrls } = await import("../packages/desktop/src/templates/rekentaal-includes.ts");
  const { bronVoorUitvoer } = await import("../packages/desktop/src/templates/vertalingen.ts");
  const VLOER = readFileSync(join(hier, "../packages/desktop/src/templates/vloer-op-palen.cpd"), "utf8").replace(/\r\n/g, "\n");
  const PARSE = { includes: rekentaalIncludes, includeStaat: rekentaalIncludeStaat, imageUrls: rekentaalImageUrls };
  const SCOPE = { CC: 2, RC: 2, K_FI: 1, DesignLife: 50, rekenwijze: 1 };
  const FIXTURE = join(hier, "fixtures/fem/vloer-op-palen-ifc.json.gz");
  meld(/@select fembeelden "Beelden uit Open FEM Studio"\n\s+niet tonen = 0\n\s+tonen = 1\n@end/.test(VLOER), "de keuze fembeelden, standaard niet tonen");
  const zonder = vlak(evaluate(parse(VLOER, PARSE), { n_v: "3" }, SCOPE, { toetsModus: "vragen" }));
  meld(!zonder.some((n) => n.type === "fembeeld"), "standaard: geen beelden, en niets naar FEM Studio");
  if (!existsSync(FIXTURE)) meld(false, "scripts/fixtures/fem/vloer-op-palen-ifc.json.gz staat er");
  else {
    const fixture = JSON.parse(gunzipSync(readFileSync(FIXTURE)));
    const toetsingen = Object.fromEntries(Object.entries(fixture.toetsingen).map(([h, v]) => [h, alsAntwoord(v)]));
    const waarden = { h: "250", betonklasse: "30", "ø_bb": "12", rcd_bron: "0", ...fixture.waarden, fembeelden: "1" };
    const rekenBlok = (bron, taal) => vlak(evaluate(parse(bron, PARSE), waarden, SCOPE, { toetsModus: "vragen", toetsingen, ...(taal ? { taal } : {}) })).find((n) => n.type === "fembeeld");
    const nl = rekenBlok(VLOER);
    const namen = nl?.beelden.map((b) => b.naam) ?? [];
    meld(nl?.status === "klaar", "met de antwoorden van het model: het blok is klaar", nl?.melding);
    meld(JSON.stringify(namen) === JSON.stringify(["fb_last_EG", "fb_last_AFW", "fb_last_Q1", "fb_last_Q2", "fb_mxx_max", "fb_mxx_min", "fb_myy_max", "fb_myy_min", "fb_mxy", "fb_vx", "fb_vy", "fb_w_BGT"]), "zonder heftruck: de lasten per geval, de omhullenden en de vervorming", namen.join());
    meld(nl?.beelden.every((b) => b.sleutel && !b.fout), "elk beeld een sleutel, geen fouten", nl?.beelden.filter((b) => b.fout).map((b) => b.fout).join("; "));
    const view = (n) => nl.beelden.find((b) => b.naam === n).view;
    meld(["fb_mxx_max", "fb_myy_min", "fb_mxy", "fb_vx", "fb_vy"].every((n) => view(n).view === "top" && JSON.stringify(view(n).plate_result.envelope.combinations) === '["UGT_vol","UGT_sb1","UGT_sb2"]'), "de omhullenden over UGT_vol, UGT_sb1 en UGT_sb2, bovenaanzicht");
    meld(view("fb_mxx_min").plate_result.envelope.kind === "min" && view("fb_mxy").plate_result.envelope.kind === "absmax", "m_xx en m_yy als max en min, m_xy, v_x en v_y als absmax");
    meld(view("fb_last_EG").view === "iso" && view("fb_last_EG").show.loads && view("fb_w_BGT").combination === "BGT" && view("fb_w_BGT").show.deformation, "de lasten in 3D (iso), de vervorming BGT");
    meld(nl.beelden.find((b) => b.naam === "fb_w_BGT").titel === "Vervorming — combinatie BGT", "onderschrift in het Nederlands", nl.beelden.find((b) => b.naam === "fb_w_BGT").titel);
    const en = rekenBlok(bronVoorUitvoer(VLOER, "en").bron, "en");
    meld(en?.status === "klaar" && en.beelden.find((b) => b.naam === "fb_w_BGT").titel === "Deformation — combination BGT", "in het Engels: dezelfde beelden, Engelse onderschriften", en?.beelden.find((b) => b.naam === "fb_w_BGT")?.titel);
    meld(en && nl.beelden.every((b, i) => b.sleutel === en.beelden[i].sleutel), "in het Engels dezelfde sleutels: dezelfde beelden");
    const htmlEn = render(vlak(evaluate(parse(bronVoorUitvoer(VLOER, "en").bron, PARSE), waarden, SCOPE, { toetsModus: "lezen", toetsingen, taal: "en" })));
    meld(htmlEn.includes("Images from Open FEM Studio") && !htmlEn.includes("Beelden uit Open FEM Studio"), "de kop en de toelichting in het Engels");
    const modellen = nl.gevallen.map((g) => fixture.toetsingen[g.hash]?.verzoek);
    const arg = femBeeldArgumenten(nl, modellen);
    const q1 = arg.cases.find((c) => c.name === "Q1");
    meld(q1?.displayLoads?.length > 0 && q1.displayLoads.every((d) => d.kind === "area" && d.polygon_m.length === 4 && d.qz_kn_per_m2 === 1), "schaakbord Q1: de velden als lastvlakken van 1 kN/m², geen losse knooplasten", `${q1?.displayLoads?.length} vlakken`);
    meld(!arg.cases.find((c) => c.name === "EG").displayLoads, "eigen gewicht: geen lastvlakken, een gewone vlaklast");
    meld(arg.cases.map((c) => c.name).join() === "EG,AFW,Q1,Q2,HT1,HT2" && arg.views.length === 12, "gui_render_views krijgt de zes gevallen van het blad en de twaalf views", arg.cases.map((c) => c.name).join());
    meld(arg.combinations.map((c) => c.name).join() === "UGT_vol,UGT_sb1,UGT_sb2,BGT", "en de combinaties die de views gebruiken", arg.combinations.map((c) => c.name).join());
    const heftruck = vlak(evaluate(parse(VLOER, PARSE), { ...waarden, heftruck: "1" }, SCOPE, { toetsModus: "vragen", toetsingen }));
    meld(!heftruck.some((n) => n.type === "fembeeld"), "met heftruck (andere invoer, nog niet gerekend): de sectie wacht op het model, net als de rest van het blad");
  }
  // De heftruck-tak los, met een klein model met dezelfde namen.
  const klein = [
    "heftruck = 1",
    "@fem vloer",
    "  materiaal 30 GPa; 0.2",
    "  maas 1 m",
    "  plaat 0; 0; 2 m; 2 m; 200 mm",
    "  veren 0; 0; 2; 2; 2 m; 2 m; 100 MN/m",
    ...["EG", "AFW", "Q1", "Q2", "HT1", "HT2"].flatMap((g) => [`  geval ${g}`, "    vlaklast 1 kN/m^2"]),
    ...["UGT_vol", "UGT_sb1", "UGT_sb2", "UGT_ht1", "UGT_ht2", "BGT"].map((c) => `  combinatie ${c} = EG + Q1`),
    "@end",
  ].join("\n");
  const sectie = VLOER.slice(VLOER.indexOf("#hide\n// De UGT-combinaties"), VLOER.indexOf("@end", VLOER.indexOf("@fembeeld vloer")) + 4);
  const blokHt = vlak(evaluate(parse(`${klein}\n${sectie}`), {}, {}, { toetsModus: "vragen", toetsingen: antwoordenVan(nepAntwoorden(klein)) })).find((n) => n.type === "fembeeld");
  const namenHt = blokHt?.beelden.map((b) => b.naam) ?? [];
  meld(namenHt.includes("fb_last_HT1") && namenHt.includes("fb_last_HT2") && namenHt.length === 14, "met heftruck: ook de lasten van HT1 en HT2", namenHt.join());
  meld(JSON.stringify(blokHt?.beelden.find((b) => b.naam === "fb_vx").view.plate_result.envelope.combinations) === '["UGT_vol","UGT_sb1","UGT_sb2","UGT_ht1","UGT_ht2"]', "en de omhullende over de vijf UGT-combinaties");
}

/** Een klein JSON-schema, zoals in scripts/check-fem-model.mjs. */
function valideer(schema, w, pad = "$", uit = []) {
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  const soort = w === null ? "null" : Array.isArray(w) ? "array" : typeof w;
  if (types.length && !types.some((t) => t === soort || (t === "integer" && Number.isInteger(w)) || (t === "number" && soort === "number"))) {
    uit.push(`${pad}: ${soort}, verwacht ${types.join("|")}`);
    return uit;
  }
  if (schema.enum && !schema.enum.includes(w)) uit.push(`${pad}: ${JSON.stringify(w)} niet in ${JSON.stringify(schema.enum)}`);
  if (soort === "array" && schema.items) w.forEach((x, i) => valideer(schema.items, x, `${pad}[${i}]`, uit));
  if (soort === "object") {
    for (const r of schema.required ?? []) if (!(r in w)) uit.push(`${pad}: ${r} ontbreekt`);
    for (const [k, v] of Object.entries(w)) {
      const sub = schema.properties?.[k];
      if (sub) valideer(sub, v, `${pad}.${k}`, uit);
      else if (schema.additionalProperties === false) uit.push(`${pad}: ${k} staat niet in het schema`);
    }
  }
  return uit;
}

console.log(`\n${aantal - fouten} van ${aantal} in orde${fouten ? `, ${fouten} fout` : ""}.`);
process.exit(fouten ? 1 : 0);
