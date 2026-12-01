/**
 * Controle van de profielcatalogus (packages/core/src/profielCatalogus.ts).
 *
 * De getallen komen uit Open FEM Studio (scripts/maak-profielcatalogus.mjs). Dit script
 * heeft de server niet nodig en toetst:
 *   1  de opbouw: de reeksen, unieke namen, positieve grootheden;
 *   2  elk profiel nagerekend uit zijn nominale maten, met formules die hier los van de
 *      catalogus zijn uitgeschreven:
 *        I en H met evenwijdige flenzen (IPE, HEA, HEB, HEM):
 *          A   = 2·b·t_f + (h − 2·t_f)·t_w + (4 − π)·r²
 *          I_y = [b·h³ − (b − t_w)·(h − 2·t_f)³]/12 + 0,03·r⁴ + 0,2146·r²·(h − 2·t_f − 0,4468·r)²
 *        buis:   A = π/4·(D² − d²),  I = π/64·(D⁴ − d⁴),  d = D − 2·t
 *        koker:  A = 2·t·(b + h − 2·t) − (4 − π)·(r_o² − r_i²),  r_o = 1,5·t en r_i = 1,0·t
 *                (de hoekstralen waarmee EN 10210-2 de grootheden rekent)
 *        hoek:   A = t·(h + b − t) + (1 − π/4)·(r² − 2·r_2²)
 *        overal: i_y = √(I_y/A), en bij een dubbelsymmetrische doorsnede W_el,y = I_y/(h/2);
 *   3  gepubliceerde tabelwaarden van een greep profielen (de gangbare profieltabellen
 *      volgens EN 10365, EN 10210-2 en EN 10056-1), binnen de afronding van die tabellen:
 *        HEA 340   A 133,5 cm²  I_y 27690 cm⁴  W_el,y 1678 cm³  W_pl,y 1850 cm³  I_z 7436 cm⁴
 *        IPE 500   A 116 cm²    I_y 48200 cm⁴  W_el,y 1928 cm³  W_pl,y 2194 cm³  I_z 2142 cm⁴
 *        HEB 500   A 238,6 cm²  I_y 107200 cm⁴ W_el,y 4287 cm³  W_pl,y 4815 cm³  I_z 12620 cm⁴
 *        HEM 300   A 303,1 cm²  I_y 59200 cm⁴  W_el,y 3482 cm³  W_pl,y 4078 cm³  I_z 19400 cm⁴
 *        UPE 200   A 29,0 cm²   I_y 1910 cm⁴
 *        INP 200   A 33,4 cm²   I_y 2140 cm⁴
 *        CHS 219.1x10   A 65,7 cm²  I 3598 cm⁴
 *        SHS 100x100x5  A 18,7 cm²  I 279 cm⁴
 *        RHS 200x100x8  A 44,8 cm²  I_y 2234 cm⁴  I_z 739 cm⁴
 *        L 100x100x10   A 19,2 cm²  I_y 177 cm⁴
 *      en de 27 profielen van de kleine tabel (profielTabel.ts, nagerekend door
 *      check-profielen.mjs) tegen dezelfde profielen in de catalogus;
 *   4  het gebruik: `profiel(naam; grootheid)` met zijn eenheid, `doorsnede HEA340` in een
 *      `@fem`-blok, een profiel dat er al was houdt zijn getallen, en de tekening;
 *   5  het zoeken in de profieltabel van het hulpmiddel.
 *
 * Of de catalogus gelijk is aan wat de server geeft, toetst
 * `node scripts/maak-profielcatalogus.mjs --controleer` (met de server erbij).
 *
 * Draaien:  node scripts/check-profielcatalogus.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import * as core from "../packages/core/dist/index.js";

const { filterProfielen, profielUitInvoer } = await import("../packages/desktop/src/components/calc/invoer/profielKiezer.ts");

let fouten = 0;
function meld(ok, tekst, detail = "") {
  console.log(`  ${ok ? "✓" : "✗"}  ${tekst}${ok || !detail ? "" : `\n       ${detail}`}`);
  if (!ok) fouten++;
}
const binnen = (a, b, rel) => Math.abs(a - b) <= rel * Math.abs(b);

const alle = core.catalogusProfielen();
const bij = (naam) => core.catalogusProfiel(naam);

// ── 1. De opbouw ────────────────────────────────────────────────────────────
console.log("\n1. De opbouw");
{
  const reeksen = core.catalogusReeksen();
  const nodig = ["IPE", "HEA", "HEB", "HEM", "UNP", "UPE", "SHS", "RHS", "CHS", "L"];
  meld(nodig.every((r) => reeksen.includes(r)), `de reeksen ${nodig.join(", ")} staan erin`, reeksen.join(", "));
  meld(alle.length >= 600, `${alle.length} profielen uit Open FEM Studio ${core.PROFIEL_CATALOGUS_VERSIE}`);
  const sleutels = alle.map((p) => core.profielSleutel(p.naam));
  meld(new Set(sleutels).size === sleutels.length, "elke naam komt één keer voor");
  const kapot = alle.filter((p) => !(p.A > 0 && p.Iy > 0 && p.Iz > 0 && p.h > 0 && p.b > 0 && p.Wely > 0 && p.iy > 0 && p.It > 0));
  meld(kapot.length === 0, "elk profiel heeft maten, A, I_y, I_z, W_el,y, i_y en I_t groter dan nul", kapot.map((p) => p.naam).join(", "));
  const volgorde = (reeks) => alle.filter((p) => p.reeks === reeks).map((p) => p.h);
  meld(["IPE", "HEA", "HEB", "HEM", "UNP"].every((r) => volgorde(r).every((h, i, l) => i === 0 || h >= l[i - 1])), "binnen een reeks oplopend in hoogte");
  const krommen = alle.filter((p) => !/^(a0|a|b|c|d)$/.test(p.knikY) || !/^(a0|a|b|c|d)$/.test(p.knikZ));
  meld(krommen.length === 0, "elk profiel heeft een knikkromme om y en om z", krommen.map((p) => p.naam).join(", "));
}

// ── 2. Nagerekend uit de nominale maten ─────────────────────────────────────
console.log("\n2. Nagerekend uit de nominale maten");
{
  const afwijkend = [];
  const toets = (p, wat, tabel, formule, rel) => {
    if (!binnen(tabel, formule, rel)) afwijkend.push(`${p.naam} ${wat}: ${tabel} tegen ${formule.toPrecision(6)}`);
  };
  let n = 0;
  for (const p of alle) {
    if (["IPE", "HEA", "HEB", "HEM"].includes(p.reeks)) {
      const hw = p.h - 2 * p.tf;
      const A = 2 * p.b * p.tf + hw * p.tw + (4 - Math.PI) * p.r ** 2;
      const Iy = (p.b * p.h ** 3 - (p.b - p.tw) * hw ** 3) / 12 + 0.03 * p.r ** 4 + 0.2146 * p.r ** 2 * (hw - 0.4468 * p.r) ** 2;
      toets(p, "A", p.A, A, 0.006);
      toets(p, "I_y", p.Iy, Iy, 0.006);
      toets(p, "W_el,y", p.Wely, Iy / (p.h / 2), 0.008);
      n++;
    } else if (p.soort === "B") {
      const d = p.h - 2 * p.tw;
      toets(p, "A", p.A, (Math.PI / 4) * (p.h ** 2 - d ** 2), 0.002);
      toets(p, "I", p.Iy, (Math.PI / 64) * (p.h ** 4 - d ** 4), 0.002);
      toets(p, "W_el", p.Wely, ((Math.PI / 64) * (p.h ** 4 - d ** 4)) / (p.h / 2), 0.002);
      n++;
    } else if (p.soort === "K") {
      const t = p.tw;
      const ri = Math.max(p.r - t / 2, 0);
      toets(p, "A", p.A, 2 * t * (p.b + p.h - 2 * t) - (4 - Math.PI) * (p.r ** 2 - ri ** 2), 0.003);
      n++;
    } else if (p.soort === "L") {
      const t = p.tw;
      toets(p, "A", p.A, t * (p.h + p.b - t) + (1 - Math.PI / 4) * (p.r ** 2 - 2 * p.r2 ** 2), 0.005);
      n++;
    } else if (p.soort === "R") {
      toets(p, "A", p.A, (Math.PI / 4) * p.h ** 2, 0.001);
      toets(p, "I", p.Iy, (Math.PI / 64) * p.h ** 4, 0.001);
      n++;
    } else if (p.soort === "S") {
      toets(p, "A", p.A, p.b * p.h, 0.001);
      toets(p, "I_y", p.Iy, (p.b * p.h ** 3) / 12, 0.001);
      n++;
    }
    // Overal: de traagheidsstraal volgt uit I en A.
    toets(p, "i_y", p.iy, Math.sqrt(p.Iy / p.A), 0.006);
    toets(p, "i_z", p.iz, Math.sqrt(p.Iz / p.A), 0.006);
  }
  meld(afwijkend.length === 0, `${n} profielen: A, I en W uit de maten, en van alle ${alle.length} de traagheidsstraal`, afwijkend.slice(0, 12).join("\n       "));
}

// ── 3. Gepubliceerde tabelwaarden ───────────────────────────────────────────
console.log("\n3. Gepubliceerde tabelwaarden (cm², cm⁴, cm³)");
{
  const TABEL = [
    ["HEA 340", { A: 133.5, Iy: 27690, Wely: 1678, Wply: 1850, Iz: 7436 }],
    ["IPE 500", { A: 116, Iy: 48200, Wely: 1928, Wply: 2194, Iz: 2142 }],
    ["HEB 500", { A: 238.6, Iy: 107200, Wely: 4287, Wply: 4815, Iz: 12620 }],
    ["HEM 300", { A: 303.1, Iy: 59200, Wely: 3482, Wply: 4078, Iz: 19400 }],
    ["UPE 200", { A: 29.0, Iy: 1910 }],
    ["INP 200", { A: 33.4, Iy: 2140 }],
    ["CHS 219.1x10", { A: 65.7, Iy: 3598 }],
    ["SHS 100x100x5", { A: 18.7, Iy: 279 }],
    ["RHS 200x100x8", { A: 44.8, Iy: 2234, Iz: 739 }],
    ["L 100x100x10", { A: 19.2, Iy: 177 }],
  ];
  const DELER = { A: 1e2, Iy: 1e4, Iz: 1e4, Wely: 1e3, Wply: 1e3 };
  for (const [naam, waarden] of TABEL) {
    const p = bij(naam);
    const mis = p ? Object.entries(waarden).filter(([k, w]) => !binnen(p[k] / DELER[k], w, 0.005)).map(([k, w]) => `${k} ${p[k] / DELER[k]} tegen ${w}`) : ["staat niet in de catalogus"];
    meld(mis.length === 0, `${naam}: ${Object.entries(waarden).map(([k, w]) => `${k} ${w}`).join(", ")}`, mis.join("; "));
  }
  // De kleine tabel van de staalmodules: dezelfde profielen, binnen de afronding van de tabellen.
  const mis = [];
  for (const r of core.I_TABEL) {
    const p = bij(r[1]);
    if (!p) { mis.push(`${r[1]} ontbreekt`); continue; }
    const paren = [["A", p.A / 1e2, r[7]], ["I_y", p.Iy / 1e4, r[8]], ["W_el,y", p.Wely / 1e3, r[9]], ["W_pl,y", p.Wply / 1e3, r[10]], ["I_z", p.Iz / 1e4, r[13]], ["I_t", p.It / 1e4, r[17]]];
    for (const [wat, c, t] of paren) if (!binnen(c, t, 0.006)) mis.push(`${r[1]} ${wat}: ${c} tegen ${t}`);
    if (p.h !== r[2] || p.b !== r[3] || p.tw !== r[4] || p.tf !== r[5] || p.r !== r[6]) mis.push(`${r[1]}: andere maten`);
  }
  meld(mis.length === 0, `de ${core.I_TABEL.length} profielen van de kleine tabel: dezelfde maten, en A, I_y, W_y, I_z en I_t binnen 0,6 %`, mis.slice(0, 8).join("; "));
}

// ── 4. Het gebruik in een blad ──────────────────────────────────────────────
console.log("\n4. Het gebruik in een blad");
{
  const reken = (bron) => {
    const uit = {};
    const loop = (lijst) => {
      for (const n of lijst) {
        if (n.type === "assignment") uit[n.name] = n;
        if (Array.isArray(n.children)) loop(n.children);
      }
    };
    loop(core.evaluate(core.parse(bron), {}));
    return uit;
  };
  const u = reken([
    'I_y = profiel("HEA 340"; "I_y") to cm^4',
    'W = profiel("hea340"; "W_pl,y") to cm^3',
    'i = profiel("HEA 340"; "i_y")',
    'I = profiel("HEA 340"; "Iy") to cm^4',
    'k = profiel("HEA 340"; "knik_z")',
    's = profiel("RHS 200x100x8"; "soort_nr")',
    'x = profiel("HEA 999"; "A")',
    'y = profiel("HEA 340"; "Q")',
  ].join("\n"));
  meld(binnen(u.I_y?.waarde, 27690, 1e-9) && /cm\^4/.test(u.I_y?.unit ?? ""), 'profiel("HEA 340"; "I_y") = 27690 cm⁴', JSON.stringify(u.I_y));
  meld(binnen(u.W?.waarde, 1850, 1e-9), "de naam zonder spatie en in kleine letters, en W_pl,y met een komma", JSON.stringify(u.W));
  meld(binnen(u.i?.waarde, 144.019, 1e-6) && u.i?.unit === "mm" && binnen(u.I?.waarde, 27690, 1e-9), "i_y is de traagheidsstraal (144,0 mm), I_y en Iy het traagheidsmoment", `${u.i?.result} ${u.I?.result}`);
  meld(u.k?.result === "c" && u.s?.waarde === 3, "de knikkromme is tekst, de soort een nummer (koker = 3)", `${u.k?.result} ${u.s?.result}`);
  meld(/geen profiel HEA 999/.test(u.x?.result ?? "") && /IPE/.test(u.x?.result ?? ""), "een onbekend profiel is een fout, met de reeksen die er zijn", u.x?.result);
  meld(/geen grootheid Q/.test(u.y?.result ?? ""), "een onbekende grootheid ook", u.y?.result);

  // In een staafwerk: een profiel dat er al was houdt zijn getallen, een nieuw komt uit de catalogus.
  const oud = core.staafProfiel("HEA200");
  const regel = core.I_TABEL.find((r) => r[1] === "HEA 200");
  meld(oud?.Iy === regel[8] * 1e4 && oud.A === regel[7] * 1e2, "staafProfiel(HEA200): de getallen van de kleine tabel, zoals voorheen", JSON.stringify(oud));
  const nieuw = core.staafProfiel("hea340");
  meld(nieuw?.A === 13350 && nieuw.Iy === 276900000 && nieuw.Iz === 74400000 && nieuw.It === 1270000, "staafProfiel(hea340): A, I_y, I_z en I_t uit de catalogus", JSON.stringify(nieuw));
  const model = (profiel) => {
    const nodes = core.evaluate(core.parse(["@fem ligger", `  doorsnede ${profiel}`, "  knoop A: 0; 0", "  knoop B: 6 m; 0", "  staaf A; B", "  steun A; scharnier", "  steun B; rol", "  lijnlast s1; 10 kN/m", "@end"].join("\n")), {}, {}, { toetsModus: "vragen" });
    return nodes.find((n) => n.type === "fem");
  };
  for (const [profiel, A, Iy] of [["HEA340", 13350e-6, 276900000e-12], ["RHS 200x100x8", 4475.33e-6, 22336000e-12], ["CHS 219.1x10", 6569.07e-6, 35984400e-12]]) {
    const f = model(profiel);
    const d = f?.verzoeken?.[0]?.bewaar?.doorsneden?.[0] ?? f?.verzoek?.bewaar?.doorsneden?.[0];
    meld(!!d && binnen(d.A, A, 1e-9) && binnen(d.Iy, Iy, 1e-9), `@fem: doorsnede ${profiel} rekent met A en I_y van de catalogus`, f ? `${f.status} ${f.melding ?? ""} ${JSON.stringify(d)}` : "geen blok");
  }
  const fout = model("HEA345");
  meld(fout?.status === "fout" && /HEA345/.test(fout.melding ?? "") && /IPE300/.test(fout.melding ?? ""), "@fem: een profiel dat niet bestaat is een fout", fout?.melding);

  // De tekening: een gesloten pad per omtrek, en bij een koker en een buis een tweede voor de holte.
  const paden = Object.fromEntries(["HEA 200", "UNP 200", "RHS 200x100x8", "CHS 219.1x10", "L 100x100x10", "RD 30", "Strip 100x10"].map((n) => [n, core.profielOmtrek(bij(n), 100, 100, 0.5)]));
  const delen = (d) => (d.match(/Z/g) ?? []).length;
  meld(Object.values(paden).every((d) => /^M[-\d. ]+/.test(d) && !/NaN/.test(d)), "profiel_svg geeft voor elke soort een pad zonder NaN");
  meld(delen(paden["HEA 200"]) === 1 && delen(paden["RHS 200x100x8"]) === 2 && delen(paden["CHS 219.1x10"]) === 2, "een koker en een buis hebben een tweede omtrek voor de holte");
  // HEA 200 op schaal 0,5 om (100, 100): de flens loopt van x = 50 tot 150, de hoogte van y = 52,5 tot 147,5.
  const getallen = paden["HEA 200"].replace(/A[^A-Z]*?(?=[\d.-]+ [\d.-]+(?: [LMZA]|$))/g, " ").match(/-?\d+(\.\d+)?/g).map(Number);
  meld(paden["HEA 200"].startsWith("M50 52.5 L150 52.5") && Math.max(...getallen) <= 150, "HEA 200 op schaal 0,5: de bovenflens van (50; 52,5) tot (150; 52,5)", paden["HEA 200"].slice(0, 60));
}

// ── 5. Zoeken in de profieltabel ────────────────────────────────────────────
console.log("\n5. Zoeken in de profieltabel");
{
  const namen = (zoek, reeks = "") => filterProfielen(alle, zoek, reeks).map((p) => p.naam);
  meld(namen("hea 2").join() === "HEA 200,HEA 220,HEA 240,HEA 260,HEA 280", "hea 2 vindt HEA 200 tot en met HEA 280", namen("hea 2").join());
  meld(namen("200×100").length > 0 && namen("200×100").join() === namen("200x100").join() && namen("200x100").every((n) => /200x100/.test(n)), "200×100 en 200x100 vinden dezelfde kokers");
  meld(namen("219,1").join() === namen("219.1").join() && namen("219.1").length > 0, "een komma telt als een punt");
  meld(namen("", "IPE").length === alle.filter((p) => p.reeks === "IPE").length && namen("", "").length === alle.length, "zonder zoektekst: de hele reeks, of alles");
  meld(namen("xyz").length === 0, "een zoektekst zonder treffer geeft een lege lijst");
  meld(profielUitInvoer('"HEA 200"') === "HEA 200" && profielUitInvoer(" \"IPE 300\" ") === "IPE 300" && profielUitInvoer("12") === null && profielUitInvoer(undefined) === null, "het profiel uit het invoerveld: de tekst tussen de aanhalingstekens");
}

console.log(fouten === 0 ? "\nAlle controles geslaagd." : `\n${fouten} controle(s) gezakt.`);
process.exit(fouten === 0 ? 0 : 1);
