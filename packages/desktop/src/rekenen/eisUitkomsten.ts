/**
 * De uitkomsten van de rekenbladen waar een eisenlijst aan hangt (store/eisenBlad.ts): per
 * blad zijn unity check, zijn oordeel en zijn getallen op naam. Een blad rekent door met de
 * projectgegevens en de bladen waarnaar het verwijst, zoals de werkruimte en de afdruk dat
 * doen (mcp/tools/hulp.ts, rekenBlad).
 *
 * Per blad onthouden: een blad dat niet veranderde, in een project dat niet veranderde, rekent
 * niet opnieuw. Een blad dat een waarde uit een ander blad leest (#1.R_paal), rekent opnieuw
 * als een ander blad verandert.
 */
import { isLosBlad } from "../store/spreadsheetBlad.ts";
import { toetsEis, type BladUitkomst, type EisenLijst, type EisUitkomst } from "../store/eisenBlad.ts";
import { rekenBlad } from "../mcp/tools/hulp.ts";
import type { McpBlad } from "../mcp/contracts.ts";
import { toetsVersie } from "./toetsCache.ts";

const LEEST_ANDER_BLAD = /#\d+\./;

const onthouden = new WeakMap<object, { alle: readonly unknown[]; gegevens: unknown; toetsV: number; uitkomst: BladUitkomst }>();

/** De uitkomst van één rekenblad; een blad zonder rekentekst (een PDF, een tekst) heeft geen oordeel en geen getallen. */
export function bladUitkomst(blad: McpBlad, gegevens: Record<string, string>, alle: readonly McpBlad[]): BladUitkomst {
  if (isLosBlad(blad)) return { uc: null, voldoet: null, getallen: {} };
  const toetsV = toetsVersie();
  const vorig = onthouden.get(blad);
  const andere = LEEST_ANDER_BLAD.test(blad.source);
  if (vorig && vorig.gegevens === gegevens && vorig.toetsV === toetsV && (!andere || vorig.alle === alle)) return vorig.uitkomst;
  const r = rekenBlad(blad, gegevens, alle);
  const uitkomst: BladUitkomst = r.ok
    ? { uc: r.d.resultaat.uc, voldoet: r.d.resultaat.voldoet, ...(r.d.resultaat.nietGetoetst ? { nietGetoetst: true } : {}), getallen: r.d.getallen }
    : { uc: null, voldoet: null, getallen: {}, fout: r.fout };
  onthouden.set(blad, { alle, gegevens, toetsV, uitkomst });
  return uitkomst;
}

/** Elke eis van de lijst getoetst aan zijn blad, in de volgorde van de lijst. */
export function toetsLijst(lijst: EisenLijst, gegevens: Record<string, string>, alle: readonly McpBlad[]): EisUitkomst[] {
  const opId = new Map(alle.map((b) => [b.id, b]));
  const uitkomstVan = (id: string) => {
    const blad = opId.get(id);
    return blad ? bladUitkomst(blad, gegevens, alle) : undefined;
  };
  return lijst.eisen.map((e) => toetsEis(e, uitkomstVan));
}
