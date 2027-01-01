/**
 * De parametrische modellen van het project (model/rekenModel.ts), op volgorde van de bladen. Ze
 * rekenen opnieuw zodra een blad verandert waar het model van afhangt; de rest blijft staan.
 */
import { useMemo } from "react";
import { rekenBladNu } from "../components/calc/bladUitkomstenNu";
import { useToetsVersie } from "../rekenen/femToetsing";
import { HEEFT_FEM_BLOK } from "../rekenen/toetsCache";
import { verwezenBladen } from "../rekenen/verwijzingen";
import { useProjectStore, type Exemplaar } from "../store/projectStore";
import { heeftRekenModel, rekenModelVan, type RekenModel } from "./rekenModel";

const bewaard = new Map<string, { sleutel: string; gegevens: object; belastingen: unknown; model: RekenModel | null }>();

export const isModelBlad = (e: Pick<Exemplaar, "source">) => heeftRekenModel(e.source);

export function useRekenModellen(actief = true): RekenModel[] {
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const gegevens = useProjectStore((s) => s.gegevens);
  const belastingen = useProjectStore((s) => s.rapport.belastingen);
  const taal = useProjectStore((s) => s.rapport.taal);
  const toetsV = useToetsVersie();
  return useMemo(() => {
    if (!actief) return [];
    const uit: RekenModel[] = [];
    const nu = new Set<string>();
    for (const e of exemplaren) {
      if (!isModelBlad(e)) continue;
      nu.add(e.id);
      const verwijzingen = verwezenBladen(e.source, e.waarden, exemplaren);
      const fem = [e, ...verwijzingen].some((b) => HEEFT_FEM_BLOK.test(b.source)) ? toetsV : 0;
      const sleutel = JSON.stringify([e.naam, e.source, e.waarden, verwijzingen, taal, fem]);
      let hier = bewaard.get(e.id);
      if (!hier || hier.sleutel !== sleutel || hier.gegevens !== gegevens || hier.belastingen !== belastingen) {
        let model: RekenModel | null = null;
        try {
          model = rekenModelVan(e, rekenBladNu(e, exemplaren, gegevens, belastingen, taal));
        } catch (err) {
          console.warn(`Model ${e.naam}:`, err);
        }
        // Een andere sleutel met dezelfde vorm (een last die wijzigt): het beeld blijft staan.
        if (model && hier?.model?.hash === model.hash) model = hier.model;
        hier = { sleutel, gegevens, belastingen, model };
        bewaard.set(e.id, hier);
      }
      if (hier.model) uit.push(hier.model);
    }
    for (const id of bewaard.keys()) if (!nu.has(id)) bewaard.delete(id);
    return uit;
  }, [actief, exemplaren, gegevens, belastingen, taal, toetsV]);
}
