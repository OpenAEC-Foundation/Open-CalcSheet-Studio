/**
 * Controle van de uitvoer in de taal van de app.
 *
 *   1  het mechanisme: wat er wel en niet vertaald wordt, en dat de code gelijk blijft;
 *   2  per module: elke zichtbare tekst staat in de vertaaltabel, of is neutraal
 *      (symbolen, eenheden, normnummers). Ontbreekt er iets, dan somt dit script de
 *      regels op;
 *   3  de Engelse uitvoer van elke module, doorgerekend op alle schema's, doorzocht op
 *      Nederlandse woorden;
 *   4  de rekenuitkomsten: in beide talen dezelfde getallen en hetzelfde oordeel, en de
 *      invoer en de rekenversie kennen alleen de Nederlandse bron;
 *   5  de 3D-namen in het IFCX-document.
 *
 * Draaien:  node scripts/check-uitvoer-taal.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { parse, evaluate, render, leesIfcx } from "../packages/core/dist/index.js";
import { laadTemplate } from "./lib/refcheck.mjs";
import { readFileSync } from "node:fs";

const { doorloop, ontleed, vertaalBron, zichtbareTeksten, uitvoerBron } = await import("../packages/desktop/src/components/calc/uitvoerTaal.ts");
const { vertalingVoor, bronVoorUitvoer } = await import("../packages/desktop/src/templates/vertalingen.ts");
const { leesResultaat, leesGetallen } = await import("../packages/desktop/src/components/calc/bladLezen.ts");
const { balklaagEn } = await import("../packages/desktop/src/templates/balklaag.en.ts");
const { liggerEn } = await import("../packages/desktop/src/templates/ligger.en.ts");
const { rekentaalDemoEn } = await import("../packages/desktop/src/templates/rekentaal-demo.en.ts");
const { tweepaalspoerEn } = await import("../packages/desktop/src/templates/tweepaalspoer.en.ts");
const { meerpaalspoerEn } = await import("../packages/desktop/src/templates/meerpaalspoer.en.ts");
const { doorsnedeSpanningenEn } = await import("../packages/desktop/src/templates/doorsnede-spanningen.en.ts");
const { voorgespannenHeipaalEn } = await import("../packages/desktop/src/templates/voorgespannen-heipaal.en.ts");
const { vloerOpPalenEn } = await import("../packages/desktop/src/templates/vloer-op-palen.en.ts");
const { vloerPonsEn } = await import("../packages/desktop/src/templates/vloer-pons.en.ts");
const { vloerPaalEn } = await import("../packages/desktop/src/templates/vloer-paal.en.ts");
const { ponsEn } = await import("../packages/desktop/src/templates/pons.en.ts");
const { staalDoorsnedeEn } = await import("../packages/desktop/src/templates/staal-doorsnede.en.ts");
const { laplengteEn } = await import("../packages/desktop/src/templates/laplengte.en.ts");
const { liggerDwarskrachtEn } = await import("../packages/desktop/src/templates/ligger-dwarskracht.en.ts");
const { kolomvoetplaatEn } = await import("../packages/desktop/src/templates/kolomvoetplaat.en.ts");
const { kopplaatMomentEn } = await import("../packages/desktop/src/templates/kopplaat-moment.en.ts");
const { hoeklassenEn } = await import("../packages/desktop/src/templates/hoeklassen.en.ts");
const { trekstaafBoutenEn } = await import("../packages/desktop/src/templates/trekstaaf-bouten.en.ts");

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : `\n         ${detail}`}`);
};

/** Bladtekst zonder het commentaar boven de template-literal. */
const blad = (bestand, kop) => {
  const t = laadTemplate(bestand);
  return t.slice(t.indexOf(kop));
};
const MODULES = [
  { naam: "balklaag", bron: blad("balklaag.ts", '"Balklaag —'), v: balklaagEn },
  { naam: "ligger", bron: blad("ligger.ts", '"Ligger van hout of staal'), v: liggerEn },
  { naam: "demoblad", bron: blad("rekentaal-demo.ts", '"Open CalcSheet Studio demo'), v: rekentaalDemoEn },
  { naam: "tweepaalspoer", bron: blad("tweepaalspoer.ts", '"Tweepaalspoer —'), v: tweepaalspoerEn },
  { naam: "meerpaalspoer", bron: blad("meerpaalspoer.ts", '"Poer op drie of vier palen —'), v: meerpaalspoerEn },
  { naam: "doorsnede", bron: blad("doorsnede-spanningen.ts", '"Spanningen in een doorsnede —'), v: doorsnedeSpanningenEn },
  { naam: "voorgespannen paal", bron: readFileSync("packages/desktop/src/templates/voorgespannen-heipaal.cpd", "utf8").replace(/\r\n/g, "\n"), v: voorgespannenHeipaalEn },
  { naam: "vloer op palen", bron: readFileSync("packages/desktop/src/templates/vloer-op-palen.cpd", "utf8").replace(/\r\n/g, "\n"), v: vloerOpPalenEn },
  { naam: "ponstoets onder de vloer", bron: readFileSync("packages/desktop/src/templates/vloer-pons.cpd", "utf8").replace(/\r\n/g, "\n"), v: vloerPonsEn },
  { naam: "paaltoets onder de vloer", bron: readFileSync("packages/desktop/src/templates/vloer-paal.cpd", "utf8").replace(/\r\n/g, "\n"), v: vloerPaalEn },
  { naam: "pons", bron: readFileSync("packages/desktop/src/templates/pons.cpd", "utf8").replace(/\r\n/g, "\n"), v: ponsEn },
  { naam: "staaldoorsnede", bron: readFileSync("packages/desktop/src/templates/staal-doorsnede.cpd", "utf8").replace(/\r\n/g, "\n"), v: staalDoorsnedeEn },
  { naam: "laplengte", bron: blad("laplengte.ts", '"Verankerings- en overlappingslengte —'), v: laplengteEn },
  { naam: "dwarskracht", bron: blad("ligger-dwarskracht.ts", '"Liggeraansluiting op dwarskracht —'), v: liggerDwarskrachtEn },
  { naam: "voetplaat", bron: blad("kolomvoetplaat.ts", '"Kolomvoetplaat —'), v: kolomvoetplaatEn },
  { naam: "kopplaat", bron: blad("kopplaat-moment.ts", '"Kopplaatverbinding ligger-kolom —'), v: kopplaatMomentEn },
  { naam: "trekstaaf", bron: blad("trekstaaf-bouten.ts", '"Geboute trekverbinding —'), v: trekstaafBoutenEn },
  { naam: "hoeklassen", bron: blad("hoeklassen.ts", '"Hoeklassen —'), v: hoeklassenEn },
];

