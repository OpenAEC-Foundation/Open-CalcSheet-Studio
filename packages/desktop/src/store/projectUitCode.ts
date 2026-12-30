/**
 * De projectgegevens uit de rekentekst: het blok `@project … @end`.
 *
 *   @project
 *     name = Kantoor aan de haven
 *     number = 2051
 *     client = Gemeente Voorbeeld
 *     location = Havenkade 1, Voorbeeld
 *     CC = 2
 *   @end
 *
 * Een regel is `naam = waarde`. De namen hieronder zijn Engels; elke andere naam is die van
 * een projectgegeven zelf (store/projectGegevens.ts), zoals CC of DesignLife. Het blok mag
 * op elk blad staan, en komt niet in de uitwerking. Staat een gegeven in meer blokken, dan
 * geldt het laatste blad.
 */
import { useProjectStore } from "./projectStore";

const NAMEN: Record<string, string> = {
  name: "project_naam", number: "project_nummer", client: "opdrachtgever", engineer: "constructeur",
  location: "locatie", part: "onderdeel", municipality: "gemeente", province: "provincie",
  phase: "fase", x: "rd_x", y: "rd_y", country: "land",
};

const BLOK_RE = /^[ \t]*@project[ \t]*$([\s\S]*?)^[ \t]*@end[ \t]*$/gim;
const REGEL_RE = /^\s*([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/;

/** De gegevens uit de blokken van één of meer bladen. */
export function projectUitCode(bronnen: readonly string[]): Record<string, string> {
  const uit: Record<string, string> = {};
  for (const bron of bronnen) {
    if (!bron.includes("@project")) continue;
    for (const [, inhoud] of bron.replace(/\r\n/g, "\n").matchAll(BLOK_RE)) {
      for (const regel of inhoud.split("\n")) {
        if (/^\s*\/\//.test(regel)) continue;
        const m = REGEL_RE.exec(regel);
        if (m) uit[NAMEN[m[1]] ?? m[1]] = m[2].replace(/^"(.*)"$/, "$1");
      }
    }
  }
  return uit;
}

/** Het blok voor een nieuw projectblad, met wat er al bekend is. */
export function projectBlok(gegevens: Readonly<Record<string, string | undefined>>): string {
  const regel = (naam: string) => `  ${naam} = ${gegevens[NAMEN[naam]] ?? ""}`.trimEnd();
  return ["@project", ...["name", "number", "client", "location", "municipality"].map(regel), "@end", ""].join("\n");
}

/** Zet projectgegevens in het blok `@project` van een tekst; is er geen blok, dan komt het bovenaan. */
export function zetProjectBlok(bron: string, waarden: Readonly<Record<string, string>>): string {
  const eng = Object.fromEntries(Object.entries(NAMEN).map(([e, n]) => [n, e]));
  const regel = (k: string, v: string) => `  ${eng[k] ?? k} = ${v.replace(/\s+/g, " ").trim()}`.trimEnd();
  const blok = new RegExp(BLOK_RE.source, "im").exec(bron);
  if (!blok) return `@project\n${Object.entries(waarden).filter(([, v]) => v.trim()).map(([k, v]) => regel(k, v)).join("\n")}\n@end\n\n${bron}`;
  const regels = blok[0].split("\n");
  for (const [k, v] of Object.entries(waarden)) {
    const i = regels.findIndex((r) => { const m = REGEL_RE.exec(r); return !!m && (NAMEN[m[1]] ?? m[1]) === k; });
    if (i >= 0) regels[i] = regel(k, v);
    else if (v.trim()) regels.splice(regels.length - 1, 0, regel(k, v));
  }
  return bron.slice(0, blok.index) + regels.join("\n") + bron.slice(blok.index + blok[0].length);
}

/** Opent het blad met de projectgegevens; is dat er nog niet, dan komt het erbij. */
export function openProjectBlad(naam: string): void {
  const s = useProjectStore.getState();
  const blad = s.exemplaren.find((e) => /^[ \t]*@project[ \t]*$/im.test(e.source));
  if (blad) s.selecteer(blad.id);
  else {
    // Eén blad met de projectgegevens: het heet Project, zonder nummer, en staat vooraan.
    const id = s.voegToe("leeg", naam, projectBlok(s.gegevens));
    const nu = useProjectStore.getState();
    if (!nu.exemplaren.some((e) => e.id !== id && e.naam === naam)) nu.hernoem(id, naam);
    for (let i = nu.exemplaren.length; i > 1; i--) useProjectStore.getState().verplaats(id, -1);
  }
}

function werkBij(): void {
  const s = useProjectStore.getState();
  const uit = projectUitCode(s.exemplaren.map((e) => e.source));
  const anders = Object.entries(uit).filter(([k, v]) => (s.gegevens[k] ?? "") !== v);
  // De wijziging hoort bij het typen in het blad: geen eigen stap in de geschiedenis.
  if (anders.length) useProjectStore.setState({ gegevens: { ...s.gegevens, ...Object.fromEntries(anders) } });
}

let gestart = false;
/** Houdt de projectgegevens gelijk met de code; één keer, bij het starten van de app. */
export function volgProjectCode(): void {
  if (gestart) return;
  gestart = true;
  werkBij();
  useProjectStore.subscribe((s, vorig) => {
    if (s.exemplaren !== vorig.exemplaren) werkBij();
  });
}
