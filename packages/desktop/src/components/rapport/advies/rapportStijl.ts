/**
 * De opmaak van het rapport in de werkruimte: de uitvoer naast de code en het canvas tonen een
 * tekstblad zoals het op papier komt, zodra er een huisstijl gekozen is. Dezelfde klassen en
 * variabelen als het afdrukvoorbeeld (AdviesRapport.css).
 */
import { useEffect, useMemo } from "react";
import { laadLetters } from "../../../store/huisstijlen";
import { useRapportPakket } from "../afdruk/useRapportWeergave";
import { useProjectStore } from "../../../store/projectStore";
import { adviesMaten, adviesVariabelen, isTekstblad } from "./AdviesRapport";

export interface RapportStijl { variabelen: Record<string, string>; klasse: string; breedteMm: number }

export function useRapportStijl(bladId: string | undefined, aan = true): RapportStijl | null {
  const pakket = useRapportPakket();
  const soort = useProjectStore((s) => {
    const ex = s.exemplaren.find((e) => e.id === bladId);
    return !ex || !isTekstblad(ex) ? "" : /^@style\s+specification\s*$/m.test(ex.source) ? "bestek" : "tekst";
  });
  useEffect(() => { if (pakket) laadLetters(pakket); }, [pakket]);
  return useMemo(() => (pakket && soort && aan
    ? { variabelen: adviesVariabelen(pakket), klasse: `adv-blad adv-tekst${soort === "bestek" ? " adv-bestek" : ""}`, breedteMm: adviesMaten(pakket).inhoud.breedte }
    : null), [pakket, soort, aan]);
}

/** Nummert de hoofdstukken zoals het rapport; een kop met een eigen nummer houdt dat. */
export function nummerKoppen(wortel: HTMLElement): void {
  let teller = 0;
  for (const k of wortel.querySelectorAll<HTMLElement>(".ifc-calc h1")) {
    const eigen = /^(?:(?:Bijlage|Annex|Appendix) [A-Z]|\d{2}|\d{1,2}\.)\b/.test(k.textContent ?? "") || k.classList.contains("rb-los");
    const nr = eigen ? "" : String(++teller);
    if (k.dataset.nr !== nr) k.dataset.nr = nr;
  }
}
