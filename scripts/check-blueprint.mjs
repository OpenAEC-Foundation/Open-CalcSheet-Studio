/**
 * De schermen van de app gebruiken de maten van de OpenAEC Blueprint: geen eigen hoeken,
 * lettergroottes, schaduwen of toestandskleuren. Wat op papier komt (een blad, een rapport)
 * en wat een tekening kleurt, valt erbuiten.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const wortel = fileURLToPath(new URL("../packages/desktop/src/", import.meta.url));

/** Papier en bestanden van de Blueprint zelf. */
const PAPIER = [/^openaec\//, /PrintDocument\.css$/, /RapportAfdruk\.css$/, /AdviesRapport\.css$/, /calc\/Preview\.css$/, /PlanAfdruk\.css$/, /VariantenAfdruk\.css$/];
/** Bladen die er op het scherm uitzien als op papier, of tekeningen op schaal: daar alleen de hoeken. */
const BLAD = [/BladWeergave\.css$/, /LastBlokFormulier\.css$/, /BladNormen\.css$/, /Plekbeeld\.css$/, /BelastingCanvas\.css$/, /JupyterBlad\.css$/, /Bewerker\.css$/, /Tekenblad\.css$/];

/** Kleuren met een eigen betekenis: een thema, de posten van een energiebalans, papier op het scherm. */
const KLEURVRIJ = [/^themes\.css$/, /^App\.css$/, /MonthlyBreakdownChart\.css$/, /energie\/.*ReportView\.css$/, /AfdrukVoorbeeld\.css$/];

const bestanden = readdirSync(wortel, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith(".css"))
  .map((e) => join(e.parentPath ?? e.path, e.name));

const fouten = [];
let regels = 0;
for (const pad of bestanden) {
  const naam = relative(wortel, pad).replaceAll("\\", "/");
  if (PAPIER.some((r) => r.test(naam))) continue;
  const blad = BLAD.some((r) => r.test(naam));
  const css = readFileSync(pad, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  for (const m of css.matchAll(/([^{};]*)\{([^{}]*)\}/g)) {
    regels++;
    const kiezer = m[1].trim().replace(/\s+/g, " ");
    // Tekst in een tekening schaalt met de tekening; papier staat in punten of millimeters.
    const tekening = /fill\s*:/.test(m[2]) || /\bsvg\b|\btext\b|papier|afdruk|print|ifc-calc|bureau-|chart|legend|uvalue-cs/.test(kiezer);
    const regel = css.slice(0, m.index + m[0].indexOf("{")).split("\n").length;
    const meld = (wat) => fouten.push(`${naam}:${regel} ${kiezer.slice(0, 70)}: ${wat}`);
    for (const d of m[2].split(";")) {
      const [, eigenschap, waarde] = d.match(/^\s*([\w-]+)\s*:\s*([\s\S]+?)\s*$/) ?? [];
      if (!eigenschap) continue;
      if (/^border(-\w+)*-radius$/.test(eigenschap) && /(?<![\d.])(?!0px)[\d.]+(px|rem|em)/.test(waarde)) meld(`${eigenschap} ${waarde}, gebruik --oa-radius-…`);
      if (tekening || blad) continue;
      if (!KLEURVRIJ.some((r) => r.test(naam)) && /^(color|background(-color)?|border(-\w+)*|outline|accent-color)$/.test(eigenschap) && /#[0-9a-f]{3,8}\b/i.test(waarde) && !/^#fff(fff)?$/i.test(waarde)) meld(`${eigenschap} ${waarde}, gebruik een kleur uit de tokens`);
      if (/^font(-size)?$/.test(eigenschap) && /[\d.]+px/.test(waarde) && !/var\(--cm-/.test(waarde)) meld(`${eigenschap} ${waarde}, gebruik --oa-size-…`);
      if (eigenschap === "box-shadow" && /rgba?\(|#[0-9a-f]{3}/i.test(waarde)) meld(`${eigenschap} ${waarde}, gebruik --oa-shadow-…`);
    }
  }
}

if (fouten.length) {
  console.error(fouten.join("\n"));
  console.error(`\n${fouten.length} eigen maten in de schermen`);
  process.exit(1);
}
console.log(`check-blueprint: ${bestanden.length} stijlbestanden, ${regels} regels, geen eigen hoeken, letters of schaduwen`);