/**
 * Modules die nog geen vertaaltabel hebben: hun rekentekst is alleen Nederlands. Een nieuwe
 * module hoort hier niet bij te komen: die krijgt zijn vertaling mee. Nu leeg.
 */
const NOG_ZONDER_VERTALING = new Set([]);

// ── 0. Het oordeel ────────────────────────────────────────────────────────
// leesResultaat (bladLezen.ts) leest het oordeel uit de slotzin en zoekt in het Engels naar "OK" en "not OK".
console.log("\n0. Elk oordeel is ook in het Engels als oordeel te lezen");
for (const { naam, bron, v } of MODULES) {
  const zinnen = [...bron.matchAll(/class="oordeel"[^>]*>[^<]*<b>([^<']*voldoe[nt][^<']*)<\/b>/g)].map((m) => m[1].trim());
  const mis = [...new Set(zinnen)].filter((z) => {
    const en = v.tekst[z] ?? "";
    return / niet/.test(z) ? !/\bnot OK\b/.test(en) : !/\bOK\b/.test(en) || /\bnot OK\b/.test(en);
  });
  meld(mis.length === 0, `${naam}: ${new Set(zinnen).size} oordelen`, mis.map((z) => `${z} -> ${v.tekst[z]}`).join("; "));
}

// ── 0b. De opdracht aan een rekenkern ─────────────────────────────────────
// Een @kern- of @toets-blok gaat naar een ander programma: dat kent alleen de woorden van de bron.
console.log("\n0b. De opdracht aan een rekenkern blijft in elke taal gelijk");
for (const { naam, bron, v } of MODULES) {
  const blokken = (t) => t.match(/^[ \t]*@(?:kern|toets)\b[\s\S]*?^[ \t]*@end\b/gm) ?? [];
  const a = blokken(bron), b = blokken(vertaalBron(bron, v, "en"));
  if (a.length === 0) continue;
  const mis = a.filter((x, j) => x !== b[j]);
  meld(a.length === b.length && mis.length === 0, `${naam}: ${a.length} opdrachten`, mis.map((x) => x.split("\n")[0]).join("; "));
}

// ── 1. Het mechanisme ─────────────────────────────────────────────────────
console.log("\n1. Het mechanisme");
{
  const v = {
    marker: "x",
    tekst: {
      "Titel": "Title", "Mijn kop": "My heading", "veld 1": "span 1", "voldoet": "OK", "op veld 2": "on span 2",
      "Keuze": "Choice", "Eerste": "First", "uitleg over b<sub>sparing</sub>": "note on b<sub>opening</sub>", "sparing": "opening",
    },
    namen: { b_sparing: "b_opening", "M_Ed,veld": "M_Ed,span" },
  };
  const bron = [
    '"Titel',
    "# Mijn kop",
    "'<i>uitleg over b<sub>sparing</sub></i><span class=\"alleen-scherm\"></span>",
    "'Eigen tekst van de gebruiker",
    "b_sparing = ?*(mm)', veld 1<span class=\"kolom-3\"></span>'",
    'tekst = if(a > 0; "op veld 2"; "onbekend")',
    "'<span class=\"oordeel\" style=\"color: green\"> ≤ 1.0 → <b>voldoet</b></span>",
    "'  <text x=\"'p_x'\" y=\"'p_y + 4'\" text-anchor=\"middle\" style=\"fill:#64748B\">sparing</text>",
    "x = y', (veld 1)'",
    '@select keuze "Keuze"',
    "  Eerste = 1",
    "  Tweede = 2",
    "@end",
    "@ifcx balklaag hoogte=340",
    "#hide",
    "'veld 1 in een verborgen regel",
    "#show",
  ].join("\n");
  const uit = vertaalBron(bron, v, "en").split("\n");
  meld(uit[0] === '"Title', "de titel", uit[0]);
  meld(uit[1] === "# My heading", "een kop", uit[1]);
  meld(uit[2] === "'<i>note on b<sub>opening</sub></i><span class=\"alleen-scherm\"></span>", "een prozaregel, de opmaak blijft", uit[2]);
  meld(uit[3] === "'Eigen tekst van de gebruiker", "wat niet in de tabel staat, blijft staan", uit[3]);
  meld(uit[4] === "b_sparing = ?*(mm)', span 1<span class=\"kolom-3\"></span>'", "de toelichting verandert, de code en de naam niet", uit[4]);
  meld(uit[5] === 'tekst = if(a > 0; "on span 2"; "onbekend")', "een tekenreeks in een expressie", uit[5]);
  meld(uit[6].includes("<b>OK</b>") && uit[6].includes("≤ 1.0 →"), "het oordeel", uit[6]);
  meld(uit[7].endsWith('style="fill:#64748B">opening</text>') && uit[7].includes("'p_y + 4'"), "tekst in een tekening, de expressies blijven", uit[7]);
  meld(uit[8] === "x = y', (span 1)'", "leestekens aan de rand tellen niet mee", uit[8]);
  meld(uit[9] === '@select keuze "Choice"' && uit[10] === "  First = 1" && uit[11] === "  Tweede = 2", "een keuzelijst, de waarden blijven", uit.slice(9, 12).join(" | "));
  meld(uit[13] === "@ifcx balklaag taal=en hoogte=340", "het 3D-blok krijgt de taal", uit[13]);
  meld(uit[15] === "'veld 1 in een verborgen regel", "een verborgen regel staat nergens in beeld", uit[15]);
  meld(ontleed(" (veld 1), ").join("|") === " (|veld 1|), ", "ontleed", ontleed(" (veld 1), ").join("|"));
  meld(vertalingVoor(MODULES[0].bron, "nl") === null && vertalingVoor(MODULES[0].bron, "en") === balklaagEn, "Nederlands is de taal van de bron");
  meld(vertalingVoor('"Eigen blad\nx = 1', "en") === null, "een eigen blad heeft geen vertaling");
  meld(bronVoorUitvoer('"Eigen blad', "en").bron === '"Eigen blad', "en blijft zoals het is");
  meld(uitvoerBron("a", null, "en").bron === "a", "zonder tabel verandert er niets");
  void doorloop;
}

