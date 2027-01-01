/** Controle: de plaatjes bij de keuzelijsten (components/keuze/beelden.ts) zijn te tekenen, verschillen
 * onderling en gebruiken alleen soorten die in KeuzePlaatjes.css een kleur hebben. */
import { readFileSync } from "node:fs";
import { BEELDEN, HOOFDKEUZES, beeldenVan, kader } from "../packages/desktop/src/components/keuze/beelden.ts";

const css = readFileSync(new URL("../packages/desktop/src/components/keuze/KeuzePlaatjes.css", import.meta.url), "utf8");
const fout = [];
let aantal = 0;
for (const [module, lijsten] of Object.entries(BEELDEN)) for (const [naam, keuzes] of Object.entries(lijsten)) {
  const eerder = new Map();
  if (Object.keys(keuzes).length < 2) fout.push(`${module}.${naam}: minder dan twee plaatjes`);
  for (const [waarde, beeld] of Object.entries(keuzes)) {
    const plek = `${module}.${naam} = ${waarde}`;
    aantal++;
    if (!beeld.length || !kader(beeld).every(Number.isFinite) || kader(beeld)[2] <= 0 || kader(beeld)[3] <= 0) fout.push(`${plek}: niet te tekenen`);
    for (const v of beeld) if (!css.includes(`.kp-${v.soort} `) && !css.includes(`.kp-${v.soort},`)) fout.push(`${plek}: soort ${v.soort} heeft geen stijl`);
    const tekst = JSON.stringify(beeld);
    if (eerder.has(tekst)) fout.push(`${plek}: hetzelfde plaatje als ${eerder.get(tekst)}`);
    eerder.set(tekst, waarde);
  }
}
for (const h of HOOFDKEUZES) if (!Object.values(BEELDEN).some((m) => m[h])) fout.push(`hoofdkeuze ${h} heeft nergens plaatjes`);
if (!beeldenVan("dakkapel", "kapvorm") || beeldenVan("dakkapel", "klasse") || beeldenVan(undefined, "vorm")) fout.push("beeldenVan zoekt verkeerd");
for (const f of fout) console.error(`FOUT  ${f}`);
console.log(fout.length ? `${fout.length} fout(en)` : `Keuzebeelden: ${aantal} plaatjes in orde.`);
process.exit(fout.length ? 1 : 0);
