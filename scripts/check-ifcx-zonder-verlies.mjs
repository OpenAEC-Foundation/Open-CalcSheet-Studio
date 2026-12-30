/**
 * Opslaan zonder verlies (tauri/geopendBestand.ts, crate openaec-file): wat een ander in
 * een IFCX-bestand zette, staat er na openen en opslaan nog, tot op het laatste cijfer.
 *
 *   • openaec/check/shared.ifcx, met onbekende gegevens op elk niveau: zonder wijziging
 *     verandert er geen byte; na een wijziging is er niets weg;
 *   • een bestand van een ander programma opent als leeg project, en opslaan zet het
 *     deel van deze app erbij;
 *   • een eigen project met gegevens van een ander erin, heen en terug;
 *   • na een herstart van de app weet hij weer hoe het bestand was.
 *
 * Het samenvoegen is dezelfde code als in de app, als WebAssembly
 * (packages/desktop/src/openaec-kit/openaec-file.wasm). Dat een collega het bestand
 * intussen opsloeg, toetst de crate zelf; hier staat alleen wat de app ervoor aanlevert.
 *
 * Draaien:  node scripts/check-ifcx-zonder-verlies.mjs   (na npm run build --workspace=@ifc-calc/core)
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isProjectIfcx } from "../packages/core/dist/index.js";
import { bouwProjectBestand, leesProjectBestand, PROJECT_FORMAAT_VERSIE } from "../packages/desktop/src/store/projectBestand.ts";
import { bladenVoorIfc } from "../packages/desktop/src/store/projectIfcx.ts";
import { bewaarIfcx, herinnerGeopend, huidigGeopend, onthoudGeopend, teSchrijven, vergeetGeopend } from "../packages/desktop/src/tauri/geopendBestand.ts";

let fouten = 0;
let aantal = 0;
const meld = (ok, wat, detail = "") => {
  aantal++;
  if (!ok) fouten++;
  console.log(`  ${ok ? "OK  " : "FOUT"} ${wat}${ok || !detail ? "" : "  -> " + detail}`);
};

const w = (await WebAssembly.instantiate(readFileSync("packages/desktop/src/openaec-kit/openaec-file.wasm"))).instance.exports;
/** openaec_file::merged, zoals de app het in Rust aanroept; zonder wijziging blijft de tekst wat hij was. */
function samengevoegd(text, base, ours) {
  if (base === ours) return text;
  const vraag = new TextEncoder().encode(JSON.stringify({ text, base, ours, separate: ["openaec::project::metadata"] }));
  const op = w.openaec_file_alloc(vraag.length);
  new Uint8Array(w.memory.buffer).set(vraag, op);
  const antwoord = w.openaec_file_merged(op, vraag.length);
  const lengte = new DataView(w.memory.buffer).getUint32(antwoord, true);
  const tekst = new TextDecoder().decode(new Uint8Array(w.memory.buffer, antwoord + 5, lengte - 1));
  if (new Uint8Array(w.memory.buffer)[antwoord + 4]) throw new Error(tekst);
  return tekst;
}

/** De schijf en het Tauri-commando `ifcx_bewaar`, in het geheugen. */
const schijf = new Map();
const aanroep = async (opdracht, { pad, geopend, ours }) => {
  if (opdracht !== "ifcx_bewaar") throw new Error(opdracht);
  const tekst = geopend ? samengevoegd(geopend.text, geopend.base, ours) : ours;
  schijf.set(pad, tekst);
  return { opened: { path: pad, text: tekst, base: ours }, merged: false };
};

const stil = (fn) => {
  const was = console.error;
  console.error = () => {};
  try {
    return fn();
  } finally {
    console.error = was;
  }
};
const schrijf = (g) => {
  const p = { versie: PROJECT_FORMAAT_VERSIE, id: g.projectId, naam: g.projectNaam, gegevens: g.gegevens, exemplaren: g.exemplaren, rapport: g.rapport, rapporten: g.rapporten, vreemd: g.vreemd };
  return stil(() => bouwProjectBestand(p, bladenVoorIfc(p)));
};
const open = (pad) => {
  const g = leesProjectBestand(schijf.get(pad), "gedeeld");
  onthoudGeopend(pad, schijf.get(pad), () => schrijf(g));
  return g;
};

const map = mkdtempSync(join(tmpdir(), "ifcx-zonder-verlies-"));
/** De controle van de Blueprint: alles uit `voor` staat in `na`, met elk cijfer van een getal. */
function nietsWeg(voor, na) {
  const [a, b] = [join(map, "voor.ifcx"), join(map, "na.ifcx")];
  writeFileSync(a, voor);
  writeFileSync(b, na);
  for (const python of ["python3", "python"]) {
    const r = spawnSync(python, ["openaec/check/check_ifcx_lossless.py", a, b], { encoding: "utf8" });
    if (r.error || /not found|niet gevonden/i.test(r.stderr ?? "")) continue;
    return { ok: r.status === 0 && /nothing lost/.test(r.stdout), detail: (r.stdout + r.stderr).trim().slice(0, 400) };
  }
  return { ok: false, detail: "geen python gevonden voor check_ifcx_lossless.py" };
}

