/**
 * Controle van de koppeling met Open Geotechniek Studio: een rekenblad leest een
 * paalberekening uit de Geotechniek Studio die open staat, met
 * `@kern naam = studio_get_calculation` (docs/geotechniek.md).
 *
 *   1. welke tools mogen: alleen lezen, en dezelfde lijst in de rekenkern en in de app;
 *   2. welke berekening het blad bedoelt: `actief`, een naam of een id;
 *   3. het antwoord zonder de lange lijsten;
 *   4. een blad met het blok: vragen, lezen en rekenen met een vastgelegd antwoord
 *      (de vorm van het antwoord van Geotechniek Studio 2026.48.1, met eigen getallen);
 *   5. de bedrijfsvloer op palen: het draagvermogen uit Geotechniek Studio of ingevuld;
 *   6. de bedrijfsvloer op palen: maat en paalpuntniveau uit het funderingsadvies, met de hand nagerekend.
 *
 * Zonder de app: het antwoord staat hier in het script. De proef met de echte app is
 * handwerk (docs/geotechniek.md, "Proberen").
 *
 * Draaien:  node scripts/check-geo-koppeling.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import * as kern from "../packages/core/dist/index.js";

const { parse, evaluateMetScope, render, toetsToolToegestaan, GEO_TOOLS, isGeoTool } = kern;
const { kiesBerekening, zonderLangeLijsten, PAALMODULE, ADVIESMODULE, MAX_LIJST, MAX_KEUZES } = await import("../packages/desktop/src/rekenen/geoStudio.ts");
const { leesGetallen } = await import("../packages/desktop/src/components/calc/bladLezen.ts");

const hier = dirname(fileURLToPath(import.meta.url));
const lees = (pad) => readFileSync(join(hier, "..", pad), "utf8").replace(/\r\n/g, "\n");
let fouten = 0;
let getest = 0;
const meld = (ok, wat, detail = "") => {
  getest++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK    " : "FOUT  "} ${wat}${ok || !detail ? "" : ` — ${detail}`}`);
};
const json = (x) => JSON.stringify(x);
const reken = (bron, opties = {}, waarden = {}) => evaluateMetScope(parse(bron), waarden, { CC: 2, RC: 2, K_FI: 1, DesignLife: 50, rekenwijze: 1 }, opties);
/** Het eerste `@kern`-blok, ook als het in een `#if` staat. */
function kernVan(x) {
  if (Array.isArray(x)) {
    for (const y of x) {
      const k = kernVan(y);
      if (k) return k;
    }
    return undefined;
  }
  if (!x || typeof x !== "object") return undefined;
  if (x.type === "kern") return x;
  return kernVan(Object.values(x).filter((v) => v && typeof v === "object"));
}

console.log("1. Welke tools mogen");
{
  meld(json(GEO_TOOLS) === json(["studio_get_state", "studio_get_calculation", "studio_get_capacity_table", "studio_get_foundation_advice", "studio_get_cpt"]), "de vijf leestools");
  meld(GEO_TOOLS.every((t) => isGeoTool(t) && toetsToolToegestaan(t)), "een blad mag ze gebruiken");
  const schrijven = ["studio_new_project", "studio_open_file", "studio_add_cpt", "studio_set_project_meta", "studio_add_calculation", "studio_update_calculation", "studio_select_calculation",
    "studio_export_report", "studio_export_ifcx", "studio_save_project", "studio_select_document", "studio_show_view", "studio_iets_nieuws"];
  meld(schrijven.every((t) => isGeoTool(t) && !toetsToolToegestaan(t)), "openen, wijzigen, opslaan, exporteren en een onbekende tool mogen niet", schrijven.filter(toetsToolToegestaan).join(", "));
  meld(toetsToolToegestaan("solve_native_fem") && !isGeoTool("solve_native_fem") && !toetsToolToegestaan("gui_status"), "de tools van FEM Studio volgen hun eigen regel");
  const rust = lees("packages/desktop/src-tauri/src/geo_studio.rs");
  const lijst = /pub const GEO_TOOLS: \[&str; 5\] =\s*\[([^\]]*)\]/.exec(rust)?.[1].match(/"([^"]+)"/g)?.map((t) => t.slice(1, -1));
  meld(json(lijst) === json(GEO_TOOLS), "de app heeft dezelfde lijst (geo_studio.rs)", json(lijst));
  meld(rust.includes('&["--mcp-studio"]') && rust.includes("argumenten_toegestaan(&argumenten)") && rust.includes("!GEO_TOOLS.contains(&tool.as_str())"), "de app start de live server, weigert een pad en een tool buiten de lijst");
  const geweigerd = reken('@kern x = studio_save_project\n  path = "C:/x.ifcgeo"\n@end', { toetsModus: "vragen" }).nodes;
  meld(kernVan(geweigerd)?.status === "fout" && /Open Geotechniek Studio is in een rekenblad niet toegestaan/.test(kernVan(geweigerd).melding ?? "") && !kernVan(geweigerd).verzoek,
    "een blad met een schrijvende tool: een fout, geen verzoek", json(kernVan(geweigerd)));
}

