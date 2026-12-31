/**
 * Controle van het parametrische 3D-model uit een rekenblad: een `@3d`-blok met `model` en
 * `deel` (packages/core/src/drieDModel.ts) en het scherm Model dat het leest
 * (packages/desktop/src/model/rekenModel.ts). Zie docs/parametrisch-model.md.
 *
 * De verwachte maten volgen met de hand uit het proefblad hieronder: een muur van 4 × 3 m, dik
 * 0,1 m, met een opening van 1 × 2 m, twee balken en een schuin dakvlak.
 *
 * Draaien:  node scripts/check-rekenmodel.mjs
 * Vereist een gebouwde core:  npm --prefix packages/core run build
 */
import { readFileSync } from "node:fs";
import { drieDModel, evaluate, evaluateMetScope, ifcGeometrieUitNodes, parse } from "../packages/core/dist/index.js";
import { bladVanDeel, heeftRekenModel, modelVelden, rekenModelVan, veldVanMaat } from "../packages/desktop/src/model/rekenModel.ts";
import { scopeMetVerwijzingen, verwezenBladen } from "../packages/desktop/src/rekenen/verwijzingen.ts";
import { bouwProjectBestand, leesProjectBestand, PROJECT_FORMAAT_VERSIE } from "../packages/desktop/src/store/projectBestand.ts";
import { projectIfcx, projectStep } from "../packages/desktop/src/store/projectIfcx.ts";
import { afwijkingen } from "./lib/ifcx-specificatie.mjs";

let fouten = 0;
const meld = (ok, wat, detail = "") => {
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};
const gelijk = (wat, kreeg, verwacht) => meld(JSON.stringify(kreeg) === JSON.stringify(verwacht), wat, `${JSON.stringify(kreeg)} in plaats van ${JSON.stringify(verwacht)}`);
const bijna = (wat, kreeg, verwacht) => meld(Math.abs(kreeg - verwacht) < 1e-5, wat, `${kreeg} in plaats van ${verwacht}`);
const scene = (bron, waarden = {}) => evaluate(parse(bron), waarden).find((n) => n.type === "3d");

/** Het volume van een gesloten net; elke ribbe hoort twee keer voor te komen, heen en terug. */
function net(d) {
  const ribben = new Map();
  let volume = 0;
  for (let i = 0; i < d.driehoeken.length; i += 3) {
    const [a, b, c] = d.driehoeken.slice(i, i + 3);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) ribben.set(`${p} ${q}`, (ribben.get(`${p} ${q}`) ?? 0) + 1);
    const [A, B, C] = [a, b, c].map((k) => d.punten[k]);
    volume += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
  }
  const dicht = [...ribben].every(([r, n]) => ribben.get(r.split(" ").reverse().join(" ")) === n);
  return { volume, dicht };
}

const MODEL = `"Schuur
L = ?{4}*(m)', lengte
H = ?{3}*(m)', hoogte
b_b = ?{71}*(mm)', balk, breedte
h_b = ?{171}*(mm)', balk, hoogte
x_0 = ?{0}*(m)', plaats
#hide
b_o = 1 m
#show
@3d
eenheid m
model "Schuur"
plaats {{x_0}} 2 0 90
staaf 0 0 0 1 0 0
deel wand "Gevel" materiaal "Metselwerk"
veelhoek 0.1 0 0 0 1 0 0 1 0 2 {{1 + b_o}} 0 2 {{1 + b_o}} 0 0 {{L}} 0 0 {{L}} 0 {{H}} 0 0 {{H}} metselwerk
deel ligger "Balk" van b_b materiaal "Hout"
#for i = 0 : 1
balk {{i*2}} 0 {{H}} {{i*2}} 3 {{H}} {{b_b}} {{h_b}} hout
#loop
deel dak "Dakvlak" dekking 0.4
veelhoek 0.02 0 0 {{H}} {{L}} 0 {{H}} {{L}} 3 {{H + 3}} 0 3 {{H + 3}}
deel
maat 0 -1 0 {{L}} -1 0 L
@end
`;

