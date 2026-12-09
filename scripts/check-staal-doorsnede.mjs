/**
 * Staaldoorsnede op spanningen (templates/staal-doorsnede.cpd), nagerekend met de hand.
 *
 *  1. De grootheden uit de maten tegen de profieltabel (EN 10365): HEB 400, IPE 300, HEA 200.
 *  2. Het voorbeeld: HEB 400, S235, N = −638 kN, M_y = 263 kNm.
 *  3. Dwarskracht: de spanningstoets (6.19 als vergelijkingsspanning) en de plastische (6.17).
 *  4. De doorsnedeklasse: klasse 3 en 4 bij een slank lijf onder druk, en de vloeigrens boven 40 mm.
 *  5. Elk profiel uit de lijst rekent door, met een eigen nummer en zijn maten.
 *  6. De module in de catalogus, met de normen.
 *
 * Draaien: node scripts/check-staal-doorsnede.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parse, evaluateMetScope } from "../packages/core/dist/index.js";

const { leesResultaat } = await import("../packages/desktop/src/components/calc/bladLezen.ts");
const { modulesPerTemplate } = await import("../packages/desktop/src/components/calc/projectTree.ts");
const { FAMILIES } = await import("../packages/desktop/src/components/tekenen/staalprofielen.ts");

const hier = dirname(fileURLToPath(import.meta.url));
const BLAD = readFileSync(join(hier, "../packages/desktop/src/templates/staal-doorsnede.cpd"), "utf8").replace(/\r\n/g, "\n");
const SCOPE = { CC: 2, RC: 2, K_FI: 1, DesignLife: 50 };

let fouten = 0;
let aantal = 0;
const meld = (ok, wat, detail = "") => {
  aantal++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : ` -> ${detail}`}`);
};
const dichtbij = (a, b, tol) => Number.isFinite(a) && Math.abs(a - b) <= tol;

/** Het nummer van een profiel in de keuzelijst van het blad. */
const nummer = (naam) => Number(new RegExp(`^  ${naam} = (\\d+)$`, "m").exec(BLAD)?.[1]);
const reeks = (naam) => String(["HEA", "HEB", "HEM", "IPE"].indexOf(naam.split(" ")[0]) + 1);
const sleutel = (naam) => ({ HEA: "p_hea", HEB: "p_heb", HEM: "p_hem", IPE: "p_ipe" })[naam.split(" ")[0]];
function reken(naam, invoer = {}) {
  const waarden = { reeks: reeks(naam), [sleutel(naam)]: String(nummer(naam)), ...invoer };
  const { nodes, scope } = evaluateMetScope(parse(BLAD), waarden, SCOPE, {});
  const g = (n, e) => {
    const v = scope[n];
    return v?.toNumber ? (e ? v.toNumber(e) : v.toNumber()) : v;
  };
  return { nodes, g };
}

// ── 1. Grootheden tegen de tabel ─────────────────────────────────────────────
console.log("\n1. De grootheden uit de maten, tegen de profieltabel");
{
  // Tabelwaarden (EN 10365): A (cm²), I_y (cm⁴), W_el,y en W_pl,y (cm³), A_v,z (cm²).
  const TABEL = {
    "HEB 400": [197.8, 57680, 2884, 3232, 69.98],
    "IPE 300": [53.81, 8356, 557.1, 628.4, 25.68],
    "HEA 200": [53.83, 3692, 388.6, 429.5, 18.08],
  };
  for (const [naam, [A, Iy, Wel, Wpl, Avz]] of Object.entries(TABEL)) {
    const { g } = reken(naam);
    const rel = (a, b) => Math.abs(a / b - 1);
    const ok = rel(g("A", "cm^2"), A) < 0.002 && rel(g("I_y", "cm^4"), Iy) < 0.002 && rel(g("W_ely", "cm^3"), Wel) < 0.002
      && rel(g("W_ply", "cm^3"), Wpl) < 0.002 && rel(g("A_vz", "cm^2"), Avz) < 0.003;
    meld(ok, `${naam}: A, I_y, W_el,y, W_pl,y en A_v,z binnen 0,2 %`,
      JSON.stringify([g("A", "cm^2"), g("I_y", "cm^4"), g("W_ely", "cm^3"), g("W_ply", "cm^3"), g("A_vz", "cm^2")]));
  }
}

