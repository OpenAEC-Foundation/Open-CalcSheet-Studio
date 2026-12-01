/**
 * Controle van de hulpmiddelen: de naslagtabellen en snelle rekenhulpen in de
 * modulekiezer (packages/desktop/src/templates/hulpmiddelen, docs/hulpmiddelen.md).
 *
 * Voor elk hulpmiddel:
 *   1  de aanmelding: het blad staat in het register, in de catalogus, in de drie
 *      vertaalbestanden en in de vertaaltabel, en heeft een beeld in de kiezer;
 *   2  de vertaling: elke zichtbare tekst staat in de tabel, in het Engels en het Litouws,
 *      zonder vervallen regels en zonder rechte apostrof;
 *   3  het rekenen: met elke keuze uit de keuzelijsten komt het blad heel uit de kern (geen
 *      foutmelding, geen NaN), in het Nederlands, Engels en Litouws met dezelfde getallen,
 *      en in de vertaling staat geen Nederlandse tekst meer;
 *   4  de lengte: het blad blijft op papier kort;
 *   5  de uitkomsten tegen een handberekening of een gepubliceerde waarde. Die staan
 *      per hulpmiddel onderaan, met de berekening als commentaar erbij.
 *
 * Draaien:  node scripts/check-hulpmiddelen.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "../packages/core/dist/index.js";

const { zichtbareTeksten } = await import("../packages/desktop/src/components/calc/uitvoerTaal.ts");
const { bronVoorUitvoer, vertalingVoor, codeInTaal } = await import("../packages/desktop/src/templates/vertalingen.ts");
const { HULPMIDDEL_KOPPEN, hulpmiddelenEn, hulpmiddelenLt } = await import("../packages/desktop/src/templates/hulpmiddelen/vertaling.ts");
const { schermSoort } = await import("../packages/desktop/src/components/calc/invoer/velden.ts");

const hier = dirname(fileURLToPath(import.meta.url));
const SRC = join(hier, "..", "packages", "desktop", "src");
const MAP = join(SRC, "templates", "hulpmiddelen");

let fouten = 0;
function meld(ok, tekst, detail = "") {
  console.log(`  ${ok ? "✓" : "✗"}  ${tekst}${ok || !detail ? "" : `\n       ${detail}`}`);
  if (!ok) fouten++;
}
const binnen = (a, b, rel) => Math.abs(a - b) <= rel * Math.abs(b) + 1e-12;

// ── De bladen uit het register ──────────────────────────────────────────────
const register = readFileSync(join(MAP, "index.ts"), "utf8");
const bestandVan = Object.fromEntries([...register.matchAll(/import (\w+) from "\.\/([\w-]+\.cpd)\?raw";/g)].map((m) => [m[1], m[2]]));
const BLADEN = [...register.matchAll(/"(hm-[\w-]+)":\s*(\w+),/g)].map((m) => ({
  id: m[1],
  bestand: bestandVan[m[2]],
  // Zoals de app het blad leest: met \n als regeleinde.
  bron: readFileSync(join(MAP, bestandVan[m[2]]), "utf8").replace(/\r\n/g, "\n"),
}));

/** De projectgegevens zoals de app ze vóór de eerste regel in de scope zet (Nederland, CC2). */
const PROJECT = { CC: 2, RC: 2, K_FI: 1, DesignLife: 50, windgebied: 2, terreincategorie: 2, rekenwijze: 0, bijlage_NL: 1 };

