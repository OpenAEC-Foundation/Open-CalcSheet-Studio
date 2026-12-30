/**
 * De opbouw van een rapport: de inleiding uit de projectgegevens, en wat er nieuw is in
 * een bouwmodel (voor de beelden van de uitbreiding).
 *
 * Draaien:  node scripts/check-rapportopbouw.mjs
 */
import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ root: "packages/desktop", configFile: false, server: { middlewareMode: true } });
let n = 0;
const ok = (t) => { n++; console.log(`  OK  ${t}`); };
try {
  const { inleidingVoor } = await server.ssrLoadModule("/src/requirements/rapport/inleiding.ts");
  const { faseVan, heeftUitbreiding, isPaal } = await server.ssrLoadModule("/src/requirements/model/modelFase.ts");

  const vol = inleidingVoor("stikstof", { project_naam: "Uitbreiding school.", locatie: "Dorpsstraat 1", opdrachtgever: "Gemeente X" });
  assert(vol.aanleiding.startsWith("Gemeente X werkt aan het project Uitbreiding school op de locatie Dorpsstraat 1. "));
  assert.equal(vol.vragen.length, 3);
  const leeg = inleidingVoor("bbl", {});
  assert(!leeg.aanleiding.includes("undefined") && leeg.aanleiding.startsWith("Een gebouw"));
  for (const s of ["stikstof", "oo", "bodem", "ecologie", "archeologie", "vg", "blvc", "bestek", "bbl"]) assert(inleidingVoor(s, {}).leeswijzer.length > 20, s);
  ok("de inleiding volgt uit de projectgegevens; lege velden blijven weg");

  const e = (Fase, Sloop) => ({ eigenschappen: { ...(Fase ? { Fase } : {}), ...(Sloop ? { Sloop } : {}) } });
  assert.deepEqual([e("Nieuw"), e("Bestaand"), e("NEW"), e("EXISTING"), e("DEMOLISH"), e("Bestaand", "Nieuw"), {}].map(faseVan), ["nieuw", "bestaand", "nieuw", "bestaand", "gesloopt", "gesloopt", "onbekend"]);
  assert(heeftUitbreiding([e("Nieuw"), e("Bestaand")]));
  assert(!heeftUitbreiding([e("Nieuw"), {}]), "alleen nieuw werk is geen uitbreiding");
  assert(isPaal({ klasse: "IfcSlab", naam: "funderingspaal 220" }) && isPaal({ klasse: "IfcPile", naam: "P1" }) && !isPaal({ klasse: "IfcWall", naam: "Gevel" }));
  ok("het model weet wat nieuw, bestaand en gesloopt is");
  console.log(`Rapportopbouw: ${n} controles geslaagd.`);
} finally {
  await server.close();
}
