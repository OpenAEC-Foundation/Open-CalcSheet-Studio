/**
 * Houdt hoofdstuk 5 en de rekenbladen gelijk (rapport/bladKoppeling.ts) zolang de app open is. Het
 * volgt op een wijziging en is daarom geen eigen stap in de geschiedenis: ongedaan maken van de
 * wijziging trekt de andere kant vanzelf weer recht.
 */
import { trekGelijk } from "../rapport/bladKoppeling";
import { useProjectStore } from "./projectStore";

let gestart = false;

export function volgRapport(): void {
  if (gestart) return;
  gestart = true;
  useProjectStore.subscribe((s, vorig) => {
    if (s.exemplaren === vorig.exemplaren && s.rapport.belastingen === vorig.rapport.belastingen) return;
    // Een ander rapport of een ander bestand: dan is er geen stand ervoor.
    const zelfde = s.rapportId === vorig.rapportId && s.bestandspad === vorig.bestandspad;
    const g = trekGelijk(s.rapport.belastingen, s.exemplaren, s.rapport.taal, zelfde ? { belastingen: vorig.rapport.belastingen, bladen: vorig.exemplaren } : undefined);
    if (!g) return;
    useProjectStore.setState((n) => ({
      ...(g.belastingen === n.rapport.belastingen ? {} : { rapport: { ...n.rapport, belastingen: g.belastingen } }),
      ...(Object.keys(g.waarden).length ? { exemplaren: n.exemplaren.map((e) => (g.waarden[e.id] ? { ...e, waarden: { ...e.waarden, ...g.waarden[e.id] } } : e)) } : {}),
    }));
  });
}
