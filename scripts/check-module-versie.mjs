/**
 * De minimale appversie van een module uit de bibliotheek (store/moduleVersie.ts en
 * store/moduleBibliotheek.ts): een module voor een nieuwere app wordt niet geïnstalleerd, een
 * bijwerking die te nieuw is laat de oude module staan, en een bewaarde module die niet meer
 * past, vervangt bij de start geen ingebouwde module.
 *
 * Draaien:  node scripts/check-module-versie.mjs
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
  const v = await server.ssrLoadModule("/src/store/moduleVersie.ts");
  assert.ok(v.vergelijkVersie("2026.9.0", "2026.10.0") < 0, "week 9 is ouder dan week 10");
  assert.equal(v.vergelijkVersie("2026.52.0", "2026.52.0"), 0);
  for (const [eis, app, past] of [
    ["2026.52.0", "2026.52.0", true], ["2026.52.1", "2026.52.0", false], ["2026.9.0", "2026.10.0", true], ["2026.10.0", "2026.9.5", false],
    ["v2026.40.0", "2026.52.0", true], ["", "2026.52.0", true], [undefined, "2026.52.0", true], ["binnenkort", "2026.52.0", false], ["2026.52", "2026.52.0", true], ["2099.1.0", "", true],
  ]) assert.equal(v.pastBijApp(eis, app), past, `minimum ${eis} in app ${app}`);
  ok("versies per deel als getal; geen minimum past, een minimum dat geen versie is past niet");

  const { templates } = await server.ssrLoadModule("/src/templates/index.ts");
  const bib = await server.ssrLoadModule("/src/store/moduleBibliotheek.ts");
  const store = bib.useModuleBibliotheek;
  await new Promise((r) => setTimeout(r, 50));
  v.zetAppVersie("2026.52.0");
  const ingebouwd = templates.ligger;
  const mod = (extra) => ({ id: "proefmodule", versie: "1.0.0", naam: { nl: "Proef", en: "Trial" }, omschrijving: { nl: "", en: "" }, categorie: "Hout", status: "concept", gepubliceerd: false, normen: [], map: "proef", blad: "proef.cpd", beeld: "proef.svg", minimaleAppVersie: "", ...extra });
  let gehaald = 0;
  globalThis.fetch = async (url) => { gehaald++; return { ok: true, text: async () => `"Proef ${String(url).length}\nh = ? mm\n`, blob: async () => { throw new Error("geen beeld"); } }; };

  await store.getState().installeer(mod({ minimaleAppVersie: "2026.52.0" }));
  assert.equal(store.getState().geinstalleerd.proefmodule?.versie, "1.0.0", store.getState().fout ?? "");
  const oudeBron = templates.proefmodule;
  ok("een module voor deze appversie wordt geïnstalleerd");

  const voor = gehaald;
  await store.getState().installeer(mod({ versie: "2.0.0", minimaleAppVersie: "2099.1.0" }));
  assert.equal(gehaald, voor, "er wordt niets opgehaald");
  assert.equal(store.getState().geinstalleerd.proefmodule.versie, "1.0.0");
  assert.equal(templates.proefmodule, oudeBron);
  assert.match(store.getState().fout ?? "", /2099\.1\.0|teOud/);
  ok("een bijwerking voor een nieuwere app: geweigerd, de oude module blijft bruikbaar");

  await store.getState().installeer(mod({ id: "ligger", minimaleAppVersie: "2099.1.0" }));
  assert.equal(templates.ligger, ingebouwd);
  assert.equal(store.getState().geinstalleerd.ligger, undefined);
  ok("een te nieuwe module vervangt geen ingebouwde module");

  const uit = store.getState().installeerBestand(JSON.stringify({ id: "van-schijf", naam: { nl: "Schijf", en: "Disk" }, bron: '"Schijf\nh = ? mm\n', minimaleAppVersie: "2099.1.0" }));
  assert.ok("fout" in uit && templates["van-schijf"] === undefined, JSON.stringify(uit));
  assert.ok("id" in store.getState().installeerBestand(JSON.stringify({ id: "van-schijf", naam: { nl: "Schijf", en: "Disk" }, bron: '"Schijf\nh = ? mm\n' })));
  ok("een modulebestand van schijf: dezelfde grens, en zonder minimum gewoon toegevoegd");

  // Starten met een oudere app: wat bewaard is en niet meer past, wacht en vervangt niets.
  const bewaard = { proefmodule: { ...mod({ minimaleAppVersie: "2026.40.0" }), bron: '"Proef bewaard\n', beeldData: null }, ligger: { ...mod({ id: "ligger", minimaleAppVersie: "2026.52.1" }), bron: '"Te nieuwe ligger\n', beeldData: null } };
  bib.herstelModules(bewaard);
  assert.equal(templates.ligger, ingebouwd);
  assert.equal(templates.proefmodule, '"Proef bewaard\n');
  assert.deepEqual([Object.keys(store.getState().geinstalleerd), Object.keys(store.getState().teNieuw)], [["proefmodule"], ["ligger"]]);
  v.zetAppVersie("2026.52.1");
  bib.herstelModules(bewaard);
  assert.equal(templates.ligger, '"Te nieuwe ligger\n');
  ok("herladen: een module die niet meer past wacht op een nieuwere app, en komt daarna terug");
} finally {
  await server.close();
}
console.log("Minimale appversie van modules: in orde.");