console.log("\n2. Welke berekening");
{
  const stand = {
    activeCalculationId: "zij",
    calculations: [
      { id: "p1", name: "Paal as 1", moduleId: PAALMODULE, updatedAt: "2026-12-01T10:00:00Z" },
      { id: "p2", name: "Paal as 2", moduleId: PAALMODULE, updatedAt: "2026-12-10T10:00:00Z" },
      { id: "zij", name: "Zijdelings", moduleId: "laterally-loaded-pile", updatedAt: "2026-12-15T10:00:00Z" },
    ],
  };
  meld(kiesBerekening(stand, "actief").id === "p2", "actief, met een andere berekening open: het paaldraagvermogen dat het laatst gewijzigd is");
  meld(kiesBerekening({ ...stand, activeCalculationId: "p1" }, "Actief").id === "p1" && kiesBerekening({ ...stand, activeCalculationId: "p1" }, "").id === "p1", "actief, met een paaldraagvermogen open: die");
  meld(kiesBerekening(stand, "paal as 1").id === "p1" && kiesBerekening(stand, " p2 ").id === "p2", "een naam (hoofdletters tellen niet) of een id");
  meld(/geen berekening "Paal as 9"; wel: Paal as 1, Paal as 2, Zijdelings/.test(kiesBerekening(stand, "Paal as 9").fout ?? ""), "een naam die er niet is: de namen die er wel zijn");
  meld(/2 berekeningen "dubbel"/.test(kiesBerekening({ calculations: [{ id: "a", name: "Dubbel" }, { id: "b", name: "dubbel" }] }, "dubbel").fout ?? ""), "twee met dezelfde naam: geef het id");
  meld(/geen berekening van het paaldraagvermogen/.test(kiesBerekening({ activeCalculationId: "zij", calculations: [stand.calculations[2]] }, "actief").fout ?? "")
    && /geen berekening van het paaldraagvermogen/.test(kiesBerekening({}, "actief").fout ?? ""), "actief zonder paaldraagvermogen: de reden");
  const metAdvies = { ...stand, calculations: [...stand.calculations, { id: "adv", name: "Advies", moduleId: ADVIESMODULE, updatedAt: "2026-11-01T10:00:00Z" }] };
  const soorten = [ADVIESMODULE, PAALMODULE];
  meld(kiesBerekening(metAdvies, "actief", soorten).id === "adv" && kiesBerekening(stand, "actief", soorten).id === "p2" && kiesBerekening(metAdvies, "actief").id === "p2",
    "actief voor een funderingsadvies: het advies, ook als een paalberekening later gewijzigd is; zonder advies het paaldraagvermogen");
}

console.log("\n3. Het antwoord zonder de lange lijsten");
{
  const lang = Array.from({ length: MAX_LIJST + 1 }, (_, i) => i);
  const uit = zonderLangeLijsten({ a: 1, kromme: lang, kort: [1, 2], diep: { kromme: lang, x: "y", lagen: [{ z: 1, punten: lang }] } });
  meld(json(uit) === json({ a: 1, kort: [1, 2], diep: { x: "y", lagen: [{ z: 1 }] } }), "een lijst boven de grens valt weg, ook genest; de rest blijft", json(uit));
  meld(json(zonderLangeLijsten({ l: lang.slice(0, MAX_LIJST) })) === json({ l: lang.slice(0, MAX_LIJST) }), "een lijst op de grens blijft");
  meld(zonderLangeLijsten({ options: lang }, MAX_KEUZES).options.length === MAX_LIJST + 1, "de keuzes van een funderingsadvies gaan mee tot hun eigen grens");
}

