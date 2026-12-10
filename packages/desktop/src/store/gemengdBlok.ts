/**
 * Een gemengd blok op het canvas: een eenheid met tekst én rekenregels door elkaar, zoals een
 * heel rekenblad in één blok. Zo'n blok bewerk je op het vel in delen
 * (components/calc/GemengdBlokBewerker.tsx): een kop als kop, tekst met zijn opmaak, en de
 * rekenregels als rekentekst ertussen.
 *
 * De delen:
 *   - `kop`: een regel `# Titel` (of `"Titel`), zonder html of uitdrukking erin;
 *   - `tekst`: tekstregels (`'…`) die de tekstbewerker kent (tekstBlok.ts, isTekstBlok);
 *   - `code`: al het andere: formules, invoervelden, blokken als `@tabel`, en tekstregels met
 *     iets wat de tekstbewerker niet kent.
 *
 * De lege regels tussen de delen blijven zoals ze waren, en een deel dat niet verandert,
 * houdt zijn rekentekst letterlijk.
 *
 * Zonder React en zonder DOM: de controlescripts laden dit bestand in Node.
 */
import { isTekstBlok } from "./tekstBlok.ts";

export type DeelSoort = "kop" | "tekst" | "code";

export interface Deel {
  soort: DeelSoort;
  /** De rekentekst van het deel, zonder lege regels eromheen. */
  tekst: string;
  /** De regeleinden tot het volgende deel; leeg bij het laatste. */
  na: string;
}

const KOP_RE = /^\s*(#{1,6}\s+|")(.*)$/;

/** De kop van een kopregel: het teken ervoor (`# `, `## `, `"`), het niveau en de tekst. Null als het geen kale kop is. */
export function leesKop(regel: string): { voor: string; niveau: number; tekst: string } | null {
  const m = KOP_RE.exec(regel);
  if (!m || m[2].trim() === "" || /[<>'&]/.test(m[2])) return null;
  return { voor: m[1], niveau: m[1] === '"' ? 1 : m[1].trim().length, tekst: m[2].trim() };
}

/** De kopregel bij een getypte kop: op één regel, zonder tekens die er html of een uitdrukking van maken. */
export function kopRegel(voor: string, tekst: string): string {
  return `${voor}${tekst.replace(/\s+/g, " ").replace(/[<>']/g, "").trim()}`;
}

function soortVan(regel: string): DeelSoort {
  if (leesKop(regel)) return "kop";
  return regel.startsWith("'") && isTekstBlok(regel) ? "tekst" : "code";
}

/** Deelt de rekentekst van een eenheid op in koppen, tekst en rekenregels. */
export function deelOp(tekst: string): Deel[] {
  const regels = tekst.split(/\r\n|\r|\n/);
  const delen: Deel[] = [];
  let i = 0;
  while (i < regels.length && regels[i].trim() === "") i++;
  while (i < regels.length) {
    const soort = soortVan(regels[i]);
    const eigen = [regels[i++]];
    let leeg = 0;
    // Een kop is één regel. Tekst loopt door tot een lege regel of iets anders; rekenregels
    // lopen over lege regels heen, tot er een kop of tekst komt.
    while (soort !== "kop" && i < regels.length) {
      if (regels[i].trim() === "") {
        if (soort === "tekst") break;
        leeg++;
        i++;
        continue;
      }
      if (soortVan(regels[i]) !== soort) break;
      for (; leeg > 0; leeg--) eigen.push("");
      eigen.push(regels[i++]);
    }
    while (i < regels.length && regels[i].trim() === "") {
      leeg++;
      i++;
    }
    delen.push({ soort, tekst: eigen.join("\n"), na: i < regels.length ? "\n".repeat(leeg + 1) : "" });
  }
  return delen;
}

/** De rekentekst van de delen achter elkaar; een leeg deel valt weg. */
export function voegSamen(delen: readonly Deel[]): string {
  const vol = delen.filter((d) => d.tekst.trim() !== "");
  return vol.map((d, i) => d.tekst + (i < vol.length - 1 ? d.na || "\n" : "")).join("");
}

/** Is dit een blok om in delen te bewerken? Ja als er naast rekenregels ook een kop of tekst in staat. */
export function isGemengdBlok(tekst: string): boolean {
  if (tekst.includes("data-hoofdstuk=")) return false;
  const delen = deelOp(tekst);
  return delen.some((d) => d.soort !== "code") && delen.some((d) => d.soort !== "tekst");
}