// ── 2. De tabellen ────────────────────────────────────────────────────────
console.log("\n2. De vertaaltabellen");
/** Woorden waaraan een onvertaald stukje te herkennen is; symbolen, eenheden en normnummers vallen erbuiten. */
const NL_WOORD = /\b(?:de|het|een|en|van|op|bij|met|voor|uit|naar|niet|geen|alleen|maar|ook|dan|als|is|zijn|wordt|worden|staat|staan|veld|balk|balken|ligger|steunpunt|oplegging|opleggingen|overstek|doorbuiging|buiging|afschuiving|oplegdruk|kip|knik|trilling|trillingen|raveelbalk|wisselbalk|sparing|onderslag|balklaag|veranderlijk|voldoet|voldoen|toets|toetsing|invoer|hoogte|breedte|lengte|lasten|last|puntlast|belasting|belastingen|belastinggeval|combinatie|combinaties|omhullende|maatgevend|maatgevende|eigen|gewicht|kruip|eindstand|bijkomend|momentaan|grootste|kleinste|zakking|dwarskracht|moment|hart|staal|hout|profiel|materiaal|doorsnede|klasse|tabel|formule|samenvatting|aangenomen|nader|onderzoek|tekst|blad|rekenblad)\b/i;
/** Vakwoorden die geen lidwoord bij zich hebben, zoals in een kostenpost of een keuzelijst. */
const VAKWOORD = /(?:\b(?:uur|uren|uurtarief|kosten|zand|klei|veen|leem|geleverd|beknopt|opgeven|raster|maat|punt|draagt|tegen|paal|palen|sondering|laag|lagen|onder|boven|beton|wapening|vloer|heftruck)\b|ponskop|paalkop|paalpunt|bekisting|draagvermogen|grondsoort|waterstand|weerstand|onderkant|bovenkant)/i;
const OMITSYMBOL = (t) => t.replace(/<(sub|sup|code)>[^<]*<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\bEN \d[\d-]*/g, " ");
for (const { naam, bron, v } of MODULES) {
  const alle = zichtbareTeksten(bron);
  const zonder = alle.filter((k) => !(k in v.tekst));
  const nederlands = zonder.filter((k) => NL_WOORD.test(OMITSYMBOL(k)) || VAKWOORD.test(OMITSYMBOL(k)));
  meld(nederlands.length === 0, `${naam}: ${alle.length} teksten, ${Object.keys(v.tekst).length} in de tabel, geen onvertaalde tekst`,
    `onvertaald:\n         ${nederlands.join("\n         ")}`);
  const ongebruikt = Object.keys(v.tekst).filter((k) => !alle.includes(k) && /\p{L}/u.test(k));
  meld(ongebruikt.length === 0, `${naam}: geen vervallen regels in de tabel`, `vervallen:\n         ${ongebruikt.join("\n         ")}`);
  const apostrof = Object.values(v.tekst).filter((w) => w.includes("'"));
  meld(apostrof.length === 0, `${naam}: geen rechte apostrof in een vertaling`, apostrof.join(" | "));
  const zonderMarker = !bron.includes(v.marker);
  meld(!zonderMarker, `${naam}: de marker staat in de bladtekst`, v.marker);
}

console.log("\nElke module in de app heeft een vertaaltabel");
{
  // De tabel templates/index.ts laadt in Node niet (`?raw`); lees de bladtekst van elke module uit zijn bestand.
  const index = readFileSync("packages/desktop/src/templates/index.ts", "utf8");
  const bestandVan = new Map();
  for (const m of index.matchAll(/import (\w+) from "\.\/([^"]+)\.cpd\?raw";/g)) bestandVan.set(m[1], `${m[2]}.cpd`);
  for (const m of index.matchAll(/import \{ (\w+) \} from "\.\/([^"]+)";/g)) bestandVan.set(m[1], `${m[2]}.ts`);
  const templates = {};
  for (const m of index.matchAll(/^\s*"([\w-]+)": (\w+),/gm)) {
    const bestand = bestandVan.get(m[2]);
    templates[m[1]] = bestand.endsWith(".cpd") ? readFileSync(`packages/desktop/src/templates/${bestand}`, "utf8") : laadTemplate(bestand);
  }
  meld(Object.keys(templates).length >= 8, `${Object.keys(templates).length} modules gevonden in templates/index.ts`);
  const { vertalingVoor } = await import("../packages/desktop/src/templates/vertalingen.ts");
  const zonder = Object.entries(templates).filter(([id, bron]) => !NOG_ZONDER_VERTALING.has(id) && vertalingVoor(bron.replace(/\r\n/g, "\n"), "en") === null).map(([id]) => id);
  meld(zonder.length === 0, `${Object.keys(templates).length - NOG_ZONDER_VERTALING.size} van ${Object.keys(templates).length} modules hebben een Engelse vertaling`, `zonder vertaling: ${zonder.join(", ")}`);
  const overbodig = [...NOG_ZONDER_VERTALING].filter((id) => !(id in templates) || vertalingVoor(templates[id].replace(/\r\n/g, "\n"), "en") !== null);
  meld(overbodig.length === 0, "de lijst met modules zonder vertaling is bijgewerkt", overbodig.join(", "));
}

