/**
 * Opslaan zonder verlies. De app onthoudt het bestand waar het open project uit kwam: de
 * tekst zoals die op schijf stond, en wat de app er zelf meteen na het openen van zou
 * schrijven. Bij het opslaan gaat alleen het verschil tussen toen en nu in het bestand zoals
 * het dan op schijf staat (src-tauri/src/ifcx_bestand.rs, crate openaec-file). Zo blijft
 * staan wat een ander programma erin zette, tot op het laatste cijfer van een getal, en ook
 * wat een collega intussen opsloeg. Wijzigden beide dezelfde plek, dan wordt er niets
 * geschreven en noemt de melding die plek.
 *
 * Alleen in de desktop-app. De browserversie en de werkplek schrijven het hele document,
 * met de gegevens van anderen die de app bij het openen apart hield (core: ifcx/vreemd.ts).
 */
import { isIfcxBestand } from "@ifc-calc/core";

/** Het bestand waar een document uit kwam (openaec_file::Opened). */
export interface Geopend {
  path: string;
  /** De tekst van het bestand bij het openen, of na de laatste keer opslaan. */
  text: string;
  /** Wat de app er toen zelf van zou schrijven. */
  base: string;
}

let geopend: Geopend | null = null;

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Zelfde bestand, ook als de schuine strepen anders staan. */
const zelfde = (a: string, b: string) => a.replace(/\\/g, "/").toLowerCase() === b.replace(/\\/g, "/").toLowerCase();

function isIfcxTekst(tekst: string): boolean {
  if (!tekst.trimStart().startsWith("{")) return false;
  try {
    return isIfcxBestand(JSON.parse(tekst));
  } catch {
    return false;
  }
}

/**
 * Na het openen van een bestand: `tekst` is wat er op schijf stond, `basis` wat de app er nu
 * van schrijft. Een bestand dat geen IFCX is (een ouder formaat, een los rekenblad) kan niet
 * worden samengevoegd en wordt bij opslaan in zijn geheel geschreven.
 */
export function onthoudGeopend(pad: string, tekst: string, basis: () => string): void {
  geopend = null;
  if (!isIfcxTekst(tekst)) return;
  try {
    geopend = { path: pad, text: tekst, base: basis() };
  } catch (fout) {
    // Zonder basis schrijft opslaan het hele document, zoals voorheen.
    console.warn("geopendBestand: geen basis voor samenvoegen", fout);
  }
}

/** Een nieuw project, of een bestand uit een andere bron: er is geen bestand om in te voegen. */
export function vergeetGeopend(): void {
  geopend = null;
}

/** Voor de tests. */
export const huidigGeopend = (): Geopend | null => geopend;

/** De melding als het opslaan geweigerd is; `botsing` als een ander dezelfde plek wijzigde. */
export class OpslaanGeweigerd extends Error {
  botsing: boolean;
  constructor(melding: string, botsing: boolean) {
    super(melding);
    this.botsing = botsing;
  }
}

/** De tekst zonder het tijdstip in de kop: dat is bij elke keer schrijven anders. */
const zonderTijd = (tekst: string) => tekst.replace(/("timestamp"\s*:\s*)"[^"]*"/, '$1""');

/**
 * Wat er naar het bestand gaat. Is er sinds het openen niets gewijzigd, dan is dat precies
 * de basis: zo verandert opslaan zonder wijziging geen byte.
 */
export function teSchrijven(ours: string, bron: Geopend | null): string {
  return bron && zonderTijd(ours) === zonderTijd(bron.base) ? bron.base : ours;
}

type Aanroep = (opdracht: string, invoer: Record<string, unknown>) => Promise<unknown>;

/**
 * Schrijft het project naar `pad`. `eigenBestand` is waar als dit het bestand van het open
 * project is (Opslaan); bij Opslaan als koos de gebruiker het pad zelf en mag een bestand dat
 * daar al staat vervangen worden. Geeft terug of er iets van een ander is samengevoegd.
 */
export async function bewaarIfcx(pad: string, ours: string, eigenBestand: boolean, aanroep?: Aanroep): Promise<{ samengevoegd: boolean }> {
  const invoke: Aanroep = aanroep ?? (await import("@tauri-apps/api/core")).invoke;
  const bron = geopend && (!eigenBestand || zelfde(geopend.path, pad)) ? geopend : null;
  try {
    const uit = (await invoke("ifcx_bewaar", { pad, geopend: bron, ours: teSchrijven(ours, bron), overschrijf: !eigenBestand })) as { opened: Geopend; merged: boolean };
    geopend = isIfcxTekst(ours) ? uit.opened : null;
    return { samengevoegd: uit.merged };
  } catch (fout) {
    const f = fout as { melding?: unknown; botsing?: unknown };
    if (f && typeof f.melding === "string") throw new OpslaanGeweigerd(f.melding, f.botsing === true);
    throw fout;
  }
}

export const kanSamenvoegen = isTauri;
