/**
 * Controle van de wapening en de pons in de bedrijfsvloer op palen, los van het blad nagerekend.
 *
 *   1. Drielagenmodel (NEN-EN 1992-1-1, bijlage F): over een raster van de hele plaat de nodige
 *      wapening per buitenlaag. Het blad toetst op een handvol punten; geen plek op het raster
 *      mag zwaarder zijn dan het zwaarste punt van het blad.
 *   2. Pons (6.4): de binnenpaal met en zonder verbrede paalkop, het steunvlak niet groter dan
 *      de paal, en met ponswapening de minimumregels van 9.3.2 en 9.4.3.
 *
 * De plaatmomenten komen uit de vastgelegde antwoorden van check-vloer-ifcx.mjs (--schrijf).
 *
 * Draaien:  node scripts/check-vloer-wapening.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { alsAntwoord, evaluateMetScope, parse } from "../packages/core/dist/index.js";
import { femWaarde } from "../packages/core/dist/femResultaat.js";

const { rekentaalIncludes, rekentaalIncludeStaat, rekentaalImageUrls } = await import("../packages/desktop/src/templates/rekentaal-includes.ts");

const hier = dirname(fileURLToPath(import.meta.url));
const VLOER = readFileSync(join(hier, "../packages/desktop/src/templates/vloer-op-palen.cpd"), "utf8").replace(/\r\n/g, "\n");
const fixture = JSON.parse(gunzipSync(readFileSync(join(hier, "fixtures/fem/vloer-op-palen-ifc.json.gz"))));
const toetsingen = Object.fromEntries(Object.entries(fixture.toetsingen).map(([h, v]) => [h, alsAntwoord(v)]));
const knopen = parse(VLOER, { includes: rekentaalIncludes, includeStaat: rekentaalIncludeStaat, imageUrls: rekentaalImageUrls });

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${detail ? ` (${detail})` : ""}`);
};
const gelijk = (blad, hand, wat, rel = 0.002) => meld(Math.abs(blad - hand) <= rel * Math.abs(hand), wat, `blad ${blad.toFixed(4)}, los ${hand.toFixed(4)}`);

function reken(extra = {}) {
  const { scope } = evaluateMetScope(knopen, { ...fixture.waarden, ...extra }, { CC: 2, RC: 2, K_FI: 1, DesignLife: 50, rekenwijze: 1 }, { toetsModus: "lezen", toetsingen });
  const g = (naam, eenheid) => { const v = scope[naam]; return typeof v === "number" ? v : v?.toNumber?.(eenheid) ?? NaN; };
  return { scope, g, mm: (naam) => g(naam, "mm") };
}
const opp = (d) => Math.PI * d ** 2 / 4;

console.log("1. Drielagenmodel over de hele plaat");
{
  const { scope, g, mm } = reken();
  const [h, c, øo, øb, øbb, a] = ["h", "c_nom", "ø_o", "ø_b", "ø_bb", "a_r"].map(mm);
  const [Lx, Ly, Bx, By, lbx, lby] = ["L_x", "L_y", "B_x", "B_y", "l_bx", "l_by"].map(mm);
  const ao = opp(øo) / mm("s_o");
  const ab = opp(øb) / mm("s_b");
  const abb = opp(øbb) / mm("s_bb");
  const fyd = 500 / 1.15;
  // De trek in richting 1 van een laag, (F.2) tot en met (F.7): n is trek positief.
  const trek = (n1, n2, v) => { const q = Math.abs(v); return Math.max(0, -n1 <= q && -n2 <= q ? n1 + q : -n1 > -n2 ? 0 : n1 + v * v / -n2); };
  let top = { uc: 0 };
  const N = 80;
  for (const combi of ["UGT_vol", "UGT_sb1", "UGT_sb2"]) {
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const x = 1 + (Bx - 2) * i / N;
      const y = 1 + (By - 2) * j / N;
      const u = x - a - Math.round((x - a) / Lx) * Lx;
      const v = y - a - Math.round((y - a) / Ly) * Ly;
      if (Math.hypot(u, v) < mm("d_kop") / 2) continue;
      const bijX = Math.abs(u) <= lbx / 2 && Math.abs(v) <= Ly / 4;
      const bijY = Math.abs(v) <= lby / 2 && Math.abs(u) <= Lx / 4;
      const z = h - c - øo - (c + (bijX || bijY ? Math.max(øb, øbb) : øb));
      const [nx, ny, nxy] = ["mx", "my", "mxy"].map((q) => femWaarde(scope.vloer, combi, q, x / 1000, y / 1000) * 1000 / z);
      const uc = Math.max(
        trek(nx, ny, nxy) / (ao * fyd), trek(ny, nx, nxy) / (ao * fyd),
        trek(-nx, -ny, nxy) / ((ab + (bijX ? abb : 0)) * fyd), trek(-ny, -nx, nxy) / ((ab + (bijY ? abb : 0)) * fyd));
      if (uc > top.uc) top = { uc, combi, x: Math.round(x), y: Math.round(y) };
    }
  }
  meld(top.uc > 0.2, "het raster vindt een maatgevende plek", `${top.uc.toFixed(3)} bij ${top.combi}, x = ${top.x}, y = ${top.y} mm`);
  meld(g("UC_pt") >= 0.995 * top.uc, "geen plek is zwaarder dan het zwaarste punt van het blad", `blad ${g("UC_pt").toFixed(3)}, raster ${top.uc.toFixed(3)}`);
  meld(g("UC_pt") <= 1.08 * top.uc, "het blad is niet onnodig zwaar");
  gelijk(g("ctl_3"), 1, "de uitgeschreven handberekening klopt met FEM Studio");
}

console.log("2. Pons bij de binnenpaal");
for (const breed of ["0", "1"]) {
  const { g, mm } = reken({ kop_breed: breed });
  const paal = mm("pt_maat") * (g("paaltype") === 1 ? 4 / Math.PI : 1);
  const D = breed === "1" ? mm("d_kop") : Math.min(mm("d_kop"), paal);
  const øm = Math.max(mm("ø_b"), mm("ø_bb"));
  const dx = mm("h") - mm("c_nom") - øm / 2;
  const dy = dx - øm;
  const d = (dx + dy) / 2;
  const B = D + 6 * d;
  const a1 = opp(mm("ø_b")) / mm("s_b");
  const a2 = opp(mm("ø_bb")) / mm("s_bb");
  const ρ = Math.min(0.02, Math.sqrt((a1 + a2 * Math.min(1, mm("L_y") / 2 / B)) / dx * (a1 + a2 * Math.min(1, mm("L_x") / 2 / B)) / dy));
  const k = Math.min(2, 1 + Math.sqrt(200 / d));
  const fck = g("f_ck", "MPa");
  const vRc = Math.max(0.12 * k * Math.cbrt(100 * ρ * fck), 0.035 * k ** 1.5 * Math.sqrt(fck));
  const vEd = 1.15 * g("V_bi", "N") / (Math.PI * (D + 4 * d) * d);
  const wat = breed === "1" ? "verbrede paalkop" : "kop even groot als de paal";
  gelijk(mm("c_dr"), D, `steunvlak, ${wat}`);
  gelijk(g("UC_pb"), vEd / vRc, `v_Ed/v_Rd,c, ${wat}`, 0.01);
}
{
  const zonder = reken({ ponswap: "0" });
  const met = reken({ ponswap: "1" });
  gelijk(zonder.g("UC_pons"), zonder.g("UC_p1") > zonder.g("UC_p0") ? zonder.g("UC_p1") : zonder.g("UC_p0"), "zonder ponswapening telt v_Rd,c");
  const d = met.mm("d_1");
  const Amin = 0.08 * Math.sqrt(met.g("f_ck", "MPa")) / 500 * 0.75 * d * 1.5 * d / 1.5;
  gelijk(met.g("A_dmin", "mm^2"), Amin, "minimumwapening per deuvel (9.11)");
  meld(met.g("n_om") >= 2, "minstens twee omtrekken (9.4.3(1))", `${met.g("n_om")}`);
  meld(met.g("UC_pw") >= Math.max(met.g("UC_sw"), met.g("n_om") / met.g("n_p1"), met.g("n_rmin") / met.g("n_rr"), 200 / met.mm("h")) - 1e-9, "elke deelregel telt mee in de UC");
  const klein = reken({ ponswap: "1", "ø_pw": "6" });
  meld(klein.g("UC_pw") >= Amin / opp(klein.mm("ø_pw")) - 1e-6, "een te dunne deuvel telt mee", `UC ${klein.g("UC_pw").toFixed(2)}`);
}

console.log(fouten ? `\n${fouten} fout(en)` : "\nAlles klopt");
process.exit(fouten ? 1 : 0);