// ── 3. De Engelse uitvoer ─────────────────────────────────────────────────
console.log("\n3. De Engelse uitvoer, doorzocht op Nederlandse woorden");
/** Wat nog Nederlands is en niet uit de tabel komt en bewust blijft. Nu niets. */
const BEKEND = /^$/;
function zoekNederlands(html) {
  const tekst = html
    .replace(/<annotation[\s\S]*?<\/annotation>/g, " ")
    .replace(/<span class="katex-mathml">[\s\S]*?<\/span><span class="katex-html"/g, '<span class="katex-html"')
    .replace(/<code>[\s\S]*?<\/code>/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/g, " ");
  const regels = tekst.split("\n").map((r) => r.trim()).filter((r) => /\p{L}{2}/u.test(r));
  const NL = /\b(?:het|een|van|bij|met|voor|uit|naar|niet|geen|alleen|maar|ook|dan|wordt|worden|staat|staan|veld|balk|balken|ligger|steunpunt|oplegging|opleggingen|overstek|doorbuiging|buiging|afschuiving|oplegdruk|kip|trilling|trillingen|raveelbalk|wisselbalk|sparing|onderslag|balklaag|veranderlijk|voldoet|voldoen|toets|toetsing|invoer|hoogte|breedte|lengte|lasten|puntlast|belasting|belastingen|belastinggeval|combinatie|combinaties|omhullende|maatgevend|maatgevende|eigen|gewicht|kruip|eindstand|bijkomend|momentaan|grootste|kleinste|zakking|dwarskracht|staal|hout|profiel|materiaal|doorsnede|klasse|tabel|formule|samenvatting|aangenomen|nader|onderzoek)\b/i;
  // Een functienaam in een formule is code, en de melding van de kern bij een @js-blok
  // staat hieronder apart.
  return [...new Set(regels.filter((r) => NL.test(r.replace(/\b[\p{L}_]+\(/gu, " ")) && !BEKEND.test(r)))];
}
const PROJECT = { CC: 2, K_FI: 1, rekenwijze: 0, DesignLife: 50, RC: 2 };
const BALKLAAG_GEVALLEN = [
  { schema: "1" }, { schema: "2", a_over: "900" }, { schema: "3", L_veld2: "3000", a_steun: "90" },
  { schema: "4", b_sparing: "2400", l_staart: "1800" }, { schema: "4", b_sparing: "2400", l_staart: "1200", l_sparing: "2400" },
  { schema: "1", ligger: "2", b_ond: "2.5" }, { schema: "1", doorsnede: "2", plaat: "4", t_vloer: "22" },
  { schema: "1", doorsnede: "2", plaat: "1" }, { schema: "3", L_veld2: "3000", doorsnede: "2", plaat: "4", t_vloer: "22" },
  { schema: "1", controleer: "0", controleer_trilling: "0" }, { schema: "1", L_d: "9000" },
];
const BALKLAAG_BASIS = {
  profiel: "12", sterkteklasse: "2", klimaat: "1", duurklasse: "2", ligger: "1", doorsnede: "1",
  L_d: "5000", a_opl: "50", hoh: "600", t_vloer: "18", E_beschot: "7000", b_vloer: "3",
  G_k: "1.0", Q_k: "1.75", F_k: "2", belastingcat: "2", controleer: "1", grensfactor: "0.004", grens_bij: "0.003",
  controleer_trilling: "1", "ζ": "0.01", a_tril: "1", b_tril: "120", g_bl: "0", a_steun: "0", n_w: "2", klasse_w: "0", l_sparing: "0",
};
const LIGGER_GEVALLEN = [
  {}, { materiaal: "2" }, { systeem: "2" }, { systeem: "3" }, { systeem: "4" }, { materiaal: "2", systeem: "2" },
];
{
  const gevonden = new Map();
  for (const invoer of BALKLAAG_GEVALLEN) {
    const u = bronVoorUitvoer(MODULES[0].bron, "en");
    const html = render(evaluate(parse(u.bron), { ...BALKLAAG_BASIS, ...invoer }, PROJECT), { namen: u.namen });
    for (const r of zoekNederlands(html)) if (!gevonden.has(r)) gevonden.set(r, JSON.stringify(invoer));
  }
  meld(gevonden.size === 0, `balklaag: ${BALKLAAG_GEVALLEN.length} gevallen, geen Nederlandse woorden`,
    [...gevonden].map(([r, g]) => `${r}   (${g})`).join("\n         "));

  const lig = new Map();
  for (const invoer of LIGGER_GEVALLEN) {
    const u = bronVoorUitvoer(MODULES[1].bron, "en");
    const html = render(evaluate(parse(u.bron), invoer, PROJECT), { namen: u.namen });
    for (const r of zoekNederlands(html)) if (!lig.has(r)) lig.set(r, JSON.stringify(invoer));
  }
  meld(lig.size === 0, `ligger: ${LIGGER_GEVALLEN.length} gevallen, geen Nederlandse woorden`,
    [...lig].map(([r, g]) => `${r}   (${g})`).join("\n         "));

  const u = bronVoorUitvoer(MODULES[2].bron, "en");
  const demo = zoekNederlands(render(evaluate(parse(u.bron), {}, PROJECT, { taal: "en" }), { namen: u.namen }));
  meld(demo.length === 0, "demoblad: geen Nederlandse woorden", demo.join("\n         "));

  // De voorgespannen paal: elk profiel, met en zonder trektoets, en een ongeldige lengte.
  const PAAL_GEVALLEN = [
    { profiel: "1" }, { profiel: "2" }, { profiel: "3" }, { profiel: "4" }, { profiel: "5" }, { profiel: "6" },
    { profiel: "1", T_Ed: "100", M_Ed: "5" }, { profiel: "6", T_Ed: "300", M_Ed: "10" }, { profiel: "2", T_Ed: "2000" }, { profiel: "3", T_Ed: "50", M_Ed: "40" },
    { profiel: "1", L_in: "10" }, { profiel: "1", L_in: "3" }, { profiel: "1", L_in: "-2" }, { profiel: "1", T_Ed: "-5" },
  ];
  const paal = new Map();
  const vp = bronVoorUitvoer(MODULES.find((m) => m.naam === "voorgespannen paal").bron, "en");
  for (const invoer of PAAL_GEVALLEN) {
    const html = render(evaluate(parse(vp.bron), invoer, PROJECT), { namen: vp.namen });
    for (const r of zoekNederlands(html)) if (!paal.has(r)) paal.set(r, JSON.stringify(invoer));
  }
  meld(paal.size === 0, `voorgespannen paal: ${PAAL_GEVALLEN.length} gevallen, geen Nederlandse woorden`,
    [...paal].map(([r, g]) => `${r}   (${g})`).join("\n         "));

  // De bedrijfsvloer op palen: zonder antwoord van FEM Studio (alle meldingen) en met de keuzes die takken openen.
  const VLOER_GEVALLEN = [
    {}, { ponskop: "1" }, { stroken: "1" }, { stroken: "2" }, { stroken: "3", ponskop: "1" }, { krimp_verh: "1" }, { krachtsverdeling: "1" },
    { krachtsverdeling: "1", duur: "1" }, { cement: "2" }, { cement: "3" }, { n_v: "3" }, { n_v: "5", L_x: "9" }, { punt_uit: "5" }, { h: "80", c_nom: "60" },
  ];
  const vloer = new Map();
  const vv = bronVoorUitvoer(MODULES.find((m) => m.naam === "vloer op palen").bron, "en");
  for (const invoer of VLOER_GEVALLEN) {
    const html = render(evaluate(parse(vv.bron), invoer, PROJECT, { taal: "en" }), { namen: vv.namen });
    for (const r of zoekNederlands(html)) if (!vloer.has(r)) vloer.set(r, JSON.stringify(invoer));
  }
  meld(vloer.size === 0, `vloer op palen: ${VLOER_GEVALLEN.length} gevallen, geen Nederlandse woorden`,
    [...vloer].map(([r, g]) => `${r}   (${g})`).join("\n         "));

  // Pons: rond en rechthoekig, binnen, aan een rand en in een hoek; zonder, met en te veel ponswapening.
  const PONS_GEVALLEN = [
    {}, { V_Ed: "200" }, { V_Ed: "1500" }, { ligging: "2" }, { ligging: "3" }, { q_Ed: "20" }, { "ø_sw": "4" },
    { vorm: "2" }, { vorm: "2", ligging: "2", V_Ed: "300" }, { vorm: "2", ligging: "3", V_Ed: "200" },
  ];
  const pons = new Map();
  const vpo = bronVoorUitvoer(MODULES.find((m) => m.naam === "pons").bron, "en");
  for (const invoer of PONS_GEVALLEN) {
    const html = render(evaluate(parse(vpo.bron), invoer, PROJECT, { taal: "en" }), { namen: vpo.namen });
    for (const r of zoekNederlands(html)) if (!pons.has(r)) pons.set(r, JSON.stringify(invoer));
  }
  meld(pons.size === 0, `pons: ${PONS_GEVALLEN.length} gevallen, geen Nederlandse woorden`,
    [...pons].map(([r, g]) => `${r}   (${g})`).join("\n         "));
  const rPons = leesResultaat(evaluate(parse(vpo.bron), {}, PROJECT, { taal: "en" }), "x");
  meld(rPons.voldoet === true && rPons.uc !== null && /Punching shear/.test(rPons.titel), "pons: de slotregel en de kop in het Engels", JSON.stringify(rPons));
  const rPonsNiet = leesResultaat(evaluate(parse(vpo.bron), { ligging: "3" }, PROJECT, { taal: "en" }), "x");
  meld(rPonsNiet.voldoet === false, "pons: 'voldoet niet' in het Engels", JSON.stringify(rPonsNiet));

  // Staaldoorsnede: HEB 400 (klasse 1), met dwarskracht en zwakke-asmoment, klasse 3 en 4, te zwaar, en de toets naar de klasse.
  const SD_GEVALLEN = [
    {}, { reeks: "2", p_heb: "39" }, { reeks: "2", p_heb: "39", V_zEd: "900", M_zEd: "40", V_yEd: "60" },
    { reeks: "4", p_ipe: "90", staal: "460", N_Ed: "-3000", M_yEd: "0" }, { reeks: "4", p_ipe: "86", staal: "355", N_Ed: "-900", M_yEd: "60" },
    { reeks: "2", p_heb: "39", toets: "2", M_yEd: "900" }, { reeks: "3", p_hem: "67", N_Ed: "500" },
  ];
  const staalNl = new Map();
  const vst = bronVoorUitvoer(MODULES.find((m) => m.naam === "staaldoorsnede").bron, "en");
  for (const invoer of SD_GEVALLEN) {
    const html = render(evaluate(parse(vst.bron), invoer, PROJECT, { taal: "en" }), { namen: vst.namen });
    for (const r of zoekNederlands(html)) if (!staalNl.has(r)) staalNl.set(r, JSON.stringify(invoer));
  }
  meld(staalNl.size === 0, `staaldoorsnede: ${SD_GEVALLEN.length} gevallen, geen Nederlandse woorden`,
    [...staalNl].map(([r, g]) => `${r}   (${g})`).join("\n         "));
  const rStaal = leesResultaat(evaluate(parse(vst.bron), { reeks: "2", p_heb: "39" }, PROJECT, { taal: "en" }), "x");
  meld(rStaal.voldoet === true && rStaal.uc === 0.53 && /Steel cross-section/.test(rStaal.titel), "staaldoorsnede: de slotregel en de kop in het Engels", JSON.stringify(rStaal));
  const rStaalNiet = leesResultaat(evaluate(parse(vst.bron), { reeks: "2", p_heb: "39", M_yEd: "900" }, PROJECT, { taal: "en" }), "x");
  meld(rStaalNiet.voldoet === false, "staaldoorsnede: 'voldoet niet' in het Engels", JSON.stringify(rStaalNiet));

  // De tweepaalspoer in al zijn takken: voldoet, voldoet niet, niet getoetst, ongeldig, buiten het blad.
  const POER = {
    l_poer: "2100", b_poer: "580", h_poer: "900", a_hoh: "1400", e_p: "50", t_in: "50",
    paalvorm: "1", p_x: "350", p_y: "350", kolomvorm: "1", c_x: "400", c_y: "400",
    betonklasse: "30", betonstaal: "2", milieu: "2", ondergrond: "1", d_g: "16", c_o: "60", c_z: "40",
    n_t: "6", d_t: "25", s_t: "70", lagen: "1", vorm_t: "2", l_op: "600", D_m: "125",
    d_s: "12", s_s: "100", n_s: "4", n_z: "5", d_z: "12", n_b: "3", d_b: "12", n_hp: "2", d_hp: "12", n_dw: "3", d_dw: "16",
    F_Ed: "1800", F_fr: "1200", dwars: "1",
  };
  const POER_GEVALLEN = [
    {}, { dwars: "0" }, { e_p: "0" }, { n_t: "2" }, { vorm_t: "1" }, { h_poer: "1100" }, { paalvorm: "2", kolomvorm: "2", p_x: "400", c_x: "450" },
    { F_Ed: "0" }, { l_poer: "1000" }, { n_s: "1" }, { l_op: "0" }, { h_poer: "80" }, { F_fr: "1900" },
    { betonstaal: "1" }, { d_t: "40" }, { a_hoh: "1650", l_poer: "2400" }, { c_x: "1000" }, { n_hp: "0" },
  ];
  const poer = new Map();
  const v = bronVoorUitvoer(MODULES[3].bron, "en");
  for (const invoer of POER_GEVALLEN) {
    const html = render(evaluate(parse(v.bron), { ...POER, ...invoer }, PROJECT), { namen: v.namen });
    for (const r of zoekNederlands(html)) if (!poer.has(r)) poer.set(r, JSON.stringify(invoer));
  }
  meld(poer.size === 0, `tweepaalspoer: ${POER_GEVALLEN.length} gevallen, geen Nederlandse woorden`,
    [...poer].map(([r, g]) => `${r}   (${g})`).join("\n         "));
  const rPoer = leesResultaat(evaluate(parse(v.bron), POER, PROJECT), "x");
  meld(rPoer.voldoet === true && rPoer.uc !== null && /Two-pile cap/.test(rPoer.titel), "tweepaalspoer: de slotregel en de kop in het Engels", JSON.stringify(rPoer));
  const rNiet = leesResultaat(evaluate(parse(v.bron), { ...POER, dwars: "0" }, PROJECT), "x");
  meld(rNiet.nietGetoetst === true && rNiet.voldoet === null && rNiet.uc === null, "tweepaalspoer: 'niet getoetst' in het Engels", JSON.stringify(rNiet));
  const rFout = leesResultaat(evaluate(parse(v.bron), { ...POER, n_t: "2" }, PROJECT), "x");
  meld(rFout.voldoet === false, "tweepaalspoer: 'voldoet niet' in het Engels", JSON.stringify(rFout));

  // De poer op drie of vier palen in al zijn takken.
  // De verankerings- en overlappingslengte: trek en druk, recht en haak, elke α_6, de waarschuwing en de melding.
  const LAP_GEVALLEN = [
    {}, { belasting: "2" }, { vorm: "2", c: "60" }, { aanhechting: "2", gestoten: "2" }, { gestoten: "3" }, { diameter: "40", gestoten: "4" },
    { u_s: "0.2", p: "5" }, { a: "10" }, { c: "0" }, { u_s: "1.2" },
  ];
  const lap = new Map();
  const vl = bronVoorUitvoer(MODULES.find((m) => m.naam === "laplengte").bron, "en");
  for (const invoer of LAP_GEVALLEN) {
    const html = render(evaluate(parse(vl.bron), invoer, PROJECT), { namen: vl.namen });
    for (const r of zoekNederlands(html)) if (!lap.has(r)) lap.set(r, JSON.stringify(invoer));
  }
  meld(lap.size === 0, `laplengte: ${LAP_GEVALLEN.length} gevallen, geen Nederlandse woorden`,
    [...lap].map(([r, g]) => `${r}   (${g})`).join("\n         "));

  const MEER_GEVALLEN = [
    { horiz: "1" }, {}, { e_p: "0", horiz: "1" }, { n_t: "2", horiz: "1" }, { vorm_t: "1", horiz: "1" }, { h_poer: "1100", horiz: "1" },
    { paalvorm: "2", kolomvorm: "2", horiz: "1" }, { M_Edx: "300", M_Edy: "200", horiz: "1" }, { N_Ed: "0" }, { l_poer: "1000" },
    { a_x: "1500", a_y: "1500", l_poer: "2200", b_poer: "2200", horiz: "1" }, { betonstaal: "1" }, { d_t: "40" }, { M_Edx: "2000" },
    { n_p: "3", horiz: "1" }, { n_p: "3" }, { n_p: "3", M_Edx: "150", M_Edy: "100", horiz: "1" }, { n_p: "3", r_rand: "100" }, { n_p: "3", a_3: "2000" },
  ];
  const meer = new Map();
  const vm = bronVoorUitvoer(MODULES.find((m) => m.naam === "meerpaalspoer").bron, "en");
  for (const invoer of MEER_GEVALLEN) {
    const html = render(evaluate(parse(vm.bron), invoer, PROJECT), { namen: vm.namen });
    for (const r of zoekNederlands(html)) if (!meer.has(r)) meer.set(r, JSON.stringify(invoer));
  }
  meld(meer.size === 0, `meerpaalspoer: ${MEER_GEVALLEN.length} gevallen, geen Nederlandse woorden`,
    [...meer].map(([r, g]) => `${r}   (${g})`).join("\n         "));
  const rMeer = leesResultaat(evaluate(parse(vm.bron), { horiz: "1" }, PROJECT), "x");
  meld(rMeer.voldoet === true && rMeer.uc !== null && /Cap on three or four piles/.test(rMeer.titel), "meerpaalspoer: de slotregel en de kop in het Engels", JSON.stringify(rMeer));
  const rMeerNiet = leesResultaat(evaluate(parse(vm.bron), {}, PROJECT), "x");
  meld(rMeerNiet.nietGetoetst === true && rMeerNiet.voldoet === null, "meerpaalspoer: 'niet getoetst' in het Engels", JSON.stringify(rMeerNiet));

  // De staalverbindingen in al hun takken: voldoet, voldoet niet en ongeldige invoer.
  const STAAL_GEVALLEN = {
    dwarskracht: {
      kop: /Beam shear connection/,
      gevallen: [
        { staal_b: "355", a_w: "5" }, { d_0: "24" }, { soort: "2", z_e: "30" }, { soort: "2", e_1: "60" }, {}, { soort: "2" }, { n_1: "1" }, { e_2o: "30" }, { soort: "2", e_2o: "30" }, { b_p: "240", p_3: "180", n_1: "2" }, { vlak: "2", klasse: "109" }, { staal_b: "355", staal_p: "235", staal_o: "460" }, { V_Ed: "900" }, { soort: "2", V_Ed: "900" }, { soort: "2", n_1: "1" }, { h_b: "100" }, { t_o: "0" }, { p_3: "20" }, { d_0: "20" }, { V_Ed: "0" },
      ],
      nietOk: { V_Ed: "900" },
    },
    voetplaat: {
      kop: /Column base plate/,
      // Zonder de verankering in het beton geeft het blad bij trek in de ankers geen eindoordeel.
      goed: { N_Rd_a: "200" },
      gevallen: [
        { b_f: "420", N_Rd_a: "200" }, { N_Rd_a: "200" }, {}, { M_Ed: "0" }, { M_Ed: "20", N_Ed: "900" }, { N_Ed: "-100", M_Ed: "5", N_Rd_a: "150" }, { t_p: "12", N_Ed: "100", M_Ed: "40", N_Rd_a: "150" }, { conc: "2", draad: "2", schuif: "2", N_Rd_a: "200" }, { staal_p: "0", klasse: "0", N_Rd_a: "200" }, { V_Ed: "0", N_Rd_a: "200" }, { M_Ed: "400", N_Rd_a: "200" }, { M_Ed: "400" }, { N_Ed: "-300", M_Ed: "0", V_Ed: "0", N_Rd_a: "200" }, { t_p: "0" }, { l_p: "150" }, { e_x: "5" }, { n_a: "1" }, { t_g: "100" }, { conc: "2", k_j0: "4" }, { V_Ed: "-5" }, { N_Ed: "0", M_Ed: "0", V_Ed: "0" },
      ],
      nietOk: { M_Ed: "400",N_Rd_a: "200" },
    },
    kopplaat: {
      kop: /End plate beam-to-column joint/,
      gevallen: [
        { h_b: "700" }, { V_Ed: "300" }, { d_0: "24" }, { b_p: "150" }, {}, { uitstek: "0" }, { uitstek: "0", n_onder: "1", M_Ed: "40" }, { n_onder: "1" }, { zijden: "0" }, { zijden: "2", M_Ed: "60" }, { staal_c: "0", staal_p: "0" }, { V_Ed: "0" }, { "σ_c": "200" }, { t_p: "35", t_fc: "35", t_wc: "20", staal_c: "355", staal_p: "355", staal_b: "355", h_c: "400", b_c: "300" }, { klasse: "109", bout: "24", d_0: "26", w_b: "120", b_p: "240" }, { M_Ed: "400" }, { w_b: "40" }, { x_2: "15" }, { x_1: "5" }, { p_23: "20" }, { d_0: "20" }, { t_p: "0" }, { n_s: "0" }, { h_b: "0" }, { M_Ed: "0" },
      ],
      nietOk: { M_Ed: "400" },
    },
    trekstaaf: {
      kop: /Bolted tension connection/,
      gevallen: [
        { staaf: "2", been: "2" }, { staaf: "2", been: "2", b_k: "30" }, { d_0: "24" }, { staaf: "2", A_st: "200" }, {}, { staaf: "2" }, { staaf: "2", n_st: "2" }, { staaf: "2", n_1: "1" }, { staaf: "2", n_1: "2" }, { n_1: "1", n_2: "1" }, { n_1: "8" },
        { staalsoort: "0" }, { vlak: "2", klasse: "109" }, { N_Ed: "900" }, { N_Ed: "0" }, { d_0: "20" }, { t_st: "0" },
      ],
      nietOk: { N_Ed: "900" },
    },
    hoeklassen: {
      kop: /Fillet welds/,
      gevallen: [
        { n_las: "1", exc: "1" }, { N_Ed: "100", V_dw: "100" }, {}, { methode: "2" }, { staalsoort: "0" }, { n_las: "1" }, { eindkraters: "0" }, { overlap: "1", l_las: "900" }, { V_par: "80", V_dw: "40", M_Ed: "3" },
        { N_Ed: "900" }, { N_Ed: "900", methode: "2" }, { a: "0" }, { eindkraters: "0", l_las: "8" },
      ],
      nietOk: { N_Ed: "900" },
    },
  };
  for (const [naam, { kop, gevallen, nietOk, goed = {} }] of Object.entries(STAAL_GEVALLEN)) {
    const gevonden = new Map();
    const vs = bronVoorUitvoer(MODULES.find((m) => m.naam === naam).bron, "en");
    for (const invoer of gevallen) {
      const html = render(evaluate(parse(vs.bron), invoer, PROJECT), { namen: vs.namen });
      for (const r of zoekNederlands(html)) if (!gevonden.has(r)) gevonden.set(r, JSON.stringify(invoer));
    }
    meld(gevonden.size === 0, `${naam}: ${gevallen.length} gevallen, geen Nederlandse woorden`,
      [...gevonden].map(([r, g]) => `${r}   (${g})`).join("\n         "));
    const rGoed = leesResultaat(evaluate(parse(vs.bron), goed, PROJECT), "x");
    meld(rGoed.voldoet === true && rGoed.uc !== null && kop.test(rGoed.titel), `${naam}: de slotregel en de kop in het Engels`, JSON.stringify(rGoed));
    const rNiet = leesResultaat(evaluate(parse(vs.bron), nietOk, PROJECT), "x");
    meld(rNiet.voldoet === false, `${naam}: 'voldoet niet' in het Engels`, JSON.stringify(rNiet));
    const rFout = leesResultaat(evaluate(parse(vs.bron), gevallen[gevallen.length - 1], PROJECT), "x");
    meld(rFout.nietGetoetst === true && rFout.uc === null, `${naam}: ongeldige invoer in het Engels`, JSON.stringify(rFout));
  }

  // Spanningen in een doorsnede: elke vorm, zonder en met grenswaarde, en de meldingen.
  const LAST = { N_x: "-200", M_y: "100", M_z: "10", V_y: "10", V_z: "80", f_y: "0" };
  const DOORSNEDE_GEVALLEN = [
    { vorm: "1", profiel: "24" }, { vorm: "1", profiel: "0", h: "300", b: "150", t_w: "7", t_f: "11", r: "15" },
    { vorm: "2", b: "100", h: "200" }, { vorm: "3", D: "100" }, { vorm: "4", D: "100", t: "10" },
    { vorm: "5", b: "100", h: "200", t_w: "5", t_f: "8" }, { vorm: "6", b: "150", h: "200", t_w: "10", t_f: "15" }, { vorm: "7", b: "100", h: "200", t_w: "8", t_f: "12" },
    { vorm: "2", b: "100", h: "200", f_y: "235" }, { vorm: "2", b: "1000", h: "1000", f_y: "235" }, { vorm: "2", b: "100", h: "200", M_y: "0", M_z: "0" },
    { vorm: "2", b: "1000", h: "1000", N_x: "5000" }, { vorm: "2", b: "1000", h: "1000", N_x: "-5000" },
    { vorm: "1", profiel: "0", h: "0", b: "150", t_w: "7", t_f: "11", r: "15" }, { vorm: "2", b: "0", h: "200" }, { vorm: "3", D: "0" }, { vorm: "4", D: "100", t: "60" },
    { vorm: "5", b: "100", h: "200", t_w: "60", t_f: "8" }, { vorm: "6", b: "150", h: "200", t_w: "10", t_f: "200" }, { vorm: "7", b: "100", h: "200", t_w: "8", t_f: "120" },
    { vorm: "2", b: "100", h: "200", f_y: "-1" },
  ];
  const ds = new Map();
  const vd = bronVoorUitvoer(MODULES[4].bron, "en");
  for (const invoer of DOORSNEDE_GEVALLEN) {
    const html = render(evaluate(parse(vd.bron), { ...LAST, ...invoer }, PROJECT), { namen: vd.namen });
    for (const r of zoekNederlands(html)) if (!ds.has(r)) ds.set(r, JSON.stringify(invoer));
  }
  meld(ds.size === 0, `doorsnede: ${DOORSNEDE_GEVALLEN.length} gevallen, geen Nederlandse woorden`,
    [...ds].map(([r, g]) => `${r}   (${g})`).join("\n         "));
}

// ── 4. De uitkomsten ──────────────────────────────────────────────────────
console.log("\n4. In beide talen dezelfde uitkomsten");
{
  for (const invoer of BALKLAAG_GEVALLEN) {
    const waarden = { ...BALKLAAG_BASIS, ...invoer };
    const nl = evaluate(parse(MODULES[0].bron), waarden, PROJECT);
    const u = bronVoorUitvoer(MODULES[0].bron, "en");
    const en = evaluate(parse(u.bron), waarden, PROJECT);
    const a = leesGetallen(nl), b = leesGetallen(en);
    const rNl = leesResultaat(nl, "x"), rEn = leesResultaat(en, "x");
    const verschil = Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]);
    meld(verschil.length === 0, `${JSON.stringify(invoer)}: dezelfde getallen`, verschil.join(", "));
    meld(rNl.uc === rEn.uc && rNl.voldoet === rEn.voldoet && rEn.voldoet !== null, `  en hetzelfde oordeel (${rEn.voldoet})`, `${rNl.voldoet} tegen ${rEn.voldoet}`);
  }
  const u = bronVoorUitvoer(MODULES[0].bron, "en");
  const r = leesResultaat(evaluate(parse(u.bron), { ...BALKLAAG_BASIS, schema: "1" }, PROJECT), "x");
  meld(/Timber joist floor/.test(r.titel) && /EN 1995/.test(r.norm), "de kop van het blad in het Engels", `${r.titel} / ${r.norm}`);
  // De namen in beeld, de naam in de code gelijk.
  const html = render(evaluate(parse(u.bron), { ...BALKLAAG_BASIS, schema: "4", b_sparing: "2400", l_staart: "1800" }, PROJECT), { namen: u.namen });
  // De naam bij een invoerveld staat als formule (renderer.ts, renderInputPrompt): de TeX is b met subscript opening.
  const labels = html.match(/<label class="calc-input-label">[\s\S]*?<\/label>/g) ?? [];
  meld(/data-prompt="b_sparing"/.test(html) && labels.some((l) => /x-tex">\{b_\{\\text\{opening\}\}\} =<\/annotation>/.test(l)), "een invoerveld: b_opening in beeld, b_sparing als sleutel");
  meld(!labels.some((l) => /sparing/.test(l)), "b_sparing staat nergens in beeld");
  meld(/\\text\{opening\}/.test(html) || /opening/.test(html), "de naam in een formule");
  // De Nederlandse uitvoer blijft precies wat hij was.
  const zelfde = bronVoorUitvoer(MODULES[0].bron, "nl");
  meld(zelfde.bron === MODULES[0].bron && zelfde.namen === undefined, "in het Nederlands verandert er niets aan de bron");
}

// De voorgespannen paal: in elk profiel dezelfde getallen in beide talen.
{
  const paal = MODULES.find((m) => m.naam === "voorgespannen paal").bron;
  const vp = bronVoorUitvoer(paal, "en");
  for (const profiel of ["1", "2", "3", "4", "5", "6"]) {
    const invoer = { profiel, T_Ed: "100", M_Ed: "5" };
    const a = leesGetallen(evaluate(parse(paal), invoer, PROJECT));
    const b = leesGetallen(evaluate(parse(vp.bron), invoer, PROJECT, { taal: "en" }));
    const verschil = Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]);
    meld(verschil.length === 0 && Object.keys(a).length > 0, `voorgespannen paal, profiel ${profiel}: dezelfde getallen`, verschil.join(", "));
  }
}

