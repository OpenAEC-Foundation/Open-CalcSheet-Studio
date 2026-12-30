/**
 * Het lint van de module die openstaat: een plan, het bestek, een oppervlakteberekening,
 * een programma van eisen, een opleverdossier of Model en bouwplaats. De editor van die
 * module meldt zijn knoppen hier aan (`useModuleLintVoor`); het lint toont ze als een eigen
 * tab met de naam van de module (components/ribbon/ModuleTab.tsx). Gaat de editor dicht,
 * dan verdwijnt de tab.
 *
 * De teksten komen van de editor zelf; het lint toont alleen wat hier staat.
 */
import { useEffect, useRef } from "react";
import { create } from "zustand";
import type { Sprite } from "../components/ribbon/calcIcons";

export interface LintKnop {
  id: string;
  label: string;
  /** Een B2-icoon-id uit de sprite (zie components/ribbon/calcIcons.ts). */
  icoon: string;
  sprite?: Sprite;
  titel?: string;
  actief?: boolean;
  uitgeschakeld?: boolean;
  klein?: boolean;
  /** Keuzes onder deze knop: hij klapt uit, en toont zelf de keuze die geldt. */
  keuzes?: LintKnop[];
  doe: () => void;
}

export interface LintGroep {
  label: string;
  knoppen: LintKnop[];
}

interface ModuleLint {
  /** Wie het lint nu vult, bijvoorbeeld het id van het blad; null: geen module open. */
  eigenaar: string | null;
  titel: string;
  groepen: LintGroep[];
  zet: (eigenaar: string, titel: string, groepen: LintGroep[]) => void;
  wis: (eigenaar: string) => void;
}

/** De schermen Model en Bouwplaats zijn geen rapport: zij houden een eigen tab in het lint. */
export const isSchermLint = (eigenaar: string | null) => eigenaar === "__model__" || eigenaar === "__bouwmodel__";

export const useModuleLint = create<ModuleLint>((set, get) => ({
  eigenaar: null,
  titel: "",
  groepen: [],
  zet: (eigenaar, titel, groepen) => set({ eigenaar, titel, groepen }),
  // Alleen de eigenaar mag het lint leegmaken: een volgende module kan het al hebben.
  wis: (eigenaar) => {
    if (get().eigenaar === eigenaar) set({ eigenaar: null, titel: "", groepen: [] });
  },
}));

/**
 * Meldt de knoppen van een module aan zolang de component bestaat. De knoppen roepen altijd
 * de laatste versie van hun handeling aan; het lint wordt alleen opnieuw gezet als er iets
 * zichtbaars verandert (een label, een actieve of uitgeschakelde knop).
 */
export function useModuleLintVoor(eigenaar: string, titel: string, groepen: LintGroep[]) {
  const laatste = useRef(groepen);
  laatste.current = groepen;
  const beeld = (k: LintKnop): unknown[] => [k.id, k.label, k.icoon, k.titel, k.actief, k.uitgeschakeld, k.klein, k.keuzes?.map(beeld)];
  const sleutel = JSON.stringify([titel, groepen.map((g) => [g.label, g.knoppen.map(beeld)])]);
  useEffect(() => {
    const doe = (id: string) => () => laatste.current.flatMap((g) => g.knoppen).flatMap((k) => [k, ...(k.keuzes ?? [])]).find((k) => k.id === id)?.doe();
    const metDoe = (k: LintKnop): LintKnop => ({ ...k, doe: doe(k.id), keuzes: k.keuzes?.map(metDoe) });
    useModuleLint.getState().zet(
      eigenaar,
      titel,
      laatste.current.map((g) => ({ ...g, knoppen: g.knoppen.map(metDoe) })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eigenaar, sleutel]);
  useEffect(() => () => useModuleLint.getState().wis(eigenaar), [eigenaar]);
}