// De vorm van `studio_get_calculation` voor een paaldraagvermogen, met eigen getallen.
const ANTWOORD = {
  instance: { id: "p1", name: "Paal as 1", moduleId: PAALMODULE, input: { cptId: "S01", diameterMm: 290, pileTopNap: -0.5, pileToeNap: -18.5, pileTypeId: "concrete-prefab-prestressed-driven", standard: "nen-9997-2017" } },
  result: {
    ok: true,
    negKleef: { fnkD: 120, fnkRep: 120 },
    base: { rbCalMax: 1100 },
    shaft: { rsCalMax: 700 },
    spring: { kSlsKnPerM: 185000, kUlsKnPerM: 160000 },
    summary: { xi3: 1.39, xi4: 1.39, rcCal: 1800, rcK: 1294.96, rcD: 1079.14, rcNetD: 959.14, passes: true },
  },
};
const BLAD = [
  '"Paaldraagvermogen',
  "@kern geo = studio_get_calculation",
  '  id = "actief"',
  "@end",
  "R_cd = geo.result.summary.rcNetD*kN",
  "L_paal = (geo.instance.input.pileTopNap - geo.instance.input.pileToeNap)*m",
  "k_paal = geo.result.spring.kSlsKnPerM*kN/m to MN/m",
].join("\n");

console.log("\n4. Een blad met het blok");
let hash = "";
{
  const vragen = reken(BLAD, { toetsModus: "vragen" });
  const k = kernVan(vragen.nodes);
  hash = k?.hash ?? "";
  meld(k?.status === "wacht" && k.verzoek?.tool === "studio_get_calculation" && json(k.verzoek.argumenten) === json({ id: "actief" }), "vragen zonder antwoord: wacht, met het verzoek voor Geotechniek Studio", json(k));
  meld(render(vragen.nodes).includes("Wordt opgehaald uit Open Geotechniek Studio…") && !render(vragen.nodes).includes("FEM Studio"), "het blad zegt dat het ophaalt uit Open Geotechniek Studio");
  const lezen = reken(BLAD, { toetsModus: "lezen" });
  meld(kernVan(lezen.nodes).status === "niet-gerekend" && render(lezen.nodes).includes("NIET OPGEHAALD: er is geen antwoord van Open Geotechniek Studio"), "lezen zonder antwoord: niet opgehaald, met de reden");
  const antwoorden = { [hash]: { ok: true, uitkomst: ANTWOORD, datum: "2026-12-18T12:00:00.000Z" } };
  const klaar = reken(BLAD, { toetsingen: antwoorden, toetsModus: "vragen", fem: { versie: "9.9.9", schemas: { studio_get_calculation: "anders" } } });
  const kk = kernVan(klaar.nodes);
  const uit = leesGetallen(klaar.nodes);
  meld(kk.status === "klaar" && Math.abs(uit.R_cd - 959.14) < 1e-6 && Math.abs(uit.L_paal - 18) < 1e-9 && Math.abs(uit.k_paal - 185) < 1e-9, "met het antwoord: R_cd = 959,14 kN, L_paal = 18 m, k_paal = 185 MN/m", json({ R_cd: uit.R_cd, L_paal: uit.L_paal, k_paal: uit.k_paal }));
  const html = render(klaar.nodes);
  meld(kk.opnieuw === true && !kk.verouderd && html.includes(">Opnieuw ophalen</button>") && html.includes(`data-toets-opnieuw="${hash}"`), "ophalen mag altijd opnieuw; de versie van FEM Studio maakt het antwoord niet oud");
  meld(html.includes("<strong>Berekening geo</strong>") && html.includes("Open Geotechniek Studio") && !html.includes("Open FEM Studio"), "de kop noemt Open Geotechniek Studio");
  const papier = reken(BLAD, { toetsingen: antwoorden, toetsModus: "lezen" });
  meld(kernVan(papier.nodes).status === "klaar" && !kernVan(papier.nodes).opnieuw, "op papier (lezen): het vastgelegde antwoord, zonder knop");
  const fout = reken(BLAD, { toetsingen: { [hash]: { ok: false, melding: "Open Studio first: no MCP endpoint found" } }, toetsModus: "vragen" });
  meld(kernVan(fout.nodes).status === "fout" && render(fout.nodes).includes("NIET OPGEHAALD: Open Studio first") && kernVan(fout.nodes).opnieuw === true, "Geotechniek Studio staat niet open: de melding, en opnieuw ophalen");
  const en = evaluateMetScope(parse(BLAD), {}, {}, { toetsingen: antwoorden, toetsModus: "vragen", taal: "en" });
  meld(render(en.nodes).includes(">Fetch again</button>") && render(en.nodes).includes("<strong>Calculation geo</strong>"), "in het Engels: Calculation, Fetch again");
}