// ── 5. Het 3D-document ────────────────────────────────────────────────────
console.log("\n5. De namen in het IFCX-document");
{
  const u = bronVoorUitvoer(MODULES[0].bron, "en");
  const nodes = evaluate(parse(u.bron), { ...BALKLAAG_BASIS, schema: "4", b_sparing: "2400", l_staart: "1200", l_sparing: "2400" }, PROJECT);
  const vlak = (l) => l.flatMap((n) => (n.type === "conditional-branch" ? vlak(n.children) : [n]));
  const blok = vlak(nodes).find((n) => n.type === "ifcx");
  const namen = leesIfcx(blok.document).elementen.map((e) => e.naam);
  const nl = namen.filter((n) => /balk|oplegging|beschot|plaat|staart|raveel|wissel/i.test(n));
  meld(nl.length === 0, `Engelse elementnamen (${namen.length})`, nl.join(", "));
  meld(namen.some((n) => /Trimmer/.test(n)) && namen.some((n) => /Trimming joist/.test(n)) && namen.some((n) => /Tail joist/.test(n)), "trimmer, trimming joist, tail joist", namen.join(", "));
  const nlNodes = evaluate(parse(MODULES[0].bron), { ...BALKLAAG_BASIS, schema: "1" }, PROJECT);
  const nlBlok = vlak(nlNodes).find((n) => n.type === "ifcx");
  meld(leesIfcx(nlBlok.document).elementen.some((e) => /^Balk 1$/.test(e.naam)), "in het Nederlands Balk 1");
}

console.log(fouten === 0 ? "\nUitvoer in de taal van de app: alles in orde." : `\n${fouten} controle(s) gezakt.`);
process.exit(fouten === 0 ? 0 : 1);