/** Elk @select-blok met zijn keuzes. */
function keuzelijsten(bron) {
  const uit = [];
  for (const m of bron.matchAll(/@select\s+([^\s"]+)[^\n]*\n([\s\S]*?)@end/g)) {
    const keuzes = [...m[2].matchAll(/=\s*(-?[\d.]+)\s*$/gm)].map((k) => k[1]);
    if (keuzes.length) uit.push({ naam: m[1].replace(/,/g, "_"), keuzes });
  }
  return uit;
}

/** De basis (elke lijst op zijn eerste keuze) en daarna per lijst elke volgende keuze apart. */
function varianten(bron) {
  const lijsten = keuzelijsten(bron);
  const basis = Object.fromEntries(lijsten.map((l) => [l.naam, l.keuzes[0]]));
  const uit = [{}];
  for (const { naam, keuzes } of lijsten) for (const k of keuzes.slice(1)) if (k !== basis[naam]) uit.push({ [naam]: k });
  return uit;
}

/** Rekent een blad in een taal door: de knopen, de getallen per naam en de html. */
export function reken(bron, taal = "nl", waarden = {}, scope = PROJECT, opties = {}) {
  const u = bronVoorUitvoer(bron, taal);
  const { nodes, scope: na } = core.evaluateMetScope(core.parse(u.bron), waarden, scope, opties);
  const getallen = {};
  const loop = (lijst) => {
    for (const n of lijst) {
      if ((n.type === "assignment" || n.type === "var-display") && n.name && typeof n.waarde === "number") getallen[n.name] = n.waarde;
      if (Array.isArray(n.children)) loop(n.children);
    }
  };
  loop(nodes);
  /** Een waarde uit de scope, ook van een verborgen regel: een grootheid in `eenheid`, een getal of een tekst zoals hij is. */
  const w = (naam, eenheid) => {
    const v = na[naam.replace(/,/g, "_")];
    if (v && typeof v.toNumber === "function") return v.toNumber(eenheid);
    return v;
  };
  return { nodes, getallen, w, html: core.render(nodes, { namen: u.namen }) };
}

const FOUTSIGNALEN = ["Render error", "Undefined symbol", "Unexpected type", "Cannot read", "is not defined", "Invalid argument", "Error evaluating condition", "Error defining function", "Error:"];
const platTekst = (html) => html.replace(/<annotation[\s\S]*?<\/annotation>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
function problemen(html) {
  const uit = [];
  const tekst = platTekst(html);
  for (const s of FOUTSIGNALEN) {
    const i = tekst.indexOf(s);
    if (i >= 0) {
      uit.push(`…${tekst.slice(Math.max(0, i - 60), i + 110).trim()}…`);
      break;
    }
  }
  if (/\bNaN\b/.test(tekst)) uit.push("NaN in de uitwerking");
  for (const svg of html.match(/<svg[\s\S]*?<\/svg>/g) ?? []) {
    if (/="[^"]*(NaN|Infinity|∞)[^"]*"/.test(svg)) uit.push("NaN in een tekening");
  }
  return uit;
}

/**
 * Niets te vertalen: tekst zonder letters, een symbool van een of twee letters (y, z, h, b),
 * en een tekenreeks in een formule die een naam is en geen zin: de naam van een profiel
 * (HEA 200), van een grootheid (I_y, W_el,y, soort_nr) of van een tool en zijn velden.
 */
const neutraal = (kern, inFormule) => {
  const kaal = kern.replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, " ").trim();
  if (!/\p{L}/u.test(kaal) || /^[\p{L}]{1,2}$/u.test(kaal)) return true;
  return inFormule.has(kern) && (/[_,/]/.test(kaal) || /^[\p{Lu}\d\s.x]+$/u.test(kaal) || !/\s/.test(kaal));
};

/** De tekenreeksen in de formules van een blad: wat tussen dubbele aanhalingstekens in een rekenregel staat. */
function formuleTeksten(bron) {
  const uit = new Set();
  for (const regel of bron.split("\n")) {
    const t = regel.trim();
    if (t === "" || /^['"#@]/.test(t) || t.startsWith("//")) continue;
    for (const m of t.split("'")[0].matchAll(/"([^"]*)"/g)) uit.add(m[1]);
  }
  return uit;
}

// ── 1. De aanmelding ────────────────────────────────────────────────────────
console.log("\n1. De aanmelding");
{
  const boom = readFileSync(join(SRC, "components", "calc", "projectTree.ts"), "utf8");
  const groep = boom.match(/id: "cat-hulpmiddelen"[\s\S]*?children: \[([\s\S]*?)\n    \],/);
  const inBoom = groep ? [...groep[1].matchAll(/templateId: "([^"]+)"/g)].map((m) => m[1]) : [];
  const ids = BLADEN.map((b) => b.id);
  meld(ids.length > 0 && ids.join() === inBoom.join(), `${ids.length} hulpmiddelen in het register, in dezelfde volgorde in de catalogus`, `register: ${ids.join(", ")}\n       catalogus: ${inBoom.join(", ")}`);
  const aantal = Number(boom.match(/id: "cat-hulpmiddelen"[\s\S]*?count: (\d+)/)?.[1]);
  meld(aantal === ids.length, `de groep telt ${ids.length} bladen (count)`, String(aantal));
  meld(Object.keys(HULPMIDDEL_KOPPEN).sort().join() === [...ids].sort().join(), "elk hulpmiddel heeft een vertaaltabel, en geen tabel is over");
  for (const taal of ["en", "nl", "lt"]) {
    const w = JSON.parse(readFileSync(join(SRC, "i18n", "locales", taal, "werkruimte.json"), "utf8")).catalogus;
    const zonder = ids.filter((id) => !w.modules[id]);
    meld(zonder.length === 0 && !!w.groepen["cat-hulpmiddelen"], `${taal}: de naam van de groep en van elk hulpmiddel`, zonder.join(", "));
  }
  const zonderBeeld = ids.filter((id) => !existsSync(join(SRC, "assets", "module-beelden", `${id}.webp`)));
  meld(zonderBeeld.length === 0, "elk hulpmiddel heeft een beeld in de kiezer", zonderBeeld.join(", "));
  const zonderKop = BLADEN.filter((b) => !b.bron.startsWith(`"${HULPMIDDEL_KOPPEN[b.id]}`));
  meld(zonderKop.length === 0, "elk blad begint met de kop uit de vertaaltabel", zonderKop.map((b) => b.id).join(", "));
  meld(BLADEN.every((b) => schermSoort({ templateId: b.id, source: b.bron }, false) !== null), "elk hulpmiddel opent met een invoerscherm");
  meld(schermSoort({ templateId: "hm-staalprofielen", source: BLADEN.find((b) => b.id === "hm-staalprofielen")?.bron ?? "" }, false) === "staalprofielen",
    "de staalprofielen openen met de profieltabel boven de invoer");
}

// ── 2. De vertaling ─────────────────────────────────────────────────────────
console.log("\n2. De vertaling");
for (const blad of BLADEN) {
  const inFormule = formuleTeksten(blad.bron);
  const alle = zichtbareTeksten(blad.bron).filter((k) => !neutraal(k, inFormule));
  for (const [taal, tabellen] of [["en", hulpmiddelenEn], ["lt", hulpmiddelenLt]]) {
    const v = vertalingVoor(blad.bron, taal);
    const eigen = tabellen.includes(v);
    const zonder = eigen ? alle.filter((k) => !(k in v.tekst)) : alle;
    const vervallen = eigen ? Object.keys(v.tekst).filter((k) => !alle.includes(k) && !GEDEELD_MAG(k, tabellen)) : [];
    const apostrof = eigen ? Object.values(v.tekst).filter((w) => w.includes("'")) : [];
    const gelijk = eigen ? alle.filter((k) => v.tekst[k] === k && /\p{L}{4}/u.test(k)) : [];
    meld(eigen && zonder.length === 0 && vervallen.length === 0 && apostrof.length === 0 && gelijk.length === 0,
      `${blad.id} (${taal}): ${alle.length} teksten, alle vertaald`,
      [zonder.length ? `ontbreekt:\n         ${zonder.join("\n         ")}` : "", vervallen.length ? `vervallen:\n         ${vervallen.join("\n         ")}` : "",
        apostrof.length ? `apostrof: ${apostrof.join(" | ")}` : "", gelijk.length ? `onvertaald: ${gelijk.join(" | ")}` : ""].filter(Boolean).join("\n       "));
  }
  // De tab Code: in het Nederlands de bron zelf, en nog een keer vertalen verandert niets.
  const code = codeInTaal(blad.bron, "en");
  meld(codeInTaal(blad.bron, "nl") === blad.bron && codeInTaal(code, "en") === code && code.split("\n").length === blad.bron.split("\n").length,
    `${blad.id}: de tab Code houdt de regels op hun plek`);
}
/** Een gedeeld woord staat in elke tabel, ook als dit blad het niet gebruikt. */
function GEDEELD_MAG(sleutel, tabellen) {
  return tabellen.every((t) => sleutel in t.tekst);
}

// ── 3. Het rekenen, in drie talen ───────────────────────────────────────────
console.log("\n3. Het rekenen, in drie talen");
for (const blad of BLADEN) {
  const mis = [];
  let n = 0;
  for (const keuze of varianten(blad.bron)) {
    const nl = reken(blad.bron, "nl", keuze);
    for (const p of problemen(nl.html)) mis.push(`${JSON.stringify(keuze)}: ${p}`);
    for (const taal of ["en", "lt"]) {
      const v = reken(blad.bron, taal, keuze);
      for (const p of problemen(v.html)) mis.push(`${taal} ${JSON.stringify(keuze)}: ${p}`);
      const anders = Object.keys(nl.getallen).filter((k) => {
        const naam = vertalingVoor(blad.bron, taal)?.namen[k] ?? k;
        const w = v.getallen[k] ?? v.getallen[naam.replace(/,/g, "_")];
        return w !== nl.getallen[k];
      });
      if (anders.length) mis.push(`${taal} ${JSON.stringify(keuze)}: andere getallen bij ${anders.slice(0, 5).join(", ")}`);
      // Wat in de tabel staat, mag in de vertaalde uitvoer niet meer in het Nederlands staan.
      const tabel = vertalingVoor(blad.bron, taal)?.tekst ?? {};
      const tekst = platTekst(v.html);
      const nogNl = Object.keys(tabel).filter((k) => {
        const kaal = k.replace(/<[^>]+>/g, "");
        return kaal.length > 12 && tabel[k] !== k && tekst.includes(kaal);
      });
      if (nogNl.length) mis.push(`${taal} ${JSON.stringify(keuze)}: nog Nederlands: ${nogNl.slice(0, 3).join(" | ")}`);
    }
    n++;
  }
  meld(mis.length === 0, `${blad.id}: ${n} keuze(s), in nl, en en lt zonder fout en met dezelfde getallen`, mis.slice(0, 6).join("\n       "));
}

// ── 4. De lengte op papier ──────────────────────────────────────────────────
console.log("\n4. De lengte op papier");
for (const blad of BLADEN) {
  const { html } = reken(blad.bron);
  // Wat op papier komt: zonder de uitleg (cursief of alleen-scherm) en zonder tekeningen.
  const papier = html
    .replace(/<svg[\s\S]*?<\/svg>/g, "\n")
    .replace(/<(p|div)[^>]*class="[^"]*(calc-uitleg|alleen-scherm)[^"]*"[\s\S]*?<\/\1>/g, "");
  const regels = (papier.match(/<(p|div|h\d|tr)\b/g) ?? []).length;
  meld(regels <= 130, `${blad.id}: ${regels} regels (hooguit 130, ongeveer drie pagina's)`);
}

// ── 5. De uitkomsten ────────────────────────────────────────────────────────
console.log("\n5. De uitkomsten tegen een handberekening of een gepubliceerde waarde");
const bladVan = (id) => BLADEN.find((b) => b.id === id)?.bron ?? "";

// Staalprofielen. De waarden van het blad zijn die van de catalogus (nagerekend in
// check-profielcatalogus.mjs). Hier: het blad leest ze goed, in de eenheden van de tabellen.
//   HEA 200 (standaard): A = 53,8 cm², I_y = 3690 cm⁴, W_pl,y = 430 cm³, i_z = 4,99 cm;
//   massa per meter = A·ρ = 53,8·10⁻⁴ m² · 7850 kg/m³ = 42,23 kg/m (profieltabel: 42,3 kg/m).
//   IPE 300: A = 53,8 cm², I_y = 8360 cm⁴, W_el,y = 557 cm³; knikkromme a om y en b om z
//   (tabel 6.2: gewalst I-profiel, h/b = 2 > 1,2 en t_f = 10,7 mm ≤ 40 mm).
//   HEB 300: h/b = 1 ≤ 1,2 en t_f = 19 mm ≤ 100 mm: kromme b om y en c om z.
{
  const hea = reken(bladVan("hm-staalprofielen"));
  const g = hea.getallen;
  meld(binnen(g.A, 53.8, 1e-9) && binnen(g.I_y, 3690, 1e-9) && binnen(g.W_pl_y, 430, 1e-9) && binnen(g.i_z, 4.99, 2e-3), "staalprofielen, HEA 200: A = 53,8 cm², I_y = 3690 cm⁴, W_pl,y = 430 cm³, i_z = 4,99 cm", JSON.stringify(g));
  meld(binnen(g.G_m, 42.233, 1e-6) && binnen(g.G_m, 42.3, 3e-3), "staalprofielen, HEA 200: massa 42,23 kg/m (profieltabel 42,3)", String(g.G_m));
  const ipe = reken(bladVan("hm-staalprofielen"), "nl", { profielnaam: '"IPE 300"' });
  meld(binnen(ipe.getallen.I_y, 8360, 1e-9) && binnen(ipe.getallen.W_el_y, 557, 1e-9) && ipe.w("kromme_y") === "a" && ipe.w("kromme_z") === "b",
    "staalprofielen, IPE 300: I_y = 8360 cm⁴, W_el,y = 557 cm³, knikkromme a en b", JSON.stringify([ipe.getallen.I_y, ipe.w("kromme_y"), ipe.w("kromme_z")]));
  const heb = reken(bladVan("hm-staalprofielen"), "nl", { profielnaam: '"HEB 300"' });
  meld(heb.w("kromme_y") === "b" && heb.w("kromme_z") === "c", "staalprofielen, HEB 300: knikkromme b en c", JSON.stringify([heb.w("kromme_y"), heb.w("kromme_z")]));
  // Elke soort rekent en tekent: I, U, koker, buis, hoekstaal, rond en strip.
  const soorten = ["UNP 200", "RHS 200x100x8", "CHS 219.1x10", "L 100x100x10", "RD 30", "Strip 100x10", "INP 200"];
  const mis = soorten.flatMap((naam) => ["nl", "en", "lt"].flatMap((taal) => problemen(reken(bladVan("hm-staalprofielen"), taal, { profielnaam: `"${naam}"` }).html).map((p) => `${naam} (${taal}): ${p}`)));
  meld(mis.length === 0, `staalprofielen: ${soorten.join(", ")} rekenen en tekenen`, mis.slice(0, 4).join("\n       "));
  const fout = reken(bladVan("hm-staalprofielen"), "nl", { profielnaam: '"HEA 999"' });
  meld(/staat niet in de catalogus/.test(platTekst(fout.html)) && problemen(fout.html).length === 0 && fout.getallen.A === undefined,
    "staalprofielen: een naam die niet bestaat geeft een melding en geen waarden", platTekst(fout.html).slice(0, 200));
}

console.log(fouten === 0 ? "\nAlle controles geslaagd." : `\n${fouten} controle(s) gezakt.`);
process.exit(fouten === 0 ? 0 : 1);
