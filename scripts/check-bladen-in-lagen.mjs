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
} finally {
  await server.close();
}
console.log("Bladen in lagen: in orde.");
