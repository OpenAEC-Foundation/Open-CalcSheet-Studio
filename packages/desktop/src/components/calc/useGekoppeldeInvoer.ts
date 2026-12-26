import { useCallback, useMemo } from "react";
import { useActiefExemplaar, useAlleenLezen } from "../../store/actiefBlad";
import { useProjectStore } from "../../store/projectStore";
import { useBladUitkomst } from "./bladResultaat";
import { doelVanInvoer, ingevuldeWaarden } from "./invoer/gekoppeld";

const GEEN: Record<string, string> = {};

/** De invoer van het getekende blad met de koppelingen ingevuld, en schrijven naar waar een waarde is ingevuld. */
export function useGekoppeldeInvoer(): { waarden: Record<string, string>; zet: (naam: string, waarde: string) => void; vast: (naam: string) => boolean } {
  const blad = useActiefExemplaar();
  const alleenLezen = useAlleenLezen();
  const bladen = useProjectStore((s) => s.exemplaren);
  const zetWaarde = useProjectStore((s) => s.zetWaarde);
  const gerekend = useBladUitkomst()?.gekoppeld;
  const waarden = useMemo(() => (blad ? ingevuldeWaarden(bladen, blad, gerekend) : GEEN), [bladen, blad, gerekend]);
  const zet = useCallback((naam: string, waarde: string) => {
    const doel = blad && !alleenLezen ? doelVanInvoer(bladen, blad, naam, waarde) : null;
    if (doel) zetWaarde(doel.id, doel.naam, doel.waarde);
  }, [bladen, blad, alleenLezen, zetWaarde]);
  const vast = useCallback((naam: string) => !!blad && doelVanInvoer(bladen, blad, naam, "0") === null, [bladen, blad]);
  return { waarden, zet, vast };
}
