/**
 * Maten kiezen (rekenen/matenKiezen.ts): per onderdeel van een groep bladen de lichtste maat die
 * alle toetsen haalt. Een kleine groep met de hand na te rekenen:
 *
 *   vloer   L = 4 m, q = 5 kN/m, breedte van de strook b_f
 *   ├ balk     M = q·L²/8 = 10 kNm; W = b·h²/6; f = 20 N/mm²
 *   │          71×171: W = 346 020 mm³ → UC 1,445;  71×196: 454 589 → 1,100;
 *   │          71×221: 577 952 → 0,865;             96×221: 781 456 → 0,640
 *   │ └ muur   drukspanning, hangt niet van de balk af
 *   ├ ligger   keuzelijst, met de reactie van de balk plus zijn eigen gewicht
 *   └ strook   breedte b_f, overgenomen van het bovenste blad
 *
 * Draaien:  node scripts/check-maten-kiezen.mjs   (na npm run build --workspace=@ifc-calc/core)
 */
import assert from "node:assert/strict";
import { kiesbaar, kiesMaten, leesMaten } from "../packages/desktop/src/rekenen/matenKiezen.ts";
import { groepVan, rekenVariant } from "../packages/desktop/src/rekenen/varianten.ts";

let aantal = 0;
const ok = (wat) => { aantal++; console.log(`  OK  ${wat}`); };

const oordeel = '#if UC_max ≤ 1\n\'<b>UC = \'round(UC_max; 2)\'</b><span class="oordeel" style="color: green"> ≤ 1,0 → <b>Voldoet</b></span>\n#else\n\'<b>UC = \'round(UC_max; 2)\'</b><span class="oordeel" style="color: red"> > 1,0 → <b>Voldoet niet</b></span>\n#end if\n';
const VLOER = '"Vloer\nL = ?{4}*(m)\nq = ?{5}*(kN/m)\nb_f = ?{300}*(mm)\ns_m = ?{0.5}\n';
const BALK = `"Balk\nL = ?{1}*(m)\nq = ?{1}*(kN/m)\nb = ?{71}*(mm)\nh = ?{171}*(mm)\n//@maten b h = 71 171; 71 196; 71 221; 96 221\nM = q*L^2/8 to kN*m\nUC_max = M/(b*h^2/6*20 N/mm^2)\n${oordeel}`;
const MUUR = `"Muur\ns = ?{0.5}\nUC_max = s\n${oordeel}`;
const LIGGER = `"Ligger\n@select profiel "Profiel"\n  licht = 1\n  midden = 2\n  zwaar = 3\n@end\n//@maten profiel = 1; 2; 3\nb = ?{71}*(mm)\nh = ?{171}*(mm)\nF = 10 kN + b*h*1000 kN/m^3*1 m to kN\nR = if(profiel ≡ 1; 21; if(profiel ≡ 2; 24; 40))*1 kN\nUC_max = F/R\n${oordeel}`;
const STROOK = `"Strook\nb_f = ?{100}*(mm)\nN = 40 kN\n//@maten b_f = 300; 400; 500; 600\nUC_max = N/(b_f*1 m*100 kN/m^2)\n${oordeel}`;

const bladen = (w = {}) => [
  { id: "vloer", ref: "1", naam: "Vloer", source: VLOER, waarden: { ...w.vloer } },
  { id: "balk", ref: "2", ouder: "1", naam: "Balk", source: BALK, waarden: { L: "#1.L", q: "#1.q", ...w.balk } },
  { id: "muur", ref: "3", ouder: "2", naam: "Muur", source: MUUR, waarden: { s: "#1.s_m" } },
  { id: "ligger", ref: "4", ouder: "1", naam: "Ligger", source: LIGGER, waarden: { b: "#2.b", h: "#2.h", ...w.ligger } },
  { id: "strook", ref: "5", ouder: "1", naam: "Strook", source: STROOK, waarden: { b_f: "#1.b_f" } },
];
let gerekend = 0;
const reken = async (lijst, b) => {
  gerekend++;
  return rekenVariant(b.source, b.waarden, {}, b.naam, { ...groepVan(b, b.waarden, lijst), toetsModus: "lezen" });
};
const kies = (w, opties) => kiesMaten(bladen(w), "vloer", reken, opties);
const regel = (u, id) => u.regels.find((r) => r.id === id);

