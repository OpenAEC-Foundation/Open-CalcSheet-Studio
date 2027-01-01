/**
 * Welke bladen de wizard invult, en bij welke stap hij opent; null: de wizard is dicht.
 * `samenstellen`: eerst kiezen welke modules in het rapport komen (RapportSamenstellen.tsx).
 * `rapport`: de bladen horen samen in één rapport, dus het voorbeeld toont het hele rapport.
 */
import { create } from "zustand";

export type WizardBegin = "project" | "hoofdstukken" | "vragen";

export const useWizard = create<{
  bladen: string[] | null;
  begin: WizardBegin;
  samenstellen: boolean;
  rapport: boolean;
  toon: (bladen: string[], begin?: WizardBegin, rapport?: boolean) => void;
  stelSamen: () => void;
  sluit: () => void;
}>((set) => ({
  bladen: null,
  begin: "project",
  samenstellen: false,
  rapport: false,
  toon: (bladen, begin = "project", rapport = false) => { if (bladen.length) set({ bladen, begin, rapport, samenstellen: false }); },
  stelSamen: () => set({ bladen: null, samenstellen: true }),
  sluit: () => set({ bladen: null, samenstellen: false }),
}));