console.log("\n5. De bedrijfsvloer op palen");
{
  const VLOER = lees("packages/desktop/src/templates/vloer-op-palen.cpd");
  const begin = VLOER.indexOf('@select rcd_bron "Paaldraagvermogen"');
  const eind = VLOER.indexOf("#hide\n'De prijs van de paal, geleverd en aangebracht");
  meld(begin > 0 && eind > begin, "de vloer heeft de keuze Paaldraagvermogen bij de paalreactie");
  const deel = `R_paal = 900 kN\npaaltype = 1\n${VLOER.slice(begin, eind)}UC_Rcd = R_paal/R_cd\n`;
  const antwoorden = { [hash]: { ok: true, uitkomst: ANTWOORD, datum: "2026-12-18T12:00:00.000Z" } };
  const zelf = reken(deel, { toetsModus: "vragen" }, { rcd_bron: "0" });
  meld(!kernVan(zelf.nodes) && Math.abs(leesGetallen(zelf.nodes).UC_Rcd - 0.75) < 1e-9, "invullen: geen vraag aan Geotechniek Studio, 900/1200 = 0,75");
  const wacht = reken(deel, { toetsModus: "vragen" }, { rcd_bron: "1" });
  meld(kernVan(wacht.nodes)?.status === "wacht" && kernVan(wacht.nodes).hash === hash && Math.abs(leesGetallen(wacht.nodes).UC_Rcd - 0.75) < 1e-9 && render(wacht.nodes).includes("nog niet opgehaald uit Open Geotechniek Studio"),
    "uit Geotechniek Studio, nog geen antwoord: het verzoek, de melding, en tot dan de ingevulde waarde");
  const live = reken(deel, { toetsingen: antwoorden, toetsModus: "vragen" }, { rcd_bron: "1" });
  const g = leesGetallen(live.nodes);
  meld(Math.abs(g.R_cd - 959.14) < 1e-6 && Math.abs(g.UC_Rcd - 900 / 959.14) < 1e-9 && Math.abs(g.z_punt + 18.5) < 1e-9 && Math.abs(g.k_geo - 185) < 1e-9,
    "met het antwoord: R_cd = 959,14 kN uit Geotechniek Studio, UC = 0,938, paalpunt NAP −18,5 m, veer 185 MN/m", json({ R_cd: g.R_cd, UC: g.UC_Rcd, z: g.z_punt, k: g.k_geo }));
  const negatief = { [hash]: { ok: true, uitkomst: { ...ANTWOORD, result: { ...ANTWOORD.result, summary: { ...ANTWOORD.result.summary, rcNetD: -33.3 } } }, datum: "2026-12-18T12:00:00.000Z" } };
  const neg = reken(deel, { toetsingen: negatief, toetsModus: "vragen" }, { rcd_bron: "1" });
  meld(render(neg.nodes).includes("geeft geen netto draagvermogen") && leesGetallen(neg.nodes).UC_geo === 99 && leesGetallen(live.nodes).UC_geo === undefined,
    "een negatief netto draagvermogen: de melding in het blad en een UC van 99, zodat het blad niet voldoet");
}