console.log("Het model in de kern");
{
  const n = scene(MODEL);
  gelijk("geen meldingen", n.meldingen, []);
  const m = drieDModel(n.scene, "blad");
  gelijk("de onderdelen, genummerd bij meer dan één; een vorm vóór deel hoort er niet bij", m.delen.map((d) => `${d.klasse} ${d.naam}`), ["IfcWall Gevel", "IfcBeam Balk 1", "IfcBeam Balk 2", "IfcRoof Dakvlak"]);
  gelijk("de doorsnede, het materiaal en de naam uit het blad", [m.delen[1].lengte, m.delen[1].b, m.delen[1].h, m.delen[1].materiaal, m.delen[1].van], [3, 0.071, 0.171, "Hout", "b_b"]);
  gelijk("de dekking", [m.delen[0].opaciteit, m.delen[3].opaciteit], [1, 0.4]);
  bijna("muur met opening: (4 × 3 − 1 × 2) × 0,1 m³", net(m.delen[0]).volume, 1.0);
  bijna("balk: 0,071 × 0,171 × 3 m³", net(m.delen[1]).volume, 0.071 * 0.171 * 3);
  bijna("schuin dakvlak: 4 × 3√2 × 0,02 m³", net(m.delen[3]).volume, 4 * 3 * Math.SQRT2 * 0.02);
  meld(m.delen.every((d) => net(d).dicht), "elke vorm is gesloten, met de vlakken naar buiten");
  const y = m.delen[0].punten.map((p) => p[1]);
  gelijk("plaats: 90° gedraaid en 2 m verschoven, de muur loopt langs y", [Math.min(...y), Math.max(...y)], [2, 6]);
  gelijk("de maatlijn is mee verplaatst", [m.maten[0].invoer, m.maten[0].naar], ["L", [1, 6, 0]]);
  const anders = drieDModel(scene(MODEL, { L: "5", h_b: "221" }).scene, "blad");
  gelijk("een andere maat houdt dezelfde id's", anders.delen.map((d) => d.id), m.delen.map((d) => d.id));
  bijna("en geeft een andere vorm", net(anders.delen[0]).volume, 1.3);
  meld(drieDModel(n.scene, "ander").delen[0].id !== m.delen[0].id, "een ander blad geeft andere id's");
  const zonder = scene(MODEL.replace(/^model .*$/m, ""));
  gelijk("zonder model is het een gewoon beeld", [drieDModel(zonder.scene, "b"), zonder.scene.delen, zonder.scene.elementen.length], [null, undefined, n.scene.elementen.length]);
}

console.log("Meldingen en Engelse woorden");
{
  const mis = (regel) => scene(`"x\n@3d\nmodel "M"\n${regel}\n@end\n`).meldingen.join(" ");
  meld(/soort en een naam/.test(mis(`deel boom "Eik"`)), "een onbekende soort");
  meld(/deel kent/.test(mis(`deel ligger "Balk" breedte 3`)), "een onbekende optie");
  meld(/drie of meer punten/.test(mis("veelhoek 0.1 0 0 0 1 0 0")), "een veelhoek met twee punten");
  meld(/één vlak/.test(mis("veelhoek 10 0 0 0 1000 0 0 1000 1000 0 0 1000 500")), "een veelhoek die niet vlak is");
  meld(/één lijn/.test(mis("veelhoek 10 0 0 0 1000 0 0 2000 0 0")), "een veelhoek op één lijn");
  meld(/naam tussen/.test(scene(`"x\n@3d\nmodel Dakkapel\n@end\n`).meldingen.join(" ")), "een model zonder aanhalingstekens");
  const en = scene(`"x\nb = 71 mm\n@3d\nunit m\nmodel "Shed"\nplace 1 0 0\npart beam "Joist" from b material "Timber" opacity 0.5\npolygon -0.1 0 0 0 1 0 0 1 1 0 timber\n@end\n`);
  const d = drieDModel(en.scene, "b")?.delen[0];
  gelijk("Engelse woorden", [en.meldingen, d?.klasse, d?.van, d?.opaciteit], [[], "IfcBeam", "b", 0.5]);
  gelijk("een negatieve dikte gaat naar de andere kant", [Math.min(...d.punten.map((p) => p[2])), Math.max(...d.punten.map((p) => p[2]))], [-0.1, 0]);
  bijna("en blijft gesloten met de vlakken naar buiten", net(d).volume, 0.05);
  const k = drieDModel(scene(`"x\n@3d\neenheid m\nmodel "M"\ndeel wand "W" kleur hout\ndoos 0 0 0 1 1 1\ndoos 0 0 0 1 1 1 staal\n@end\n`).scene, "b").delen.map((x) => x.kleur);
  gelijk("de kleur van een deel geldt voor vormen zonder eigen kleur", k, ["#E3C08A", "#c9ced6"]);
}

