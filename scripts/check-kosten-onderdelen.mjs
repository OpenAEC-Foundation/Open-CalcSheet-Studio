/**
 * Controle van de begroting in de modules: de tweepaalspoer, de poer op drie of vier
 * palen, de vloer op palen en de balklaag hebben elk een blok `@kosten` met hoeveelheden
 * uit hun eigen invoer. Het blok zelf (lezen, rekenen, weergave) staat in check-kosten-blok.mjs,
 * het optimaliseren op een doel in check-varianten.mjs.
 *
 * Alle gevallen zijn fictief en met de hand uitgewerkt, in het commentaar bij het geval.
 * Een verwachting alleen aanpassen met een handberekening die de nieuwe waarde aantoont.
 *
 *   1. Tweepaalspoer: beton, wapening per staafsoort, bekisting; ondergrond en staafvorm.
 *   2. Poer op vier en op drie palen.
 *   3. Vloer op palen, per m² vloer: zonder en met ponskop en stroken; nog niet gerekend.
 *   4. Optimaliseren: het totaal is het doel, de goedkoopste poer die voldoet wint.
 *   5. Een eigen post in het blok: het blad rekent hem mee en blijft bij zijn module.
 *   6. Engels: de posten en de naam van de begroting.
 *   7. Balklaag, per m² vloer: hout, plaat, oplegging en arbeid; een andere h.o.h., andere
 *      schema's, een ligger per stuk, en optimaliseren op profiel en h.o.h. samen.
 *
 * Draaien:  node scripts/check-kosten-onderdelen.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parse, evaluate, evaluateMetScope, render } from "../packages/core/dist/index.js";
import { laadTemplate } from "./lib/refcheck.mjs";

const { leesResultaat, leesGetallen } = await import("../packages/desktop/src/components/calc/bladLezen.ts");
const { bronVoorUitvoer } = await import("../packages/desktop/src/templates/vertalingen.ts");
const { heeftEigenCode, isVerouderd, rekenversie } = await import("../packages/desktop/src/components/calc/bladVersie.ts");
const { rekenVariant, rooster, zoekLaagste } = await import("../packages/desktop/src/rekenen/varianten.ts");

const hier = dirname(fileURLToPath(import.meta.url));
const SCOPE = { CC: 2, RC: 2, K_FI: 1, DesignLife: 50, rekenwijze: 1 };
const TWEE = laadTemplate("tweepaalspoer.ts");
const MEER = laadTemplate("meerpaalspoer.ts");
const BALK = laadTemplate("balklaag.ts");
const VLOER = readFileSync(join(hier, "../packages/desktop/src/templates/vloer-op-palen.cpd"), "utf8").replace(/\r\n/g, "\n");

let fouten = 0;
let getest = 0;
const meld = (ok, wat, detail = "") => {
  getest++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK    " : "FOUT  "} ${wat}${ok || !detail ? "" : ` — ${detail}`}`);
};
const json = (x) => JSON.stringify(x);

function doorreken(bron, waarden = {}) {
  const nodes = evaluate(parse(bron), waarden, SCOPE);
  const tekst = render(nodes).replace(/<annotation[\s\S]*?<\/annotation>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  return { uit: leesGetallen(nodes), tekst, r: leesResultaat(nodes, "x") };
}
/** Vergelijkt uitkomsten met de handberekening; bedragen op de cent, de rest op 0,05 %. */
function toets(r, verwacht) {
  for (const [naam, doel] of Object.entries(verwacht)) {
    const ons = r.uit[naam];
    const tol = /^K(_\d+)?$/.test(naam) ? 0.0051 : 5e-4 * Math.max(Math.abs(doel), 1e-9);
    meld(ons !== undefined && Math.abs(ons - doel) <= tol, `${naam.padEnd(6)} blad ${String(ons === undefined ? "—" : Number(ons.toPrecision(7))).padStart(10)}   hand ${doel}`);
  }
}
const zonderFout = (r, wat) => {
  const signaal = ["Error", "Undefined symbol", "NaN", "NIET GEREKEND", "niet gedefinieerd"].find((s) => r.tekst.includes(s));
  meld(!signaal, `${wat}: geen foutmelding`, signaal ? r.tekst.slice(Math.max(0, r.tekst.indexOf(signaal) - 80), r.tekst.indexOf(signaal) + 80) : "");
};

