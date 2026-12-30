/**
 * Invulplekken in de rapportteksten: elk merkteken "opdracht: vraag" is in te vullen, en alleen
 * dat ene merkteken verandert.
 *
 * Draaien:  node scripts/check-invulplek.mjs
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "vite";

const server = await createServer({ root: "packages/desktop", configFile: false, server: { middlewareMode: true } });
let n = 0;
const ok = (t) => { n++; console.log(`  OK  ${t}`); };
try {
  const { PLEK_RE, VRAAG_RE, kaal, vulInvulplek } = await server.ssrLoadModule("/src/modules/invulplekTekst.ts");
  const plek = (t) => `<span class="rb-merk rb-open">${t}</span>`;
  const bron = `'A: ${plek("in te vullen: status")}\n'B: ${plek("in te vullen: status")}\n'C: ${plek("10")}\n'D: ${plek("nagaan: a &amp; b")}\n`;
  assert.equal(vulInvulplek(bron, "in te vullen: status", 1, "klaar"), bron.replace(`'B: ${plek("in te vullen: status")}`, "'B: klaar"));
  assert.equal(vulInvulplek(bron, "in te vullen: status", 2, "x"), null, "er zijn er maar twee");
  assert.equal(vulInvulplek(bron, "nagaan: a & b", 0, "5 < 6 & meer"), bron.replace(plek("nagaan: a &amp; b"), "5 &lt; 6 &amp; meer"));
  assert.equal(VRAAG_RE.test("10"), false, "een getal is geen vraag");
  ok("het juiste merkteken wordt ingevuld, met tekens die HTML iets zeggen veilig");

  const map = "packages/desktop/src/requirements/templates/ingebouwd";
  let plekken = 0, bladen = 0;
  for (const f of readdirSync(map).filter((x) => x.endsWith(".json"))) {
    for (const b of JSON.parse(readFileSync(join(map, f), "utf8")).bladen) {
      for (const tekst of typeof b.bron === "string" ? [b.bron] : Object.values(b.bron ?? {})) {
        bladen++;
        const per = new Map();
        for (const m of tekst.matchAll(PLEK_RE)) {
          const t = kaal(m[1]);
          if (!VRAAG_RE.test(t)) continue;
          const nr = per.get(t) ?? 0;
          per.set(t, nr + 1);
          const nieuw = vulInvulplek(tekst, t, nr, "ingevuld");
          assert.notEqual(nieuw, null, `${f}: ${t}`);
          assert.equal([...nieuw.matchAll(PLEK_RE)].length, [...tekst.matchAll(PLEK_RE)].length - 1, `${f}: ${t}`);
          plekken++;
        }
      }
    }
  }
  assert(plekken > 1000, `verwacht ruim duizend invulplekken, er zijn er ${plekken}`);
  ok(`alle ${plekken} invulplekken in ${bladen} rapportteksten zijn in te vullen`);
  console.log(`Invulplek: ${n} controles geslaagd.`);
} finally {
  await server.close();
}
