/**
 * De invoer van een blad zoals een tekening hem nodig heeft: een gekoppelde waarde (`#1.L`, een
 * cel) als getal in de eenheid van het veld, en een nieuwe waarde terug naar het blad waar hij
 * is ingevuld. Zuiver, zonder React: scripts/check-bladen-in-lagen.mjs laadt dit in Node.
 */
import { leesCelVerwijzing, leesVerwijzing, toonInvoer } from "@ifc-calc/core";
import { bronVeld, type MetInvoer } from "../../../store/bronVeld.ts";
import { standaardInvoer, type Standaard } from "./velden.ts";

const gekoppeld = (w: string | undefined) => w !== undefined && (leesVerwijzing(w) !== null || leesCelVerwijzing(w) !== null);
const om = (w: string, van: string, naar: string) => (van && naar && van !== naar ? toonInvoer(w, van, naar) : w);

/**
 * De waarden van `blad` met elke koppeling ingevuld. `gerekend` is wat
 * `leesGekoppeld` gaf: dat geldt als een waarde onderweg wordt uitgerekend. Is dat er nog niet,
 * dan ontbreekt de waarde.
 */
export function ingevuldeWaarden(bladen: readonly MetInvoer[], blad: MetInvoer, gerekend: Readonly<Record<string, number>> | undefined): Record<string, string> {
  const namen = Object.keys(blad.waarden).filter((n) => gekoppeld(blad.waarden[n]));
  if (!namen.length) return blad.waarden;
  const uit = { ...blad.waarden };
  const eigen = standaardInvoer(blad.source);
  const velden = new Map<MetInvoer, Record<string, Standaard>>();
  for (const naam of namen) {
    delete uit[naam];
    const bron = bronVeld(bladen, blad, naam);
    if (bron) {
      let v = velden.get(bron.blad);
      if (!v) velden.set(bron.blad, (v = standaardInvoer(bron.blad.source)));
      const ruw = bron.blad.waarden[bron.naam] || v[bron.naam]?.beginwaarde;
      if (ruw !== undefined) uit[naam] = om(ruw, v[bron.naam]?.eenheid ?? "", eigen[naam]?.eenheid ?? "");
    } else if (Number.isFinite(gerekend?.[naam])) uit[naam] = String(gerekend![naam]);
  }
  return uit;
}

/** Van elk gekoppeld veld het getal waarmee het blad rekende, in de eenheid van het veld. */
export function leesGekoppeld(source: string, waarden: Record<string, string>, scope: Record<string, unknown>): Record<string, number> {
  const namen = Object.keys(waarden).filter((n) => gekoppeld(waarden[n]));
  const uit: Record<string, number> = {};
  if (!namen.length) return uit;
  const velden = standaardInvoer(source);
  for (const naam of namen) {
    const w = scope[naam] as { toNumber?: (eenheid: string) => number } | number | undefined;
    try {
      const x = typeof w === "number" ? w : w?.toNumber?.(velden[naam]?.eenheid ?? "");
      if (typeof x === "number" && Number.isFinite(x)) uit[naam] = parseFloat(x.toPrecision(12));
    } catch {
      // Een eenheid die niet bij het veld past: het blad meldt dat zelf.
    }
  }
  return uit;
}

/** Waar een nieuwe waarde heen gaat; `null` als de waarde elders wordt uitgerekend en hier dus vaststaat. */
export function doelVanInvoer(bladen: readonly MetInvoer[], blad: MetInvoer, naam: string, waarde: string): { id: string; naam: string; waarde: string } | null {
  if (!gekoppeld(blad.waarden[naam])) return { id: blad.id, naam, waarde };
  const bron = bronVeld(bladen, blad, naam);
  if (!bron) return null;
  return {
    id: bron.blad.id,
    naam: bron.naam,
    waarde: om(waarde, standaardInvoer(blad.source)[naam]?.eenheid ?? "", standaardInvoer(bron.blad.source)[bron.naam]?.eenheid ?? ""),
  };
}
