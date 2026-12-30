/**
 * Controlescript voor de modules voor staalverbindingen volgens NEN-EN 1993-1-8
 * (templates/hoeklassen.ts, templates/trekstaaf-bouten.ts, templates/ligger-dwarskracht.ts,
 * templates/kolomvoetplaat.ts en templates/kopplaat-moment.ts).
 * Het toepassingsgebied en de vergelijking staan in docs/staalverbindingen.md.
 *
 *   1. Gepubliceerde rekenvoorbeelden. Elk voorbeeld gaat met de invoer uit de publicatie
 *      door het blad; elke uitkomst moet binnen 2 % van het gedrukte getal liggen. Wijkt
 *      het blad bewust af (een andere partiële factor in de bron, een regel die de bron
 *      anders toepast), dan staat bij die rij de eigen verwachting met de handberekening
 *      en de reden; het blad moet dan die verwachting geven. De tabellen in
 *      docs/staalverbindingen.md komen uit deze lijst: de controle zakt als ze uit elkaar
 *      lopen, en `--bewaar` schrijft ze opnieuw.
 *   2. Een onafhankelijke uitwerking in dit script, buiten het blad om, op gevallen die
 *      elke tak van het blad raken.
 *   3. De toestanden: voldoet, voldoet niet en ongeldige invoer; een blad zegt nooit
 *      'voldoet' met een UC boven 1.
 *
 * Een verwachting alleen aanpassen met een handberekening die aantoont dat de nieuwe
 * waarde juist is.
 *
 * Draaien:  node scripts/check-staalverbindingen.mjs [--bewaar]
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { parse, evaluate, render } from "../packages/core/dist/index.js";
import { laadTemplate } from "./lib/refcheck.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const { leesResultaat, leesGetallen } = await import("../packages/desktop/src/components/calc/bladLezen.ts");

const SCOPE = { CC: 2, RC: 2, K_FI: 1, DesignLife: 50, rekenwijze: 0 };
const DOC = fileURLToPath(new URL("../docs/staalverbindingen.md", import.meta.url));
/** De grens uit de opdracht: een uitkomst wijkt hoogstens 2 % af van het gedrukte getal. */
const TOL = 0.02;

let fouten = 0;
let getest = 0;
const waar = (wat, ok, detail = "") => {
  getest++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK    " : "FOUT  "} ${wat}${ok || !detail ? "" : ` — ${detail}`}`);
};

