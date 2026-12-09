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
import { isEisenBlad, toetsEis, type BladUitkomst, type Eis, type EisenLijst, type EisUitkomst } from "../store/eisenBlad.ts";
import { rekenBlad } from "../mcp/tools/hulp.ts";
import type { McpBlad } from "../mcp/contracts.ts";
import type { EvaluatedNode } from "@ifc-calc/core";
import { toetsVersie } from "./toetsCache.ts";

const LEEST_ANDER_BLAD = /#\d+\./;

/** De eenheid van elke uitkomst op naam, zoals het blad hem geeft; de laatste telt, net als bij de getallen. */
function leesEenheden(nodes: readonly EvaluatedNode[], uit: Record<string, string> = {}): Record<string, string> {
  for (const n of nodes) {
    if (n.type === "conditional-branch") leesEenheden(n.children, uit);
    else if (n.type === "assignment" || n.type === "var-display") {
      if (n.unit) uit[n.name] = n.unit;
      else delete uit[n.name];
    }
  }
  return uit;
}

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
    ? { uc: r.d.resultaat.uc, voldoet: r.d.resultaat.voldoet, ...(r.d.resultaat.nietGetoetst ? { nietGetoetst: true } : {}), getallen: r.d.getallen, eenheden: leesEenheden(r.d.nodes) }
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

/** Een eis die aan een rekenblad hangt, met de lijst waar hij in staat en zijn oordeel. */
export interface EisBijBlad {
  lijstId: string;
  lijstNaam: string;
  eis: Eis;
  uitkomst: EisUitkomst;
}

/** De eisen uit alle eisenbladen van het project die dit rekenblad aantoont, in de volgorde van de lijsten. */
export function eisenBijBlad(bladId: string, gegevens: Record<string, string>, alle: readonly (McpBlad & { eisen?: EisenLijst })[]): EisBijBlad[] {
  const uit: EisBijBlad[] = [];
  for (const lijst of alle) {
    if (!isEisenBlad(lijst) || !lijst.eisen?.eisen.some((e) => e.blad === bladId)) continue;
    const uitkomsten = toetsLijst(lijst.eisen, gegevens, alle);
    lijst.eisen.eisen.forEach((eis, i) => {
      if (eis.blad === bladId) uit.push({ lijstId: lijst.id, lijstNaam: lijst.naam, eis, uitkomst: uitkomsten[i] });
    });
  }
  return uit;
}
