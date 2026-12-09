/**
 * De gelezen modellen van het project, voor een beeld op papier (het plekbeeld en de
 * aanzichten van een blad). Leest de modellen als dat nog niet gebeurd is, en zegt of er
 * nog een gelezen wordt: zolang wacht het afdrukken.
 */
import { useEffect, useMemo } from "react";
import { useProjectStore } from "../../store/projectStore";
import { laadModellen, useModelStand } from "../../model/modelLader";
import type { PlekModel } from "../../model/plekbeeld";

/** Een gelezen model met zijn id en zijn naam in het project. */
export interface GelezenProjectModel extends PlekModel {
  id: string;
  naam: string;
}

/** `actief`: of er iets te tekenen valt; zonder wordt er niets gelezen. */
export function useGelezenModellen(actief: boolean): { laadt: boolean; klaar: GelezenProjectModel[] } {
  const modellen = useProjectStore((s) => s.modellen);
  const geladen = useModelStand((s) => s.geladen);
  const nodig = actief && modellen.length > 0;

  const lijst = modellen.map((m) => `${m.id}:${m.hash}`).join(" ");
  useEffect(() => {
    if (nodig) void laadModellen();
  }, [nodig, lijst]);

  const laadt = nodig && modellen.some((m) => !geladen[m.id] || geladen[m.id].stand === "laden");
  const klaar = useMemo<GelezenProjectModel[]>(
    () => (nodig
      ? modellen.flatMap((m) => {
          const stand = geladen[m.id];
          return stand?.stand === "klaar" ? [{ id: m.id, naam: m.naam, hash: stand.hash, model: stand.model }] : [];
        })
      : []),
    [nodig, modellen, geladen],
  );
  return { laadt, klaar };
}