console.log("Het model in een boom van bladen");
const BLADEN = [
  { id: "ex-a", ref: "1", naam: "Schuur", source: `"Schuur\n@select kap "Kap"\n  plat = 1\n  schuin = 2\n@end\nL = ?{4}*(m)', lengte\nH = ?{3}*(m)', hoogte\nL_v = L - 0.1 m\n`, waarden: { L: "4.5" } },
  { id: "ex-b", ref: "2", ouder: "1", naam: "Balk", source: `"Balk\n@select soort "Soort"\n  uit de lijst = 1\n  eigen maat = 28\n@end\n#if soort ≡ 28\nb_z = ?{96}*(mm)', breedte\nh_z = ?{221}*(mm)', hoogte\n#else\nb_z = 71 mm\nh_z = 171 mm\n#end if\nb_t = b_z\nh_t = h_z\n//@maten b_z h_z = 71 171; 96 221\n//@maten soort = 1\n`, waarden: { soort: "28" } },
  { id: "ex-c", ref: "3", ouder: "1", naam: "3D-model", source: MODEL, waarden: { L: "#1.L", H: "#1.H", b_b: "#2.b_t", h_b: "#2.h_t" } },
];
const reken = (bladen, blad) => {
  const s = scopeMetVerwijzingen(blad.source, blad.waarden, {}, verwezenBladen(blad.source, blad.waarden, bladen), {}, {});
  return evaluateMetScope(parse(blad.source), blad.waarden, s, {}).nodes;
};
{
  const [top, balk, model] = BLADEN;
  gelijk("welke bladen een model hebben", BLADEN.map((b) => heeftRekenModel(b.source)), [false, false, true]);
  const m = rekenModelVan(model, reken(BLADEN, model));
  bijna("de muur volgt de lengte uit het bovenste blad", Math.max(...m.model.elementen[0].posities.filter((_, k) => k % 3 === 1)) - 2, 4.5);
  gelijk("de balk volgt zijn eigen blad", [m.onderdelen.get(m.model.elementen[1].id).b, m.onderdelen.get(m.model.elementen[1].id).h], [0.096, 0.221]);
  gelijk("de parameters: de invoer van het bovenste blad en van het modelblad, niet die van een onderdeel",
    modelVelden(BLADEN, model).map((v) => `${v.bladId}.${v.veld.naam}=${v.waarde}`), ["ex-a.L=4.5", "ex-a.H=3", "ex-c.x_0=0"]);
  const deel = bladVanDeel(BLADEN, model, "b_b");
  gelijk("een onderdeel hoort bij het blad dat zijn maat geeft, met de keuze en de maten", [deel.blad.id, ...deel.velden.map((v) => v.veld.naam)], ["ex-b", "soort", "b_z", "h_z"]);
  const uitLijst = BLADEN.map((b) => (b === balk ? { ...b, waarden: { soort: "1" } } : b));
  gelijk("met een profiel uit de lijst alleen de keuze", bladVanDeel(uitLijst, model, "b_b").velden.map((v) => v.veld.naam), ["soort"]);
  // Hout of staal staat in het bovenste blad, de maten in het blad van de gording.
  const keuze = (mat) => [
    { id: "ex-k", ref: "1", naam: "Kap", source: `"Kap\n@select mat "Gording"\n  hout = 1\n  staal = 2\n@end\n`, waarden: { mat } },
    { id: "ex-g", ref: "2", ouder: "1", naam: "Gording", source: `"Gording\nmat = ?{1}\n#if mat ≡ 1\nb = ?{71}*(mm)\nh = ?{171}*(mm)\n#else\n@select profiel "Profiel"\n  HEA 100 = 1\n  HEA 120 = 2\n@end\n#end if\n//@maten b h = 71 171\n//@maten profiel = 1; 2\n`, waarden: { mat: "#1.mat" } },
    { id: "ex-m", ref: "3", ouder: "1", naam: "Model", source: MODEL, waarden: { b_b: "#2.b" } },
  ];
  gelijk("een keuze uit een ander blad bepaalt welke maten meedoen", ["1", "2"].map((m) => { const b = keuze(m); return bladVanDeel(b, b[2], "b_b").velden.map((v) => v.veld.naam); }), [["b", "h"], ["profiel"]]);
  gelijk("een onderdeel zonder van hoort bij geen blad", bladVanDeel(BLADEN, model, undefined), null);
  gelijk("een maatlijn wijst het veld in het bovenste blad aan", [veldVanMaat(BLADEN, model, "L")?.bladId, veldVanMaat(BLADEN, model, "b_o")], ["ex-a", null]);
  const lang = BLADEN.map((b) => (b === top ? { ...b, waarden: { L: "6" } } : b));
  const m2 = rekenModelVan(model, reken(lang, model));
  meld(m2.hash !== m.hash && m2.model.elementen[0].id === m.model.elementen[0].id, "een andere maat: een andere vorm, hetzelfde element");
  gelijk("een gelijk model heeft dezelfde hash", rekenModelVan(model, reken(BLADEN, model)).hash, m.hash);
}