// ── 1. Tweepaalspoer ────────────────────────────────────────────────────────
console.log("\n1. Tweepaalspoer 2100×580×900, 6Ø25 omgebogen, beugels Ø12-100 met 4 sneden");
const RC1 = {
  l_poer: "2100", b_poer: "580", h_poer: "900", a_hoh: "1400", e_p: "50", t_in: "50",
  paalvorm: "1", p_x: "350", p_y: "350", kolomvorm: "1", c_x: "400", c_y: "400",
  betonklasse: "30", betonstaal: "2", milieu: "2", ondergrond: "1", d_g: "16", c_o: "60", c_z: "40",
  n_t: "6", d_t: "25", s_t: "70", lagen: "1", vorm_t: "2", l_op: "600", D_m: "125",
  d_s: "12", s_s: "100", n_s: "4", n_z: "5", d_z: "12", n_b: "3", d_b: "12", n_hp: "2", d_hp: "12", n_dw: "3", d_dw: "16",
  F_Ed: "1800", F_fr: "1200", dwars: "1",
};
{
  // Prijzen: beton 160 per m³, wapening 1,80 per kg, bekisting 45 per m², toeslag 10 %.
  // Beton: 2,1·0,58·0,9 = 1,0962 m³ → 175,39.
  // Bekisting, op een werkvloer: 2·(2,1 + 0,58)·0,9 = 4,824 m² → 217,08.
  // Wapening. Lengten: langs 2100 − 2·40 = 2020; dwars 580 − 80 = 500; hoog 900 − 60 − 40 = 800.
  //   Ø25: 490,87 mm²; Ø12: 113,10 mm²; Ø16: 201,06 mm².
  //   trekband     6·(2020 + 2·600)·490,87            =  9 483 668 mm³
  //   beugels      n = ⌊(2100 − 80 − 12)/100⌋ + 1 = 21; 21·4·(500 + 800)·113,10 = 12 350 231
  //   zij en boven (2·5 + 3)·113,10·2020              =  2 969 937
  //   haarspelden  band (6 − 1)·70 + 25 = 375; 2·2·(2·800 + 375)·113,10 = 893 469
  //   dwarsstaven  4·3·500·201,06                     =  1 206 372
  //   samen 26 903 677 mm³ → 211,19 kg; met 10 % 232,31 kg → 418,16.
  // Totaal 175,39 + 418,16 + 217,08 = 810,63.
  const r = doorreken(TWEE, RC1);
  zonderFout(r, "het voorbeeld");
  toets(r, { m_wap: 232.31, K_1: 175.39, K_2: 418.16, K_3: 217.08, K: 810.63 });
  meld(r.r.voldoet === true, "de poer voldoet, met de begroting eronder", json(r.r));
  meld(r.tekst.includes("8. Kosten") && r.tekst.includes("Bekisting van de zijkanten"), "het blad heeft de sectie Kosten met de drie posten");

  // Direct op en tegen de grond: geen bekisting. 175,39 + 418,16 = 593,55.
  const grond = doorreken(TWEE, { ...RC1, ondergrond: "2" });
  toets(grond, { K_3: 0, K: 593.55 });

  // Rechte staven: de trekband 6·2020·490,87 = 5 949 376; samen 23 369 385 mm³ → 183,45 kg,
  // met 10 % 201,79 kg → 363,23. Totaal 175,39 + 363,23 + 217,08 = 755,70.
  const recht = doorreken(TWEE, { ...RC1, vorm_t: "1" });
  toets(recht, { m_wap: 201.79, K_2: 363.23, K: 755.70 });

  // Andere prijzen en geen toeslag: 1,0962·200 = 219,24; 211,19·2 = 422,39; 4,824·50 = 241,20.
  const prijs = doorreken(TWEE, { ...RC1, P_bet: "200", P_wap: "2", P_bek: "50", f_wap: "0" });
  toets(prijs, { m_wap: 211.19, K_1: 219.24, K_2: 422.39, K_3: 241.2, K: 882.83 });
}

// ── 2. Poer op drie of vier palen ───────────────────────────────────────────
console.log("\n2. Poer op vier palen 1700×1700×900, en op drie palen (a = 1200, rand 400)");
{
  // Vier palen, de beginwaarden van het blad: 5Ø20 per band, opgebogen 500, net Ø12-150, 3 randbeugels Ø12.
  // Beton: 1,7·1,7·0,9 = 2,601 m³ → 416,16. Bekisting: 4·1,7·0,9 = 6,12 m² → 275,40.
  // Wapening: banden 2 in x en 2 in y, elk 1700 − 80 + 1000 = 2620: 5·10 480·314,16 = 16 461 945 mm³
  //   net       2·2 890 000/150·113,10                = 4 358 005
  //   randbeugels 3·(6800 − 8·40)·113,10              = 2 198 610
  //   samen 23 018 560 mm³ → 180,70 kg; met 10 % 198,77 kg → 357,78.
  // Totaal 416,16 + 357,78 + 275,40 = 1049,34.
  const vier = doorreken(MEER, { horiz: "1" });
  zonderFout(vier, "vier palen");
  toets(vier, { m_wap: 198.77, K_1: 416.16, K_2: 357.78, K_3: 275.4, K: 1049.34 });
  meld(vier.tekst.includes("9. Kosten"), "het blad heeft de sectie Kosten");

  // Drie palen: de zijde van de grote driehoek L = 2√3·(1200/(2√3) + 400) = 2585,64 mm.
  // Grondvlak: √3/4·L² − √3·400² = 2 894 923 − 277 128 = 2 617 795 mm². Beton 2,35602 m³ → 376,96.
  // Omtrek: 3·L − 2√3·400 = 7756,92 − 1385,64 = 6371,28 mm. Bekisting 5,7342 m² → 258,04.
  // Wapening: 3 banden van 1200 + 800 − 80 + 1000 = 2920: 5·8760·314,16 = 13 760 176 mm³
  //   net       2·2 617 795/150·113,10                = 3 947 523
  //   randbeugels 3·(6371,28 − 320)·113,10            = 2 053 165
  //   samen 19 760 864 mm³ → 155,12 kg; met 10 % 170,64 kg → 307,14.
  // Totaal 376,96 + 307,14 + 258,04 = 942,14.
  const drie = doorreken(MEER, { n_p: "3", horiz: "1" });
  zonderFout(drie, "drie palen");
  toets(drie, { m_wap: 170.64, K_1: 376.96, K_2: 307.14, K_3: 258.04, K: 942.14 });

  // Zonder net en zonder randbeugels, direct op de grond: alleen de banden.
  // 16 461 945 mm³ → 129,23 kg; met 10 % 142,15 kg → 255,87. Totaal 416,16 + 255,87 = 672,03.
  const kaal = doorreken(MEER, { horiz: "1", d_n: "0", n_z: "0", ondergrond: "2" });
  toets(kaal, { m_wap: 142.15, K_2: 255.87, K_3: 0, K: 672.03 });
}

