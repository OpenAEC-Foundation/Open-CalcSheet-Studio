/** Welke vensters van een rekenblad openstaan: code (c), beeld (v) en uitwerking (u). */
import type { SplitModus, Venster } from "../../mcp/appKoppeling";

export const MODI: readonly SplitModus[] = ["c", "v", "u", "cv", "cu", "vu", "cvu"];

/** Zet een venster aan of uit; het laatste blijft open. Stonden de vensters uit beeld, dan komt het gekozen venster erbij. */
export function wisselVenster(modus: SplitModus, v: Venster, open: boolean): SplitModus {
  const aan = modus.includes(v);
  const nieuw = [..."cvu"].filter((x) => (x === v ? !aan || !open : modus.includes(x))).join("");
  return (nieuw || modus) as SplitModus;
}

/** De vensters die dit blad kan tonen: zonder beeld valt dat weg, en dan staan code en uitwerking open. */
export function vensterModus(gekozen: SplitModus, metBeeld: boolean): SplitModus {
  return metBeeld || !gekozen.includes("v") ? gekozen : "cu";
}