console.log("De regel in het blad");
assert.deepEqual(leesMaten(BALK), [{ velden: ["b", "h"], keuzes: [["71", "171"], ["71", "196"], ["71", "221"], ["96", "221"]] }]);
assert.deepEqual(leesMaten("//@maten b h = 71; 71 196\r\n//@maten = 3\n"), [{ velden: ["b", "h"], keuzes: [["71", "196"]] }]);
ok("velden links, keuzes rechts; een keuze met te weinig waarden telt niet mee");
assert.deepEqual(kiesbaar(bladen(), bladen()[0]).map((b) => b.id), ["balk", "ligger", "strook"]);
ok("alleen de bladen met een regel doen mee");

console.log("\nDe lichtste maat die voldoet");
{
  const begin = bladen();
  const u = await kiesMaten(begin, "vloer", reken);
  assert.deepEqual(regel(u, "balk").nu, ["71", "221"]);
  assert.ok(Math.abs(regel(u, "balk").uc - 10e6 / (71 * 221 ** 2 / 6 * 20)) < 1e-4, String(regel(u, "balk").uc));
  ok("balk 71×221, met de UC van de handberekening");
  // F = 10 + 0,071·0,221·1000 = 25,69 kN: licht (21) en midden (24) zijn te zwak.
  assert.deepEqual(regel(u, "ligger").nu, ["3"]);
  ok("de ligger rekent met de nieuwe balk, niet met de oude");
  assert.deepEqual(u.wijzigingen.vloer, { b_f: "400" });
  assert.equal(u.wijzigingen.strook, undefined);
  ok("een overgenomen maat wordt gezet waar hij staat: op het bovenste blad");
  assert.deepEqual(u.open, []);
  assert.ok(u.uc <= 1 && !u.afgebroken);
  assert.deepEqual(begin, bladen());
  ok("alles voldoet, en de bladen zelf zijn niet aangeraakt");
}
{
  const u = await kies({ vloer: { L: "3" }, balk: { b: "96", h: "221" } });
  // M = 5,625 kNm: 71×171 geeft UC 0,813.
  assert.deepEqual([regel(u, "balk").status, regel(u, "balk").was, regel(u, "balk").nu], ["gekozen", ["96", "221"], ["71", "171"]]);
  ok("een te zware maat wordt lichter");
  const v = await kies({ vloer: { L: "3", b_f: "400" }, balk: { b: "71", h: "171" }, ligger: { profiel: "2" } });
  assert.deepEqual(v.regels.map((r) => r.status), ["gelijk", "gelijk", "gelijk"]);
  assert.deepEqual(v.wijzigingen, {});
  ok("wat al de lichtste is, blijft staan en geeft geen wijziging");
  const w = await kies({}, { grens: 0.7 });
  assert.deepEqual(regel(w, "balk").nu, ["96", "221"]);
  ok("een lagere grens geeft een zwaardere maat");
}

console.log("\nWat niet te kiezen is");
{
  const u = await kies({ vloer: { s_m: "1.2" } });
  assert.deepEqual(regel(u, "balk").nu, ["71", "221"]);
  assert.deepEqual(u.open.map((o) => [o.naam, o.uc]), [["Muur", 1.2]]);
  ok("een toets die niet op de maat reageert, houdt de keuze niet tegen en staat bij wat nog niet voldoet");
  const v = await kies({ vloer: { L: "6" } });
  assert.equal(regel(v, "balk").status, "geen");
  assert.deepEqual(regel(v, "balk").nu, ["71", "171"]);
  assert.equal(v.wijzigingen.balk, undefined);
  assert.ok(v.open.some((o) => o.naam === "Balk"));
  ok("voldoet geen enkele maat, dan blijft de oude staan en zegt de uitslag het");
  const w = await kies({}, { vast: new Set(["balk"]) });
  assert.equal(regel(w, "balk").status, "vast");
  assert.ok(w.open.some((o) => o.naam === "Balk"));
  ok("een vastgehouden maat verandert niet");
  const x = await kiesMaten(bladen(), "vloer", async () => null);
  assert.deepEqual([...new Set(x.regels.map((r) => r.status))], ["vervalt"]);
  assert.deepEqual(x.wijzigingen, {});
  ok("een blad dat niet doorrekent, krijgt geen maat");
}
{
  gerekend = 0;
  const u = await kies({}, { stop: () => gerekend > 2 });
  assert.equal(u.afgebroken, true);
  ok("stoppen kan halverwege");
  const v = await kies({}, { tegelijk: 3 });
  assert.deepEqual(v.regels.map((r) => r.nu), (await kies({})).regels.map((r) => r.nu));
  ok("meer maten tegelijk doorrekenen geeft dezelfde keuze");
}
console.log(`\n${aantal} controles geslaagd.`);