// ── 3. Vloer op palen ───────────────────────────────────────────────────────
console.log("\n3. Vloer op palen, per m² vloer: veld 3,6×3,6 m, dik 250, netten Ø12-150 en Ø10-150, bijleg Ø12-150 over 1,8 m");
{
  // De vloer rekent met Open FEM Studio. Hier staat de sectie Kosten los, met de namen
  // die zij uit het blad gebruikt als gegeven; dat die namen in het blad bestaan, staat eronder.
  const begin = VLOER.indexOf("\n# Kosten\n");
  meld(begin > 0 && VLOER.indexOf("# Samenvatting") < begin, "de sectie Kosten staat in het blad, na de samenvatting");
  // De prijzen per meter staan bij de paalreactie: de keuze uit het funderingsadvies rekent er ook mee.
  const prijzen = VLOER.slice(VLOER.indexOf("\ni_08 = "), VLOER.indexOf("\n#show", VLOER.indexOf("\np_pm(d) = ")));
  const sectie = `${prijzen}\n${VLOER.slice(begin, VLOER.indexOf("\n'<a id=\"vop-ifc\""))}\n`;
  const gegeven = (extra = {}) => Object.entries({
    gerekend: "1", L_x: "3.6 m", L_y: "3.6 m", h: "250 mm", kop: "0", st_x: "0", st_y: "0",
    b_k: "1000 mm", t_k: "400 mm", b_s: "800 mm", t_s: "350 mm",
    "ø_o": "12 mm", s_o: "150 mm", "ø_b": "10 mm", s_b: "150 mm", "ø_bb": "12 mm", s_bb: "150 mm", "ø_bs": "16 mm", s_bs: "150 mm",
    l_bx: "1.8 m", l_by: "1.8 m", R_paal: "900 kN", b_p: "290", paaltype: "1", d_pl: "0", ger_opt: "0", adv_goed: "1",
    betonklasse: "25", ponskop: "0", c_nom: "30 mm", t_bw: "8 mm", ponswap: "0", n_rr: "16", n_p1: "3", n_r: "3", B_x: "14.4 m", B_y: "14.4 m", q_Ed: "10 kN/m^2", ...extra,
  }).map(([n, w]) => `${n} = ${w}`).join("\n") + "\n";
  const voor = VLOER.slice(0, begin);
  const mist = ["gerekend", "L_x", "L_y", "h", "kop", "st_x", "st_y", "b_k", "t_k", "b_s", "t_s", "ø_o", "s_o", "ø_b", "s_b", "ø_bb", "s_bb", "ø_bs", "s_bs", "l_bx", "l_by", "R_paal", "b_p", "d_pl", "ger_opt", "adv_goed", "c_nom", "t_bw", "n_r", "B_x", "B_y", "q_Ed"]
    .filter((n) => !new RegExp(`^\\s*${n} = `, "m").test(voor));
  meld(mist.length === 0, "elke naam die de sectie gebruikt, krijgt eerder in het blad een waarde", mist.join(", "));
  meld(/^@select paaltype /m.test(voor), "het paaltype is eerder in het blad te kiezen");

  // Staal per m², als dikte: net onder 2·113,10/150 = 1,5080 mm; net boven 2·78,54/150 = 1,0472 mm;
  // bijleg boven 113,10/150·(1800·1800 + 1800·1800)/(3600·3600) = 0,3770 mm; samen 2,9322 mm.
  // 2,9322e-3 m³·7850 = 23,017 kg; met 10 % 25,319 kg, à 1,10 → 27,85; vlechten 0,01 uur per kg à 55 → 13,93.
  // Beton 0,25 m³ à 165 → 41,25. Storten en afwerken 0,2 uur → 11,00.
  // Paal: 900 kN → schacht 290: kopen 22,8 en heien 7,5 = 30,3 €/m in 2008, maal 1,73 = 52,419 · 18 m = 943,54, plus uitzetten
  // 17,50 · 1,73 = 30,28 → 973,82 per paal; 1/12,96 = 0,07716 st → 75,14.
  // De stelling: 18 m is langer dan 17, dus 40 ton: 3200 · 1,73 = 5536 over 1000 m² → 5,54. De kop snellen, 1 uur → 4,24.
  // Totaal 41,25 + 11,00 + 27,85 + 13,93 + 75,14 + 5,54 + 4,24 = 178,95.
  const vlak = doorreken(gegeven() + sectie);
  zonderFout(vlak, "de vlakke vloer");
  toets(vlak, { m_wap: 25.319, b_p: 290, P_paal: 973.82, P_st: 5536, K_1: 41.25, K_2: 11, K_3: 27.85, K_4: 13.93, K_5: 75.14, K_6: 5.54, K_7: 4.24, K_8: 0, K_9: 0, K_10: 0, K_11: 0, K_12: 0, K: 178.95 });
  // C20/25 is een stap van 5 per m³ goedkoper: 0,25·160 = 40,00; C30/37 twee stappen duurder: 0,25·175 = 43,75.
  toets(doorreken(gegeven({ betonklasse: "20" }) + sectie), { K_1: 40, K: 177.70 });
  toets(doorreken(gegeven({ betonklasse: "30" }) + sectie), { K_1: 43.75, K: 181.45 });

  // Met een ponskop 1000×1000 dik 400 en stroken 800 breed dik 350 in x en y, bijleg Ø16-150:
  // stroken 0,8·0,1·(3,6 + 3,6) = 0,576 m³; beton 0,25 + 0,576/12,96 = 0,29444 m³ → 48,58.
  // bijleg onder 201,06/150·800·7200/12,96e6 = 0,5957 mm; staal 3,5279 mm → 27,694 kg, met 10 % 30,463 kg → 33,51 en 16,75.
  // De kop, per stuk: 1·1·0,15 = 0,150 m³ beton; net van U-staven 2·floor((500 − 30)/150) + 1 = 7 staven van
  // 2·940 − 24 + 4·(400 − 60 − 20 − 12) = 3088 mm Ø12: 19,191 kg, met 10 % 21,110 kg; put 0,15·1,15² = 0,19838 m³;
  // rand 4·1·0,15 = 0,60 m²; uren 0,6·0,19838 + 0,6·0,60 + 0,01·21,110 = 0,69013.
  // Per m² (gedeeld door 12,96): 1,91 + 1,79 + 0,38 + 0,83 + 2,93.
  // Totaal 48,58 + 11,00 + 33,51 + 16,75 + 75,14 + 5,54 + 4,24 + 7,84 = 202,60.
  const dik = doorreken(gegeven({ kop: "1", ponskop: "1", st_x: "1", st_y: "1" }) + sectie);
  toets(dik, { m_wap: 30.463, u_kop: 0.69013, K_1: 48.58, K_3: 33.51, K_4: 16.75, K_8: 1.91, K_9: 1.79, K_10: 0.38, K_11: 0.83, K_12: 2.93, K_13: 0, K: 202.60 });
  // Beton: 0,29444 m strook en vloer plus 0,15/12,96 = 0,01157 kop; staal: 30,463 + 21,110/12,96.
  toets(dik, { V_b: 0.30602, M_w: 32.092 });

  // Een ponskop die dunner is dan de vloer voegt niets toe.
  const dun = doorreken(gegeven({ kop: "1", ponskop: "1", t_k: "200 mm" }) + sectie);
  toets(dun, { K_1: 41.25, K: 178.95 });

  // Met deuvelrails: 16 rails met 3 deuvels = 48 per paal à 6 → 288/12,96 = 22,22 per m².
  toets(doorreken(gegeven({ ponswap: "1" }) + sectie), { K_13: 22.22, K: 201.17 });

  // Een groter veld vraagt minder palen, maar een zwaardere: 4,2×4,2 m met 1200 kN → schacht 320, 34,7·1,73·18 + 30,28 = 1110,83 per paal;
  // 1/17,64 = 0,05669 st → 62,97, de stelling 5,54, snellen 3,12.
  // Bijleg 113,10/150·(2100·1800·2)/(4200·4200) = 0,3231 mm; staal 2,8783 mm → 24,854 kg → 27,34 en 13,67.
  // Totaal 41,25 + 11,00 + 27,34 + 13,67 + 62,97 + 5,54 + 3,12 = 164,89 (onafgerond opgeteld).
  const groot = doorreken(gegeven({ L_x: "4.2 m", L_y: "4.2 m", R_paal: "1200 kN", b_p: "320" }) + sectie);
  toets(groot, { b_p: 320, P_paal: 1110.83, K_3: 27.34, K_4: 13.67, K_5: 62.97, K_6: 5.54, K_7: 3.12, K: 164.89 });

  // De ondergrens vóór het rekenmodel is nooit hoger dan de begroting: beton, uren, de netten (20,06 van de 23,02 kg) en de palen.
  // 0,0025552·7850·1,1 = 22,064 kg → 24,27 + 12,14; zonder paalkern telt de paal zelf niet mee, wel de lichtste stelling: 1600·1,73/1000 = 2,77.
  // 41,25 + 11,00 + 24,27 + 12,14 + 4,24 + 2,77 = 95,67; zonder staal 59,26.
  const onder = (extra) => evaluateMetScope(parse(gegeven(extra) + sectie), {}, SCOPE).scope;
  const voorAf = onder({ gerekend: "0" });
  toets({ uit: voorAf }, { K_ogr: 95.67, K_buiten_ogr: 59.26 });
  // Minste beton ligt vooraf vast (0,25 m³); minste wapening kent alleen de netten; CO₂ is 0,25·222 = 55,5 plus 22,064·0,64.
  toets({ uit: voorAf }, { V_b_ogr: 0.25, V_b_buiten_ogr: 0.25, M_w_ogr: 22.064, M_w_buiten_ogr: 0, CO2_buiten_ogr: 55.5, CO2_ogr: 69.62 });
  toets(vlak, { V_b: 0.25 });
  // Met een ponskop hangt ook het net onderin de kop van de wapening af: dat hoort niet in de buitenste ondergrens.
  {
    const kop = (o) => onder({ gerekend: "0", kop: "1", ponskop: "1", "ø_o": o });
    meld(Math.abs(kop("10 mm").K_buiten_ogr - kop("20 mm").K_buiten_ogr) < 1e-6 && Math.abs(kop("10 mm").CO2_buiten_ogr - kop("20 mm").CO2_buiten_ogr) < 1e-6, "de buitenste ondergrens is bij elke wapening gelijk");
  }
  meld(onder({}).K_ogr <= vlak.uit.K + 0.005 && voorAf.K_ogr < vlak.uit.K, "de ondergrens ligt onder de begroting");

  // De schacht volgt de paalbelasting: op de grens nog de lichtere paal, erboven de zwaardere; boven 2500 kN een melding.
  // De keuze staat bij de paalreactie (R_sch, b_auto en b_p): die regels uit het blad, met een paalreactie.
  const keuze = [/^R_sch\(b\) = .*$/m, /^b_auto = .*$/m, /^b_p = if\(paal ≡ 0; b_auto; paal\).*$/m].map((re) => (VLOER.match(re) ?? [""])[0].replace(/'.*$/, "")).join("\n");
  const schacht = (kN) => {
    const r = doorreken(`R_paal = ${kN} kN\npaal = 0\n${keuze}\n`);
    const k = doorreken(gegeven({ R_paal: `${kN} kN`, b_p: String(r.uit.b_p) }) + sectie);
    return { uit: { b_p: r.uit.b_p }, tekst: k.tekst };
  };
  meld(JSON.stringify([550, 551, 1000, 1951, 2400].map((kN) => schacht(kN).uit.b_p)) === "[220,250,290,450,450]", "de schacht bij 550, 551, 1000, 1951 en 2400 kN");
  meld(schacht(2600).tekst.includes("groter dan een prefab paal van 450 mm draagt") && !schacht(2400).tekst.includes("groter dan een prefab paal"), "boven 2500 kN staat erbij dat de prefab paal het niet draagt");

  // Een paal die in de grond gevormd wordt: de prijs per meter naar type en diameter, de melding met de grootste van de lijst.
  // Vibropaal Ø406: 40,5 €/m → (40,5·18 + 17,5 + 12)·1,73 = 1312,21; schroefpaal Ø450: (60,6·18 + 29,5 + 160)·1,73 = 2214,92,
  // met de schroefpunt; avegaar Ø600: (77,5·18 + 29,5)·1,73 = 2464,39.
  const ander = (type, d, extra = {}) => doorreken(gegeven({ paaltype: String(type), d_pl: String(d), R_plmax: "3000 kN", p_naam: '"paal"', ...extra }) + sectie);
  toets(ander(2, 406), { P_paal: 1312.21, P_st: 8650 });
  toets(ander(3, 450), { P_paal: 2214.92, P_st: 12975 });
  toets(ander(4, 600), { P_paal: 2464.39, P_st: 9082.5 });
  // HSP Ø180: (17·18 + 29,5)·1,73 = 580,42; stalen buis Ø273: ((70 + 41)·18 + 17,5)·1,73 = 3486,82; hout Ø200: (11,5·18 + 17,5 + 60)·1,73 = 492,19.
  toets(ander(5, 180), { P_paal: 580.42 });
  toets(ander(6, 273), { P_paal: 3486.82 });
  toets(ander(7, 200), { P_paal: 492.19 });

  // CO₂ per m²: beton 0,25·222 = 55,50; staal 25,319·0,64 = 16,20; de paal 0,29²·470·18/12,96 = 54,90; samen 126,60 kg.
  toets(vlak, { E_bt: 55.5, E_wp: 16.2, E_pl: 54.90, CO2: 126.60 });
  // Hout Ø200: 0,031416·183 = 5,749 kg/m over 18 - 2,5 m, plus 65 voor de opzetter: 154,11 kg per paal → 11,89.
  toets(ander(7, 200), { E_pl: 11.89 });
  toets(ander(2, 406, {}), { E_pl: 50.24 });
  // Schroefpaal Ø450: 0,15904 m²·(1,1·222 + 55·0,64) = 44,436 kg/m → 61,72; vibro Ø406 50,24.
  toets(ander(3, 450), { E_pl: 61.72 });
  // Stalen buis Ø273·8: 52,28 kg/m à 2,49 en 0,05188 m³ beton à 222 → 141,70 kg/m → 196,81.
  toets(ander(6, 273), { E_pl: 196.8 });
  const teZwaar = doorreken(gegeven({ paaltype: "2", d_pl: "610", R_paal: "3100 kN", R_plmax: "3000 kN", p_naam: '"vibropaal"' }) + sectie);
  meld(teZwaar.tekst.includes("groter dan de schacht van de grootste") && !teZwaar.tekst.includes("prefab paal van 450"), "een vibropaal boven de grootste uit de lijst: de melding van zijn eigen type");

  // De schacht van een paal die in de grond gevormd wordt: de kleinste uit de lijst die de reactie draagt.
  // Ø406: d_ef 0,95·406 = 385,7 mm, A = 0,11684 m², f = 0,8·25/1,65 = 12,121 N/mm² → 1416 kN; Ø356: 336 mm → 1075 kN.
  const rond = "t_bw = 8 mm\nhoutklasse = 24\n" + VLOER.slice(VLOER.indexOf("\nd_ef(d) = "), VLOER.indexOf("\nR_plmax = ")).split("\n").filter((r) => r && !r.startsWith("'")).join("\n");
  const kiesRond = (kN, type = 2) => doorreken(
    [`R_paal = ${kN} kN`, `paaltype = ${type}`, "paal = 0", "paal_v = 0", "paal_s = 0", "paal_a = 0", "paal_h = 0", "paal_b = 0", "paal_ho = 0", "R_sch(b) = 0 kN", "b_p = 0", rond, ""].join("\n"),
  ).uit;
  meld(JSON.stringify([1000, 1100, 1416, 1417, 5000].map((kN) => kiesRond(kN).d_pl)) === "[356,406,406,457,610]", "vibropaal: de buis bij 1000, 1100, 1416, 1417 en 5000 kN", JSON.stringify([1000, 1100, 1416, 1417, 5000].map((kN) => kiesRond(kN))));
  meld(kiesRond(1416).R_pl > 1415 && kiesRond(1416).R_pl < 1417, "Ø406: de schacht draagt 1416 kN", String(kiesRond(1416).R_pl));

  // De paallengte uit het funderingsadvies: 290 van 17,5 m, 52,419·17,5 + 30,28 = 947,61; niet opgehaald: geen begroting.
  toets(doorreken(gegeven({ ger_opt: "1", L_adv: "17.5 m" }) + sectie), { P_paal: 947.61 });
  meld(doorreken(gegeven({ adv_goed: "0" }) + sectie).uit.K === undefined, "het funderingsadvies niet opgehaald: geen begroting");

  const zonder = doorreken(gegeven({ gerekend: "0" }) + sectie);
  meld(zonder.uit.K === undefined && zonder.tekst.includes("De begroting volgt zodra de vloer gerekend is"), "nog niet gerekend: geen begroting, wel de reden");
  const heel = doorreken(VLOER);
  meld(heel.uit.K === undefined && heel.tekst.includes("De begroting volgt zodra de vloer gerekend is") && heel.r.nietGetoetst === true,
    "het hele blad zonder antwoord van het rekenmodel: niet getoetst en geen begroting", json(heel.r));
}

// ── 4. Optimaliseren ────────────────────────────────────────────────────────
console.log("\n4. Optimaliseren op het totaal van de begroting");
{
  const beoordeel = async (waarden) => {
    const u = rekenVariant(TWEE, { ...RC1, ...waarden }, SCOPE, "Tweepaalspoer");
    return u.fout ? null : { resultaat: u.resultaat, getallen: u.getallen };
  };
  const hoogten = ["600", "700", "800", "900", "1000", "1100"];
  const per = [];
  for (const h of hoogten) {
    const u = await beoordeel({ h_poer: h });
    per.push({ h, voldoet: u?.resultaat.voldoet === true, K: u?.getallen.K });
  }
  console.log("     " + per.map((p) => `h = ${p.h}: ${p.voldoet ? "voldoet" : "voldoet niet"}, ${p.K ?? "—"}`).join("; "));
  const goed = per.filter((p) => p.voldoet && Number.isFinite(p.K));
  meld(goed.length >= 2 && goed.length < per.length, "een deel van de hoogten voldoet, een deel niet");
  const goedkoopst = goed.reduce((a, b) => (b.K < a.K ? b : a));
  const uit = await zoekLaagste(rooster({ veld: "h_poer", waarden: hoogten }), beoordeel, 1, "K");
  meld(uit.waarden?.h_poer === goedkoopst.h && Math.abs(uit.doel - goedkoopst.K) < 0.005, `het doel K: de goedkoopste poer die voldoet is h = ${goedkoopst.h} (${goedkoopst.K})`, json(uit));
  // Een hogere poer kost meer beton, bekisting en beugel: de goedkoopste die voldoet is hier de laagste die voldoet.
  meld(goedkoopst.h === goed[0].h, "en dat is de laagste poer die voldoet");
  meld(per.every((p) => p.voldoet || !goed.some((g) => g.h === p.h)) && !per.some((p) => !p.voldoet && p.h === uit.waarden?.h_poer), "een goedkopere poer die niet voldoet, wint niet");
  // h = 900 uit de handberekening hierboven: 810,63.
  meld(Math.abs(per.find((p) => p.h === "900").K - 810.63) < 0.005, "h = 900 is de poer uit de handberekening: 810,63");

  // Twee velden: de hoogte en de staafdiameter van de trekband.
  const twee = await zoekLaagste(rooster({ veld: "h_poer", waarden: ["800", "900", "1000"] }, { veld: "d_t", waarden: ["20", "25", "32"] }), beoordeel, 1, "K");
  const alle = [];
  for (const w of rooster({ veld: "h_poer", waarden: ["800", "900", "1000"] }, { veld: "d_t", waarden: ["20", "25", "32"] })) {
    const u = await beoordeel(w);
    if (u?.resultaat.voldoet === true) alle.push({ w, K: u.getallen.K });
  }
  const laagste = alle.reduce((a, b) => (b.K < a.K ? b : a), alle[0]);
  meld(alle.length > 0 && json(twee.waarden) === json(laagste.w) && Math.abs(twee.doel - laagste.K) < 0.005, `twee velden: ${json(laagste?.w)} met ${laagste?.K}`, json(twee));
}

// ── 5. Een eigen post ───────────────────────────────────────────────────────
console.log("\n5. Een eigen post in het blok");
{
  // Een werkvloer onder de poer, 12 per m²: 2,1·0,58 = 1,218 m² → 14,62. Totaal 810,63 + 14,62 = 825,25.
  const regel = '          "Bekisting van de zijkanten"; A_bek; m^2; P_bek\n';
  meld(TWEE.replace(/\r\n/g, "\n").split(regel).length === 2, "de laatste post van het blok staat één keer in het blad");
  const eigen = TWEE.replace(/\r\n/g, "\n").replace(regel, regel + '          "Werkvloer"; l_poer*b_poer; m^2; 12\n');
  const r = doorreken(eigen, RC1);
  zonderFout(r, "het blad met de extra post");
  toets(r, { K_3: 217.08, K_4: 14.62, K: 825.25 });
  meld(r.r.voldoet === true, "het oordeel van het blad verandert er niet door");
  const blad = { templateId: "tweepaalspoer", source: eigen, bronVersie: rekenversie(TWEE) };
  meld(heeftEigenCode(blad) && !isVerouderd(blad, { tweepaalspoer: TWEE }), "het blad blijft van zijn module en heet aangepast: bijwerken slaat het standaard over");
  meld(!heeftEigenCode({ templateId: "tweepaalspoer", source: TWEE, bronVersie: rekenversie(TWEE) }), "zonder eigen post is het blad niet aangepast");
}

// ── 6. Engels ───────────────────────────────────────────────────────────────
console.log("\n6. De begroting in het Engels");
{
  const en = (bron, waarden) => doorreken(bronVoorUitvoer(bron, "en").bron, waarden);
  const t = en(TWEE, RC1);
  meld(t.tekst.includes("8. Costs") && t.tekst.includes("Two-pile cap — K") && t.tekst.includes("Concrete") && t.tekst.includes("Formwork to the sides") && !t.tekst.includes("Bekisting"),
    "tweepaalspoer: de kop, de naam en de posten");
  toets(t, { K: 810.63 });
  const m = en(MEER, { horiz: "1" });
  meld(m.tekst.includes("9. Costs") && m.tekst.includes("Cap on three or four piles — K") && m.tekst.includes("Reinforcement") && !m.tekst.includes("Bekisting"), "poer op drie of vier palen");
  toets(m, { K: 1049.34 });
  const v = bronVoorUitvoer(VLOER, "en").bron;
  meld(v.includes('@kosten K "Slab on piles, per m² of slab"') && v.includes('"Concrete"; t_bet*(1 m^2); m^3; P_bt') && v.includes('"Pile, supplied and installed"; n_p; st; P_paal'), "vloer op palen: de naam en de posten, het rekendeel ongemoeid");
  meld(bronVoorUitvoer(TWEE, "nl").bron === TWEE, "in het Nederlands verandert er niets aan de bron");
}

// ── 7. Balklaag ─────────────────────────────────────────────────────────────
console.log("\n7. Balklaag, per m² vloer: 71×221 C24, dagmaat 5000, oplegging 50, h.o.h. 600, beschot 18");
const BALK_BASIS = {
  profiel: "12", sterkteklasse: "2", klimaat: "1", duurklasse: "2", schema: "1", ligger: "1", doorsnede: "1",
  L_d: "5000", a_opl: "50", hoh: "600", t_vloer: "18", E_beschot: "7000", b_vloer: "5",
  a_over: "0", L_veld2: "0", a_steun: "0", b_sparing: "0", l_staart: "0", l_sparing: "0", b_ond: "0", b_zelf: "0", h_zelf: "0",
  G_k: "1.0", Q_k: "1.75", F_k: "2", g_bl: "0", belastingcat: "2",
  "ψ_0_zelf": "0", "ψ_2_zelf": "0", controleer: "1", grensfactor: "0.004", grens_bij: "0.003",
  controleer_trilling: "1", "ζ": "0.01", a_tril: "1", b_tril: "120", n_w: "2", klasse_w: "0", L_w: "0", b_w: "0", h_w: "0",
};
{
  // Prijzen, de beginwaarden: hout C24 625 per m³, plaat 600 per m³, oplegging 7 per steunpunt,
  // stellen 25 per balk, plaat leggen 8 per m².
  // L_tot = L_d + a_opl = 5050 mm (hart op hart van de opleggingen); een balk is 5050 + 2·25 = 5100 mm.
  // Balken per m²: 1/(0,6·5,05) = 1/3,03 = 0,330033.
  // Hout: 0,071·0,221·5,1 = 0,0800241 m³ per balk, maal 0,330033 = 0,0264106 m³ → 16,51.
  // Plaat: 0,018 m³ → 10,80. Oplegging: 2·0,330033 = 0,660066 st → 4,62.
  // Stellen: 0,330033 st → 8,25. Leggen: 1 m² → 8,00. Totaal 16,51 + 10,80 + 4,62 + 8,25 + 8,00 = 48,18.
  // Vloerveld 5 m breed (§7): 5·5,05 = 25,25 m², 48,18·25,25 = 1216,545.
  const r = doorreken(BALK, BALK_BASIS);
  zonderFout(r, "het voorbeeld");
  toets(r, { l_balk: 5100, n_b: 0.330033, K_1: 16.51, K_2: 10.8, K_3: 4.62, K_4: 8.25, K_5: 8, K: 48.18, A_vloer: 25.25, K_vloer: 1216.545 });
  meld(r.tekst.includes("10. Kosten") && r.tekst.includes("Balklaag, per m² vloer") && r.tekst.includes("Balken stellen en bevestigen"),
    "het blad heeft de sectie Kosten met de posten per m² vloer");
  const i3d = r.tekst.indexOf("11. Model in 3D");
  meld(i3d > r.tekst.indexOf("10. Kosten") && r.tekst.indexOf("9. Samenvatting") < r.tekst.indexOf("10. Kosten"), "de Kosten staan na de samenvatting en voor het 3D-beeld");

  // Een andere h.o.h. Het hout, de opleggingen en het stellen gaan met 1/h.o.h.; de plaat en het leggen niet.
  // h.o.h. 400: 1/(0,4·5,05) = 0,495050 balk per m². Hout 0,0800241·0,495050 = 0,0396159 m³ → 24,76;
  //   oplegging 0,990099 st → 6,93; stellen → 12,38. Totaal 24,76 + 10,80 + 6,93 + 12,38 + 8,00 = 62,87.
  // h.o.h. 800: 0,247525 balk per m². Hout 0,0198079 m³ → 12,38; oplegging 0,495050 st → 3,47;
  //   stellen → 6,19. Totaal 12,38 + 10,80 + 3,47 + 6,19 + 8,00 = 40,84.
  const k400 = doorreken(BALK, { ...BALK_BASIS, hoh: "400" });
  const k800 = doorreken(BALK, { ...BALK_BASIS, hoh: "800" });
  toets(k400, { K_1: 24.76, K_2: 10.8, K_3: 6.93, K_4: 12.38, K: 62.87 });
  toets(k800, { K_1: 12.38, K_2: 10.8, K_3: 3.47, K_4: 6.19, K: 40.84 });
  meld(k400.uit.K > r.uit.K && r.uit.K > k800.uit.K, "een kleinere h.o.h. kost meer per m², een grotere minder");

  // Een ander profiel op dezelfde h.o.h.: 71×271 (keuze 14). Hout 0,071·0,271·5,1·0,330033 = 0,0323858 m³ → 20,24.
  // Totaal 20,24 + 10,80 + 4,62 + 8,25 + 8,00 = 51,91.
  toets(doorreken(BALK, { ...BALK_BASIS, profiel: "14" }), { K_1: 20.24, K: 51.91 });

  // De prijs hoort bij de sterkteklasse: GL24h, 900 per m³. 0,0264106·900 = 23,77; totaal 55,44.
  toets(doorreken(BALK, { ...BALK_BASIS, sterkteklasse: "4" }), { K_1: 23.77, K: 55.44 });
  // Een eigen prijs voor C24: 700 per m³. 0,0264106·700 = 18,49; totaal 18,49 + 10,80 + 4,62 + 8,25 + 8,00 = 50,16.
  toets(doorreken(BALK, { ...BALK_BASIS, P_C24: "700" }), { K_1: 18.49, K: 50.16 });

  // Een overstek van 900: L_tot = 5050 + 900 = 5950; één einde op een oplegging: 5950 + 25 = 5975.
  // 1/(0,6·5,95) = 0,280112. Hout 0,071·0,221·5,975·0,280112 = 0,0262615 m³ → 16,41; oplegging 2 per balk,
  // 0,560224 st → 3,92; stellen → 7,00. Totaal 16,41 + 10,80 + 3,92 + 7,00 + 8,00 = 46,13.
  toets(doorreken(BALK, { ...BALK_BASIS, schema: "2", a_over: "900" }), { l_balk: 5975, K_1: 16.41, K_3: 3.92, K_4: 7, K: 46.13 });
  // Twee velden, veld 2 = 3000: L_tot = 8050, een balk 8100, drie steunpunten. 1/(0,6·8,05) = 0,207039.
  // Hout 0,071·0,221·8,1·0,207039 = 0,0263141 m³ → 16,45; oplegging 0,621118 st → 4,35; stellen → 5,18.
  // Totaal 16,45 + 10,80 + 4,35 + 5,18 + 8,00 = 44,78.
  toets(doorreken(BALK, { ...BALK_BASIS, schema: "3", L_veld2: "3000", a_steun: "90" }), { l_balk: 8100, K_1: 16.45, K_3: 4.35, K_4: 5.18, K: 44.78 });

  // Zonder trillingstoets kent het blad de breedte van het vloerveld niet: wel K per m², geen totaal voor de vloer.
  const zonderTril = doorreken(BALK, { ...BALK_BASIS, controleer_trilling: "0" });
  meld(Math.abs(zonderTril.uit.K - 48.18) < 0.005 && zonderTril.uit.K_vloer === undefined, "zonder trillingstoets: K per m², geen totaal voor het vloerveld");

  // Een onderslag: per ligger. Hout 0,0800241 m³ → 50,02 (50,015 half omhoog); 2 opleggingen → 14,00; stellen 25,00.
  // Totaal 89,02.
  const ond = doorreken(BALK, { ...BALK_BASIS, ligger: "2", b_ond: "2.5" });
  toets(ond, { K_1: 50.02, K_2: 14, K_3: 25, K: 89.02 });
  meld(ond.tekst.includes("Ligger, per stuk") && !ond.tekst.includes("Vloerplaat leggen"), "een onderslag: de begroting per ligger, zonder de vloer");
  // Een raveelbalk langs een sparing van 2400: L_tot = 2400 + 50 = 2450, de ligger 2500.
  // Hout 0,071·0,221·2,5 = 0,0392275 m³ → 24,52; totaal 24,52 + 14,00 + 25,00 = 63,52.
  toets(doorreken(BALK, { ...BALK_BASIS, schema: "4", b_sparing: "2400", l_staart: "1800" }), { l_balk: 2500, K_1: 24.52, K: 63.52 });

  const leeg = doorreken(BALK, { ...BALK_BASIS, hoh: "0" });
  meld(leeg.uit.K === undefined && leeg.tekst.includes("De begroting volgt zodra"), "zonder h.o.h. geen begroting, wel de reden");
}

console.log("\n   Optimaliseren op profiel en h.o.h. samen, zonder trillingstoets");
{
  const basis = { ...BALK_BASIS, controleer_trilling: "0" };
  const beoordeel = async (waarden) => {
    const u = rekenVariant(BALK, { ...basis, ...waarden }, SCOPE, "Balklaag");
    return u.fout ? null : { resultaat: u.resultaat, getallen: u.getallen };
  };
  const profielen = ["10", "11", "12", "13", "14"];
  const afstanden = ["400", "500", "600", "700", "800"];
  const alle = [];
  for (const w of rooster({ veld: "profiel", waarden: profielen }, { veld: "hoh", waarden: afstanden })) {
    const u = await beoordeel(w);
    alle.push({ w, voldoet: u?.resultaat.voldoet === true, K: u?.getallen.K });
  }
  const goed = alle.filter((a) => a.voldoet && Number.isFinite(a.K));
  meld(goed.length > 0 && goed.length < alle.length, `${goed.length} van ${alle.length} combinaties voldoen`);
  // Per profiel daalt K met de h.o.h.; per h.o.h. stijgt K met de hoogte van de balk.
  const K = (p, h) => alle.find((a) => a.w.profiel === p && a.w.hoh === h).K;
  meld(profielen.every((p) => afstanden.every((h, i) => i === 0 || K(p, h) < K(p, afstanden[i - 1]))), "bij elk profiel: een grotere h.o.h. is goedkoper per m²");
  meld(afstanden.every((h) => profielen.every((p, i) => i === 0 || K(p, h) > K(profielen[i - 1], h))), "bij elke h.o.h.: een hogere balk is duurder per m²");
  const laagste = goed.reduce((a, b) => (b.K < a.K ? b : a));
  const uit = await zoekLaagste(rooster({ veld: "profiel", waarden: profielen }, { veld: "hoh", waarden: afstanden }), beoordeel, 1, "K");
  meld(json(uit.waarden) === json(laagste.w) && Math.abs(uit.doel - laagste.K) < 0.005, `het doel K: de goedkoopste balklaag die voldoet is ${json(laagste.w)} met ${laagste.K}`, json(uit));
  // De goedkoopste is hier niet het kleinste profiel dat voldoet: 71×221 voldoet pas op h.o.h. 400 (62,87),
  // 71×271 op h.o.h. 700 is goedkoper. Hout 0,071·0,271·5,1/(0,7·5,05) = 0,0277592 m³ → 17,35;
  // oplegging 2/(0,7·5,05) = 0,565771 st → 3,96; stellen 0,282885 st → 7,07. Totaal 17,35 + 10,80 + 3,96 + 7,07 + 8,00 = 47,18.
  meld(json(laagste.w) === json({ profiel: "14", hoh: "700" }) && Math.abs(laagste.K - 47.18) < 0.005, "en dat is 71×271 op h.o.h. 700: 47,18, met de hand nagerekend");
  meld(!alle.some((a) => !a.voldoet && a.w.profiel === uit.waarden?.profiel && a.w.hoh === uit.waarden?.hoh), "een goedkopere balklaag die niet voldoet, wint niet");
}

console.log("\n   De begroting van de balklaag in het Engels");
{
  const t = doorreken(bronVoorUitvoer(BALK, "en").bron, BALK_BASIS);
  meld(t.tekst.includes("10. Costs") && t.tekst.includes("Joist floor, per m² of floor — K") && t.tekst.includes("Timber for the joists") && !t.tekst.includes("Hout van de balken"),
    "de kop, de naam en de posten");
  toets(t, { K: 48.18 });
}

console.log(`\nBegroting per onderdeel: ${getest} controles, ${fouten} fout(en).`);
process.exit(fouten ? 1 : 0);
