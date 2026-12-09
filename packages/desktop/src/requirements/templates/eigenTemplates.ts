import { create } from "zustand";
import { getSetting, setSetting } from "../../store";
import { hernoemd, leesEigenLijst, metEigen, zonderEigen, type RapportTemplate } from "./rapporttemplates";

/**
 * De eigen rapporttemplates: een instelling van de gebruiker (zijn bureau), niet van een project.
 * Ze staan in de instellingen van de app onder KEY, naast de eigen rapportopzetten
 * (store/rapportTemplates.ts), en bij het lezen gaat elk template door leesTemplate. In een
 * browser zonder Tauri blijven ze alleen in het geheugen (zie store.ts).
 */

export const KEY = "requirementsRapporttemplates";

interface EigenStand {
  lijst: RapportTemplate[];
  /** Het laatst bewaarde template; de bibliotheek klapt het open om het een naam te geven. */
  nieuw: string | null;
  bewaar: (t: RapportTemplate) => void;
  /** Meer tegelijk, uit een bestand. */
  voegToe: (lijst: RapportTemplate[]) => void;
  verwijder: (id: string) => void;
  hernoem: (id: string, naam: string, taal: string) => void;
  nieuwGezien: () => void;
}

// De beginstand als vast object: zolang de store dit bevat, heeft niemand iets gewijzigd en mag
// de bewaarde stand eroverheen.
const BEGIN: RapportTemplate[] = [];

export const useEigenTemplates = create<EigenStand>((set, get) => ({
  lijst: BEGIN,
  nieuw: null,
  bewaar: (t) => set({ lijst: metEigen(get().lijst, t), nieuw: t.id }),
  voegToe: (lijst) => set({ lijst: lijst.reduce(metEigen, get().lijst), nieuw: lijst[lijst.length - 1]?.id ?? null }),
  verwijder: (id) => set({ lijst: zonderEigen(get().lijst, id), nieuw: get().nieuw === id ? null : get().nieuw }),
  hernoem: (id, naam, taal) => set({ lijst: get().lijst.map((t) => (t.id === id ? hernoemd(t, naam, taal) : t)) }),
  nieuwGezien: () => set({ nieuw: null }),
}));

let timer: ReturnType<typeof setTimeout> | null = null;
function planOpslag(lijst: RapportTemplate[]) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void setSetting(KEY, lijst);
  }, 400);
}

void getSetting<unknown>(KEY, null).then((bewaard) => {
  // Wat de gebruiker in de tussentijd al heeft veranderd, wint en wordt alsnog bewaard.
  const nu = useEigenTemplates.getState();
  if (nu.lijst !== BEGIN) planOpslag(nu.lijst);
  else if (bewaard !== null) useEigenTemplates.setState({ lijst: leesEigenLijst(bewaard) });

  useEigenTemplates.subscribe((s, vorige) => {
    if (s.lijst !== vorige.lijst) planOpslag(s.lijst);
  });
});
