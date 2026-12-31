/**
 * Maten kiezen in de app (rekenen/matenKiezen.ts): de bladen van het open project, dezelfde
 * workers als optimaliseren en de antwoorden van Open FEM Studio. Er loopt er hoogstens één; het
 * venster (components/calc/MatenVenster.tsx) en de API lezen dezelfde stand.
 */
import { create } from "zustand";
import { useProjectStore, type Exemplaar } from "../store/projectStore";
import { inEenStap } from "../store/eenStap";
import { kiesMaten, type KiesOpties, type KiesUitslag } from "./matenKiezen";
import { breekRekenenAf, MAX_WORKERS, rekenEenmalig } from "./variantRekenen";

interface Stand {
  /** Het bovenste blad waarvoor gezocht wordt of gezocht is. */
  topId: string | null;
  bezig: boolean;
  stap: { naam: string; nr: number; totaal: number } | null;
  uitslag: KiesUitslag | null;
  fout: string | null;
  /** De gekozen maten staan in het project. */
  overgenomen: boolean;
}

const LEEG: Stand = { topId: null, bezig: false, stap: null, uitslag: null, fout: null, overgenomen: false };
export const useMaten = create<Stand>(() => LEEG);

let stop = false;

export function stopMaten(): void {
  if (!useMaten.getState().bezig) return;
  stop = true;
  breekRekenenAf();
}

export function wisMaten(): void {
  if (!useMaten.getState().bezig) useMaten.setState(LEEG);
}

/** Zoekt de maten; false als er al een zoektocht loopt. De uitslag komt in `useMaten`. */
export async function startMaten(topId: string, opties: Pick<KiesOpties, "grens" | "vast"> = {}): Promise<boolean> {
  if (useMaten.getState().bezig) return false;
  stop = false;
  useMaten.setState({ ...LEEG, topId, bezig: true });
  try {
    const uitslag = await kiesMaten(
      useProjectStore.getState().exemplaren,
      topId,
      (bladen, blad) => rekenEenmalig(blad.id, blad.waarden, undefined, bladen as readonly Exemplaar[]),
      { ...opties, tegelijk: MAX_WORKERS, stop: () => stop, opStap: (stap) => useMaten.setState({ stap }) },
    );
    useMaten.setState({ bezig: false, stap: null, uitslag });
  } catch (err) {
    useMaten.setState({ bezig: false, stap: null, fout: err instanceof Error ? err.message : String(err) });
  }
  return true;
}

/** Zet de gekozen maten in het project, als één stap ongedaan te maken. */
export function neemMatenOver(): void {
  const { uitslag, overgenomen } = useMaten.getState();
  if (!uitslag || overgenomen) return;
  const s = useProjectStore.getState();
  inEenStap(() => {
    for (const [id, waarden] of Object.entries(uitslag.wijzigingen)) s.zetWaarden(id, waarden);
  });
  useMaten.setState({ overgenomen: true });
}
