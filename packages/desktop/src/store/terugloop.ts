/**
 * Terugloop in de code-editor: een lange regel breekt af op de breedte van het paneel in plaats
 * van naar rechts door te lopen. Alleen de weergave; de rekentekst zelf blijft één regel. Aan of
 * uit via het lint (tab Rekentaal), en het blijft zo staan op deze computer.
 */
import { create } from "zustand";
import { browserVoorkeur } from "../werkplek/werkplek";

const SLEUTEL = "ocs.editor.terugloop";

export const useTerugloop = create<{ aan: boolean; wissel: () => void }>((set, get) => ({
  aan: browserVoorkeur.lees(SLEUTEL) !== "0",
  wissel: () => {
    const aan = !get().aan;
    browserVoorkeur.bewaar(SLEUTEL, aan ? "1" : "0");
    set({ aan });
  },
}));
