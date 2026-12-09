/**
 * De normenbibliotheek in de app: de ingebouwde normpakketten uit de kern, de eigen
 * pakketten in de lokale instellingen van deze computer, en per project de keuze.
 *
 * Eigen pakketten (bijvoorbeeld met waarden uit een norm waarvan u een licentie hebt)
 * blijven op deze computer; een gekozen eigen pakket gaat als kopie in het project mee.
 */
import { useMemo } from "react";
import { create } from "zustand";
import { getSetting, setSetting } from "../../store";
import { useProjectStore } from "../../store/projectStore";
import { pakketVoor } from "../../store/normpakketten";
import { kernApi, useKern } from "../kern";
import type { NormPakket } from "../typen";

const SLEUTEL = "normpakketten";

export const useEigenNormen = create<{ pakketten: NormPakket[]; geladen: boolean }>(() => ({ pakketten: [], geladen: false }));

let laden: Promise<void> | null = null;
export function laadEigenNormen(): Promise<void> {
  laden ??= getSetting<NormPakket[]>(SLEUTEL, []).then((lijst) => {
    useEigenNormen.setState({ pakketten: Array.isArray(lijst) ? lijst.map((p) => ({ ...p, ingebouwd: false })) : [], geladen: true });
  });
  return laden;
}

/** Een eigen pakket bewaren; hetzelfde id en dezelfde versie worden vervangen. */
export async function bewaarEigenPakket(p: NormPakket): Promise<void> {
  await laadEigenNormen();
  const rest = useEigenNormen.getState().pakketten.filter((x) => !(x.id === p.id && x.versie === p.versie));
  const pakketten = [...rest, { ...p, ingebouwd: false }];
  useEigenNormen.setState({ pakketten });
  await setSetting(SLEUTEL, pakketten);
}

export async function verwijderEigenPakket(id: string, versie: string): Promise<void> {
  const pakketten = useEigenNormen.getState().pakketten.filter((x) => !(x.id === id && x.versie === versie));
  useEigenNormen.setState({ pakketten });
  await setSetting(SLEUTEL, pakketten);
}

let ingebouwdCache: NormPakket[] | null = null;
export function ingebouwdeNormen(): NormPakket[] {
  return (ingebouwdCache ??= kernApi.normpakketten());
}

export function useIngebouwdeNormen(): NormPakket[] {
  const klaar = useKern((s) => s.klaar);
  return useMemo(() => (klaar ? ingebouwdeNormen() : []), [klaar]);
}

/** Het pakket dat in dit project voor een onderwerp geldt; undefined: het ingebouwde. */
export function useNormpakket(onderwerp: string): NormPakket | undefined {
  const normen = useProjectStore((s) => s.normpakketten);
  const eigen = useEigenNormen((s) => s.pakketten);
  const ingebouwd = useIngebouwdeNormen();
  return useMemo(() => pakketVoor(normen, onderwerp, eigen, ingebouwd), [normen, onderwerp, eigen, ingebouwd]);
}

/** Buiten React (MCP): hetzelfde, uit de huidige stand. */
export function normpakketNu(onderwerp: string): NormPakket | undefined {
  return pakketVoor(useProjectStore.getState().normpakketten, onderwerp, useEigenNormen.getState().pakketten, ingebouwdeNormen());
}
