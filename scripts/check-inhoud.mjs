/**
 * Het inhoudspaneel van een rapporttekst: de boom, de controle en het invoegen op het canvas; en
 * de iconen van de modules staan in hun sprite.
 *
 * Draaien:  node scripts/check-inhoud.mjs
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "vite";

const server = await createServer({ root: "packages/desktop", configFile: false, server: { middlewareMode: true } });
let n = 0;
const ok = (t) => { n++; console.log(`  OK  ${t}`); };
try {
  const { controleer, leesInhoud, voegBlokIn } = await server.ssrLoadModule("/src/modules/inhoud.ts");
  const { leesStappen, metCatalogus, pasAntwoordenToe, leesHoofdstukken } = await server.ssrLoadModule("/src/modules/wizardStappen.ts");
  const { eenhedenVan, schrijfEenheden } = await server.ssrLoadModule("/src/store/canvasBlad.ts");
  const { MODULES } = await server.ssrLoadModule("/src/modules/modules.ts");
  const { nodesVan } = await import("../packages/core/dist/index.js");
  const map = "packages/desktop/src/requirements/templates/ingebouwd";
  const teksten = readdirSync(map).filter((x) => x.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(join(map, f), "utf8")).bladen
    .flatMap((b) => (typeof b.bron === "string" ? [b.bron] : Object.values(b.bron ?? {})).map((t) => [f.slice(0, -5), t])));

  let fouten = 0;
  for (const [naam, t] of teksten) {
    const nodes = nodesVan([t]);
    const inhoud = leesInhoud(t, nodes);
    assert.equal(inhoud.filter((o) => o.niveau === 1).length, leesHoofdstukken(t).length, `${naam}: hoofdstukken`);
    const ids = new Set(eenhedenVan(t).map((e) => e.id));
    assert(inhoud.every((o) => ids.has(o.eenheid)), naam);
    const m = controleer(t, nodes, inhoud).filter((x) => x.ernst === "fout");
    if (m.length) console.log(`      ${naam}: ${m.length} — ${m.slice(0, 6).map((x) => `${x.soort} ${x.wat} bij ${x.waar}`).join("; ")}`);
    fouten += m.length;
  }
  assert.equal(fouten, 0, "de ingebouwde rapporten zijn zelf foutloos");
  ok(`${teksten.length} rapportteksten: elke kop staat in de boom, en de controle vindt geen fouten`);

  const art = (c, t = "'tekst") => `@article ${c} ${c}\n${t}\n@end`;
  const stuk = `# 22 METSELWERK\n\n## 22.31 MUREN\n\n${art("22.31.10-a")}\n\n${art("22.31.10-a")}\n\n${art("24.10.10", "")}\n\n## 22.20 LEEG\n\n# 23 GLAS\n'Zie @Bestaatniet en <span class="rb-merk rb-open">in te vullen: dikte</span>.\n`;
  assert.deepEqual(controleer(stuk, new Map()).map((m) => `${m.soort} ${m.wat}`), ["dubbel 22.31.10-a", "plaats 22.31", "leeg ", "volgorde 24.10.10", "leeg ", "onbekend @Bestaatniet", "open 1"]);
  ok("de controle vindt een dubbele code, een verkeerde plaats, een leeg artikel, de volgorde, een onbekend gegeven en wat open is");

  const u = voegBlokIn(stuk, "# ⟨Nieuw⟩", eenhedenVan(stuk)[2].id);
  const na = leesInhoud(schrijfEenheden(u.eenheden), new Map()).filter((o) => o.niveau === 1).map((o) => o.titel);
  assert.deepEqual(na, ["METSELWERK", "Nieuw", "GLAS"]);
  assert.equal(voegBlokIn(stuk, "'zin", eenhedenVan(stuk)[2].id).eenheden.findIndex((e) => e.id === "nieuw"), 3);
  ok("een nieuw hoofdstuk komt na het hoofdstuk in beeld, een tekst na het blok in beeld");

  const bestek = teksten.find(([x]) => x === "bestek")[1];
  const kort = pasAntwoordenToe(bestek, { waarden: {}, weg: new Set(leesHoofdstukken(bestek).filter((h) => /^(2[0-5]|34|75) /.test(h.titel)).map((h) => h.regel)) }).bron;
  const weer = metCatalogus(kort, bestek);
  assert.equal(weer.erbij.size, leesHoofdstukken(bestek).length - leesHoofdstukken(kort).length);
  assert.deepEqual(leesHoofdstukken(weer.bron).map((h) => h.titel), leesHoofdstukken(bestek).map((h) => h.titel));
  assert.deepEqual(new Set(nodesVan([weer.bron]).keys()), new Set(nodesVan([bestek]).keys()));
  assert.equal(pasAntwoordenToe(weer.bron, { waarden: {}, weg: weer.erbij }).bron.replace(/\s+/g, " ").trim(), kort.replace(/\s+/g, " ").trim(), "niets aangevinkt: het bestek blijft zoals het was");
  assert(leesStappen(weer.bron).length > 0);
  ok("weggelaten hoofdstukken zijn uit de catalogus terug te zetten, op hun plaats en met hun gegevens");

  const sprites = Object.fromEntries(["rapport", "standard", "calculations"].map((s) => [s, readFileSync(`packages/desktop/public/icons/${s}.svg`, "utf8")]));
  const heeft = (id, s) => ["i16", "i24"].every((m) => sprites[s].includes(`id="${m}-${id}"`));
  const laag = readFileSync("packages/desktop/src/modules/ModuleLaag.tsx", "utf8");
  const knoppen = [...Object.values(MODULES).flatMap((m) => m.groepen.flatMap((g) => g.knoppen)).map((k) => [k.icoon, k.sprite ?? "calculations"]),
    ...[...laag.matchAll(/icoon: "([^"]+)"(?:, sprite: "([^"]+)")?/g)].map((m) => [m[1], m[2] ?? "calculations"])];
  knoppen.push(...[...readFileSync("packages/desktop/src/components/model/BimKern.tsx", "utf8").matchAll(/"rapport:([^"]+)"/g)].map((m) => [m[1], "rapport"]));
  const mist = knoppen.filter(([i, s]) => !heeft(i, s)).map((x) => x.join(" "));
  const { RAPPORT_ICONEN, icoonVanBlad } = await server.ssrLoadModule("/src/modules/rapportIcoon.ts");
  const { metModule } = await server.ssrLoadModule("/src/modules/modules.ts");
  const rapporten = readdirSync(map).filter((x) => x.endsWith(".json")).map((x) => x.slice(0, -5));
  mist.push(...rapporten.filter((r) => !RAPPORT_ICONEN[r] || !heeft(RAPPORT_ICONEN[r], "rapport")));
  assert.deepEqual(mist, []);
  assert.equal(icoonVanBlad(metModule("# Plan", "blvc-plan")).id, RAPPORT_ICONEN["blvc-plan"], "een blad houdt het icoon van zijn rapport");
  ok(`${knoppen.length} knoppen in de modules en ${rapporten.length} rapporten hebben hun icoon`);
  console.log(`Inhoud: ${n} controles geslaagd.`);
} finally {
  await server.close();
}
