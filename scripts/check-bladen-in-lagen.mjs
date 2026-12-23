/**
 * Bladen in lagen (store/bladBoom.ts): de volgorde en de plek in de boom, een component in één
 * keer invoegen met zijn koppelingen, dupliceren, verplaatsen en verwijderen als groep,
 * ongedaan maken, opslaan en heropenen, en een module uit een bestand op schijf.
 *
 * Draaien:  node scripts/check-bladen-in-lagen.mjs   (na npm run build --workspace=@ifc-calc/core)
 */
import assert from "node:assert/strict";
import { createServer } from "vite";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "http://localhost" });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.localStorage = dom.window.localStorage;
const server = await createServer({ root: "packages/desktop", configFile: false, server: { middlewareMode: true }, define: { __LIBRARY_DEV__: '""' } });
const ok = (tekst) => console.log(`  OK  ${tekst}`);

try {
  const boom = await server.ssrLoadModule("/src/store/bladBoom.ts");
  const { useProjectStore } = await server.ssrLoadModule("/src/store/projectStore.ts");
  const bestand = await server.ssrLoadModule("/src/store/projectBestand.ts");
  const { useModuleBibliotheek } = await server.ssrLoadModule("/src/store/moduleBibliotheek.ts");
  const { verwezenBladen, scopeMetVerwijzingen } = await server.ssrLoadModule("/src/rekenen/verwijzingen.ts");
  const kern = await server.ssrLoadModule("@ifc-calc/core");
  const s = () => useProjectStore.getState();
  // Een antwoord van FEM Studio melden en het verzoek afsluiten: wie op de melding tekent, mag niet blijven wachten.
  {
    const fem = await server.ssrLoadModule("/src/rekenen/femToetsing.ts");
    const cache = await server.ssrLoadModule("/src/rekenen/toetsCache.ts");
    const gezien = [];
    const los = cache.abonneerToetsingen(() => gezien.push(fem.isOnderweg("volgorde")));
    const klaar = fem.vraagToetsingen([{ hash: "volgorde", tool: "check_steel_beam", argumenten: {} }]);
    assert.equal(fem.isOnderweg("volgorde"), true, "een gevraagd antwoord is onderweg");
    await klaar;
    los();
    assert.equal(gezien.at(-1), false, "bij de melding van het antwoord is het verzoek niet meer onderweg");
    ok("een antwoord dat binnen is, houdt de variantentabel niet op");
  }

  const lijst = () => s().exemplaren.map((e) => `${e.ref}${e.ouder ? `<${e.ouder}` : ""}`).join(" ");

  const component = {
    delen: [
      { sleutel: "top", naam: { nl: "Dak", en: "Roof" }, blad: '"Dak\nL = ?{4}*(m)\n' },
      { sleutel: "balk", ouder: "top", naam: { nl: "Balk", en: "Beam" }, blad: '"Balk\nL = ?{1}*(m)\nq = ?{2}*(kN/m)\n', waarden: { L: "@top.L" } },
      { sleutel: "toets", ouder: "balk", naam: { nl: "Toets", en: "Check" }, blad: '"Toets\nL = ?{1}*(m)\nM = L^2 to m^2\n', waarden: { L: "@balk.L" } },
    ],
  };
  assert.equal(boom.componentFout(component), null);
  assert.match(boom.componentFout({ delen: [component.delen[1]] }), /ouder/);
  assert.match(boom.componentFout({ delen: [component.delen[0], { ...component.delen[1], waarden: { L: "@weg.L" } }] }), /@weg/);
  ok("een component met een ontbrekende ouder of koppeling wordt geweigerd");

  s().voegToe("los", "Los", '"Los\n');
  const top = s().voegComponentToe("test-dak", "Dak", component);
  assert.equal(lijst(), "1 2 3<2 4<3");
  assert.deepEqual(s().exemplaren.map((e) => e.waarden.L), [undefined, undefined, "#2.L", "#3.L"]);
  assert.equal(s().activeId, top);
  ok("een component komt in één keer in het project, met koppelingen naar zijn eigen bladen");

  const reken = (ex) => {
    const sc = scopeMetVerwijzingen(ex.source, ex.waarden, {}, verwezenBladen(ex.source, ex.waarden, s().exemplaren), undefined, {});
    return String(kern.evaluateMetScope(kern.parse(ex.source), ex.waarden, sc, {}).scope.M);
  };
  s().zetWaarde(top, "L", "5");
  assert.match(reken(s().exemplaren[3]), /^25 m/);
  ok("een maat op het bovenste blad werkt door tot het diepste blad");

  const { bronVeld } = await server.ssrLoadModule("/src/store/bronVeld.ts");
  const bron = (i, naam) => { const b = bronVeld(s().exemplaren, s().exemplaren[i], naam); return b && `${b.blad.ref}.${b.naam}`; };
  assert.equal(bron(3, "L"), "2.L");
  assert.equal(bron(2, "q"), "3.q");
  const los = (id, source, waarden = {}) => ({ id, ref: id, naam: id, source, waarden });
  const rij = [
    los("1", "B = ?{3}*(m)\nx = B + 1 m\nL = B', overspanning'\n#if a\nk = B\n#else\nk = L\n#end if\nα = B\n"),
    los("2", "L = ?{1}*(m)\n", { L: "#1.L" }), los("3", "x = ?{1}*(m)\n", { x: "#1.x" }), los("4", "k = ?{1}*(m)\n", { k: "#1.k" }),
    los("5", "a = ?{1}\n", { a: "#6.a" }), los("6", "a = ?{1}\n", { a: "#5.a" }), los("7", "a = ?{1}*(m)\n", { a: "#1.α" }), los("8", "a = ?{1}\n", { a: "#9.a" }),
  ];
  const vind = (i, naam) => { const b = bronVeld(rij, rij[i], naam); return b && `${b.blad.ref}.${b.naam}`; };
  assert.deepEqual([vind(1, "L"), vind(2, "x"), vind(3, "k"), vind(4, "a"), vind(6, "a"), vind(7, "a")], ["1.B", null, null, null, "1.B", null]);
  ok("een maat in de tekening van een onderdeel vindt het blad waar hij is ingevuld");

  // Een tekening rekent met het getal achter een koppeling, in de eenheid van het veld, en niet
  // met zijn eigen beginwaarde; een getypte maat gaat terug naar het blad waar hij is ingevuld.
  const { ingevuldeWaarden, doelVanInvoer } = await server.ssrLoadModule("/src/components/calc/invoer/gekoppeld.ts");
  const paar = [los("1", "B = ?{3.6}*(m)\nk = B/2\n@select soort \"Soort\"\n  a = 1\n  b = 2\n@end\n", { soort: "2" }), los("2", "L = ?{5000}*(mm)\nw = ?{9}*(mm)\nn = ?{4}\nsoort = ?{1}\n", { L: "#1.B", w: "#1.k", n: "7", soort: "#1.soort" })];
  assert.deepEqual(ingevuldeWaarden(paar, paar[1], { w: 1800 }), { L: "3600", w: "1800", n: "7", soort: "2" });
  assert.deepEqual(ingevuldeWaarden(paar, paar[1], undefined), { L: "3600", n: "7", soort: "2" });
  assert.deepEqual(doelVanInvoer(paar, paar[1], "L", "4200"), { id: "1", naam: "B", waarde: "4.2" });
  assert.deepEqual(doelVanInvoer(paar, paar[1], "n", "8"), { id: "2", naam: "n", waarde: "8" });
  assert.equal(doelVanInvoer(paar, paar[1], "w", "8"), null);
  ok("een tekening toont een gekoppelde maat in zijn eigen eenheid en schrijft hem terug bij de bron");

  const { leesResultaat } = await server.ssrLoadModule("/src/components/calc/bladLezen.ts");
  const uitkomst = (tekst) => leesResultaat(kern.evaluateMetScope(kern.parse(tekst), {}, {}, {}).nodes, "x");
  assert.equal(uitkomst("\"Gording\n'Eindoordeel: vervalt: geen gording.\n").vervalt, true);
  assert.equal(uitkomst("\"Gording\n'Maatgevende UC = 0,5 → voldoet; de rest vervalt.\n").vervalt, undefined);
  ok("een onderdeel dat bij deze keuzes vervalt, is als zodanig te lezen");

  const kopie = s().dupliceer(top);
  assert.equal(lijst(), "1 2 3<2 4<3 5 6<5 7<6");
  assert.deepEqual(s().exemplaren.slice(4).map((e) => e.waarden.L), ["5", "#5.L", "#6.L"]);
  s().zetWaarde(kopie, "L", "3");
  assert.match(reken(s().exemplaren[3]), /^25 m/);
  assert.match(reken(s().exemplaren[6]), /^9(\.0+\d*)? m/);
  ok("een kopie van een groep rekent met zijn eigen bladen, het origineel verandert niet");

  s().verplaats(kopie, -1);
  assert.equal(lijst(), "1 5 6<5 7<6 2 3<2 4<3");
  s().verplaats(kopie, -1);
  assert.equal(lijst(), "5 6<5 7<6 1 2 3<2 4<3");
  s().verplaats(s().exemplaren[1].id, 1);
  assert.equal(lijst(), "5 6<5 7<6 1 2 3<2 4<3");
  s().verplaats(kopie, 1);
  assert.equal(lijst(), "1 5 6<5 7<6 2 3<2 4<3");
  ok("verplaatsen neemt de hele groep mee en blijft binnen de laag");

  s().verwijder(kopie);
  assert.equal(lijst(), "1 2 3<2 4<3");
  s().ongedaan();
  assert.equal(lijst(), "1 5 6<5 7<6 2 3<2 4<3");
  s().opnieuw();
  ok("verwijderen haalt alles eronder weg, en is één stap om ongedaan te maken");

  const bladen = [{ ref: "1", ouder: "9" }, { ref: "2", ouder: "3" }, { ref: "3" }, { ref: "4", ouder: "5" }, { ref: "5", ouder: "4" }];
  assert.deepEqual(boom.opBoomvolgorde(bladen).map((b) => b.ref), ["1", "3", "2", "4", "5"]);
  assert.equal(boom.laagVan(bladen, bladen[0]), 0);
  ok("een ontbrekende ouder en een kring van ouders laten geen blad verdwijnen");

  const voor = lijst();
  const payload = { versie: 2, naam: "Lagen", gegevens: s().gegevens, exemplaren: s().exemplaren, rapport: s().rapport, bouwmodel: s().bouwmodel };
  const gelezen = bestand.leesProjectBestand(bestand.bouwProjectBestand(payload, null), "Lagen.ifcx").exemplaren;
  assert.equal(gelezen.map((e) => `${e.ref}${e.ouder ? `<${e.ouder}` : ""}`).join(" "), voor);
  ok("opslaan en heropenen houdt de lagen");

  const bib = () => useModuleBibliotheek.getState();
  assert.ok("fout" in bib().installeerBestand("{"));
  assert.ok("fout" in bib().installeerBestand(JSON.stringify({ id: "balklaag", naam: { nl: "a", en: "a" }, bron: "x = 1" })));
  assert.deepEqual(bib().installeerBestand(JSON.stringify({ id: "proef-dak", naam: { nl: "Proefdak", en: "Test roof" }, component })), { id: "proef-dak" });
  const n = s().exemplaren.length;
  s().voegToe("proef-dak", "Proefdak", component.delen[0].blad);
  assert.equal(s().exemplaren.length, n + 3);
  bib().verwijder("proef-dak");
  s().voegToe("proef-dak", "Proefdak", component.delen[0].blad);
  assert.equal(s().exemplaren.length, n + 4);
  ok("een modulebestand van schijf geeft een component, en vervangt geen ingebouwde module");

  const { hoortBij } = await server.ssrLoadModule("/src/templates/vertalingen.ts");
  assert.equal(hoortBij('"Balklaag \u2014 hout\nx = 1', "Balklaag"), true);
  assert.equal(hoortBij('"Balklaag plat dak\n\'<text data-invoer="b">b</text>', "Balklaag"), false);
  ok("een blad met een eigen tekening krijgt niet het beeld van een module met dezelfde naam");
  // Varianten en optimaliseren: de bladen onder het gevarieerde blad rekenen mee.
  const { rekenVariant, groepVan, groepNaam } = await server.ssrLoadModule("/src/rekenen/varianten.ts");
  const { optimaliseer, leesModel } = await server.ssrLoadModule("/src/rekenen/optimalisatie.ts");
  const { beginModel, toetsNamen } = await server.ssrLoadModule("/src/components/calc/varianten/optimalisatie/modelHulp.ts");
  const oordeel = "#if UC_max ≤ 1\n'Maatgevende UC = 'UC_max' → voldoet\n#else\n'Maatgevende UC = 'UC_max' → voldoet niet\n#end if\n";
  const groep = [
    { id: "v", ref: "1", naam: "Vloer", source: `"Vloer\nh = ?{250}*(mm)\nn = ?{4}\n#hide\nR = 1200 kN/n + h*(1 kN/mm)\n#show\nK = h/(1 mm) + 40*n\nUC_max = 200 mm/h\n${oordeel}`, waarden: {} },
    { id: "p", ref: "2", ouder: "1", naam: "Paal", source: `"Paal\nF = ?{0}*(kN)\n@select soort "Soort"\n  kort = 1\n  lang = 2\n@end\nP = F to kN\nUC_max = F/(300 kN*soort)\n${oordeel}`, waarden: { F: "#1.R", soort: "2" } },
    { id: "k", ref: "3", ouder: "2", naam: "Kop", source: `"Kop\nF = ?{0}*(kN)\n@select soort "Soort"\n  kort = 1\n  lang = 2\n@end\n#if soort ≡ 2\nUC_max = F/(1000 kN)\n${oordeel}#else\n'Eindoordeel: vervalt\n#end if\n`, waarden: { F: "#2.P", soort: "#2.soort" } },
    { id: "x", ref: "4", naam: "Ander blad", source: `"Ander\nUC_max = 3\n${oordeel}`, waarden: {} },
  ];
  const samen = (w, bladen = groep) => rekenVariant(bladen[0].source, w, {}, "Vloer", groepVan(bladen[0], w, bladen));
  const nu = samen({});
  assert.equal(nu.fout, undefined);
  assert.deepEqual([nu.getallen["2.UC_max"], nu.getallen["3.UC_max"], nu.getallen["4.UC_max"]].map((x) => x && Number(x.toFixed(4))), [0.9167, 0.55, undefined]);
  assert.equal(nu.resultaat.voldoet, true);
  assert.equal(Number(nu.resultaat.uc.toFixed(4)), 0.9167);
  const dik = samen({ h: "350" });
  assert.equal(dik.resultaat.voldoet, false);
  assert.ok(dik.getallen.UC_max < 1 && dik.getallen["2.UC_max"] > 1);
  ok("een variant rekent de bladen eronder mee en voldoet alleen als die ook voldoen");
  const kort = samen({}, groep.map((b) => (b.id === "p" ? { ...b, waarden: { ...b.waarden, soort: "1" } } : b)));
  assert.equal(kort.getallen["3.UC_max"], 0);
  ok("een keuzelijst neemt de keuze van een ander blad over, en een onderdeel dat vervalt telt niet mee");
  assert.equal(groepNaam("2.UC_max", groep, (n) => n), "Paal \u00b7 UC_max");
  assert.deepEqual(toetsNamen(nu.getallen), ["UC_max", "2.UC_max", "3.UC_max"]);
  const velden = [{ naam: "h", soort: "invoer", beginwaarde: "250", eenheid: "mm", keuzes: [] }, { naam: "n", soort: "invoer", beginwaarde: "4", eenheid: "", keuzes: [] }];
  const eerste = beginModel(velden, {}, Object.keys(nu.getallen), ["h"]);
  assert.deepEqual(eerste.voorwaarden.map((c) => c.uitkomst), ["2.UC_max", "3.UC_max"]);
  const { model, fouten } = leesModel("doel min K\nvariabele h van 200 tot 350 stap 50\nvariabele n van 2 tot 4 stap 1\nvoorwaarde 2.UC_max <= 1\ngrens 1\nstrategie \"R\"\n  rooster");
  assert.deepEqual(fouten, []);
  const beste = (bladen) => optimaliseer(model, velden, async (w) => samen(w, bladen), { start: {} }).then((u) => u.punten[u.beste].waarden);
  const sterk = groep.map((b) => (b.id === "p" ? { ...b, source: b.source.replace("300 kN", "9000 kN") } : b));
  assert.deepEqual(await beste(sterk), { h: "200", n: "2" });
  assert.deepEqual(await beste(groep), { h: "200", n: "3" });
  ok("optimaliseren kiest een combinatie waarbij ook de onderdelen voldoen");
  let nu4 = 0, hoogst = 0, aanroepen = 0;
  const traag = async (w) => { aanroepen++; hoogst = Math.max(hoogst, ++nu4); await new Promise((r) => setTimeout(r, 5 + (aanroepen % 3) * 5)); nu4--; return samen(w); };
  const [eenVoorEen, vier] = [await optimaliseer(model, velden, async (w) => samen(w), { start: {} }), await optimaliseer(model, velden, traag, { start: {}, tegelijk: 4 })];
  assert.deepEqual([vier.punten.map((p) => p.waarden), vier.beste, vier.berekeningen], [eenVoorEen.punten.map((p) => p.waarden), eenVoorEen.beste, eenVoorEen.berekeningen]);
  assert.deepEqual([hoogst, aanroepen], [4, vier.punten.length]);
  ok("vier combinaties tegelijk geeft dezelfde volgorde en uitkomst, en rekent niets dubbel");

  // De ingebouwde bedrijfsvloer komt als groep, en elk complete rapport vult zijn rapport.
  const { componenten, moduleRapporten } = await server.ssrLoadModule("/src/store/componenten.ts");
  const { moduleRapportFout, vulRapport } = await server.ssrLoadModule("/src/store/moduleRapport.ts");
  const { TEKST_IDS } = await server.ssrLoadModule("/src/rapport/opzet.ts");
  const { categorie } = await server.ssrLoadModule("/src/rapport/normwaarden.ts");
  const vloer = componenten["vloer-op-palen"];
  assert.equal(boom.componentFout(vloer), null);
  for (const d of vloer.delen) for (const naam of Object.keys(d.waarden ?? {})) {
    assert.ok(new RegExp(`^ *(?:${naam.replace(/_/g, "[_,]")} = \\?|@select ${naam} )`, "m").test(d.blad), `${d.sleutel}: geen veld ${naam}`);
    const uit = d.waarden[naam].match(/^@vloer\.(.+)$/)?.[1];
    assert.ok(!uit || new RegExp(`^ *(?:@select ${uit} |${uit.replace(/_/g, "[_,]")} = )`, "m").test(vloer.delen[0].blad), `${d.sleutel}: de vloer heeft geen ${uit}`);
  }
  s().nieuwProject();
  s().voegToe("vloer-op-palen", "Vloer", vloer.delen[0].blad);
  assert.deepEqual(s().exemplaren.map((e) => e.templateId), ["vloer-op-palen", ...["pons_bi", "pons_ra", "pons_ho", "paal"].map((x) => `vloer-op-palen/${x}`)]);
  s().nieuwProject();
  s().voegToe("vloer-op-palen", "Vloer", `${vloer.delen[0].blad}\n'eigen regel`);
  assert.equal(s().exemplaren.length, 1);
  ok("de bedrijfsvloer op palen komt met zijn pons- en paaltoetsen in het project; een aangepaste tekst als los blad");

  for (const [id, r] of Object.entries(moduleRapporten)) {
    assert.equal(moduleRapportFout(r), null, id);
    for (const t of Object.keys(r.teksten ?? {})) assert.ok(TEKST_IDS.includes(t), `${id}: tekst ${t}`);
    for (const k of r.klassen ?? []) assert.ok(categorie(k.categorie), `${id}: klasse ${k.categorie}`);
  }
  assert.match(moduleRapportFout({ titel: { nl: "x" } }), /titel/);
  assert.match(moduleRapportFout({ titel: { nl: "x", en: "x" }, teksten: { inleiding: "x" } }), /inleiding/);
  const { voegCompleetRapportToe } = await server.ssrLoadModule("/src/requirements/templates/inApp.ts");
  s().nieuwProject();
  s().voegToe("los", "Los", '"Los\n');
  const eersteRapport = s().rapportId;
  assert.ok(voegCompleetRapportToe("vloer-op-palen", true));
  const r = moduleRapporten["vloer-op-palen"], taal = s().rapport.taal === "nl" ? "nl" : "en";
  assert.equal(s().rapport.titel, r.titel[taal]);
  assert.equal(s().rapport.teksten.wijziging, r.teksten.wijziging[taal]);
  assert.deepEqual([s().rapporten.length, s().exemplaren.length], [2, 5]);
  assert.notEqual(s().rapportId, eersteRapport);
  s().ongedaan();
  assert.deepEqual([s().rapporten.length, s().exemplaren.length, s().rapportId], [1, 1, eersteRapport]);
  const titel = s().rapport.titel;
  voegCompleetRapportToe("vloer-op-palen", false);
  assert.deepEqual([s().rapport.titel, s().exemplaren.length], [titel, 6]);
  assert.equal(vulRapport(s().rapport, { titel: { nl: "A", en: "A" }, bestaand: true }).uitgangspunten.bestaand.opnemen, true);
  assert.equal(voegCompleetRapportToe("bestaat-niet", true), null);
  ok("een compleet rapport komt met titel, teksten en bladen in één stap; in een rapport met bladen blijven de teksten staan");
} finally {
  await server.close();
}
console.log("Bladen in lagen: in orde.");
