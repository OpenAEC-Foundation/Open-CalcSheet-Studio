/**
 * De wizard voor rapporten: de vragen uit de rekentekst, en de antwoorden er weer in.
 *
 * Draaien:  node scripts/check-wizard.mjs [--toon rapport]
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const server = await createServer({ root: "packages/desktop", configFile: false, server: { middlewareMode: true }, define: { __LIBRARY_DEV__: '""' } });
let n = 0;
const ok = (t) => { n++; console.log(`  OK  ${t}`); };
try {
  const { leesHoofdstukken, leesStappen, pasAntwoordenToe } = await server.ssrLoadModule("/src/modules/wizardStappen.ts");
  const { alsRekentekst } = await server.ssrLoadModule("/src/modules/invulplekTekst.ts");
  const { evaluate, parse } = await import("../packages/core/dist/index.js");
  const map = "packages/desktop/src/requirements/templates/ingebouwd";
  const teksten = [];
  for (const f of readdirSync(map).filter((x) => x.endsWith(".json")))
    for (const b of JSON.parse(readFileSync(join(map, f), "utf8")).bladen)
      for (const [taal, t] of typeof b.bron === "string" ? [["", b.bron]] : Object.entries(b.bron ?? {})) teksten.push([`${f.slice(0, -5)}${taal && ` (${taal})`}`, t]);

  const toon = process.argv[process.argv.indexOf("--toon") + 1];
  if (process.argv.includes("--toon")) for (const [naam, t] of teksten) if (naam.startsWith(toon)) {
    console.log(`\n${naam}`);
    for (const s of leesStappen(t)) { console.log(`  ${s.titel}`); for (const v of s.vragen) console.log(`     [${v.soort}] ${v.groep} | ${v.bij} | ${v.vraag} ${v.eenheid && `(${v.eenheid})`} ${v.standaard}`); }
  }

  const fouten = (t) => {
    const uit = [];
    const loop = (l) => { for (const k of l) { if (typeof k.result === "string" && k.result.startsWith("Error")) uit.push(`${k.name} ${k.result}`); if (k.type === "text" && typeof k.text === "string" && k.text.startsWith("Error evaluating")) uit.push(k.text); if (k.children) loop(k.children); } };
    loop(evaluate(parse(t), {}, {}));
    return uit;
  };
  assert.equal(alsRekentekst("foto's | a < b\nregel 2"), "foto’s &#124; a &lt; b<br>regel 2");
  ok("een antwoord met een apostrof, een streep en een nieuwe regel blijft één stuk tekst");

  let vragen = 0, stappen = 0;
  for (const [naam, t] of teksten) {
    const s = leesStappen(t);
    assert(s.length > 0, `${naam}: geen stappen`);
    const alle = s.flatMap((x) => x.vragen);
    assert.equal(new Set(alle.map((v) => v.id)).size, alle.length, `${naam}: dubbele vraag`);
    for (const v of alle) assert(v.vraag && !/[<>]/.test(v.vraag + v.bij + v.groep), `${naam}: ${JSON.stringify(v)}`);
    const waarden = Object.fromEntries(alle.map((v) => [v.id, v.soort === "veld" ? "2" : "foto's | x\ny"]));
    const u = pasAntwoordenToe(t, { waarden, weg: new Set() });
    const over = leesStappen(u.bron).flatMap((x) => x.vragen).filter((v) => v.soort !== "veld");
    assert.equal(over.length, 0, `${naam}: ${over.length} vragen zonder plek, zoals ${JSON.stringify(over[0])}`);
    const f0 = fouten(t), f1 = fouten(u.bron);
    assert(f1.length <= f0.length, `${naam}: ${f1.slice(0, 2)}`);
    vragen += alle.length; stappen += s.length;
  }
  ok(`${vragen} vragen in ${stappen} stappen uit ${teksten.length} rapportteksten: elk antwoord komt in het blad, en het blad rekent`);

  let weg = 0;
  for (const [naam, t] of teksten) {
    const h = leesHoofdstukken(t);
    const f0 = fouten(t).length;
    for (const x of h.filter((y) => y.weglaatbaar).slice(0, naam.startsWith("bestek") ? 60 : 99)) {
      const u = pasAntwoordenToe(t, { waarden: {}, weg: new Set([x.regel]) });
      const na = leesHoofdstukken(u.bron);
      assert.equal(na.length, h.length - 1, `${naam}: ${x.titel}`);
      if (!naam.startsWith("bestek")) assert(fouten(u.bron).length <= f0, `${naam} zonder ${x.titel}: ${fouten(u.bron).slice(0, 2)}`);
      weg++;
    }
  }
  ok(`${weg} hoofdstukken kunnen eruit zonder dat de rest van het blad erop rekent`);

  const bestek = teksten.find(([x]) => x === "bestek")[1];
  const glas = leesHoofdstukken(bestek).find((h) => /^34 /.test(h.titel));
  const zonder = pasAntwoordenToe(bestek, { waarden: { "node:Werk.omschrijving": "een woning" }, weg: new Set([glas.regel]) }).bron;
  assert(!/@node Beglazing\b/.test(zonder) && /@node Werk\b/.test(zonder) && /omschrijving = een woning/.test(zonder));
  const laatste = leesHoofdstukken(bestek).at(-1);
  const zonder2 = pasAntwoordenToe(bestek, { waarden: {}, weg: new Set([laatste.regel]) }).bron;
  assert(/@node Werk\b/.test(zonder2), "de gegevens staan achter het laatste hoofdstuk en blijven");
  ok("een hoofdstuk uit het bestek neemt zijn eigen gegevens mee, de andere blijven");
  // Een rekenmodule: ook de keuzelijsten zijn vragen, met de keuzes erbij.
  const module = '"Dakkapel\n# Kap\n@select kap "Soort kap"\n  gordingenkap: met gording = 1\n  sporenkap = 2\n@end\n#if kap ≡ 1\nx_g = ?{2.8}*(m)\', gording uit de muurplaat\'\n#else\nx_n = ?{3}*(m)\', nok\'\n#end if\n';
  const kap = leesStappen(module)[0].vragen;
  assert.deepEqual(kap.map((v) => v.id), ["veld:kap", "veld:x_g", "veld:x_n"]);
  assert.deepEqual([kap[0].vraag, kap[0].standaard, kap[0].keuzes], ["Soort kap", "1", [{ waarde: "1", tekst: "gordingenkap: met gording" }, { waarde: "2", tekst: "sporenkap" }]]);
  assert.deepEqual(pasAntwoordenToe(module, { waarden: { "veld:kap": "2" }, weg: new Set() }).waarden, { kap: "2" });
  ok("een keuzelijst is een vraag met keuzes, en het antwoord komt in de invoer van het blad");

  // Een rapport met meer modules: teksten onder elkaar, dubbele regels en klassen één keer.
  const { moduleRapportenSamen } = await server.ssrLoadModule("/src/store/moduleRapport.ts");
  const rap = (nl, en, wijziging, klassen, bestaand) => ({ titel: { nl, en }, bestaand, klassen, teksten: { wijziging: { nl: wijziging, en: wijziging }, uitvoering: { nl: "-Controleren.\n-" + nl, en: "-Check.\n-" + en } } });
  const vloer = { categorie: "A-vloer", symbool: "q_k1", lichteScheidingswanden: "0,80" }, dak = { categorie: "H-dak", symbool: "q_k2", dakhelling: "0" }, hal = { categorie: "E", symbool: "q_k1" };
  const samen = moduleRapportenSamen([rap("Aanbouw", "Extension", "A", [vloer, dak], true), rap("Dakkapel", "Dormer", "B", [dak], false), rap("Dakkapel", "Dormer", "B", [hal])]);
  assert.deepEqual(samen.titel, { nl: "Aanbouw en dakkapel", en: "Extension and dormer" });
  assert.equal(samen.teksten.wijziging.nl, "A\nB");
  assert.equal(samen.teksten.uitvoering.nl, "-Controleren.\n-Aanbouw\n-Dakkapel");
  assert.deepEqual(samen.klassen, [vloer, dak, { ...hal, symbool: "q_k3" }]);
  assert.equal(samen.bestaand, true);
  assert.equal(moduleRapportenSamen([]), null);
  ok("meer modules worden één rapport: elke regel en elke belastingklasse één keer, elk symbool uniek");

  const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "http://localhost" });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  globalThis.DOMParser = dom.window.DOMParser;
  const { useProjectStore } = await server.ssrLoadModule("/src/store/projectStore.ts");
  const { componenten, moduleRapporten } = await server.ssrLoadModule("/src/store/componenten.ts");
  const { stelRapportSamen } = await server.ssrLoadModule("/src/requirements/templates/inApp.ts");
  const st = () => useProjectStore.getState();
  componenten["proef-dak"] = { delen: [{ sleutel: "top", naam: { nl: "Dak", en: "Roof" }, blad: '"Dak\nL = ?{4}*(m)\n' }, { sleutel: "balk", ouder: "top", naam: { nl: "Balk", en: "Beam" }, blad: '"Balk\nL = ?{1}*(m)\n', waarden: { L: "@top.L" } }] };
  moduleRapporten["proef-dak"] = rap("Dak", "Roof", "Nieuw dak.", [dak]);
  const stappen0 = st().verleden.length;
  const ids = stelRapportSamen([{ templateId: "proef-dak", naam: "Dak voor" }, { templateId: "balklaag", naam: "Vloer" }, { templateId: "bestaat-niet", naam: "x" }, { templateId: "proef-dak", naam: "Dak achter" }], false);
  assert.equal(ids.length, 3);
  assert.deepEqual(st().exemplaren.map((e) => (e.ouder ? "-" : e.naam)), ["Dak voor", "-", "Vloer", "Dak achter", "-"]);
  assert.equal(st().exemplaren[4].waarden.L, `#${st().exemplaren[3].ref}.L`);
  assert.match(st().rapport.teksten.wijziging, /^(?:Nieuw dak\.)$/);
  assert.equal(st().activeId, ids[0]);
  assert.equal(st().verleden.length, stappen0 + 1);
  ok("samenstellen zet alle onderdelen op volgorde in het rapport, twee keer hetzelfde mag, als één stap");
  st().ongedaan();
  assert.equal(st().exemplaren.length, 0);
  ok("ongedaan maken haalt het hele rapport weer weg");
  console.log(`Wizard: ${n} controles geslaagd.`);
} finally {
  await server.close();
}