const bladen = new Map();
/** Doorrekenen: onafgeronde uitkomsten, platte tekst en het oordeel van het blad. */
function doorreken(bestand, waarden) {
  if (!bladen.has(bestand)) bladen.set(bestand, laadTemplate(bestand).replace(/\r\n/g, "\n"));
  const nodes = evaluate(parse(bladen.get(bestand)), waarden, SCOPE);
  const html = render(nodes);
  const tekst = html.replace(/<annotation[\s\S]*?<\/annotation>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  return { uit: leesGetallen(nodes), tekst, r: leesResultaat(nodes, "x") };
}

const nl = (x, cijfers = 4) => String(Number(x.toPrecision(cijfers))).replace(".", ",");
const pct = (x) => `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(1).replace(".", ",")} %`;

// ── 1. De gepubliceerde rekenvoorbeelden ─────────────────────────────────────────────────
//
// Bronnen (publicaties, vrij te lezen):
//   [JRC]   Eurocodes: Background & Applications. Design of Steel Buildings. Worked Examples.
//           M. Veljkovic e.a., JRC Science and Policy Report EUR 27346 EN, 2015. Hoofdstuk 2
//           (F. Wald) en hoofdstuk 3 (J.-P. Jaspart en K. Weynand).
//   [SBE-M4] Steel Buildings in Europe, Multi-Storey Steel Buildings, Part 4: Detailed Design,
//           CTICM en SCI, 2010. Bijlage A.6.
//   [SBE-S5] Steel Buildings in Europe, Single-Storey Steel Buildings, Part 5: Detailed Design
//           of Trusses, CTICM en SCI, 2010. Bijlage B.
//   [SBE-M5] Steel Buildings in Europe, Multi-Storey Steel Buildings, Part 5: Joint Design,
//           CTICM en SCI, 2010. Par. 2.4 en 4.4.
//   [P364]  M.E. Brettle, Steel Building Design: Worked Examples – Open Sections, SCI
//           Publication P364, 2009. Voorbeeld 17 en 18.
//   [P398]  Joints in Steel Construction: Moment-Resisting Joints to Eurocode 3, SCI en BCSA,
//           Publication P398, 2013. Voorbeeld C.1 en E.1; bijlage G voor de factor α.
//   [SSSS]  J.Y.R. Liew, Design Guide for Buildable Steel Connections, Singapore Structural
//           Steel Society, 2019. Voorbeeld 1.
//
// Een rij is { naam, lees, ref, eenheid } of, bij een bewuste afwijking,
// { …, eigen, uitleg }: `eigen` is wat het blad hoort te geven, met de handberekening erbij.

const VOORBEELDEN = [
  {
    groep: "hoeklassen",
    bestand: "hoeklassen.ts",
    titel: "H1 — strip met dubbele hoeklas onder afschuiving en moment",
    bron: "[JRC] par. 2.2.8, p. 105–107",
    gegevens: "S235, a = 4 mm, twee lassen van 140 mm, V = 30 kN langs de las, M = 1,5 kNm",
    invoer: { a: "4", l_las: "140", N_Ed: "0", V_par: "30", M_Ed: "1.5" },
    rijen: [
      { naam: "σ_⊥", lees: (u) => u.σ_lr, ref: 40.6, eenheid: "N/mm²" },
      { naam: "τ_⊥", lees: (u) => u.τ_lr, ref: 40.6, eenheid: "N/mm²" },
      { naam: "τ_∥", lees: (u) => u.τ_par, ref: 26.8, eenheid: "N/mm²" },
      { naam: "vergelijkingsspanning (4.1)", lees: (u) => u.σ_v, ref: 93.5, eenheid: "N/mm²" },
      { naam: "grenswaarde f_u/(β_w·γ_M2)", lees: (u) => u.f_w_d, ref: 360, eenheid: "N/mm²" },
      // Hand: 0,9·360/1,25 = 259,2 N/mm². De bron toetst σ_⊥ tegen f_u/γ_M2 = 288, zonder 0,9.
      { naam: "grenswaarde voor σ_⊥", lees: (u) => u.f_lr_d, ref: 288, eigen: 259.2, eenheid: "N/mm²",
        uitleg: "de bron laat de factor 0,9 uit (4.1) weg; het blad rekent met 0,9·f_u/γ_M2" },
    ],
  },
  {
    groep: "hoeklassen",
    bestand: "hoeklassen.ts",
    titel: "H2 — schetsplaat op een lijf, dubbele hoeklas onder N, V en M",
    bron: "[SBE-S5] bijlage B, par. 2, p. 5-82 t/m 5-86",
    gegevens: "f_u = 510 N/mm², β_w = 0,8 (zoals de bron), twee lassen van 580 mm, N = −152,83 kN, V = 674,47 kN, M = 4,585 kNm; nagerekend met a = 4 mm",
    invoer: { staalsoort: "0", f_u: "510", β_w: "0.8", a: "4", l_las: "580", N_Ed: "-152.83", V_par: "674.47", M_Ed: "4.585" },
    rijen: [
      { naam: "a·σ_⊥", lees: (u) => u.σ_lr * 4, ref: 122.08, eenheid: "N/mm" },
      { naam: "a·τ_∥", lees: (u) => u.τ_par * 4, ref: 581.44, eenheid: "N/mm" },
      { naam: "benodigde a, richtingsmethode (UC·a)", lees: (u) => u.UC_r * 4, ref: 2.03, eenheid: "mm" },
    ],
  },
  {
    groep: "hoeklassen",
    bestand: "hoeklassen.ts",
    titel: "H3 — strip met dubbele hoeklas, vereenvoudigde methode",
    bron: "[SSSS] par. 2.3.3, voorbeeld 1, toets 4, p. 29–30",
    gegevens: "f_u = 470 N/mm², β_w = 0,9, a = 3,5 mm, twee lassen van 345 mm, V = 100 kN langs de las, M = 16,5 kNm",
    invoer: { staalsoort: "0", f_u: "470", β_w: "0.9", a: "3.5", l_las: "345", N_Ed: "0", V_par: "100", M_Ed: "16.5", methode: "2" },
    rijen: [
      { naam: "kracht langs de las", lees: (u) => u.n_par, ref: 145, eenheid: "N/mm" },
      { naam: "kracht dwars op de las, uit M", lees: (u) => u.n_N, ref: 416, eenheid: "N/mm" },
      { naam: "resultante F_w,Ed", lees: (u) => u.F_w_Ed, ref: 440, eenheid: "N/mm" },
      { naam: "F_w,Rd", lees: (u) => u.F_w_Rd, ref: 840, eenheid: "N/mm" },
    ],
  },
  {
    groep: "hoeklassen",
    bestand: "hoeklassen.ts",
    titel: "H4 — flanklassen van een dubbel hoekstaal, benodigde lengte",
    bron: "[JRC] par. 2.2.6, p. 103",
    gegevens: "S235, a = 4 mm, twee lassen; de bron vindt 65,3 mm voor 108,5 kN en 175,3 mm voor 291,5 kN. Met die lengte is de UC 1,00",
    invoer: { a: "4", l_las: "65.3", N_Ed: "0", V_par: "108.5" },
    rijen: [
      { naam: "UC bij l = 65,3 mm en 108,5 kN", lees: (u) => u.UC_r, ref: 1.0, eenheid: "" },
      { naam: "UC bij l = 175,3 mm en 291,5 kN", lees: () => doorreken("hoeklassen.ts", { a: "4", l_las: "175.3", N_Ed: "0", V_par: "291.5" }).uit.UC_v, ref: 1.0, eenheid: "" },
    ],
  },
  {
    groep: "trekstaaf",
    bestand: "trekstaaf-bouten.ts",
    titel: "T1 — hoekstaal met één been aan een schetsplaat",
    bron: "[SBE-M4] bijlage A.6, p. 4-98 t/m 4-103",
    gegevens: "L120×80×12 (A = 2270 mm²) in S275, schetsplaat 15 mm, 3 × M20 8.8, d_0 = 22, e_1 = 50, p_1 = 80, e_2 = 80 mm, N_Ed = 250 kN",
    invoer: { staaf: "2", n_st: "1", A_st: "2270", t_st: "12", e_2: "80", t_s: "15", staalsoort: "275", n_1: "3", p_1: "80", e_1: "50", e_1s: "50", N_Ed: "250" },
    rijen: [
      { naam: "F_v,Rd per bout", lees: (u) => u.F_v_Rd, ref: 94.08, eenheid: "kN" },
      { naam: "boutgroep", lees: (u) => u.F_Rd, ref: 282, eenheid: "kN" },
      { naam: "stuik hoekstaal, eindbout", lees: (u) => u.F_b_e, ref: 156.9, eenheid: "kN" },
      { naam: "stuik hoekstaal, binnenbout", lees: (u) => u.F_b_i, ref: 198.1, eenheid: "kN" },
      { naam: "β_3", lees: (u) => u.β_3, ref: 0.59, eenheid: "" },
      { naam: "A_net", lees: (u) => u.A_net, ref: 2006, eenheid: "mm²" },
      { naam: "N_u,Rd (3.13)", lees: (u) => u.N_u_Rd, ref: 407, eenheid: "kN" },
    ],
  },
  {
    groep: "trekstaaf",
    bestand: "trekstaaf-bouten.ts",
    titel: "T2 — strip 210 × 12 met acht bouten in twee lijnen",
    bron: "[P364] voorbeeld 17 en 18, p. 181–199",
    gegevens: "f_y = 355, f_u = 470 N/mm², aangesloten deel 14,2 mm, 2 × 4 M24 8.8, d_0 = 26, e_1 = 50, p_1 = 80, p_2 = 100 mm (e_2 = 55 mm)",
    invoer: { b_st: "210", t_st: "12", t_s: "14.2", staalsoort: "0", f_y: "355", f_u: "470", bout: "24", d_0: "26", n_1: "4", n_2: "2", p_2: "100", p_1: "80", e_1: "50", e_1s: "50", N_Ed: "600" },
    rijen: [
      { naam: "stuik strip, eindbout", lees: (u) => u.F_b_e, ref: 173, eenheid: "kN" },
      { naam: "stuik strip, binnenbout", lees: (u) => u.F_b_i, ref: 211, eenheid: "kN" },
      // Hand: 0,6·800·353/1,25 = 135,55 kN. De bron vermenigvuldigt met β_p = 0,81 voor een vulplaat van 25 mm: 110 kN.
      { naam: "F_v,Rd per bout", lees: (u) => u.F_v_Rd, ref: 110, eigen: 135.55, eenheid: "kN",
        uitleg: "de bron heeft een vulplaat van 25 mm en rekent met β_p = 0,81 (3.6.1(12)); het blad kent geen vulplaten: 110/0,81 = 135,8 kN" },
      { naam: "N_pl,Rd", lees: (u) => u.N_pl_Rd, ref: 895, eenheid: "kN" },
      { naam: "A_net", lees: (u) => u.A_net, ref: 1896, eenheid: "mm²" },
      // Hand: 0,9·1896·470/1,25 = 641,6 kN; de bron deelt door 1,1: 729 kN.
      { naam: "N_u,Rd (6.7)", lees: (u) => u.N_u_Rd, ref: 729, eigen: 641.6, eenheid: "kN",
        uitleg: "de bron rekent de netto doorsnede met γ_M2 = 1,1 (nationale bijlage van de bron); met 1,25 is het 729·1,1/1,25 = 641,5 kN" },
      { naam: "A_nt", lees: (u) => u.A_nt, ref: 888, eenheid: "mm²" },
      { naam: "A_nv", lees: (u) => u.A_nv, ref: 4776, eenheid: "mm²" },
      // Hand: 470·888/1,25 + 355·4776/√3 = 333,9 + 978,9 = 1312,8 kN; de bron deelt de trekterm door 1,1: 1358 kN.
      { naam: "V_eff,1,Rd (3.9)", lees: (u) => u.V_eff_Rd, ref: 1358, eigen: 1312.8, eenheid: "kN",
        uitleg: "de bron rekent de trekterm met γ_M2 = 1,1; met 1,25 is het 333,9 + 978,9 = 1312,8 kN" },
    ],
  },
  {
    groep: "trekstaaf",
    bestand: "trekstaaf-bouten.ts",
    titel: "T3 — dubbel hoekstaal om een schetsplaat",
    bron: "[JRC] par. 2.1.8, p. 95–97",
    gegevens: "2 × L80×6 (A = 935 mm² per hoekstaal), f_u = 510 N/mm², schetsplaat 8 mm, 5 × M20 6.8 dubbelsnedig, d_0 = 22, e_1 = 40, p_1 = 70, e_2 = 35 mm, N_Ed = 580 kN",
    invoer: { staaf: "2", n_st: "2", A_st: "935", t_st: "6", e_2: "35", t_s: "8", staalsoort: "0", f_y: "355", f_u: "510", klasse: "68", n_1: "5", p_1: "70", e_1: "40", e_1s: "40", N_Ed: "580" },
    rijen: [
      { naam: "stuik schetsplaat, eindbout", lees: (u) => u.F_bs_e, ref: 98.9, eenheid: "kN" },
      { naam: "stuik schetsplaat, binnenbout", lees: (u) => u.F_bs_i, ref: 132.4, eenheid: "kN" },
      // Hand: 2·0,5·600·245/1,25 = 117,6 kN. De bron neemt α_v = 0,6: 141,1 kN.
      { naam: "afschuiving per bout, twee vlakken", lees: (u) => u.F_v_b, ref: 141.1, eigen: 117.6, eenheid: "kN",
        uitleg: "de bron rekent klasse 6.8 met α_v = 0,6; tabel 3.4 geeft voor 6.8 met de draad in het afschuifvlak α_v = 0,5" },
      // Hand: 117,6 < 132,4, dus 3.7 geeft het aantal maal de kleinste weerstand: 5·98,9 = 494,5 kN.
      { naam: "boutgroep", lees: (u) => u.F_Rd, ref: 595.0, eigen: 494.5, eenheid: "kN",
        uitleg: "met α_v = 0,5 is de afschuiving kleiner dan de stuik van de binnenbouten, en dan telt 3.7 het aantal bouten maal de kleinste weerstand: 5·98,9 = 494,5 kN. De bron noemt dit getal zelf als alternatief" },
      // Hand: β_3 = 0,5 + 0,2·(70 − 55)/55 = 0,5545; 0,5545·(935 − 22·6)·510/1,25 = 181,7 kN per hoekstaal.
      { naam: "N_u,Rd per hoekstaal", lees: (u) => u.N_u_Rd, ref: 589.7 / 2, eigen: 181.7, eenheid: "kN",
        uitleg: "de bron rekent het paar als symmetrisch aangesloten (0,9·A_net·f_u/γ_M2 = 589,7 kN voor twee); het blad rekent elk hoekstaal als met één been aangesloten (3.10.3, β_3 = 0,55)" },
    ],
  },
  {
    groep: "dwarskracht",
    bestand: "ligger-dwarskracht.ts",
    titel: "D1 — korte kopplaat met twaalf bouten",
    bron: "[SBE-M5] par. 2.4, p. 5-14 t/m 5-20",
    gegevens: "ligger h = 547, t_w = 9 mm in S275, kopplaat 430 × 200 × 12 in S275, 2 × 6 M20 8.8, d_0 = 22, e_1 = 40, p_1 = 70, p_3 = 140 mm (e_2 = 30 mm), las a = 5,7 mm, V_Ed = 550 kN. De bron geeft het ondersteunende deel niet; het is hier 20 mm, zodat het niet maatgeeft",
    invoer: { h_b: "547", b_b: "210", t_w: "9", t_f: "15.7", r_b: "24", staal_b: "275", staal_p: "275", staal_o: "275", t_o: "20", b_p: "200", t_p: "12", p_3: "140", a_w: "5.7", n_1: "6", p_1: "70", e_1: "40", V_Ed: "550" },
    rijen: [
      { naam: "liggerlijf op afschuiving", lees: (u) => u.V_Rd_w, ref: 614, eenheid: "kN" },
      { naam: "F_v,Rd per bout", lees: (u) => u.F_v_Rd, ref: 94, eenheid: "kN" },
      { naam: "stuik kopplaat, bovenste bout", lees: (u) => u.F_b_e, ref: 107, eenheid: "kN" },
      { naam: "stuik kopplaat, overige bouten", lees: (u) => u.F_b_i, ref: 142, eenheid: "kN" },
      { naam: "boutgroep, 0,8·n·F_v,Rd", lees: (u) => u.F_Rd, ref: 902, eenheid: "kN" },
      { naam: "kopplaat bruto", lees: (u) => u.V_Rd_g, ref: 1290, eenheid: "kN" },
      { naam: "A_v,net", lees: (u) => u.A_v_net, ref: 3576, eenheid: "mm²" },
      { naam: "kopplaat netto", lees: (u) => u.V_Rd_n, ref: 1420, eenheid: "kN" },
      { naam: "A_nt", lees: (u) => u.A_nt, ref: 228, eenheid: "mm²" },
      { naam: "A_nv", lees: (u) => u.A_nv, ref: 3228, eenheid: "mm²" },
      { naam: "kopplaat blokafscheuring", lees: (u) => u.V_Rd_b, ref: 1182, eenheid: "kN" },
      { naam: "kleinste keeldoorsnede, 0,48·t_w", lees: (u) => u.a_min, ref: 4.32, eenheid: "mm" },
    ],
  },
  {
    groep: "dwarskracht",
    bestand: "ligger-dwarskracht.ts",
    titel: "D2 — dubbele hoekstalen met zes bouten in het lijf",
    bron: "[SBE-M5] par. 4.4, p. 5-68 t/m 5-82",
    gegevens: "ligger h = 547, b = 210, t_w = 9, t_f = 15,7, r = 24 mm in S275, hoekstalen 90 × 90 × 10 lang 430 mm in S275, 6 M20 8.8 in het lijf en 2 × 6 in het ondersteunende deel, d_0 = 22, e_1 = 40, p_1 = 70, e_2 = 40, z = 50 mm, in het lijf e_1 = 90 en e_2 = 40 mm, V_Ed = 450 kN. Het ondersteunende deel is hier 20 mm",
    invoer: { soort: "2", h_b: "547", b_b: "210", t_w: "9", t_f: "15.7", r_b: "24", staal_b: "275", staal_p: "275", staal_o: "275", t_o: "20", t_p: "10", e_2: "40", z_e: "50", e_2b: "40", e_1b: "90", n_1: "6", p_1: "70", e_1: "40", V_Ed: "450" },
    rijen: [
      { naam: "β, horizontaal aandeel", lees: (u) => u.β_e, ref: 0.102, eenheid: "" },
      { naam: "bouten in het lijf, afschuiving", lees: (u) => u.V_Rd_1, ref: 962, eenheid: "kN" },
      { naam: "stuik hoekstaal, verticaal", lees: (u) => u.F_bh_v, ref: 105, eenheid: "kN" },
      { naam: "stuik hoekstaal, horizontaal", lees: (u) => u.F_bh_h, ref: 105, eenheid: "kN" },
      { naam: "stuik in de hoekstalen", lees: (u) => u.V_Rd_2, ref: 1075, eenheid: "kN" },
      { naam: "stuik lijf, verticaal", lees: (u) => u.F_bw_v, ref: 125, eenheid: "kN" },
      { naam: "stuik lijf, horizontaal", lees: (u) => u.F_bw_h, ref: 94, eenheid: "kN" },
      { naam: "stuik in het liggerlijf", lees: (u) => u.V_Rd_3, ref: 583, eenheid: "kN" },
      { naam: "boutgroep ondersteunend deel", lees: (u) => u.F_Rd, ref: 902, eenheid: "kN" },
      { naam: "hoekstalen bruto", lees: (u) => u.V_Rd_g, ref: 1076, eenheid: "kN" },
      { naam: "hoekstalen netto", lees: (u) => u.V_Rd_n, ref: 1184, eenheid: "kN" },
      { naam: "hoekstalen blokafscheuring", lees: (u) => u.V_Rd_b, ref: 954, eenheid: "kN" },
      { naam: "A_v liggerlijf", lees: (u) => u.A_v, ref: 6001, eenheid: "mm²" },
      { naam: "liggerlijf bruto", lees: (u) => u.V_Rd_wg, ref: 953, eenheid: "kN" },
      { naam: "liggerlijf netto", lees: (u) => u.V_Rd_wn, ref: 956, eenheid: "kN" },
      { naam: "liggerlijf blokafscheuring", lees: (u) => u.V_Rd_wb, ref: 501, eenheid: "kN" },
    ],
  },
  {
    groep: "voetplaat",
    bestand: "kolomvoetplaat.ts",
    titel: "V1 — voetplaat onder alleen druk",
    bron: "[JRC] par. 2.3.6, p. 126–127",
    gegevens: "kolom h = 200, b = 200, t_w = 9, t_f = 15 mm, voetplaat 340 × 340 × 18 in S235, beton f_ck = 12 N/mm², fundering 850 × 850 × 900 mm. De ankers doen niet mee",
    invoer: { l_p: "340", b_p: "340", t_p: "18", f_ck: "12", l_f: "850", b_f: "850", d_f: "900", e_x: "30", N_Ed: "800", M_Ed: "0", V_Ed: "0" },
    rijen: [
      { naam: "concentratiefactor k_j", lees: (u) => u.k_j, ref: 2.5, eenheid: "" },
      { naam: "f_jd", lees: (u) => u.f_jd, ref: 13.4, eenheid: "N/mm²" },
      { naam: "uitkraging c", lees: (u) => u.c_p, ref: 43.5, eenheid: "mm" },
      { naam: "effectief oppervlak, drie T-stukken", lees: (u) => u.N_j_Rd * 1e3 / u.f_jd, ref: 66516, eenheid: "mm²" },
      { naam: "N_j,Rd", lees: (u) => u.N_j_Rd, ref: 891, eenheid: "kN" },
    ],
  },
  {
    groep: "voetplaat",
    bestand: "kolomvoetplaat.ts",
    titel: "V2 — voetplaat met normaalkracht en moment",
    bron: "[JRC] par. 2.3.7, p. 127–132",
    gegevens: "kolom als V1, voetplaat 420 × 420 × 30 in S235, las a = 6 mm, beton f_ck = 25 N/mm², fundering 1600 × 1600 × 1000 mm, mortel 30 mm, twee ankers Ø22 per zijde met f_ub = 470 N/mm² (A_s = 303 mm²), 50 mm van de plaatrand en 240 mm h.o.h., N_Ed = 500 kN druk",
    invoer: { anker: "22", klasse: "0", f_ub: "470", f_yb: "355", N_Ed: "500", M_Ed: "90", V_Ed: "0", N_Rd_a: "200" },
    rijen: [
      { naam: "m, anker tot de las", lees: (u) => u.m_x, ref: 53.2, eenheid: "mm" },
      { naam: "l_eff, kleinste patroon", lees: (u) => u.l_eff_1, ref: 210, eenheid: "mm" },
      { naam: "F_T,1-2,Rd, zonder wrikkracht", lees: (u) => u.F_T_12, ref: 417.4, eenheid: "kN" },
      { naam: "F_T,3,Rd, twee ankers", lees: (u) => u.F_T_3, ref: 205.1, eenheid: "kN" },
      { naam: "concentratiefactor k_j", lees: (u) => u.k_j, ref: 3.0, eenheid: "" },
      { naam: "f_jd", lees: (u) => u.f_jd, ref: 33.3, eenheid: "N/mm²" },
      { naam: "uitkraging c", lees: (u) => u.c_p, ref: 46.0, eenheid: "mm" },
      { naam: "z_T", lees: (u) => u.z_T, ref: 160, eenheid: "mm" },
      { naam: "z_C", lees: (u) => u.z_C, ref: 92.5, eenheid: "mm" },
      // Hand: tabel 6.7 met het drukpunt onder het hart van de flens: M = F_T,Rd·z + N·z_C
      // = 205,07·0,2525 + 500·0,0925 = 51,78 + 46,25 = 98,03 kNm. De bron legt de drukresultante
      // in het zwaartepunt van een plastische drukstrook, op 109,8 mm van het hart: 110,2 kNm.
      { naam: "M_j,Rd bij N_Ed = 500 kN", lees: (u) => u.M_j_Rd, ref: 110.2, eigen: 98.03, eenheid: "kNm",
        uitleg: "de bron rekent met een plastische drukstrook waarvan de breedte uit het evenwicht volgt (arm 109,8 mm); het blad volgt tabel 6.7 met het drukpunt onder het hart van de flens (z_C = 92,5 mm): 205,1·0,2525 + 500·0,0925 = 98,0 kNm. Aan de veilige kant" },
    ],
  },
  {
    groep: "voetplaat",
    bestand: "kolomvoetplaat.ts",
    titel: "V3 — voetplaat met vier ankers per zijde, krachten in druk- en trekpunt",
    bron: "[P398] bijlage E, voorbeeld E.1, p. 143–150",
    gegevens: "kolom h = 314,5, b = 307,4, t_w = 12,0, t_f = 18,7 mm in S355, voetplaat 600 × 600 × 50 met f_y = 255 N/mm², las a = 8,4 mm, 4 ankers M24 8.8 per zijde op 75 mm van de plaatrand (buitenste 450 mm h.o.h.), f_jd = 17 N/mm². De bron rekent f_cd met α_cc = 0,85 en neemt k_j = 1,5; nagerekend met f_ck = 25,5 N/mm² en k_j = 1,5 als eigen waarde. Belasting: M_Ed = 350 kNm met N_Ed = 350 kN druk, en met 2000 kN druk",
    invoer: { h_c: "314.5", b_c: "307.4", t_wc: "12", t_fc: "18.7", staal_c: "355", l_p: "600", b_p: "600", t_p: "50", a_f: "8.4", staal_p: "0", f_yp: "255", f_ck: "25.5", conc: "2", k_j0: "1.5", n_a: "4", e_x: "75", w_a: "450", N_Ed: "350", M_Ed: "350", V_Ed: "75", N_Rd_a: "250" },
    rijen: [
      { naam: "trek in de ankerrij, N_Ed = 350 kN", lees: (u) => u.F_T_Ed, ref: 799, eenheid: "kN" },
      { naam: "druk onder de flens, N_Ed = 350 kN", lees: (u) => u.F_C_Ed, ref: 1149, eenheid: "kN" },
      { naam: "trek in de ankerrij, N_Ed = 2000 kN", lees: () => voetplaatV3({ N_Ed: "2000" }).F_T_Ed, ref: 144, eenheid: "kN" },
      { naam: "druk onder de flens, N_Ed = 2000 kN", lees: () => voetplaatV3({ N_Ed: "2000" }).F_C_Ed, ref: 2144, eenheid: "kN" },
      { naam: "uitkraging c", lees: (u) => u.c_p, ref: 112, eenheid: "mm" },
      { naam: "T-stuk onder de flens, breedte", lees: (u) => u.b_eff, ref: 243, eenheid: "mm" },
      { naam: "T-stuk onder de flens, lengte", lees: (u) => u.l_eff, ref: 531, eenheid: "mm" },
      { naam: "beton onder de flens", lees: (u) => u.F_C_pl, ref: 2193, eenheid: "kN" },
      { naam: "kolomflens en lijf op druk", lees: (u) => u.F_c_fc, ref: 2282, eenheid: "kN" },
      { naam: "F_T,3,Rd, vier ankers", lees: (u) => u.F_T_3, ref: 812, eenheid: "kN" },
      // Hand: m_x = 225 − 157,25 − 0,8·8,4·√2 = 58,25 mm; l_eff = e + 2m_x + 0,625e_x = 75 + 116,49 + 46,88
      // = 238,37 mm; M_pl,1 = 0,25·238,37·50²·255 = 37,99 kNm; F_T,1-2 = 2·37,99/0,05825 = 1304,5 kN.
      { naam: "F_T,1-2,Rd, zonder wrikkracht", lees: (u) => u.F_T_12, ref: 1593, eigen: 1304.5, eenheid: "kN",
        uitleg: "de bron gebruikt voor vier ankers in een rij eigen patronen (l_eff = 0,5·b_p = 300 mm) en rondt m_x af op 60 mm; het blad rekent de patronen van tabel 6.6 voor de twee buitenste ankers (l_eff = 238 mm, m_x = 58,2 mm). Aan de veilige kant, en niet maatgevend: de ankers bepalen het trekpunt" },
    ],
  },
  {
    groep: "kopplaat",
    bestand: "kopplaat-moment.ts",
    titel: "M1 — uitstekende kopplaat aan een onverstijfde kolom, enkelzijdig",
    bron: "[JRC] par. 3.3, p. 156–176",
    gegevens: "ligger h = 500, b = 200, t_w = 10,2, t_f = 16, r = 21 mm aan kolom h = 330, b = 300, t_w = 9,5, t_f = 16,5, r = 27 mm, alles S235; kopplaat 240 × 15, lassen a = 8 mm (flenzen) en 5 mm (lijf), 15 mm uitstek onder de ligger; bouten M24 10.9, w = 120 mm; rij 1 op 35 mm boven de flens en 50 mm van de bovenrand, rij 2 op 50 mm onder de bovenkant van de flens, rij 3 80 mm lager, één rij bij de drukflens",
    invoer: { h_b: "500", b_b: "200", t_wb: "10.2", t_fb: "16", r_b: "21", staal_b: "235", h_c: "330", b_c: "300", t_wc: "9.5", t_fc: "16.5", r_c: "27", staal_c: "235", b_p: "240", t_p: "15", a_f: "8", a_w: "5", a_d: "8", u_o: "15", staal_p: "235", bout: "24", klasse: "109", d_0: "26", w_b: "120", x_1: "35", e_x: "50", x_2: "50", p_23: "80", M_Ed: "200", V_Ed: "100" },
    tabel: true,
    rijen: [
      { naam: "m kolomflens", lees: (u) => u.m_c, ref: 33.65, eenheid: "mm" },
      { naam: "m kopplaat", lees: (u) => u.m_p, ref: 49.24, eenheid: "mm" },
      { naam: "m_x rij 1", lees: (u) => u.m_x, ref: 25.95, eenheid: "mm" },
      { naam: "m_2 rij 2", lees: (u) => u.m_2, ref: 24.95, eenheid: "mm" },
      // Hand: met α = 7,010 is λ_1,lim = 1,25/4,260 = 0,2934, λ_2,lim = 7,010·0,2934/2 = 1,0284, de exponent
      // 0,185·7,010^1,785 = 5,985 en λ_1 = 0,2934 + 0,7066·((1,0284 − 0,2284)/1,0284)^5,985 = 0,4508: de λ_1 van het voorbeeld.
      { naam: "α (figuur 6.11)", lees: (u) => u.α, ref: 7.21, eigen: 7.010, eenheid: "",
        uitleg: "de bron leest α af uit de figuur; het blad lost α op uit de formules die de figuur benaderen ([P398] bijlage G): bij λ_1 = 0,451 en λ_2 = 0,228 is dat 7,01" },
      { naam: "kolomflens, l_eff cirkelvormig", lees: (u) => u.l_c_cp, ref: 211.43, eenheid: "mm" },
      { naam: "kolomflens, l_eff overig", lees: (u) => u.l_c_nc, ref: 247.1, eenheid: "mm" },
      { naam: "kopplaat rij 1, l_eff", lees: (u) => u.l_p1_nc, ref: 120, eenheid: "mm" },
      { naam: "kopplaat rij 2, l_eff cirkelvormig", lees: (u) => u.l_p2_cp, ref: 309.40, eenheid: "mm" },
      // Hand: α·m = 7,010·49,24 = 345,2 mm.
      { naam: "kopplaat rij 2, l_eff overig (α·m)", lees: (u) => u.l_p2_nc, ref: 355.02, eigen: 345.2, eenheid: "mm",
        uitleg: "volgt uit α: 7,01·49,24 = 345,2 mm" },
      { naam: "kopplaat rij 3, l_eff overig", lees: (u) => u.l_p3_nc, ref: 271.96, eenheid: "mm" },
      { naam: "F_t,Rd per bout", lees: (u) => u.F_t_Rd, ref: 254.16, eenheid: "kN" },
      // Hand: vorm 2 van de kolomflens = (2·3952,29 + 42,06·2·254,16)/(33,65 + 42,06) = 386,8 kN, kleiner dan vorm 1 = 401,99 kN.
      { naam: "rij apart: kolomflens", lees: (u, t) => t.r1[0], ref: 401.99, eigen: 386.8, eenheid: "kN",
        uitleg: "de bron rekent vorm 2 uit op 386,80 kN maar neemt bij het samenstellen vorm 1 (401,99 kN); het blad neemt de kleinste. Niet maatgevend" },
      { naam: "rij apart: kolomlijf op trek", lees: (u, t) => t.r1[1], ref: 474.0, eenheid: "kN" },
      { naam: "rij 1: kopplaat", lees: (u, t) => t.r1[2], ref: 244.51, eenheid: "kN" },
      { naam: "rij 2: kopplaat", lees: (u, t) => t.r2[2], ref: 332.24, eenheid: "kN" },
      { naam: "rij 2: liggerlijf op trek", lees: (u, t) => t.r2[3], ref: 741.63, eenheid: "kN" },
      { naam: "rij 3: kopplaat", lees: (u, t) => t.r3[2], ref: 292.04, eenheid: "kN" },
      { naam: "rij 3: liggerlijf op trek", lees: (u, t) => t.r3[3], ref: 651.89, eenheid: "kN" },
      { naam: "groep 1+2: kolomflens", lees: (u, t) => t.g12[0], ref: 631.42, eenheid: "kN" },
      { naam: "groep 1+2: kolomlijf op trek", lees: (u, t) => t.g12[1], ref: 579.04, eenheid: "kN" },
      { naam: "groep 2+3: kolomflens", lees: (u, t) => t.g23[0], ref: 621.92, eenheid: "kN" },
      { naam: "groep 2+3: kolomlijf op trek", lees: (u, t) => t.g23[1], ref: 573.25, eenheid: "kN" },
      // Hand: Σl_eff = 80 + 345,2 = 425,2 mm; vorm 1 = 4·0,25·425,2·15²·235/49,24 = 456,6 kN.
      { naam: "groep 2+3: kopplaat", lees: (u, t) => t.g23[2], ref: 467.13, eigen: 456.6, eenheid: "kN",
        uitleg: "volgt uit α: Σl_eff = 80 + 345,2 = 425,2 mm in plaats van 435,0 mm. Niet maatgevend" },
      // Hand: 425,2·10,2·235 = 1019,2 kN.
      { naam: "groep 2+3: liggerlijf op trek", lees: (u, t) => t.g23[3], ref: 1042.74, eigen: 1019.2, eenheid: "kN",
        uitleg: "volgt uit α: 425,2·10,2·235 = 1019 kN. Niet maatgevend" },
      { naam: "groep 1+2+3: kolomflens", lees: (u, t) => t.g13[0], ref: 783.53, eenheid: "kN" },
      { naam: "groep 1+2+3: kolomlijf op trek", lees: (u, t) => t.g13[1], ref: 653.21, eenheid: "kN" },
      { naam: "rij 3 na de groepen", lees: (u, t) => t.r3[4], ref: 76.46, eenheid: "kN" },
      { naam: "kolomlijf op afschuiving V_wp,Rd", lees: (u) => u.V_wp_Rd, ref: 548.88, eenheid: "kN" },
      { naam: "kolomlijf op druk, b_eff", lees: (u) => u.b_eff_c, ref: 274.81, eenheid: "mm" },
      { naam: "ω", lees: (u) => u.ω_c, ref: 0.834, eenheid: "" },
      { naam: "ρ", lees: (u) => u.ρ_c, ref: 0.901, eenheid: "" },
      { naam: "kolomlijf op druk F_c,wc,Rd", lees: (u) => u.F_c_wc, ref: 460.9, eenheid: "kN" },
      { naam: "liggerflens op druk F_c,fb,Rd", lees: (u) => u.F_c_fb, ref: 1065.3, eenheid: "kN" },
      { naam: "F_t1,Rd", lees: (u) => u.F_t1_Rd, ref: 244.51, eenheid: "kN" },
      { naam: "F_t2,Rd", lees: (u) => u.F_t2_Rd, ref: 216.39, eenheid: "kN" },
      { naam: "h_1", lees: (u) => u.h_1, ref: 527, eenheid: "mm" },
      { naam: "h_2", lees: (u) => u.h_2, ref: 442, eenheid: "mm" },
      { naam: "M_j,Rd", lees: (u) => u.M_j_Rd, ref: 224.5, eenheid: "kNm" },
      { naam: "F_v,Rd per bout", lees: (u) => u.F_v_Rd, ref: 141.2, eenheid: "kN" },
      { naam: "dwarskrachtweerstand", lees: (u) => u.V_Rd, ref: 726.2, eenheid: "kN" },
    ],
  },
  {
    groep: "kopplaat",
    bestand: "kopplaat-moment.ts",
    titel: "M2 — uitstekende kopplaat aan een onverstijfde kolom, tweezijdig",
    bron: "[P398] bijlage C, voorbeeld C.1, p. 83–105",
    gegevens: "ligger h = 533,1, b = 209,3, t_w = 10,1, t_f = 15,6, r = 12,7 mm in S275 aan kolom h = 266,7, b = 258,8, t_w = 12,8, t_f = 20,5, r = 12,7 mm; kolom en kopplaat met f_y = 265 en f_u = 410 N/mm² (eigen waarden); kopplaat 250 × 25, lassen a = 8,5 mm (trekflens) en 5,66 mm (lijf en drukflens); bouten M24 8.8, w = 100 mm; rij 1 op 40 mm boven de flens en 50 mm van de bovenrand, rij 2 op 60 mm onder de bovenkant van de flens, rij 3 90 mm lager; gelijke en tegengestelde momenten (β = 0)",
    invoer: { h_b: "533.1", b_b: "209.3", t_wb: "10.1", t_fb: "15.6", r_b: "12.7", staal_b: "275", h_c: "266.7", b_c: "258.8", t_wc: "12.8", t_fc: "20.5", r_c: "12.7", staal_c: "0", f_yc: "265", f_uc: "410", zijden: "0", b_p: "250", t_p: "25", a_f: "8.5", a_w: "5.66", a_d: "5.66", u_o: "46.9", staal_p: "0", f_yp: "265", f_up: "410", bout: "24", klasse: "88", d_0: "26", w_b: "100", x_1: "40", e_x: "50", x_2: "60", p_23: "90", M_Ed: "400", V_Ed: "200" },
    tabel: true,
    rijen: [
      { naam: "m kolomflens", lees: (u) => u.m_c, ref: 33.4, eenheid: "mm" },
      { naam: "m kopplaat", lees: (u) => u.m_p, ref: 38.6, eenheid: "mm" },
      { naam: "m_x rij 1", lees: (u) => u.m_x, ref: 30.4, eenheid: "mm" },
      { naam: "m_2 rij 2", lees: (u) => u.m_2, ref: 34.8, eenheid: "mm" },
      // Hand: met α = 7,344 is λ_1,lim = 1,25/4,594 = 0,2721, λ_2,lim = 7,344·0,2721/2 = 0,9991, de exponent
      // 0,185·7,344^1,785 = 6,503 en λ_1 = 0,2721 + 0,7279·((0,9991 − 0,3063)/0,9991)^6,503 = 0,3395: de λ_1 van het voorbeeld.
      { naam: "α (figuur 6.11)", lees: (u) => u.α, ref: 7.5, eigen: 7.344, eenheid: "",
        uitleg: "de bron leest α af door interpolatie in de figuur; de formules uit bijlage G van dezelfde publicatie geven bij λ_1 = 0,339 en λ_2 = 0,306 een α van 7,34" },
      { naam: "kolomflens, l_eff cirkelvormig", lees: (u) => u.l_c_cp, ref: 210, eenheid: "mm" },
      { naam: "kolomflens, l_eff overig", lees: (u) => u.l_c_nc, ref: 233, eenheid: "mm" },
      { naam: "kopplaat rij 1, l_eff", lees: (u) => u.l_p1_nc, ref: 125, eenheid: "mm" },
      { naam: "kopplaat rij 2, l_eff cirkelvormig", lees: (u) => u.l_p2_cp, ref: 243, eenheid: "mm" },
      // Hand: α·m = 7,344·38,55 = 283,1 mm.
      { naam: "kopplaat rij 2, l_eff overig (α·m)", lees: (u) => u.l_p2_nc, ref: 290, eigen: 283.1, eenheid: "mm",
        uitleg: "volgt uit α: 7,34·38,55 = 283,1 mm. Niet maatgevend: de bouten bepalen rij 2" },
      { naam: "kopplaat rij 3, l_eff overig", lees: (u) => u.l_p3_nc, ref: 248, eenheid: "mm" },
      { naam: "rij apart: kolomflens", lees: (u, t) => t.r1[0], ref: 398, eenheid: "kN" },
      { naam: "rij apart: kolomlijf op trek", lees: (u, t) => t.r1[1], ref: 790, eenheid: "kN" },
      { naam: "rij 1: kopplaat", lees: (u, t) => t.r1[2], ref: 377, eenheid: "kN" },
      { naam: "rij 2: kopplaat", lees: (u, t) => t.r2[2], ref: 406, eenheid: "kN" },
      { naam: "rij 2: liggerlijf op trek", lees: (u, t) => t.r2[3], ref: 675, eenheid: "kN" },
      { naam: "groep 1+2: kolomflens", lees: (u, t) => t.g12[0], ref: 697, eenheid: "kN" },
      { naam: "groep 1+2: kolomlijf op trek", lees: (u, t) => t.g12[1], ref: 1126, eenheid: "kN" },
      { naam: "groep 2+3: kolomflens", lees: (u, t) => t.g23[0], ref: 691, eenheid: "kN" },
      { naam: "groep 2+3: kolomlijf op trek", lees: (u, t) => t.g23[1], ref: 1096, eenheid: "kN" },
      { naam: "groep 2+3: kopplaat", lees: (u, t) => t.g23[2], ref: 812, eenheid: "kN" },
      { naam: "groep 2+3: liggerlijf op trek", lees: (u, t) => t.g23[3], ref: 1052, eenheid: "kN" },
      { naam: "groep 1+2+3: kolomflens", lees: (u, t) => t.g13[0], ref: 988, eenheid: "kN" },
      { naam: "groep 1+2+3: kolomlijf op trek", lees: (u, t) => t.g13[1], ref: 1431, eenheid: "kN" },
      { naam: "rij 1 na de groepen", lees: (u, t) => t.r1[4], ref: 377, eenheid: "kN" },
      { naam: "rij 2 na de groepen", lees: (u, t) => t.r2[4], ref: 320, eenheid: "kN" },
      { naam: "rij 3 na de groepen", lees: (u, t) => t.r3[4], ref: 291, eenheid: "kN" },
      { naam: "kolomlijf op druk, b_eff", lees: (u) => u.b_eff_c, ref: 248, eenheid: "mm" },
      { naam: "kolomlijf op druk F_c,wc,Rd", lees: (u) => u.F_c_wc, ref: 841, eenheid: "kN" },
      { naam: "liggerflens op druk F_c,fb,Rd", lees: (u) => u.F_c_fb, ref: 1254, eenheid: "kN" },
      { naam: "F_t3,Rd na de begrenzing door de druk", lees: (u) => u.F_t3_Rd, ref: 144, eenheid: "kN" },
      { naam: "h_1", lees: (u) => u.h_1, ref: 565, eenheid: "mm" },
      { naam: "h_2", lees: (u) => u.h_2, ref: 465, eenheid: "mm" },
      { naam: "h_3", lees: (u) => u.h_3, ref: 375, eenheid: "mm" },
      { naam: "M_j,Rd", lees: (u) => u.M_j_Rd, ref: 416, eenheid: "kNm" },
      { naam: "dwarskrachtweerstand", lees: (u) => u.V_Rd, ref: 500, eenheid: "kN" },
    ],
  },
];

/** De tabel met de weerstanden per rij en per groep uit de uitvoer van de kopplaatverbinding, in kN. */
function kopTabel(tekst) {
  const rij = (kop) => {
    const m = tekst.match(new RegExp(`${kop} ((?:[\\d—]+ ?){4,5})`));
    return m ? m[1].trim().split(" ").map((x) => (x === "—" ? NaN : Number(x))) : [];
  };
  return { r1: rij("Rij 1"), r2: rij("Rij 2"), r3: rij("Rij 3"), g12: rij("Groep rij 1 en 2"), g23: rij("Groep rij 2 en 3"), g13: rij("Groep rij 1, 2 en 3") };
}

/** V3 met een andere belasting: dezelfde voetplaat, alleen N_Ed of M_Ed anders. */
function voetplaatV3(anders) {
  const v = VOORBEELDEN.find((x) => x.titel.startsWith("V3"));
  return doorreken(v.bestand, { ...v.invoer, ...anders }).uit;
}

const GROEPEN = { hoeklassen: "Hoeklassen", trekstaaf: "Geboute trekverbinding", dwarskracht: "Liggeraansluiting op dwarskracht", voetplaat: "Kolomvoetplaat", kopplaat: "Kopplaatverbinding ligger-kolom" };

console.log("\n1. Gepubliceerde rekenvoorbeelden");
const tabellen = {};
for (const v of VOORBEELDEN) {
  console.log(`\n  ${v.titel} (${v.bron})`);
  const r = doorreken(v.bestand, v.invoer);
  const regels = [`**${v.titel}.** ${v.bron}. ${v.gegevens}.`, "", "| Grootheid | Referentie | Blad | Afwijking | Opmerking |", "|---|---|---|---|---|"];
  for (const rij of v.rijen) {
    const ons = rij.lees(r.uit, v.tabel ? kopTabel(r.tekst) : undefined);
    const eenheid = rij.eenheid ? ` ${rij.eenheid}` : "";
    const afw = ons === undefined ? NaN : (ons - rij.ref) / rij.ref;
    if (rij.eigen === undefined) {
      waar(`${rij.naam} = ${ons === undefined ? "ontbreekt" : nl(ons)}${eenheid} (bron: ${nl(rij.ref)}), ${pct(afw)}`, Math.abs(afw) <= TOL);
      regels.push(`| ${rij.naam} | ${nl(rij.ref)}${eenheid} | ${nl(ons)}${eenheid} | ${pct(afw)} | |`);
    } else {
      const ok = ons !== undefined && Math.abs(ons - rij.eigen) <= 2e-3 * Math.abs(rij.eigen);
      waar(`${rij.naam} = ${ons === undefined ? "ontbreekt" : nl(ons)}${eenheid} (hand: ${nl(rij.eigen)}; bron: ${nl(rij.ref)}, verklaard)`, ok && Math.abs(afw) > TOL, `afwijking ${pct(afw)}`);
      regels.push(`| ${rij.naam} | ${nl(rij.ref)}${eenheid} | ${nl(ons)}${eenheid} | ${pct(afw)} | Verklaard: ${rij.uitleg}. |`);
    }
  }
  (tabellen[v.groep] ??= []).push(regels.join("\n"));
}

// De tabellen in de documentatie: tussen <!-- tabel:groep --> en <!-- /tabel:groep -->.
{
  let doc = readFileSync(DOC, "utf8").replace(/\r\n/g, "\n");
  const bewaar = process.argv.includes("--bewaar");
  for (const groep of Object.keys(GROEPEN)) {
    const begin = `<!-- tabel:${groep} -->`;
    const eind = `<!-- /tabel:${groep} -->`;
    const i = doc.indexOf(begin);
    const j = doc.indexOf(eind);
    const hoort = `\n${tabellen[groep].join("\n\n")}\n`;
    if (i < 0 || j < 0) {
      waar(`docs/staalverbindingen.md heeft de tabel van ${GROEPEN[groep]}`, false, `merktekens ${begin} ontbreken`);
    } else if (bewaar) {
      doc = doc.slice(0, i + begin.length) + hoort + doc.slice(j);
    } else {
      waar(`docs/staalverbindingen.md: de tabel van ${GROEPEN[groep]} is gelijk aan deze uitkomsten`, doc.slice(i + begin.length, j) === hoort, "draai met --bewaar");
    }
  }
  if (bewaar) {
    writeFileSync(DOC, doc);
    console.log("\n  docs/staalverbindingen.md bijgewerkt.");
  }
}

// ── 2. Onafhankelijke uitwerking ─────────────────────────────────────────────────────────
// Buiten het blad om, in N en mm. Dezelfde regels, anders opgeschreven.

/** Hoeklassen: richtingsmethode en vereenvoudigde methode. */
function handLas(i) {
  const staal = { 235: [360, 0.8], 275: [430, 0.85], 355: [490, 0.9], 420: [520, 1.0], 460: [540, 1.0] };
  const [f_u, β_w] = i.staal === 0 ? [i.f_u, i.β_w] : staal[i.staal];
  const l = i.eind ? i.l : i.l - 2 * i.a;
  const β_L = i.overlap ? Math.min(1, Math.max(1.2 - 0.2 * i.l / (150 * i.a), 0)) : 1;
  // Krachten per mm las, aan het zwaarste einde.
  const nN = Math.abs(i.N) * 1e3 / (i.n * l) + 6 * Math.abs(i.M) * 1e6 / (i.n * l * l);
  const nD = Math.abs(i.Vd) * 1e3 / (i.n * l);
  const nP = Math.abs(i.Vp) * 1e3 / (i.n * l);
  // Op de keeldoorsnede, 45° gedraaid. In de ene las tellen de twee beenkrachten op in σ en af in τ, in de
  // andere las andersom. Met de factor 3 op τ in (4.1) is die tweede maatgevend; de grootste σ zit in de eerste.
  const som = (nN + nD) / (Math.SQRT2 * i.a), verschil = Math.abs(nN - nD) / (Math.SQRT2 * i.a), τp = nP / i.a;
  const σ_v = Math.max(Math.sqrt(som * som + 3 * (verschil * verschil + τp * τp)), Math.sqrt(verschil * verschil + 3 * (som * som + τp * τp)));
  const UC_r = Math.max(σ_v / (β_L * f_u / (β_w * 1.25)), som / (0.9 * f_u / 1.25));
  const UC_v = Math.hypot(nN, nD, nP) / (β_L * f_u / (Math.sqrt(3) * β_w * 1.25) * i.a);
  const UC_det = Math.max(3 / i.a, Math.max(30, 6 * i.a) / l);
  return { UC_r, UC_v, UC_det, UC_hoogst: Math.max(i.methode === 2 ? UC_v : UC_r, UC_det) };
}

/** Geboute trekverbinding: boutgroep volgens 3.7, doorsnede en blokafscheuring. */
function handTrek(i) {
  const f_u = i.f_u, f_y = i.f_y, d = i.d, d0 = i.d0;
  const A_s = { 12: 84.3, 16: 157, 20: 245, 22: 303, 24: 353, 27: 459, 30: 561, 36: 817 }[d];
  const f_ub = Math.floor(i.klasse / 10) * 100;
  const A_b = i.schacht ? Math.PI * d * d / 4 : A_s;
  const α_v = i.schacht ? 0.6 : (i.klasse === 109 || i.klasse === 68 ? 0.5 : 0.6);
  const n2 = i.hoek ? 1 : i.n2;
  const e2 = i.hoek ? i.e2 : (i.b - (n2 - 1) * i.p2) / 2;
  const A = i.hoek ? i.A : i.b * i.t;
  const L_j = (i.n1 - 1) * i.p1;
  const β_Lf = L_j > 15 * d ? Math.min(1, Math.max(0.75, 1 - (L_j - 15 * d) / (200 * d))) : 1;
  const F_v = i.nst * β_Lf * α_v * f_ub * A_b / 1.25;
  const stuik = (αd, k1, t) => k1 * Math.min(αd, f_ub / f_u, 1) * f_u * d * t / 1.25;
  const k_rand = Math.min(2.8 * e2 / d0 - 1.7, n2 > 1 ? 1.4 * i.p2 / d0 - 1.7 : Infinity, 2.5);
  const k_binnen = Math.min(n2 > 1 ? 1.4 * i.p2 / d0 - 1.7 : Infinity, 2.5);
  const α_e = i.e1 / (3 * d0), α_es = i.e1s / (3 * d0), α_i = i.p1 / (3 * d0) - 0.25;
  // 3.6.1(10): enkelsnedig met één boutrij, dus één bout in de krachtrichting, hoeveel er ook naast elkaar zitten.
  const enkel = i.nst === 1 && i.n1 === 1;
  const grens = (F, t) => (enkel ? Math.min(F, 1.5 * f_u * d * t / 1.25) : F);
  // Elke bout apart: de kleinste stuikweerstand van staaf (alle staven samen) en schetsplaat.
  const bouten = [];
  for (let lijn = 0; lijn < n2; lijn++) {
    const k1 = lijn === 0 || lijn === n2 - 1 ? k_rand : k_binnen;
    for (let rij = 0; rij < i.n1; rij++) {
      const staaf = grens(stuik(rij === 0 ? α_e : α_i, k1, i.nst * i.t), i.nst * i.t);
      const plaat = rij === i.n1 - 1 ? grens(stuik(α_es, k_binnen, i.ts), i.ts) : stuik(α_i, k_binnen, i.ts);
      bouten.push(Math.min(staaf, plaat));
    }
  }
  const F_Rd = F_v >= Math.max(...bouten) ? bouten.reduce((a, b) => a + b, 0) : bouten.length * Math.min(F_v, ...bouten);
  // 3.10.3(2): met het korte been aangesloten telt het gelijkbenige hoekstaal met dat been.
  const A_net = (i.kort ? Math.min(A, (2 * i.kort - i.t) * i.t) : A) - n2 * d0 * i.t;
  const β2 = Math.min(0.7, Math.max(0.4, 0.4 + 0.3 * (i.p1 - 2.5 * d0) / (2.5 * d0)));
  const β3 = Math.min(0.7, Math.max(0.5, 0.5 + 0.2 * (i.p1 - 2.5 * d0) / (2.5 * d0)));
  const N_u = !i.hoek ? 0.9 * A_net * f_u / 1.25
    : i.n1 === 1 ? 2 * (e2 - 0.5 * d0) * i.t * f_u / 1.25
    : (i.n1 === 2 ? β2 : β3) * A_net * f_u / 1.25;
  const l_v = (e) => e + (i.n1 - 1) * i.p1 - (i.n1 - 0.5) * d0;
  const V_st = i.hoek
    ? 0.5 * f_u * (e2 - d0 / 2) * i.t / 1.25 + f_y * l_v(i.e1) * i.t / Math.sqrt(3)
    : f_u * Math.min((n2 - 1) * (i.p2 - d0), 2 * e2 - d0) * i.t / 1.25 + f_y * 2 * l_v(i.e1) * i.t / Math.sqrt(3);
  const V_pl = f_u * (n2 - 1) * (i.p2 - d0) * i.ts / 1.25 + f_y * 2 * l_v(i.e1s) * i.ts / Math.sqrt(3);
  const N = i.N * 1e3;
  const UC_afst = Math.max(1.2 * d0 / i.e1, 1.2 * d0 / i.e1s, 1.2 * d0 / e2, i.n1 > 1 ? 2.2 * d0 / i.p1 : 0, n2 > 1 ? 2.4 * d0 / i.p2 : 0);
  const u = { UC_bout: N / F_Rd, UC_br: N / i.nst / (A * f_y), UC_net: N / i.nst / N_u, UC_blok: N / i.nst / V_st, UC_blok_s: N / V_pl, UC_afst };
  return { ...u, F_Rd: F_Rd / 1e3, UC_hoogst: Math.max(...Object.values(u)) };
}

/** Liggeraansluiting op dwarskracht: kopplaat of dubbele hoekstalen. */
function handDwars(i) {
  const STAAL = { 235: [360, 0.8], 275: [430, 0.85], 355: [490, 0.9], 460: [540, 1.0] };
  const f_yb = i.sb, [f_ub1, β_w] = STAAL[i.sb], f_yp = i.sp, [f_up, β_wp] = STAAL[i.sp], f_yo = i.so, f_uo = STAAL[i.so][0];
  const d = i.d, d0 = i.d0, f_ub = Math.floor(i.klasse / 10) * 100;
  const A_s = { 12: 84.3, 16: 157, 20: 245, 22: 303, 24: 353, 27: 459, 30: 561 }[d];
  const F_v = (i.klasse === 109 || i.klasse === 68 ? 0.5 : 0.6) * f_ub * A_s / 1.25;
  const kop = i.soort === 1;
  const e2 = kop ? (i.bp - i.p3) / 2 : i.e2;
  const h_p = 2 * i.e1 + (i.n1 - 1) * i.p1;
  const stuik = (αd, k1, fu, t) => k1 * Math.min(αd, f_ub / fu, 1) * fu * d * t / 1.25;
  const α_e = i.e1 / (3 * d0), α_i = i.n1 > 1 ? i.p1 / (3 * d0) - 0.25 : Infinity;
  // Aan het ondersteunende deel: per bout de kleinste stuik van plaat (of hoekstaal) en ondersteuning.
  const k_p = Math.min(2.8 * e2 / d0 - 1.7, kop ? 1.4 * i.p3 / d0 - 1.7 : Infinity, 2.5);
  const k_o = Math.min(i.e2o > 0 ? 2.8 * i.e2o / d0 - 1.7 : Infinity, kop ? 1.4 * i.p3 / d0 - 1.7 : Infinity, 2.5);
  const F_bo = stuik(α_i, k_o, f_uo, i.to);
  const bouten = [];
  for (let lijn = 0; lijn < 2; lijn++) for (let rij = 0; rij < i.n1; rij++) bouten.push(Math.min(stuik(rij === 0 ? α_e : α_i, k_p, f_up, i.tp), F_bo));
  const F_Rd = 0.8 * F_v >= Math.max(...bouten) ? bouten.reduce((a, b) => a + b, 0) : bouten.length * Math.min(0.8 * F_v, ...bouten);
  const V = i.V * 1e3;
  const u = { UC_bout: V / F_Rd };
  // Plaat of hoekstaal op afschuiving.
  const k_bt = !kop || (h_p < 1.36 * i.p3 && i.n1 > 1) ? 0.5 : 1;
  const V_g = 2 * h_p * i.tp * f_yp / (1.27 * Math.sqrt(3));
  const V_n = 2 * i.tp * (h_p - i.n1 * d0) * f_up / (Math.sqrt(3) * 1.25);
  const V_b = 2 * (k_bt * f_up * i.tp * (e2 - d0 / 2) / 1.25 + f_yp * i.tp * (h_p - i.e1 - (i.n1 - 0.5) * d0) / Math.sqrt(3));
  const V_m = kop && h_p < 1.36 * i.p3 ? 2 * (i.tp * h_p * h_p / 6) * f_yp / ((i.p3 - i.tw) / 2) : Infinity;
  u.UC_plaat = V / Math.min(V_g, V_n, V_b, V_m);
  if (kop) {
    u.UC_lijfbout = 0;
    u.UC_lijf = V / (h_p * i.tw * f_yb / Math.sqrt(3));
    // Volledig sterke las: f_u/β_w van het zwakste deel, ligger of kopplaat (4.5.3.2(6)).
    u.UC_las = 1.25 * f_yb * i.tw / (Math.SQRT2 * Math.min(f_ub1 / β_w, f_up / β_wp)) / i.aw;
  } else {
    // Boutgroep in het lijf: het moment V·z geeft op de buitenste bout een horizontale kracht β·V.
    const β = 6 * i.z / (i.n1 * (i.n1 + 1) * i.p1);
    const paar = (ver, hor) => 1 / Math.hypot(1 / ver, β * i.n1 / hor);
    const V_1 = 2 * i.n1 * F_v / Math.hypot(1, β * i.n1);
    const V_2 = 2 * i.n1 * paar(
      stuik(Math.min(α_e, α_i), Math.min(2.8 * e2 / d0 - 1.7, 2.5), f_up, i.tp),
      stuik(e2 / (3 * d0), Math.min(2.8 * i.e1 / d0 - 1.7, 1.4 * i.p1 / d0 - 1.7, 2.5), f_up, i.tp));
    const V_3 = i.n1 * paar(
      stuik(Math.min(i.e1b / (3 * d0), α_i), Math.min(2.8 * i.e2b / d0 - 1.7, 2.5), f_ub1, i.tw),
      stuik(i.e2b / (3 * d0), Math.min(2.8 * i.e1b / d0 - 1.7, 1.4 * i.p1 / d0 - 1.7, 2.5), f_ub1, i.tw));
    u.UC_lijfbout = V / Math.min(V_1, V_2, V_3);
    const A = 2 * i.b * i.tf + (i.h - 2 * i.tf) * i.tw + (4 - Math.PI) * i.r * i.r;
    const A_v = A - 2 * i.b * i.tf + (i.tw + 2 * i.r) * i.tf;
    u.UC_lijf = V / Math.min(
      A_v * f_yb / Math.sqrt(3),
      (A_v - i.n1 * d0 * i.tw) * f_ub1 / (Math.sqrt(3) * 1.25),
      0.5 * f_ub1 * i.tw * (i.e2b - d0 / 2) / 1.25 + f_yb * i.tw * (i.e1b + (i.n1 - 1) * i.p1 - (i.n1 - 0.5) * d0) / Math.sqrt(3));
    u.UC_las = 0;
  }
  const t_lim = (fy) => 0.36 * d * Math.sqrt(f_ub / fy);
  u.UC_rot = Math.min(i.tp / t_lim(f_yp), i.to / t_lim(f_yo));
  u.UC_afst = Math.max(1.2 * d0 / i.e1, 1.2 * d0 / e2, i.n1 > 1 ? 2.2 * d0 / i.p1 : 0, kop ? 2.4 * d0 / i.p3 : Math.max(1.2 * d0 / i.e2b, 1.2 * d0 / i.e1b), i.e2o > 0 ? 1.2 * d0 / i.e2o : 0);
  return { ...u, F_Rd: F_Rd / 1e3, UC_hoogst: Math.max(...Object.values(u)) };
}

/** Kolomvoetplaat: drukpunt, trekpunt, evenwicht en dwarskracht. Krachten in N, maten in mm. */
function handVoet(i) {
  const f_cd = i.fck / 1.5;
  // EN 1992-1-1 6.7: het verdeeloppervlak is gelijkvormig aan de plaat, dus de kleinste verhouding van de twee richtingen.
  const k_j = i.kj ?? Math.min(Math.min(i.lf, 3 * i.lp, i.lp + i.df) / i.lp, Math.min(i.bf, 3 * i.bp, i.bp + i.df) / i.bp);
  const f_jd = 2 / 3 * k_j * f_cd;
  const c = i.tp * Math.sqrt(i.fyp / (3 * f_jd));
  // Drukpunt: het T-stuk onder een flens, begrensd door de plaatrand en het halve lijf.
  const half = (i.h - 2 * i.tf) / 2;
  const A_fl = (i.tf + Math.min(c, (i.lp - i.h) / 2) + Math.min(c, half)) * (i.b + 2 * Math.min(c, (i.bp - i.b) / 2));
  const W_pl = i.b * i.tf * (i.h - i.tf) + i.tw * (i.h - 2 * i.tf) ** 2 / 4;
  const F_C = Math.min(f_jd * A_fl, W_pl * i.fyc / (i.h - i.tf));
  const A_lijf = Math.max(2 * half - 2 * Math.min(c, half), 0) * (i.tw + 2 * Math.min(c, (i.bp - i.tw) / 2));
  const N_j = f_jd * (2 * A_fl + A_lijf);
  // Trekpunt: T-stuk van de plaat buiten de flens, tabel 6.6 en 6.2.
  const A_s = { 16: 157, 20: 245, 22: 303, 24: 353, 27: 459, 30: 561, 36: 817 }[i.d];
  const z_T = i.lp / 2 - i.ex, e = (i.bp - i.w) / 2, m = z_T - i.h / 2 - 0.8 * i.af * Math.SQRT2;
  const l_cp = Math.min(2 * Math.PI * m, Math.PI * m + i.w, Math.PI * m + 2 * e);
  const l_nc = Math.min(4 * m + 1.25 * i.ex, e + 2 * m + 0.625 * i.ex, 0.5 * i.bp, 0.5 * i.w + 2 * m + 0.625 * i.ex);
  const l_1 = Math.min(l_cp, l_nc);
  const Mpl = (l) => 0.25 * l * i.tp ** 2 * i.fyp;
  const F_t = (i.gesneden ? 0.85 : 1) * 0.9 * i.fub * A_s / 1.25;
  // Doorponsen van de plaat onder de moer; f_u van de plaat uit tabel 3.1, bij een eigen vloeigrens die vloeigrens.
  const d_m = { 16: 25.9, 20: 32.3, 22: 34.5, 24: 38.8, 27: 44.2, 30: 49.6, 36: 59.3 }[i.d];
  const B_p = 0.6 * Math.PI * d_m * i.tp * (i.fup ?? { 235: 360, 275: 430, 355: 490, 460: 540 }[i.fyp]) / 1.25;
  const F_ta = Math.min(F_t, B_p, i.NRda > 0 ? i.NRda * 1e3 : Infinity);
  const L_b = 8 * i.d + i.tg + i.tp + i.tr + 0.4 * i.d, L_grens = 8.8 * m ** 3 * A_s * (i.na / 2) / (l_1 * i.tp ** 3);
  const n = Math.min(i.ex, 1.25 * m);
  // 6.2.6.11(2): voor de plaat telt een wrikkracht niet mee (vorm 1-2), voor de ankers wel (vorm 2).
  const F_T = L_b <= L_grens
    ? Math.min(2 * Mpl(l_1) / m, (2 * Mpl(l_nc) + n * i.na * F_ta) / (m + n), i.na * F_ta)
    : Math.min(2 * Mpl(l_1) / m, i.na * F_ta);
  void B_p;
  // Evenwicht; N druk positief.
  const z_C = (i.h - i.tf) / 2, z = z_T + z_C, N = i.N * 1e3, M = Math.abs(i.M) * 1e6, V = i.V * 1e3;
  const T = (M - N * z_C) / z, C = (M + N * z_T) / z;
  let UC_C = 0, UC_T = 0, F_TEd = 0;
  if (T > 0 && C > 0) { F_TEd = T; UC_T = T / F_T; UC_C = C / F_C; }
  else if (T <= 0) UC_C = M > 0 ? (N / 2 + M / (2 * z_C)) / F_C : N / N_j;
  else { F_TEd = -N / 2 + M / (2 * z_T); UC_T = F_TEd / F_T; }
  // Dwarskracht: wrijving en ankers.
  const F_f = 0.2 * Math.max(N, 0);
  const F_vb = i.alleenWrijving ? 0 : Math.min(0.44 - 0.0003 * i.fyb, 0.5) * i.fub * A_s / 1.25;
  const UC_V = V > 0 ? V / (F_f + 2 * i.na * F_vb) : 0;
  const V_a = i.alleenWrijving ? 0 : Math.max(V - F_f, 0) / (2 * i.na);
  const UC_VT = F_TEd > 0 && V_a > 0 ? V_a / F_vb + F_TEd / i.na / (1.4 * F_ta) : 0;
  return { UC_C, UC_T, UC_V, UC_VT, F_T_Rd: F_T / 1e3, F_C_Rd: F_C / 1e3, N_j_Rd: N_j / 1e3, UC_hoogst: Math.max(UC_C, UC_T, UC_V, UC_VT), trek: F_TEd > 0 };
}

/** Kopplaatverbinding ligger-kolom: de componentenmethode voor een willekeurig aantal rijen. N en mm. */
function handKop(i) {
  const STAAL = { 235: [360, 0.8], 275: [430, 0.85], 355: [490, 0.9], 460: [540, 1.0] };
  const f_yb = i.sb, [f_ul, β_w] = STAAL[i.sb];
  const [f_yc, f_uc] = i.kolom ?? [i.sc, STAAL[i.sc][0]];
  const [f_yp, f_up] = i.plaat ?? [i.sp, STAAL[i.sp][0]];
  // Lassen: f_u/β_w van het zwakste deel, ligger of kopplaat; bij een eigen staalsoort van de plaat β_w = 1,0.
  const f_uw = Math.min(f_ul / β_w, f_up / (i.plaat ? 1.0 : STAAL[i.sp][1]));
  const A_s = { 16: 157, 20: 245, 24: 353, 27: 459, 30: 561 }[i.d], f_ub = i.klasse === 109 ? 1000 : 800;
  // Bout op trek, begrensd door het doorponsen van de dunste plaat onder kop of moer.
  const d_m = { 16: 25.9, 20: 32.3, 24: 38.8, 27: 44.2, 30: 49.6 }[i.d];
  const F_t = Math.min(0.9 * f_ub * A_s, 0.6 * Math.PI * d_m * Math.min(i.tp * f_up, i.tfc * f_uc)) / 1.25;
  const e_c = (i.bc - i.w) / 2, e_p = (i.bp - i.w) / 2;
  const m_c = (i.w - i.twc) / 2 - 0.8 * i.rc, m_p = (i.w - i.twb) / 2 - 0.8 * i.aw * Math.SQRT2;
  const n_c = Math.min(e_c, e_p, 1.25 * m_c), n_p = Math.min(e_p, e_c, 1.25 * m_p);
  const m_x = i.x1 - 0.8 * i.af * Math.SQRT2, n_x = Math.min(i.ex, 1.25 * m_x), m_2 = i.x2 - i.tfb - 0.8 * i.af * Math.SQRT2;
  // α: de kromme voor een vaste α daalt met α; eerst grof aflopen, dan het interval verfijnen.
  const λ1 = m_p / (m_p + e_p), λ2 = m_2 / (m_p + e_p);
  const kromme = (α) => { const l1 = 1.25 / (α - 2.75), l2 = α * l1 / 2; return λ2 >= l2 ? l1 : l1 + (1 - l1) * ((l2 - λ2) / l2) ** (0.185 * α ** 1.785); };
  let onder = 4.45, boven = 8;
  for (let a = 4.45; a < 8; a += 0.01) if (kromme(a) > λ1) onder = a; else { boven = a; break; }
  for (let k = 0; k < 60; k++) { const mid = (onder + boven) / 2; if (kromme(mid) > λ1) onder = mid; else boven = mid; }
  const α = (onder + boven) / 2;
  // Het T-stuk van tabel 6.2 voor nb bouten.
  const Mpl = (l, t, fy) => 0.25 * l * t * t * fy;
  const vorm1 = (l, t, fy, m) => 4 * Mpl(l, t, fy) / m;
  const vorm2 = (l, t, fy, m, n, nb) => (2 * Mpl(l, t, fy) + n * nb * F_t) / (m + n);
  const tstuk = (l1, l2, t, fy, m, n, nb) => Math.min(vorm1(l1, t, fy, m), vorm2(l2, t, fy, m, n, nb), nb * F_t);
  const A_c = 2 * i.bc * i.tfc + (i.hc - 2 * i.tfc) * i.twc + (4 - Math.PI) * i.rc ** 2;
  const A_vc = A_c - 2 * i.bc * i.tfc + (i.twc + 2 * i.rc) * i.tfc;
  const ω = (b) => (i.β === 0 ? 1 : 1 / Math.sqrt(1 + (i.β === 1 ? 1.3 : 5.2) * (b * i.twc / A_vc) ** 2));
  // De rijen op trek, van boven naar beneden, met hun afstand tot het hart van de drukflens.
  const rijen = [];
  if (i.uitstek) rijen.push({ h: i.hb - i.tfb / 2 + i.x1, soort: "boven" });
  rijen.push({ h: i.hb - i.tfb / 2 - i.x2, soort: "eerste" });
  if (i.tweeOnder) rijen.push({ h: i.hb - i.tfb / 2 - i.x2 - i.p23, soort: "onder" });
  // Kolomzijde: flens op buiging en lijf op trek, voor een groep die 'span' hoog is (0 = een rij apart).
  const kolom = (span, aantal) => {
    const cp = 2 * Math.PI * m_c + 2 * span, nc = 4 * m_c + 1.25 * e_c + span, l1 = Math.min(cp, nc);
    const b = vorm2(nc, i.tfc, f_yc, m_c, n_c, 2 * aantal) <= vorm1(l1, i.tfc, f_yc, m_c) ? nc : l1;
    return Math.min(tstuk(l1, nc, i.tfc, f_yc, m_c, n_c, 2 * aantal), ω(b) * b * i.twc * f_yc);
  };
  // Kopplaatzijde: een rij apart, en de groep van de rijen onder de flens.
  const plaat = (rij) => {
    if (rij.soort === "boven") {
      const cp = Math.min(2 * Math.PI * m_x, Math.PI * m_x + i.w, Math.PI * m_x + 2 * e_p);
      const nc = Math.min(4 * m_x + 1.25 * i.ex, e_p + 2 * m_x + 0.625 * i.ex, 0.5 * i.bp, 0.5 * i.w + 2 * m_x + 0.625 * i.ex);
      return tstuk(Math.min(cp, nc), nc, i.tp, f_yp, m_x, n_x, 2);
    }
    const cp = 2 * Math.PI * m_p, nc = rij.soort === "eerste" ? α * m_p : 4 * m_p + 1.25 * e_p, l1 = Math.min(cp, nc);
    return Math.min(tstuk(l1, nc, i.tp, f_yp, m_p, n_p, 2), l1 * i.twb * f_yb);
  };
  const plaatGroep = (span) => {
    const cp = 2 * Math.PI * m_p + 2 * span, nc = span + α * m_p, l1 = Math.min(cp, nc);
    return Math.min(tstuk(l1, nc, i.tp, f_yp, m_p, n_p, 4), l1 * i.twb * f_yb);
  };
  // 6.2.7.2(6) tot (8): elke rij ten hoogste zijn eigen weerstand en wat elke groep overlaat.
  const F = [];
  rijen.forEach((rij, r) => {
    let f = Math.min(kolom(0, 1), plaat(rij));
    for (let b = 0; b < r; b++) {
      const eerder = F.slice(b, r).reduce((x, y) => x + y, 0);
      f = Math.min(f, kolom(rijen[b].h - rij.h, r - b + 1) - eerder);
      if (rijen[b].soort !== "boven") f = Math.min(f, plaatGroep(rijen[b].h - rij.h) - eerder);
    }
    F.push(Math.max(f, 0));
  });
  // Druk en afschuiving begrenzen de som, van onder af.
  const s_p = i.tp + Math.min(i.tp, Math.max(i.uo - i.ad * Math.SQRT2, 0));
  const b_c = i.tfb + 2 * Math.SQRT2 * i.ad + 5 * (i.tfc + i.rc) + s_p;
  const λp = 0.932 * Math.sqrt(b_c * (i.hc - 2 * (i.tfc + i.rc)) * f_yc / (210000 * i.twc ** 2));
  const k_wc = (i.σc ?? 0) <= 0.7 * f_yc ? 1 : Math.max(1.7 - i.σc / f_yc, 0);
  const F_cwc = ω(b_c) * k_wc * (λp <= 0.72 ? 1 : (λp - 0.2) / λp ** 2) * b_c * i.twc * f_yc;
  const W = i.bb * i.tfb * (i.hb - i.tfb) + i.twb * (i.hb - 2 * i.tfb) ** 2 / 4 + (4 - Math.PI) * i.rb ** 2 * (i.hb / 2 - i.tfb - 0.2234 * i.rb);
  // Liggerflens op druk: M_c,Rd, verlaagd als de dwarskracht boven de helft van die van het lijf komt, en bij
  // een ligger hoger dan 600 mm draagt het lijf ten hoogste 20 % bij: ten hoogste b·t_f·f_y/0,8 (6.2.6.7(1)).
  const h_w = i.hb - 2 * i.tfb, V_pl = h_w * i.twb * f_yb / Math.sqrt(3);
  const ρ = i.V * 1e3 > 0.5 * V_pl ? Math.min((2 * i.V * 1e3 / V_pl - 1) ** 2, 1) : 0;
  const F_cfb = Math.min((W - ρ * i.twb * h_w * h_w / 4) * f_yb / (i.hb - i.tfb), i.hb > 600 ? i.bb * i.tfb * f_yb / 0.8 : Infinity);
  let rest = Math.min(i.β === 0 ? Infinity : 0.9 * f_yc * A_vc / Math.sqrt(3) / i.β, F_cwc, F_cfb);
  const T = F.map((f) => { const t = Math.max(Math.min(f, rest), 0); rest -= t; return t; });
  // 6.2.7.2(9).
  for (let x = 0; x < T.length; x++) if (T[x] > 1.9 * F_t) for (let r = x + 1; r < T.length; r++) T[r] = Math.min(T[r], T[x] * rijen[r].h / rijen[x].h);
  const M = T.reduce((som, t, r) => som + t * rijen[r].h, 0);
  // Dwarskracht: rijen zonder trek volledig, bouten op trek voor 0,4/1,4.
  const n_t = T.filter((t) => t > 0).length, n_v = i.ns + T.length - n_t;
  const k1 = Math.min(2.8 * Math.min(e_p, e_c) / i.d0 - 1.7, 1.4 * i.w / i.d0 - 1.7, 2.5);
  const α_d = i.tweeOnder ? Math.min(i.p23 / (3 * i.d0) - 0.25, 1) : 1;
  const stuik = (fu, t) => k1 * Math.min(α_d, f_ub / fu, 1) * fu * i.d * t / 1.25;
  const V_Rd = (2 * n_v + 2 * n_t * 0.4 / 1.4) * Math.min((i.klasse === 109 ? 0.5 : 0.6) * f_ub * A_s / 1.25, stuik(f_up, i.tp), stuik(f_uc, i.tfc));
  const flens = T.reduce((som, t, r) => som + (rijen[r].soort === "onder" ? 0 : t), 0);
  const u = {
    UC_M: i.M * 1e6 / M,
    UC_V: i.V > 0 ? i.V * 1e3 / V_Rd : 0,
    UC_lf: flens / (i.af * f_uw / (Math.SQRT2 * 1.25) * (2 * i.bb - i.twb - 2 * i.rb)),
    UC_lw: Math.max(1.25 * f_yb * i.twb / (Math.SQRT2 * f_uw) / i.aw, i.V * 1e3 / (2 * i.aw * (i.hb - 2 * (i.tfb + i.rb)) * f_uw / (Math.sqrt(3) * 1.25))),
    UC_afst: Math.max(1.2 * i.d0 / e_p, 1.2 * i.d0 / e_c, 2.4 * i.d0 / i.w, i.uitstek ? 1.2 * i.d0 / i.ex : 0, i.tweeOnder ? 2.2 * i.d0 / i.p23 : 0),
  };
  return { ...u, α, M_j_Rd: M / 1e6, V_Rd: V_Rd / 1e3, UC_hoogst: Math.max(...Object.values(u)) };
}

function vergelijk(naam, uit, hand, namen, tol = 1e-6) {
  for (const n of namen) {
    getest++;
    const ons = uit[n];
    const ok = ons !== undefined && Math.abs(ons - hand[n]) <= tol * Math.max(Math.abs(hand[n]), 1e-9);
    if (!ok) fouten++;
    console.log(`  ${ok ? "OK    " : "FOUT  "} ${naam}: ${n} = ${ons === undefined ? "ontbreekt" : Number(ons.toPrecision(6))} (hand: ${Number(hand[n].toPrecision(6))})`);
  }
}

console.log("\n2. Onafhankelijke uitwerking");
{
  const LAS = [
    ["standaard", {}, { staal: 235, a: 5, l: 200, n: 2, eind: true, overlap: false, N: 150, Vp: 0, Vd: 0, M: 0, methode: 1 }],
    ["N, V langs, V dwars en M", { staalsoort: "355", a: "6", l_las: "250", N_Ed: "120", V_par: "90", V_dw: "40", M_Ed: "4" }, { staal: 355, a: 6, l: 250, n: 2, eind: true, overlap: false, N: 120, Vp: 90, Vd: 40, M: 4, methode: 1 }],
    ["enkele las zonder einden, druk", { n_las: "1", exc: "1", eindkraters: "0", N_Ed: "-60", V_dw: "80" }, { staal: 235, a: 5, l: 200, n: 1, eind: false, overlap: false, N: -60, Vp: 0, Vd: 80, M: 0, methode: 1 }],
    ["lange overlapnaad, vereenvoudigd", { staalsoort: "275", a: "4", l_las: "900", overlap: "1", N_Ed: "0", V_par: "500", methode: "2" }, { staal: 275, a: 4, l: 900, n: 2, eind: true, overlap: true, N: 0, Vp: 500, Vd: 0, M: 0, methode: 2 }],
    ["eigen staal", { staalsoort: "0", f_u: "510", β_w: "0.9", N_Ed: "200", M_Ed: "-2" }, { staal: 0, f_u: 510, β_w: 0.9, a: 5, l: 200, n: 2, eind: true, overlap: false, N: 200, Vp: 0, Vd: 0, M: -2, methode: 1 }],
  ];
  for (const [naam, invoer, i] of LAS) {
    const r = doorreken("hoeklassen.ts", invoer);
    const h = handLas(i);
    vergelijk(`las, ${naam}`, r.uit, h, ["UC_r", "UC_v", "UC_det"]);
    waar(`las, ${naam}: UC_max = ${r.uit.UC_max} is de hoogste UC, naar boven afgerond`, r.uit.UC_max === Math.ceil(h.UC_hoogst * 100 - 1e-9) / 100, String(h.UC_hoogst));
  }
  // Trek en dwarskracht samen, elk 300 kN op een dubbele las a = 5, l = 200 in S235: per las n = 300000/(2·200)
  // = 750 N/mm in beide richtingen. In de zwaarste las is σ_⊥ = 0 en τ_⊥ = 1500/(√2·5) = 212,13 N/mm², dus
  // σ_v = √3·212,13 = 367,42 N/mm² tegen f_u/(β_w·γ_M2) = 360/(0,8·1,25) = 360 N/mm²: UC = 1,0206.
  {
    const u = doorreken("hoeklassen.ts", { N_Ed: "300", V_dw: "300" }).uit;
    waar("trek en dwarskracht samen: de zwaarste las heeft τ_⊥ = 212,1 N/mm² en σ_v = 367,4 N/mm², UC = 1,021", Math.abs(u.τ_lr - 212.132) < 1e-3 && Math.abs(u.σ_lr) < 1e-9 && Math.abs(u.σ_v - 367.423) < 1e-3 && Math.abs(u.UC_r - 1.02062) < 1e-5, `${u.τ_lr} ${u.σ_v} ${u.UC_r}`);
  }
  // De lange overlapnaad: 1,2 − 0,2·900/(150·4) = 0,9.
  waar("lange overlapnaad: β_Lw = 1,2 − 0,2·900/600 = 0,9", Math.abs(doorreken("hoeklassen.ts", LAS[3][1]).uit.β_Lw - 0.9) < 1e-9);

  const B = { hoek: false, nst: 1, b: 160, t: 10, ts: 12, f_y: 235, f_u: 360, d: 20, d0: 22, klasse: 88, schacht: false, n1: 3, n2: 2, p2: 80, p1: 70, e1: 40, e1s: 40, N: 250 };
  const TREK = [
    ["standaard", {}, B],
    ["hoekstaal, één staaf", { staaf: "2" }, { ...B, hoek: true, A: 1510, e2: 35 }],
    ["hoekstaal, twee staven", { staaf: "2", n_st: "2" }, { ...B, hoek: true, nst: 2, A: 1510, e2: 35 }],
    ["hoekstaal, twee bouten", { staaf: "2", n_1: "2", N_Ed: "100" }, { ...B, hoek: true, A: 1510, e2: 35, n1: 2, N: 100 }],
    ["hoekstaal, één bout", { staaf: "2", n_1: "1", N_Ed: "40" }, { ...B, hoek: true, A: 1510, e2: 35, n1: 1, N: 40 }],
    ["strip, één bout, enkelsnedig", { n_1: "1", n_2: "1", N_Ed: "50" }, { ...B, n1: 1, n2: 1, N: 50 }],
    ["brede strip: het blok scheurt naar de randen", { b_st: "200", p_2: "120" }, { ...B, b: 200, p2: 120 }],
    ["twee bouten naast elkaar, enkelsnedig", { b_st: "200", t_st: "6", t_s: "6", n_1: "1", n_2: "2", p_2: "100", e_1: "66", e_1s: "66", N_Ed: "100" }, { ...B, b: 200, t: 6, ts: 6, n1: 1, n2: 2, p2: 100, e1: 66, e1s: 66, N: 100 }],
    ["ongelijkbenig hoekstaal met het korte been", { staaf: "2", A_st: "2270", t_st: "12", e_2: "40", been: "2", b_k: "80", staalsoort: "275", t_s: "15", p_1: "80", e_1: "50", e_1s: "50", N_Ed: "200" }, { ...B, hoek: true, A: 2270, t: 12, e2: 40, kort: 80, f_y: 275, f_u: 430, ts: 15, p1: 80, e1: 50, e1s: 50, N: 200 }],
    ["lange verbinding, drie lijnen", { n_1: "8", n_2: "3", p_2: "60", b_st: "220", staalsoort: "355", N_Ed: "500" }, { ...B, n1: 8, n2: 3, p2: 60, b: 220, f_y: 355, f_u: 490, N: 500 }],
    ["M24 10.9 door de schacht, dunne schetsplaat", { bout: "24", klasse: "109", vlak: "2", d_0: "26", t_s: "6", p_1: "90", e_1: "50", e_1s: "45", p_2: "90", b_st: "200" }, { ...B, d: 24, d0: 26, klasse: 109, schacht: true, ts: 6, p1: 90, e1: 50, e1s: 45, p2: 90, b: 200 }],
  ];
  for (const [naam, invoer, i] of TREK) {
    const r = doorreken("trekstaaf-bouten.ts", invoer);
    const h = handTrek(i);
    vergelijk(`trek, ${naam}`, r.uit, h, ["F_Rd", "UC_bout", "UC_br", "UC_net", "UC_blok", "UC_blok_s", "UC_afst"]);
    waar(`trek, ${naam}: UC_max = ${r.uit.UC_max} is de hoogste UC, naar boven afgerond`, r.uit.UC_max === Math.ceil(h.UC_hoogst * 100 - 1e-9) / 100, String(h.UC_hoogst));
  }
  // Lange verbinding: L_j = 7·70 = 490 > 15·20 = 300, β_Lf = 1 − 190/4000 = 0,9525.
  waar("lange verbinding: β_Lf = 1 − (490 − 300)/(200·20) = 0,9525", Math.abs(doorreken("trekstaaf-bouten.ts", TREK.find(([naam]) => naam.startsWith("lange verbinding"))[1]).uit.β_Lf - 0.9525) < 1e-9);
  // Brede strip 200 mm met p_2 = 120: e_2 = 40 mm; tussen de lijnen (120 − 22)·10 = 980 mm², naar de randen
  // (2·40 − 22)·10 = 580 mm². Het kleinste telt.
  waar("brede strip: A_nt = (2·e_2 − d_0)·t = 580 mm², kleiner dan (p_2 − d_0)·t = 980 mm²", Math.abs(doorreken("trekstaaf-bouten.ts", TREK[6][1]).uit.A_nt - 580) < 1e-9);
  // Twee bouten naast elkaar in een enkelsnedige verbinding zijn nog steeds één boutrij: elk begrensd op
  // 1,5·360·20·6/1,25 = 51,84 kN, samen 103,68 kN (zonder de grens 2·2,5·1,0·360·20·6/1,25 = 172,8 kN).
  {
    const u = doorreken("trekstaaf-bouten.ts", TREK.find(([naam]) => naam.startsWith("twee bouten naast elkaar"))[1]).uit;
    waar("twee bouten naast elkaar, enkelsnedig: de boutgroep is 2·51,84 = 103,68 kN (3.6.1(10))", Math.abs(u.F_b_e - 51.84) < 1e-9 && Math.abs(u.F_Rd - 103.68) < 1e-9, `${u.F_b_e} ${u.F_Rd}`);
  }
  // L120×80×12 met het korte been: A_eq = (2·80 − 12)·12 = 1776 mm², A_net = 1776 − 22·12 = 1512 mm²,
  // β_3 = 0,5 + 0,2·(80 − 55)/55 = 0,5909, N_u,Rd = 0,5909·1512·430/1,25 = 307,3 kN (met de volle doorsnede 408 kN).
  {
    const u = doorreken("trekstaaf-bouten.ts", TREK.find(([naam]) => naam.startsWith("ongelijkbenig"))[1]).uit;
    waar("korte been: A_eq = 1776 mm², A_net = 1512 mm², N_u,Rd = 307,3 kN (3.10.3(2))", Math.abs(u.A_eq - 1776) < 1e-9 && Math.abs(u.A_net - 1512) < 1e-9 && Math.abs(u.N_u_Rd - 307.35) < 0.01, `${u.A_eq} ${u.A_net} ${u.N_u_Rd}`);
  }
  // Eén bout, enkelsnedig: de stuik is begrensd op 1,5·f_u·d·t/γ_M2 = 1,5·360·20·10/1,25 = 86,4 kN.
  waar("één bout, enkelsnedig: stuik begrensd op 1,5·f_u·d·t/γ_M2 = 86,4 kN (3.6.1(10))", Math.abs(doorreken("trekstaaf-bouten.ts", TREK[5][1]).uit.F_b_e - 86.4) < 1e-9);

  const D = { soort: 1, h: 300, b: 150, tw: 7.1, tf: 10.7, r: 15, sb: 235, so: 235, sp: 235, to: 10, e2o: 0, bp: 160, tp: 10, p3: 90, aw: 4, e2: 40, z: 50, e2b: 40, e1b: 70, d: 20, d0: 22, klasse: 88, n1: 3, p1: 70, e1: 40, V: 120 };
  const DWARS = [
    ["kopplaat, standaard", {}, D],
    ["hoekstalen, standaard", { soort: "2" }, { ...D, soort: 2 }],
    ["kopplaat, één bout per lijn", { n_1: "1", V_Ed: "40" }, { ...D, n1: 1, V: 40 }],
    ["lage brede kopplaat: buiging in het vlak en de halve trekterm", { b_p: "240", p_3: "180", n_1: "2", V_Ed: "60" }, { ...D, bp: 240, p3: 180, n1: 2, V: 60 }],
    ["kopplaat aan een dunne kolomflens met rand", { t_o: "6", e_2o: "30", staal_o: "355", staal_b: "355", a_w: "5" }, { ...D, to: 6, e2o: 30, so: 355, sb: 355, aw: 5 }],
    ["hoekstalen, vijf bouten M24 10.9", { soort: "2", bout: "24", klasse: "109", d_0: "26", n_1: "5", p_1: "80", e_1: "45", e_2: "45", e_2b: "45", e_1b: "90", h_b: "550", b_b: "210", t_w: "11.1", t_f: "17.2", r_b: "24", staal_b: "355", staal_p: "275", z_e: "55", V_Ed: "400" },
      { ...D, soort: 2, d: 24, klasse: 109, d0: 26, n1: 5, p1: 80, e1: 45, e2: 45, e2b: 45, e1b: 90, h: 550, b: 210, tw: 11.1, tf: 17.2, r: 24, sb: 355, sp: 275, z: 55, V: 400 }],
  ];
  for (const [naam, invoer, i] of DWARS) {
    const r = doorreken("ligger-dwarskracht.ts", invoer);
    const h = handDwars(i);
    vergelijk(`dwarskracht, ${naam}`, r.uit, h, ["F_Rd", "UC_bout", ...(i.soort === 2 ? ["UC_lijfbout"] : ["UC_las"]), "UC_plaat", "UC_lijf", "UC_rot", "UC_afst"]);
    waar(`dwarskracht, ${naam}: UC_max = ${r.uit.UC_max} is de hoogste UC, naar boven afgerond`, r.uit.UC_max === Math.ceil(h.UC_hoogst * 100 - 1e-9) / 100, String(h.UC_hoogst));
  }
  const VP = { h: 200, b: 200, tw: 9, tf: 15, fyc: 235, lp: 420, bp: 420, tp: 30, af: 6, fyp: 235, fck: 25, tg: 30, lf: 1600, bf: 1600, df: 1000, d: 24, fub: 800, fyb: 640, na: 2, ex: 50, w: 240, tr: 5, NRda: 0, N: 500, M: 80, V: 50 };
  const VOET = [
    ["standaard, zonder verankering", {}, VP],
    ["met verankering in het beton", { N_Rd_a: "150" }, { ...VP, NRda: 150 }],
    ["alleen druk", { M_Ed: "0", N_Ed: "1500" }, { ...VP, M: 0, N: 1500 }],
    ["kleine excentriciteit: beide flenzen op druk", { M_Ed: "20", N_Ed: "900" }, { ...VP, M: 20, N: 900 }],
    ["trek met een klein moment: beide rijen op trek", { N_Ed: "-100", M_Ed: "5", V_Ed: "20", N_Rd_a: "150" }, { ...VP, N: -100, M: 5, V: 20, NRda: 150 }],
    ["dunne plaat: wrikkrachten", { t_p: "12", N_Ed: "100", M_Ed: "20", N_Rd_a: "150" }, { ...VP, tp: 12, N: 100, M: 20, NRda: 150 }],
    ["fundering zo breed als de voetplaat", { b_f: "420", f_ck: "20", N_Ed: "1200", M_Ed: "0", V_Ed: "0" }, { ...VP, bf: 420, fck: 20, N: 1200, M: 0, V: 0 }],
    ["eigen concentratiefactor, gesneden draad, alleen wrijving", { conc: "2", k_j0: "1.5", draad: "2", schuif: "2", V_Ed: "60", N_Rd_a: "200", staal_p: "355", staal_c: "355" }, { ...VP, kj: 1.5, gesneden: true, alleenWrijving: true, V: 60, NRda: 200, fyp: 355, fyc: 355 }],
    ["voetplaat met een eigen vloeigrens", { staal_p: "0", f_yp: "255", t_p: "10", N_Ed: "50", M_Ed: "12", N_Rd_a: "300" }, { ...VP, fyp: 255, fup: 255, tp: 10, N: 50, M: 12, NRda: 300 }],
    ["dunne plaat met M36: doorponsen begrenst het anker", { anker: "36", t_p: "12", e_x: "60", w_a: "220", N_Ed: "100", M_Ed: "25", N_Rd_a: "450" }, { ...VP, d: 36, tp: 12, ex: 60, w: 220, N: 100, M: 25, NRda: 450 }],
    ["vier ankers M30 10.9 op een grote plaat", { anker: "30", klasse: "109", n_a: "4", l_p: "560", b_p: "500", w_a: "380", e_x: "60", t_p: "40", a_f: "8", h_c: "300", b_c: "300", t_wc: "11", t_fc: "19", N_Ed: "200", M_Ed: "300", V_Ed: "150", N_Rd_a: "400" },
      { ...VP, d: 30, fub: 1000, fyb: 900, na: 4, lp: 560, bp: 500, w: 380, ex: 60, tp: 40, af: 8, h: 300, b: 300, tw: 11, tf: 19, N: 200, M: 300, V: 150, NRda: 400 }],
  ];
  for (const [naam, invoer, i] of VOET) {
    const r = doorreken("kolomvoetplaat.ts", invoer);
    const h = handVoet(i);
    vergelijk(`voetplaat, ${naam}`, { UC_C: 0, UC_T: 0, UC_V: 0, UC_VT: 0, ...r.uit }, h, ["F_T_Rd", "F_C_Rd", "N_j_Rd", "UC_C", "UC_T", "UC_V", "UC_VT"]);
    const oordeel = h.UC_hoogst > 1 ? "voldoet niet" : h.trek && i.NRda <= 0 ? "niet getoetst" : "voldoet";
    const blad = r.r.voldoet === false ? "voldoet niet" : r.r.nietGetoetst ? "niet getoetst" : r.r.voldoet === true ? "voldoet" : "geen";
    waar(`voetplaat, ${naam}: ${oordeel}${oordeel === "niet getoetst" ? "" : `, UC_max = ${r.uit.UC_max}`}`, blad === oordeel && (oordeel === "niet getoetst" ? r.r.uc === null : r.uit.UC_max === Math.ceil(h.UC_hoogst * 100 - 1e-9) / 100), `${blad} ${JSON.stringify(r.r)} ${h.UC_hoogst}`);
  }
  // Doorponsen: B_p,Rd = 0,6·π·59,3·12·360/1,25 = 386,3 kN < F_t,Rd = 0,9·800·817/1,25 = 470,6 kN.
  {
    const u = doorreken("kolomvoetplaat.ts", VOET.find(([naam]) => naam.startsWith("dunne plaat met M36"))[1]).uit;
    waar("dunne plaat met M36: B_p,Rd = 386,3 kN begrenst het anker op trek", Math.abs(u.B_p_Rd - 386.31) < 0.01 && Math.abs(u.F_t_a - u.B_p_Rd) < 1e-9, String(u.B_p_Rd));
  }
  // Dunne plaat: L_b = 8·24 + 30 + 12 + 5 + 9,6 = 248,6 mm ≤ L_b* = 8,8·53,21³·353/(210·12³) = 1290 mm: een wrikkracht
  // kan ontstaan. Voor de plaat telt die niet mee (6.2.6.11(2)): M_pl,1 = 0,25·210·12²·235 = 1,777 kNm en
  // vorm 1-2 = 2·1,777/0,05321 = 66,8 kN. Met vorm 1 (4·M_pl,1/m = 133,5 kN) zou de plaat twee keer zo sterk lijken.
  {
    const u = doorreken("kolomvoetplaat.ts", VOET[5][1]).uit;
    waar("dunne plaat: L_b = 248,6 mm ≤ L_b* = 1290 mm; de plaat zonder wrikkracht, vorm 1-2 = 2·M_pl,1/m = 66,8 kN maatgevend", Math.abs(u.L_b - 248.6) < 1e-6 && Math.abs(u.L_bs - 1289.8) < 0.1 && Math.abs(u.F_T_12 - 66.775) < 0.01 && Math.abs(u.F_T_Rd - u.F_T_12) < 1e-9 && u.F_T_2 > u.F_T_12 && u.F_T_1 === undefined, `${u.L_b} ${u.L_bs} ${u.F_T_12}`);
  }
  // Fundering 1600 lang en 420 breed onder een plaat van 420 × 420: in de lengte 3·420 = 1260 mm (factor 3), in de
  // breedte 420 mm (factor 1). Gelijkvormig aan de plaat blijft factor 1 over: k_j = 1, niet √(3·1) = 1,73.
  {
    const u = doorreken("kolomvoetplaat.ts", VOET.find(([naam]) => naam.startsWith("fundering zo breed"))[1]).uit;
    waar("fundering zo breed als de voetplaat: k_j = 1 en f_jd = 2/3·20/1,5 = 8,89 N/mm²", Math.abs(u.k_j - 1) < 1e-9 && Math.abs(u.f_jd - 8.8889) < 1e-3, `${u.k_j} ${u.f_jd}`);
  }

  const KP = { hb: 360, bb: 170, twb: 8, tfb: 12.7, rb: 18, sb: 235, hc: 240, bc: 240, twc: 10, tfc: 17, rc: 21, sc: 235, β: 1, bp: 200, tp: 20, uo: 20, af: 7, aw: 4, ad: 5, sp: 235,
    d: 20, klasse: 88, d0: 22, w: 100, uitstek: true, x1: 40, ex: 40, x2: 60, tweeOnder: true, p23: 80, ns: 1, M: 100, V: 100 };
  const KOP = [
    ["standaard", {}, KP],
    ["vlakke kopplaat, één rij onder de flens", { uitstek: "0", n_onder: "1", M_Ed: "40" }, { ...KP, uitstek: false, tweeOnder: false, M: 40 }],
    ["vlakke kopplaat, twee rijen", { uitstek: "0", M_Ed: "60", V_Ed: "0" }, { ...KP, uitstek: false, M: 60, V: 0 }],
    ["tweezijdig, gelijk gerichte momenten", { zijden: "2", M_Ed: "60" }, { ...KP, β: 2, M: 60 }],
    ["tweezijdig, tegengestelde momenten, S355", { zijden: "0", staal_b: "355", staal_c: "355", staal_p: "355", M_Ed: "150" }, { ...KP, β: 0, sb: 355, sc: 355, sp: 355, M: 150 }],
    ["dikke plaat en flens: 6.2.7.2(9) begrenst de rijen eronder", { t_p: "35", t_fc: "35", t_wc: "20", staal_c: "355", staal_p: "355", staal_b: "355", h_c: "400", b_c: "300" }, { ...KP, tp: 35, tfc: 35, twc: 20, sc: 355, sp: 355, sb: 355, hc: 400, bc: 300 }],
    ["drukspanning in het kolomlijf boven 0,7·f_y", { σ_c: "200" }, { ...KP, σc: 200 }],
    ["dunne kopplaat met M24: doorponsen begrenst de bout", { bout: "24", d_0: "26", t_p: "8", M_Ed: "40" }, { ...KP, d: 24, d0: 26, tp: 8, M: 40 }],
    ["hoge ligger: het lijf draagt ten hoogste 20 % van de druk", { h_b: "700", zijden: "0", staal_c: "355", t_p: "30", staal_p: "355", bout: "24", klasse: "109", d_0: "26", M_Ed: "250" }, { ...KP, hb: 700, β: 0, sc: 355, tp: 30, sp: 355, d: 24, klasse: 109, d0: 26, M: 250 }],
    ["grote dwarskracht: M_c,Rd van de ligger daalt", { V_Ed: "300", M_Ed: "60" }, { ...KP, V: 300, M: 60 }],
    ["ligger en kolom S355, kopplaat S235: de lassen volgen de plaat", { staal_b: "355", staal_c: "355", a_f: "8", a_w: "6", M_Ed: "120" }, { ...KP, sb: 355, sc: 355, af: 8, aw: 6, M: 120 }],
    ["M24 10.9, eigen staal voor kolom en plaat, twee rijen bij de drukflens", { bout: "24", klasse: "109", d_0: "26", w_b: "120", staal_c: "0", f_yc: "345", f_uc: "470", staal_p: "0", f_yp: "345", f_up: "470", b_p: "240", x_1: "45", e_x: "45", x_2: "65", p_23: "90", n_s: "2", h_b: "450", b_b: "190", t_wb: "9.4", t_fb: "14.6", r_b: "21", staal_b: "355", h_c: "300", b_c: "300", t_wc: "11", t_fc: "19", r_c: "27", a_f: "9", a_w: "5", M_Ed: "250", V_Ed: "200" },
      { ...KP, d: 24, klasse: 109, d0: 26, w: 120, kolom: [345, 470], plaat: [345, 470], bp: 240, x1: 45, ex: 45, x2: 65, p23: 90, ns: 2, hb: 450, bb: 190, twb: 9.4, tfb: 14.6, rb: 21, sb: 355, hc: 300, bc: 300, twc: 11, tfc: 19, rc: 27, af: 9, aw: 5, M: 250, V: 200 }],
  ];
  for (const [naam, invoer, i] of KOP) {
    const r = doorreken("kopplaat-moment.ts", invoer);
    const h = handKop(i);
    vergelijk(`kopplaat, ${naam}`, { UC_V: 0, ...r.uit }, h, ["α", "M_j_Rd", "V_Rd", "UC_M", "UC_V", "UC_lf", "UC_lw", "UC_afst"], 1e-6);
    waar(`kopplaat, ${naam}: UC_max = ${r.uit.UC_max} is de hoogste UC, naar boven afgerond`, r.uit.UC_max === Math.ceil(h.UC_hoogst * 100 - 1e-9) / 100, String(h.UC_hoogst));
  }
  // 6.2.7.2(9): rij 1 draagt 2·F_t,Rd = 282,24 kN > 1,9·141,12 = 268,1 kN, dus rij 2 ≤ 282,24·293,65/393,65 = 210,54 kN
  // en rij 3 ≤ 282,24·213,65/393,65 = 153,18 kN.
  {
    const u = doorreken("kopplaat-moment.ts", KOP[5][1]).uit;
    waar("6.2.7.2(9): rij 2 = 210,54 kN en rij 3 = 153,18 kN, naar hun afstand tot het drukpunt", Math.abs(u.F_t1_Rd - 282.24) < 1e-6 && Math.abs(u.F_t2_Rd - 210.542) < 1e-3 && Math.abs(u.F_t3_Rd - 153.183) < 1e-3, `${u.F_t1_Rd} ${u.F_t2_Rd} ${u.F_t3_Rd}`);
  }
  // Ligger van 700 mm hoog (b = 170, t_f = 12,7, S235): M_c,Rd/(h − t_f) = 584,4/0,6873 = 850,3 kN, maar het lijf
  // mag ten hoogste 20 % dragen: F_c,fb = 170·12,7·235/0,8 = 634,2 kN (6.2.6.7(1)).
  {
    const u = doorreken("kopplaat-moment.ts", { h_b: "700" }).uit;
    waar("hoge ligger: F_c,fb = b·t_f·f_y/0,8 = 634,2 kN, lager dan M_c,Rd/(h − t_f) = 850,3 kN", Math.abs(u.F_c_fb - 634.206) < 1e-3 && Math.abs(u.M_c_Rd / 0.6873 - 850.26) < 0.1, `${u.F_c_fb} ${u.M_c_Rd}`);
  }
  // Dwarskracht 300 kN: het lijf draagt V_pl = (360 − 25,4)·8·235/√3 = 363,2 kN, dus ρ = (2·300/363,2 − 1)² = 0,4252.
  // M_c,Rd = (1019150 − 0,4252·8·334,6²/4)·235 = (1019150 − 95207)·235 = 217,1 kNm en F_c,fb = 217,1/0,3473 = 625,2 kN
  // (zonder dwarskracht 239,5 kNm en 689,6 kN).
  {
    const u = doorreken("kopplaat-moment.ts", { V_Ed: "300" }).uit;
    waar("grote dwarskracht: ρ = 0,4252, M_c,Rd = 217,1 kNm en F_c,fb = 625,2 kN", Math.abs(u.V_pl_b - 363.181) < 1e-3 && Math.abs(u.ρ_b - 0.425194) < 1e-6 && Math.abs(u.M_c_Rd - 217.126) < 1e-3 && Math.abs(u.F_c_fb - 625.182) < 1e-3, `${u.V_pl_b} ${u.ρ_b} ${u.M_c_Rd} ${u.F_c_fb}`);
  }
  // Ligger S355 aan een kopplaat S235: f_u/β_w = 360/0,8 = 450 N/mm² van de plaat. Flenslas a = 6 over
  // 2·170 − 8 − 36 = 296 mm: 6·450/(√2·1,25)·296 = 452,1 kN; a_min = 1,25·355·8/(√2·450) = 5,58 mm.
  {
    const u = doorreken("kopplaat-moment.ts", { staal_b: "355", staal_c: "355", a_f: "6", a_w: "4.7", M_Ed: "140" }).uit;
    waar("ligger S355 aan kopplaat S235: F_w,f = 452,1 kN en a_min = 5,58 mm, met f_u/β_w = 450 N/mm² van de plaat", Math.abs(u.f_uw - 450) < 1e-9 && Math.abs(u.F_w_f - 452.096) < 1e-3 && Math.abs(u.a_min - 5.57829) < 1e-5, `${u.f_uw} ${u.F_w_f} ${u.a_min}`);
  }
  // Doorponsen: B_p,Rd = 0,6·π·38,8·8·360/1,25 = 168,5 kN < F_t,Rd = 0,9·800·353/1,25 = 203,3 kN.
  {
    const u = doorreken("kopplaat-moment.ts", { bout: "24", d_0: "26", t_p: "8", M_Ed: "40" }).uit;
    waar("dunne kopplaat: B_p,Rd = 0,6·π·d_m·t_p·f_u/γ_M2 = 168,5 kN begrenst de bout op trek", Math.abs(u.B_p_Rd - 168.51) < 0.01 && Math.abs(u.F_t_Rd - u.B_p_Rd) < 1e-9, String(u.B_p_Rd));
  }
  // α op de rand van de figuur: ver van de flens (λ_2 groot) is α = 4 + 1,25·e/m, de waarde van een rij zonder flens.
  {
    const u = doorreken("kopplaat-moment.ts", { x_2: "150", p_23: "50", h_b: "600" }).uit;
    const verwacht = 4 + 1.25 * u.e_p / u.m_p;
    waar(`α ver onder de flens = 4 + 1,25·e/m = ${Number(verwacht.toPrecision(5))}`, Math.abs(u.α - verwacht) < 1e-6, String(u.α));
  }

  // Ligger S355 aan een kopplaat S235: het zwakste deel is de plaat, f_u/β_w = 360/0,8 = 450 N/mm² (ligger 490/0,9 = 544).
  // a_min = 1,25·355·7,1/(√2·450) = 3150,6/636,4 = 4,95 mm; met f_u en β_w van de ligger was dat 4,09 mm.
  {
    const u = doorreken("ligger-dwarskracht.ts", { staal_b: "355", a_w: "5" }).uit;
    waar("ligger S355 aan kopplaat S235: a_min = 4,95 mm, met f_u/β_w = 450 N/mm² van de plaat", Math.abs(u.f_uw - 450) < 1e-9 && Math.abs(u.a_min - 4.9507) < 1e-3, `${u.f_uw} ${u.a_min}`);
  }
  // De lage kopplaat: h_p = 2·40 + 70 = 150 < 1,36·180 = 244,8, dus buiging in het vlak:
  // V_Rd,m = 2·(10·150²/6)·235/((180 − 7,1)/2) = 2·37500·235/86,45 = 203,9 kN.
  waar("lage kopplaat: V_Rd,m = 2·W_el·f_y/((p_3 − t_w)/2) = 203,9 kN", Math.abs(doorreken("ligger-dwarskracht.ts", DWARS[3][1]).uit.V_Rd_m - 203.875) < 0.01, String(doorreken("ligger-dwarskracht.ts", DWARS[3][1]).uit.V_Rd_m));
}

// ── 3. De toestanden ─────────────────────────────────────────────────────────────────────
console.log("\n3. De toestanden");
{
  const BLADEN = [
    ["hoeklassen.ts", { N_Ed: "900" }, [{ a: "0" }, { l_las: "0" }, { eindkraters: "0", l_las: "8" }, { staalsoort: "0", f_u: "0" }]],
    ["trekstaaf-bouten.ts", { N_Ed: "900" }, [{ N_Ed: "0" }, { N_Ed: "-10" }, { d_0: "20" }, { t_st: "0" }, { n_1: "2.5" }, { p_1: "20" }, { b_st: "90" }, { staalsoort: "0", f_y: "500", f_u: "400" }, { d_0: "24" }, { bout: "12", d_0: "14" }, { staaf: "2", A_st: "200" }, { staaf: "2", been: "2", b_k: "30" }]],
    ["kolomvoetplaat.ts", { M_Ed: "400", N_Rd_a: "200" }, [{ N_Ed: "0", M_Ed: "0", V_Ed: "0" }, { V_Ed: "-5" }, { t_p: "0" }, { l_p: "150" }, { e_x: "5" }, { e_x: "120" }, { n_a: "1" }, { t_g: "100" }, { conc: "2", k_j0: "4" }, { klasse: "0", f_ub: "300", f_yb: "400" }], { N_Rd_a: "200" }],
    ["kopplaat-moment.ts", { M_Ed: "400" }, [{ M_Ed: "0" }, { V_Ed: "-1" }, { w_b: "40" }, { w_b: "220" }, { x_2: "15" }, { x_1: "5" }, { p_23: "20" }, { p_23: "200" }, { d_0: "20" }, { d_0: "24" }, { b_p: "150" }, { t_p: "0" }, { n_s: "0" }, { h_c: "900", t_wc: "8" }, { staal_c: "0", f_yc: "500", f_uc: "400" }]],
    ["ligger-dwarskracht.ts", { V_Ed: "900" }, [{ V_Ed: "0" }, { h_b: "100" }, { t_o: "0" }, { p_3: "20" }, { d_0: "20" }, { n_1: "1.5" }, { soort: "2", n_1: "1" }, { soort: "2", e_1b: "20" }, { e_2o: "5" }, { a_w: "0" }, { d_0: "24" }, { soort: "2", z_e: "30" }, { soort: "2", e_1: "60" }]],
  ];
  for (const [bestand, zwaar, ongeldig, basis = {}] of BLADEN) {
    const goed = doorreken(bestand, basis);
    waar(`${bestand}: de standaardinvoer voldoet, met een UC`, goed.r.voldoet === true && goed.r.uc !== null && goed.r.uc <= 1, JSON.stringify(goed.r));
    const niet = doorreken(bestand, zwaar);
    waar(`${bestand}: een te grote last voldoet niet`, niet.r.voldoet === false && niet.r.uc > 1, JSON.stringify(niet.r));
    for (const invoer of ongeldig) {
      const r = doorreken(bestand, invoer);
      waar(`${bestand}: ${JSON.stringify(invoer)} is ongeldige invoer, zonder UC en zonder oordeel`, r.r.uc === null && r.r.voldoet === null && r.r.nietGetoetst === true && /ongeldige invoer/.test(r.tekst), JSON.stringify(r.r));
    }
  }
  // Nooit 'voldoet' met een UC boven 1: de last loopt op tot ver boven de weerstand.
  // Bij de hoeklassen staat de niet gekozen methode er alleen ter vergelijking bij.
  for (const [bestand, telt, last, basis] of [["hoeklassen.ts", (k) => k !== "UC_v", "N_Ed", {}], ["trekstaaf-bouten.ts", () => true, "N_Ed", {}], ["ligger-dwarskracht.ts", () => true, "V_Ed", {}], ["ligger-dwarskracht.ts", () => true, "V_Ed", { soort: "2" }], ["kolomvoetplaat.ts", () => true, "M_Ed", { N_Rd_a: "200" }], ["kolomvoetplaat.ts", () => true, "N_Ed", { M_Ed: "0", V_Ed: "0" }], ["kopplaat-moment.ts", () => true, "M_Ed", {}], ["kopplaat-moment.ts", () => true, "V_Ed", { M_Ed: "50" }]]) {
    let mis = "";
    let vorige = 0;
    for (let N = 20; N <= 1500; N += 20) {
      const r = doorreken(bestand, { ...basis, [last]: String(N) });
      const hoogst = Math.max(...Object.entries(r.uit).filter(([k]) => k.startsWith("UC_") && k !== "UC_max" && telt(k)).map(([, w]) => w));
      if ((hoogst > 1) !== (r.r.voldoet === false) || r.uit.UC_max < hoogst - 1e-12 || r.uit.UC_max < vorige) mis ||= `${last} = ${N}: ${JSON.stringify(r.r)} bij ${hoogst}`;
      vorige = r.uit.UC_max;
    }
    waar(`${bestand}${basis.soort ? ", hoekstalen" : ""}: bij oplopende last volgt het oordeel de hoogste UC, en UC_max daalt nooit`, mis === "", mis);
  }
  // De kolomvoetplaat: zonder de verankering in het beton geen eindoordeel zodra de ankers trek krijgen.
  {
    const zonder = doorreken("kolomvoetplaat.ts", {});
    waar("kolomvoetplaat: ankers op trek zonder verankering in het beton: niet getoetst, geen UC", zonder.r.nietGetoetst === true && zonder.r.uc === null && zonder.r.voldoet === null && /Verankering in het beton EN 1992-4 — niet getoetst/.test(zonder.tekst), JSON.stringify(zonder.r));
    const druk = doorreken("kolomvoetplaat.ts", { M_Ed: "0" });
    waar("kolomvoetplaat: alleen druk heeft geen verankering nodig: voldoet", druk.r.voldoet === true && /geen trek in de ankers/.test(druk.tekst), JSON.stringify(druk.r));
    const zwaar = doorreken("kolomvoetplaat.ts", { M_Ed: "400" });
    waar("kolomvoetplaat: een UC boven 1 wint van 'niet getoetst'", zwaar.r.voldoet === false && zwaar.r.uc > 1, JSON.stringify(zwaar.r));
    const begrensd = doorreken("kolomvoetplaat.ts", { N_Rd_a: "60" });
    waar("kolomvoetplaat: een verankering van 60 kN per anker begrenst het trekpunt op 2·60 = 120 kN", Math.abs(begrensd.uit.F_T_Rd - 120) < 1e-9, String(begrensd.uit.F_T_Rd));
  }
  // De enkele hoeklas: met een kracht dwars op de lasas buigt de las om de wortel (4.12). Dat toetst het blad niet.
  {
    const open = doorreken("hoeklassen.ts", { n_las: "1", N_Ed: "60" });
    waar("hoeklassen: een enkele las op trek zonder opgevangen buiging: niet getoetst, geen UC", open.r.nietGetoetst === true && open.r.uc === null && open.r.voldoet === null && /laswortel \(4\.12\)/.test(open.tekst), JSON.stringify(open.r));
    const dwars = doorreken("hoeklassen.ts", { n_las: "1", N_Ed: "0", V_dw: "40" });
    waar("hoeklassen: ook met alleen een dwarskracht op de enkele las: niet getoetst", dwars.r.nietGetoetst === true && dwars.r.uc === null, JSON.stringify(dwars.r));
    const dicht = doorreken("hoeklassen.ts", { n_las: "1", exc: "1", N_Ed: "60" });
    waar("hoeklassen: een enkele las waarvan de buiging is opgevangen: voldoet", dicht.r.voldoet === true && dicht.r.uc !== null, JSON.stringify(dicht.r));
    const langs = doorreken("hoeklassen.ts", { n_las: "1", N_Ed: "0", V_par: "80" });
    waar("hoeklassen: een enkele las met alleen afschuiving langs de las: voldoet", langs.r.voldoet === true && langs.r.uc !== null, JSON.stringify(langs.r));
    const zwaar = doorreken("hoeklassen.ts", { n_las: "1", N_Ed: "900" });
    waar("hoeklassen: een UC boven 1 wint van 'niet getoetst'", zwaar.r.voldoet === false && zwaar.r.uc > 1, JSON.stringify(zwaar.r));
  }
  // De vereenvoudigde methode is nooit gunstiger dan de richtingsmethode.
  let gunstiger = "";
  for (const N of [0, 50, 150]) for (const Vp of [0, 60]) for (const Vd of [0, 40, 150]) for (const M of [0, 3]) {
    if (N + Vp + Vd + M === 0) continue;
    const u = doorreken("hoeklassen.ts", { N_Ed: String(N), V_par: String(Vp), V_dw: String(Vd), M_Ed: String(M) }).uit;
    if (u.UC_v < u.UC_r - 1e-9) gunstiger ||= `N ${N}, V∥ ${Vp}, V⊥ ${Vd}, M ${M}: ${u.UC_v} < ${u.UC_r}`;
  }
  waar("hoeklassen: de vereenvoudigde methode is nooit gunstiger dan de richtingsmethode", gunstiger === "", gunstiger);
}

console.log(`\n${getest} controles, ${fouten} fout(en).`);
if (fouten > 0) process.exit(1);
console.log("Staalverbindingen: alles klopt.");