// ── 2. Het voorbeeld ─────────────────────────────────────────────────────────
console.log("\n2. HEB 400, S235, N = −638 kN, M_y = 263 kNm");
{
  // A = 2·300·24 + 352·13,5 + 4·(1 − π/4)·27² = 19 777,8 mm²; W_el,y = 2 884 026 mm³.
  // Flensrand: σ = −638 000/19 777,8 − 263·10⁶/2 884 026 = −32,26 − 91,19 = −123,45 N/mm²; UC = 123,45/235 = 0,5253.
  // Klasse: flens c = (300 − 13,5 − 54)/2 = 116,25, c/t = 4,84 ≤ 9; lijf c = 298, c/t = 22,07,
  // α = 0,5 + 638 000/(2·298·13,5·235) = 0,8374, grens 396/(13·0,8374 − 1) = 40,1: klasse 1.
  // N_pl = 19 777,8·235 = 4 647,8 kN, n = 0,1373; 0,5·h_w·t_w·f_y = 0,5·352·13,5·235 = 558,4 kN < 638: wel reductie.
  // a = (19 777,8 − 14 400)/19 777,8 = 0,2719; M_pl,y = 3 231 739·235 = 759,46 kNm;
  // M_N,y = 759,46·(1 − 0,1373)/(1 − 0,136) = 758,30 kNm; UC = 263/758,30 = 0,3468.
  const { nodes, g } = reken("HEB 400");
  meld(dichtbij(g("UC_el"), 0.5253, 2e-4), "spanningstoets: UC 0,525 aan de flensrand", `${g("UC_el")} punt ${g("k_el")}`);
  meld(g("k_el") === 1, "maatgevend in punt 1, de rand van de flens");
  meld(g("klasse") === 1 && dichtbij(g("α_w"), 0.8374, 2e-4), "klasse 1, α = 0,837", `${g("klasse")} ${g("α_w")}`);
  meld(dichtbij(g("M_NyRd", "kN*m"), 758.30, 0.05), "M_N,y,Rd = 758,3 kNm (6.36)", String(g("M_NyRd", "kN*m")));
  meld(dichtbij(g("UC_NM"), 0.3468, 2e-4), "N met M: UC 0,347", String(g("UC_NM")));
  const r = leesResultaat(nodes, "x");
  meld(r.voldoet === true && r.uc === 0.53, "het blad: maatgevend de spanningen, UC 0,53, voldoet", JSON.stringify(r));
  const kl = reken("HEB 400", { toets: "2" });
  meld(leesResultaat(kl.nodes, "x").uc === 0.35, "met de toets naar de klasse: UC 0,35");
  const trek = reken("HEB 400", { N_Ed: "638" });
  meld(dichtbij(trek.g("UC_el"), (91.19 + 32.26) / 235, 2e-4), "N als trek: dezelfde spanning, nu aan de onderrand", String(trek.g("UC_el")));
}