// Het hele blad, bij elke bron van het draagvermogen en zonder een antwoord: geen rekenfout en
// geen onbekende waarde in een 3D-beeld of een verzoek.
{
  const VLOER = lees("packages/desktop/src/templates/vloer-op-palen.cpd");
  const fouten = (knopen, uit = []) => {
    for (const k of knopen) {
      if (typeof k.result === "string" && k.result.startsWith("Error")) uit.push(`${k.name ?? ""} ${k.result}`);
      if (k.type === "text" && typeof k.text === "string" && k.text.startsWith("Error evaluating")) uit.push(k.text);
      if (k.meldingen?.length) uit.push(k.meldingen[0]);
      if (k.type === "kern" && k.status === "fout") uit.push(`${k.naam}: ${k.melding}`);
      if (k.children) fouten(k.children, uit);
    }
    return uit;
  };
  for (const [bron, wat] of [["0", "ingevuld"], ["1", "Geotechniek Studio"], ["2", "een eigen blad"], ["3", "het funderingsadvies"], ["4", "de paalkern"]])
    for (const ponskop of ["0", "1"]) {
      const f = fouten(reken(VLOER, { toetsModus: "vragen" }, { rcd_bron: bron, ponskop }).nodes);
      meld(f.length === 0, `het hele blad rekent met draagvermogen uit ${wat}, ponskop ${ponskop === "1" ? "ja" : "nee"}`, f.slice(0, 3).join(" | "));
    }
}