console.log("In de IFC van het project");
{
  const model = BLADEN[2];
  const m = rekenModelVan(model, reken(BLADEN, model));
  const stuk = ifcGeometrieUitNodes(reken(BLADEN, model), model.id);
  gelijk("een samenstelling met de onderdelen, met dezelfde id's als in het scherm", [Object.values(stuk[0].children), stuk.length], [m.model.elementen.map((e) => e.id), 5]);
  const project = { versie: PROJECT_FORMAAT_VERSIE, naam: "Proef", gegevens: {}, exemplaren: BLADEN.map((b) => ({ ...b, templateId: "leeg" })) };
  const ifcx = projectIfcx(project);
  const mis = afwijkingen(ifcx);
  gelijk("het IFCX-document volgt de specificatie", mis.slice(0, 3), []);
  const step = projectStep(project);
  gelijk("de STEP heeft de muur, de balken en het dak met hun vorm", [/IFCWALL\(/, /IFCBEAM\(/g, /IFCROOF\(/, /IFCTRIANGULATEDFACESET\(/g].map((re) => step.match(re)?.length ?? 0), [1, 2, 1, 4]);
  const terug = leesProjectBestand(bouwProjectBestand(project));
  gelijk("opslaan en openen houdt het blad", terug.exemplaren?.[2]?.waarden ?? terug.project?.exemplaren?.[2]?.waarden, model.waarden);
}

console.log("Teksten en documentatie");
for (const taal of ["nl", "en", "lt"]) {
  const j = JSON.parse(readFileSync(new URL(`../packages/desktop/src/i18n/locales/${taal}/werkruimte.json`, import.meta.url), "utf8"));
  meld(["maten", "matenVan", "maatlijnen", "materiaal", "doorsnede", "geenBlad", "geenGetal", "dubbelzinnig"].every((k) => j.model.reken?.[k]), `de teksten in ${taal}`);
}
const doc = readFileSync(new URL("../docs/parametrisch-model.md", import.meta.url), "utf8");
meld(["model \"", "plaats ", "deel ", "veelhoek ", "van ", "dekking"].every((w) => doc.includes(w)), "docs/parametrisch-model.md noemt elk woord");

console.log(fouten ? `\n${fouten} fout(en).` : "\nHet parametrische model klopt.");
process.exit(fouten ? 1 : 0);
