/**
 * Bouwt de webversie om zelf te hosten of in te sluiten (docs/insluiten.md):
 * packages/desktop/dist-web/, met relatieve paden (`--base ./`), zodat hij vanuit elke
 * map op een webserver werkt. Het component <ocs-blad> (public/ocs-blad.js) staat erin,
 * en een LEESMIJ.txt met hoe je hem insluit.
 *
 * Een release zet die map als `<naam>_<versie>_web.zip` naast de installers
 * (.github/workflows/desktop-ondertekend.yml, job web).
 *
 * Vereist een gebouwde core en energie:
 *   npm run build --workspace=@ifc-calc/core && npm run build --workspace=@openaec/energie
 *
 *   node scripts/bouw-web.mjs
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), "..");
const DESKTOP = join(WORTEL, "packages/desktop");
const UIT = join(DESKTOP, "dist-web");

const r = spawnSync("npm", ["run", "build:web"], { cwd: DESKTOP, stdio: "inherit", shell: process.platform === "win32" });
if (r.status !== 0) process.exit(r.status ?? 1);

for (const bestand of ["index.html", "ocs-blad.js"]) {
  if (!existsSync(join(UIT, bestand))) {
    console.error(`${bestand} ontbreekt in dist-web`);
    process.exit(1);
  }
}
// Relatieve paden: een absoluut pad (/assets/…) werkt alleen in de wortel van een server.
const html = readFileSync(join(UIT, "index.html"), "utf8");
if (/\b(?:src|href)="\/(?!\/)/.test(html)) {
  console.error("index.html verwijst met een absoluut pad; bouw met --base ./");
  process.exit(1);
}

const versie = JSON.parse(readFileSync(join(DESKTOP, "src-tauri/tauri.conf.json"), "utf8")).version;
writeFileSync(
  join(UIT, "LEESMIJ.txt"),
  `Open CalcSheet Studio ${versie}: de webversie, om zelf te hosten en in te sluiten
Open CalcSheet Studio ${versie}: the web version, to host yourself and embed

Zet de inhoud van deze map op een webserver, in een eigen map (bijvoorbeeld /calcsheet/).
Een rekenblad insluiten in een pagina:

  <script src="/calcsheet/ocs-blad.js" defer></script>
  <ocs-blad voorbeeld="drijvende-woning" taal="nl" hoogte="760px"></ocs-blad>

Attributen: voorbeeld, module, project, blad, taal, code, thema, hoogte, bron, titel.
De volledige app: /calcsheet/index.html. Zonder installatie, zonder server-code.
Open FEM Studio rekent in de browser niet: een blad dat het nodig heeft, zegt dat.

Put the contents of this folder on a web server, in a folder of its own. Embedding a
sheet works as above. Documentation: docs/insluiten.md in
https://github.com/OpenAEC-Foundation/Open-CalcSheet-Studio
`,
);
console.log(`Geschreven: ${UIT} (versie ${versie})`);