// ── 3. Dwarskracht ───────────────────────────────────────────────────────────
console.log("\n3. Dwarskracht in het lijf");
{
  // HEB 400, alleen V_z = 900 kN. A_v,z = 6 998 mm², V_pl,z = 6 998·235/√3 = 949,4 kN: UC 0,948.
  // τ in het zwaartepunt = V·(W_pl,y/2)/(I_y·t_w) = 900 000·1 615 870/(576,8·10⁶·13,5) = 186,8 N/mm²;
  // vergelijkingsspanning √3·186,8 = 323,5 → UC 1,377 (de elastische toets 6.19 is strenger dan 6.17).
  const { g } = reken("HEB 400", { N_Ed: "0", M_yEd: "0", V_zEd: "900" });
  meld(dichtbij(g("UC_Vz"), 0.948, 0.002), "plastisch: V/V_pl,z = 0,948 (6.17)", String(g("UC_Vz")));
  meld(dichtbij(g("UC_el"), 1.377, 0.003) && g("k_el") === 3, "elastisch: √3·τ in het zwaartepunt, UC 1,38", `${g("UC_el")} punt ${g("k_el")}`);
  // Met M_y erbij: ρ = (2·0,948 − 1)² = 0,803 verkleint M_pl,y (6.30).
  const m = reken("HEB 400", { N_Ed: "0", M_yEd: "100", V_zEd: "900" });
  const ρ = (2 * m.g("UC_Vz") - 1) ** 2;
  const Mply = (3231739 - (ρ * 352 ** 2 * 13.5) / 4) * 235 / 1e6;
  meld(dichtbij(m.g("M_plyRd", "kN*m"), Mply, 0.1), `M_pl,y,Rd verkleind door de dwarskracht tot ${Mply.toFixed(1)} kNm`, String(m.g("M_plyRd", "kN*m")));
}

// ── 4. Klasse en vloeigrens ──────────────────────────────────────────────────
console.log("\n4. De doorsnedeklasse en de vloeigrens");
{
  // IPE 600, S460, N = −3000 kN: lijf c = 600 − 38 − 48 = 514, c/t = 42,8 > 42ε = 30,0 (ψ = 1): klasse 4.
  const k4 = reken("IPE 600", { staal: "460", N_Ed: "-3000", M_yEd: "0" });
  meld(k4.g("klasse") === 4, "IPE 600 in S460 onder druk: klasse 4", String(k4.g("klasse")));
  // IPE 400, S355, N = −900 kN, M_y = 60 kNm: lijf c/t = 331/8,6 = 38,5 tussen klasse 2 en 3.
  const k3 = reken("IPE 400", { staal: "355", N_Ed: "-900", M_yEd: "60" });
  meld(k3.g("klasse") === 3, "IPE 400 in S355 met N en M: klasse 3", `${k3.g("klasse")} α ${k3.g("α_w")}`);
  meld(k3.g("UC_kl") === k3.g("UC_el"), "klasse 3: de toets naar de klasse is de spanningstoets");
  // Tabel 3.1: tot 40 mm de volle vloeigrens; HEB 1000 heeft t_f = 36 mm.
  const dik = reken("HEB 1000", { staal: "355" });
  meld(dik.g("f_y", "N/mm^2") === 355, "HEB 1000 (t_f 36 mm) in S355: f_y = 355");
}

// ── 5. Elk profiel ───────────────────────────────────────────────────────────
console.log("\n5. Elk profiel uit de lijst");
{
  const namen = ["HEA", "HEB", "HEM", "IPE"].flatMap((r) => FAMILIES.find((f) => f.id === r).rijen.map((p) => [p.naam, p.maten]));
  const nummers = namen.map(([n]) => nummer(n));
  meld(nummers.every(Number.isFinite) && new Set(nummers).size === namen.length, `${namen.length} profielen, elk een eigen nummer in de keuzelijst`);
  const mis = [];
  for (const [naam, maten] of namen) {
    const { g } = reken(naam);
    const ok = g("h", "mm") === maten.h && g("b", "mm") === maten.b && g("t_f", "mm") === maten.tf && Number.isFinite(g("UC_el")) && Number.isFinite(g("UC_kl"));
    if (!ok) mis.push(naam);
  }
  meld(mis.length === 0, "elk profiel: de maten uit de lijst en een uitkomst", mis.join(", "));
}

// ── 6. Catalogus ─────────────────────────────────────────────────────────────
console.log("\n6. In de catalogus");
{
  const m = modulesPerTemplate["staal-doorsnede"];
  meld(!!m && m.normen?.includes("NEN-EN 1993-1-1"), "staal-doorsnede staat in de catalogus met NEN-EN 1993-1-1", JSON.stringify(m));
}

console.log(`\nStaaldoorsnede: ${aantal} controles, ${fouten} fout(en).`);
process.exit(fouten ? 1 : 0);