console.log("\n6. De bedrijfsvloer op palen: de paal uit het funderingsadvies");
{
  const VLOER = lees("packages/desktop/src/templates/vloer-op-palen.cpd");
  // Eerst de bron van het draagvermogen en de prijzen, dan de keuze van de paal: daartussen staat het rekenmodel.
  const deel = VLOER.slice(VLOER.indexOf('@select rcd_bron "Paaldraagvermogen"'), VLOER.indexOf("\n#show", VLOER.indexOf("\np_pm(d) = "))) + "\n#show\n"
    + VLOER.slice(VLOER.indexOf("#hide\n'Wat een prefab schacht als constructie-element draagt"), VLOER.indexOf("\n", VLOER.indexOf("UC_sch = ")) + 1);
  const paal = (pileTypeId, sizeMm, toeNap, rcNetD) => ({ calculation: "Paal", pileTypeId, sizeMm, sideBMm: sizeMm, headNap: -0.5, toeNap, lengthM: -0.5 - toeNap, rcNetD, governingCptId: `S${-toeNap}` });
  const PREFAB = "concrete-prefab-prestressed-driven";
  const options = [
    paal(PREFAB, 250, -17, 620), paal(PREFAB, 250, -18, 730), paal(PREFAB, 250, -23, 800),
    paal(PREFAB, 290, -17, 800), paal(PREFAB, 290, -18, 1010),
    paal(PREFAB, 320, -17, 960), paal(PREFAB, 320, -18, 1200),
    // Doen niet mee: een ander paaltype, en een prefab maat die het blad niet kent.
    paal("steel-pipe-driven-closed", 250, -17, 5000), paal(PREFAB, 180, -17, 5000),
    paal("concrete-driven-casing-vibrated", 406, -16, 1300),
  ];
  const antwoord = (lijst) => ({ advice: { id: "adv", name: "Advies hal", reference: "A-1", version: "1.0", status: "concept" }, cptIds: ["S1", "S2"], count: lijst.length, options: lijst, notComputed: [] });
  const vraag = reken('@kern adv = studio_get_foundation_advice\n  id = "actief"\n@end', { toetsModus: "vragen" });
  const h = kernVan(vraag.nodes).hash;
  const kies = (kN, waarden = {}, lijst = options) => {
    const { paaltype = "1", paal: maat = "0", paal_v = "0", ...invoer } = waarden;
    const bron = `R_paal = ${kN} kN\npaaltype = ${paaltype}\npaal = ${maat}\npaal_v = ${paal_v}\npaal_s = 0\npaal_a = 0\npaal_h = 0\npaal_b = 0\npaal_ho = 0\nt_bw = 8 mm\nhoutklasse = 24\nL_x = 3.6 m\nL_y = 3.6 m\nger_adv = 0\nger_krn = 0\nger_opt = 0\nadv_goed = 1\nUC_pa = 0\n${deel}`;
    const r = reken(bron, { toetsModus: "vragen", toetsingen: lijst ? { [h]: { ok: true, uitkomst: antwoord(lijst), datum: "2026-12-22T12:00:00.000Z" } } : {} }, { rcd_bron: "3", ...invoer });
    return { ...leesGetallen(r.nodes), nodes: r.nodes, html: render(r.nodes) };
  };
  const is = (g, maat, z, R, L, UC) => (g.b_p === maat || g.d_pl === maat) && Math.abs(g.z_punt - z) < 1e-9 && Math.abs(g.R_cd - R) < 1e-6 && Math.abs(g.L_adv - L) < 1e-9 && Math.abs(g.UC_Rcd - UC) < 1e-9;
  const toon = (g) => json({ b_p: g.b_p, d_pl: g.d_pl, z: g.z_punt, R: g.R_cd, L: g.L_adv, UC: g.UC_Rcd, UC_pa: g.UC_pa });
  let g;
  // 900 kN: 250 draagt in de schacht 750 kN en valt af. 290 op −18: 1010 kN, 39 · 17,5 = 682,50. 320 op −17: 960 kN, 46 · 16,5 = 759.
  g = kies(900);
  meld(is(g, 290, -18, 1010, 17.5, 900 / 1010) && !g.html.includes("Error") && g.html.includes("Advies hal") && g.html.includes("S18"), "900 kN: 290 op NAP −18 m, 682,50 tegen 759 voor 320 op −17 m", toon(g));
  // 700 kN: 250 op −18: 730 kN, 31 · 17,5 = 542,50; 290 op −17: 39 · 16,5 = 643,50.
  g = kies(700);
  meld(is(g, 250, -18, 730, 17.5, 700 / 730), "700 kN: 250 op NAP −18 m", toon(g));
  // 740 kN: 250 moet naar −23: 31 · 22,5 = 697,50; 290 op −17 is met 643,50 goedkoper: dikker en korter.
  g = kies(740);
  meld(is(g, 290, -17, 800, 16.5, 740 / 800), "740 kN: een dikkere, kortere paal is goedkoper", toon(g));
  g = kies(900, { paal: "320" });
  meld(is(g, 320, -17, 960, 16.5, 900 / 960), "de maat gekozen: 320, op het hoogste niveau dat draagt", toon(g));
  g = kies(900, { z_bron: "1", z_opg: "-17" });
  meld(is(g, 320, -17, 960, 16.5, 900 / 960), "het niveau gekozen: −17 m, de goedkoopste maat die daar draagt", toon(g));
  // 1300 kN: niets draagt. Het meest: 320 op −18, de kleinste van 1200 (grond) en 1250 (schacht).
  g = kies(1300);
  meld(is(g, 320, -18, 1200, 17.5, 1300 / 1200) && g.html.includes("Geen paal draagt de paalreactie"), "1300 kN: geen paal draagt, de sterkste staat er met een UC boven 1", toon(g));
  g = kies(1100, { paaltype: "2" });
  meld(is(g, 406, -16, 1300, 15.5, 1100 / 1300), "vibropaal: alleen de keuzes van dat paaltype", toon(g));
  for (const [wat, r] of [["een paaltype", kies(900, { paaltype: "3" })], ["een maat", kies(900, { paal: "400" })], ["een niveau", kies(900, { z_bron: "1", z_opg: "-30" })], ["een leeg advies", kies(900, {}, [])]]) {
    meld(r.UC_pa === 99 && Math.abs(r.UC_Rcd - 99) < 1e-9 && r.html.includes("heeft geen paal voor dit paaltype"), `${wat} dat niet in het advies staat: voldoet niet`, toon(r));
  }
  g = kies(900, {}, null);
  meld(kernVan(g.nodes).status === "wacht" && g.UC_Rcd === undefined && g.html.includes("niet opgehaald"), "nog geen antwoord: geen toets van de paal, en de reden", toon(g));
  meld(/^alles = .*\*adv_goed ≡ 1\)$/m.test(VLOER) && /^UC_gr = if\(R_cd > 0 kN; UC_Rcd; 99\)$/m.test(VLOER) && /^UC_max = max\(.*UC_gr; UC_sch; UC_pa\)$/m.test(VLOER), "het eindoordeel telt de paal mee, en is er niet zonder opgehaald advies");
}

console.log(`\nKoppeling met Open Geotechniek Studio: ${getest} controles, ${fouten} fout(en).`);
process.exit(fouten ? 1 : 0);
