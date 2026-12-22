import { create } from "zustand";

/**
 * De tab Varianten: staat hij open, en met welke weergave. Los van de tab zelf, zodat het
 * invoerscherm van een blad hem met de optimalisatie kan openen.
 */
interface VariantenWeergave {
  open: boolean;
  weergave: "tabel" | "optimalisatie";
  zetOpen: (open: boolean) => void;
  zetWeergave: (weergave: "tabel" | "optimalisatie") => void;
}

export const useVariantenWeergave = create<VariantenWeergave>((set) => ({
  open: false,
  weergave: "tabel",
  zetOpen: (open) => set({ open }),
  zetWeergave: (weergave) => set({ weergave }),
}));
