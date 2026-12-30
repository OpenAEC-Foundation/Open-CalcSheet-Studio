/** Welke bladen de wizard invult, en bij welke stap hij opent; null: de wizard is dicht. */
import { create } from "zustand";

export type WizardBegin = "project" | "hoofdstukken" | "vragen";

export const useWizard = create<{ bladen: string[] | null; begin: WizardBegin; toon: (bladen: string[], begin?: WizardBegin) => void; sluit: () => void }>((set) => ({
  bladen: null,
  begin: "project",
  toon: (bladen, begin = "project") => { if (bladen.length) set({ bladen, begin }); },
  sluit: () => set({ bladen: null }),
}));