try {
  console.log("Het gedeelde bestand met onbekende gegevens:");
  const gedeeld = readFileSync("openaec/check/shared.ifcx", "utf8");
  schijf.set("gedeeld.ifcx", gedeeld);
  let g = open("gedeeld.ifcx");
  meld(g.exemplaren.length === 0 && g.projectNaam === "gedeeld", "een bestand van een ander programma opent als leeg project", JSON.stringify([g.projectNaam, g.exemplaren.length]));
  meld(huidigGeopend()?.text === gedeeld, "de app onthoudt de tekst zoals die op schijf stond");
  await new Promise((r) => setTimeout(r, 5));
  await bewaarIfcx("gedeeld.ifcx", schrijf(g), true, aanroep);
  meld(schijf.get("gedeeld.ifcx") === gedeeld, "opslaan zonder wijziging verandert geen byte");

  g = { ...g, projectNaam: "Hal Noord", exemplaren: [{ id: "ex-1", naam: "Ligger", templateId: "", source: '"Ligger\nL = 4.2 m\nq = 5 kN/m\nM = q*L^2/8\n', waarden: {}, elementen: [] }] };
  await bewaarIfcx("gedeeld.ifcx", schrijf(g), true, aanroep);
  const na = schijf.get("gedeeld.ifcx");
  let uitslag = nietsWeg(gedeeld, na);
  meld(uitslag.ok, "na een wijziging is niets van de ander weg (check_ifcx_lossless.py)", uitslag.detail);
  meld(na.includes("9007199254740993123") && na.includes("0.1234567890123456789012345") && /"z": 1\.50/.test(na), "lange getallen houden elk cijfer");
  meld(isProjectIfcx(JSON.parse(na)), "het deel van deze app staat erbij, in hetzelfde bestand");
  const terug = open("gedeeld.ifcx");
  meld(terug.projectNaam === "Hal Noord" && terug.exemplaren.length === 1 && terug.exemplaren[0].source.includes("M = q*L^2/8"), "en opent daarna als dat project", JSON.stringify([terug.projectNaam, terug.exemplaren.length]));
  await bewaarIfcx("gedeeld.ifcx", schrijf(terug), true, aanroep);
  meld(schijf.get("gedeeld.ifcx") === na, "weer opslaan zonder wijziging: geen byte anders");
  await bewaarIfcx("gedeeld.ifcx", schrijf({ ...terug, exemplaren: [] }), true, aanroep);
  uitslag = nietsWeg(gedeeld, schijf.get("gedeeld.ifcx"));
  meld(uitslag.ok, "een blad weghalen laat de gegevens van de ander staan", uitslag.detail);

  console.log("\nOpslaan als, en een nieuw project:");
  open("gedeeld.ifcx");
  await bewaarIfcx("kopie.ifcx", schrijf({ ...terug, projectNaam: "Kopie" }), false, aanroep);
  uitslag = nietsWeg(gedeeld, schijf.get("kopie.ifcx"));
  meld(uitslag.ok && leesProjectBestand(schijf.get("kopie.ifcx"), "x").projectNaam === "Kopie", "opslaan als neemt mee wat in het geopende bestand stond", uitslag.detail);
  meld(huidigGeopend()?.path === "kopie.ifcx", "daarna is de kopie het bestand van het project");
  vergeetGeopend();
  const los = schrijf({ ...terug, vreemd: undefined, projectNaam: "Los" });
  await bewaarIfcx("gedeeld.ifcx", los, false, aanroep);
  meld(schijf.get("gedeeld.ifcx") === los, "een nieuw project over een bestaand bestand: het hele document, niets samengevoegd");

  console.log("\nNa een herstart:");
  const herstart = open("kopie.ifcx");
  const onthouden = { ...huidigGeopend() };
  vergeetGeopend(); // Zo begint de app: het project komt terug, het bestand is niet geopend.
  let geef;
  const traag = (opdracht) => (opdracht === "ifcx_herinner" ? new Promise((r) => (geef = () => r(onthouden))) : Promise.reject(new Error(opdracht)));
  void herinnerGeopend("kopie.ifcx", traag);
  const bezig = bewaarIfcx("kopie.ifcx", schrijf({ ...herstart, projectNaam: "Na herstart" }), true, aanroep);
  geef();
  await bezig;
  uitslag = nietsWeg(gedeeld, schijf.get("kopie.ifcx"));
  meld(uitslag.ok && leesProjectBestand(schijf.get("kopie.ifcx"), "x").projectNaam === "Na herstart" && schijf.get("kopie.ifcx").includes("9007199254740993123"), "opslaan wacht op het onthouden bestand en voegt samen", uitslag.detail);
  vergeetGeopend();
  await herinnerGeopend("ander.ifcx", async () => onthouden);
  meld(huidigGeopend() === null, "een onthouden bestand met een ander pad telt niet");
  const laat = herinnerGeopend("kopie.ifcx", traag);
  open("gedeeld.ifcx");
  geef();
  await laat;
  meld(huidigGeopend()?.path === "gedeeld.ifcx", "is er intussen een ander bestand geopend, dan blijft dat staan");

  console.log("\nGeen IFCX:");
  onthoudGeopend("oud.cpd", '"Los blad\nL = 4 m\n', () => "x");
  meld(huidigGeopend() === null, "een los rekenblad of een ouder formaat wordt niet samengevoegd");
  meld(teSchrijven("a", null) === "a", "zonder geopend bestand gaat het document zoals het is");
} finally {
  rmSync(map, { recursive: true, force: true });
}

console.log(`\n${aantal - fouten} van de ${aantal} controles in orde.`);
if (fouten > 0) process.exit(1);
