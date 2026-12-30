/**
 * Bouwt de paalkern van Open Geotechniek Studio in CalcSheet (docs/geotechniek.md).
 *
 *   node scripts/bouw-paalkern.mjs --geo <kloon van open-geotechniek-studio> [--commit <sha>] [--check]
 *
 * De bron is de vastgezette commit in scripts/paalkern/bron.json; `--commit` zet een andere vast.
 * De werkmap van de kloon blijft ongemoeid: de bestanden komen uit de commit (`git archive`).
 * `--check` schrijft niets en meldt of het bestand in de repo gelijk is aan een nieuwe bouw.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const arg = (naam) => { const i = process.argv.indexOf(naam); return i < 0 ? undefined : process.argv[i + 1]; };
const geo = arg("--geo");
if (!geo) { console.error("Geef --geo <kloon van open-geotechniek-studio>."); process.exit(1); }
const bronPad = join(root, "scripts/paalkern/bron.json");
const bron = JSON.parse(readFileSync(bronPad, "utf8"));
const commit = execFileSync("git", ["-C", geo, "rev-parse", `${arg("--commit") ?? bron.commit}^{commit}`], { encoding: "utf8" }).trim();

const map = mkdtempSync(join(tmpdir(), "paalkern-"));
try {
  const tar = execFileSync("git", ["-C", geo, "archive", "--format=tar", commit, "apps/desktop/src", "LICENSE"], { maxBuffer: 1 << 30 });
  execFileSync("tar", ["-xf", "-"], { cwd: map, input: tar });
  const { build } = createRequire(createRequire(join(root, "packages/desktop/package.json")).resolve("vite"))("esbuild");
  const uit = await build({
    entryPoints: [join(root, "scripts/paalkern/ingang.ts")],
    bundle: true, write: false, format: "esm", platform: "neutral", target: "es2022", charset: "utf8", legalComments: "none",
    alias: { "@geo": join(map, "apps/desktop/src"), i18next: join(root, "scripts/paalkern/i18next.ts") },
    // De damwandprofielen horen bij de damwandmodule; de paal gebruikt ze niet.
    plugins: [{ name: "zonder-damwand", setup: (b) => b.onLoad({ filter: /sheet-?piles?.*\.json$/i }, () => ({ contents: '{"profiles":[],"sources":[],"sections":[]}', loader: "json" })) }],
  });
  const licentie = readFileSync(join(map, "LICENSE"), "utf8").trim();
  // Zonder de paden van de tijdelijke map: dezelfde commit geeft altijd hetzelfde bestand.
  const code = uit.outputFiles[0].text.replace(/^\/\/ .*$/gm, "").replace(/\n{2,}/g, "\n").replace(/\r\n/g, "\n");
  const tekst = `/**
 * De paalkern van Open Geotechniek Studio, gebundeld door scripts/bouw-paalkern.mjs. Niet met de hand wijzigen.
 * Bron: ${bron.repo.replace(/\.git$/, "")}, commit ${commit}.
 *
${licentie.replace(/\r\n/g, "\n").split("\n").map((r) => ` * ${r}`.trimEnd()).join("\n")}
 */
export const PAALKERN_COMMIT = "${commit}";
${code}`;
  const doel = join(root, "packages/desktop/src/rekenen/paalkern/kern.gen.mjs");
  if (process.argv.includes("--check")) {
    const gelijk = readFileSync(doel, "utf8").replace(/\r\n/g, "\n") === tekst;
    console.log(gelijk ? "De paalkern is gelijk aan zijn bron." : "De paalkern wijkt af van zijn bron.");
    process.exitCode = gelijk ? 0 : 1;
  } else {
    writeFileSync(doel, tekst);
    writeFileSync(bronPad, `${JSON.stringify({ ...bron, commit }, null, 2)}\n`);
    console.log(`${doel}: ${Math.round(tekst.length / 1024)} kB uit ${commit.slice(0, 8)}`);
  }
} finally {
  rmSync(map, { recursive: true, force: true });
}
