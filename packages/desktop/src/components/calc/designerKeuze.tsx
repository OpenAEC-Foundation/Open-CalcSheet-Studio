import type { ReactElement } from "react";

import BalklaagDesigner from "./BalklaagDesigner";
import DoorsnedeDesigner from "./DoorsnedeDesigner";
import LiggerDesigner from "./LiggerDesigner";
import TweepaalspoerDesigner from "./TweepaalspoerDesigner";
import MeerpaalspoerDesigner from "./MeerpaalspoerDesigner";
import { hoortBij } from "../../templates/vertalingen";
import { heeftVoorbladPlek } from "../../rapport/voorbladPlek";
import VoorbladInvoer from "./VoorbladBlad";
import HoofdstukInvoer from "./HoofdstukInvoer";
import { hoofdstukMetFormulier } from "../../rapport/hoofdstukPlek";

/**
 * Welk parametrisch beeld hoort bij een rekenblad.
 *
 * De koppeling loopt via een herkenningspunt in de tekst van het blad, niet via
 * het sjabloon-id: pas je de tekst van een exemplaar aan, dan blijft het beeld
 * meegaan zolang de kop erin staat, ook als die in de tab Code in het Engels is aangepast
 * (hoortBij in templates/vertalingen.ts).
 *
 * Stond eerder als keten in App.tsx. Nu op één plek, omdat de afdrukweergave
 * dezelfde keuze moet maken — voor elk blad in het project, niet alleen voor
 * het blad dat openstaat.
 */
const DESIGNERS: { marker: string; beeld: () => ReactElement }[] = [
  { marker: "Balklaag", beeld: () => <BalklaagDesigner /> },
  { marker: "Ligger van hout of staal", beeld: () => <LiggerDesigner /> },
  { marker: "Tweepaalspoer", beeld: () => <TweepaalspoerDesigner /> },
  { marker: "Poer op drie of vier palen", beeld: () => <MeerpaalspoerDesigner /> },
  { marker: "Spanningen in een doorsnede", beeld: () => <DoorsnedeDesigner /> },
];

/** Het beeld dat bij deze bladtekst hoort, of null als er geen is. */
export function designerVoor(source: string): ReactElement | null {
  // Het blad Voorblad: de documentgegevens en de revisies van het rapport.
  if (heeftVoorbladPlek(source)) return <VoorbladInvoer />;
  // Een hoofdstukblad (H1 … H5): het formulier van dat hoofdstuk.
  const hoofdstuk = hoofdstukMetFormulier(source);
  if (hoofdstuk) return <HoofdstukInvoer anker={hoofdstuk.anker} letterlijk={hoofdstuk.letterlijk} />;
  const treffer = DESIGNERS.find((d) => hoortBij(source, d.marker));
  return treffer ? treffer.beeld() : null;
}

/** Heeft dit blad een parametrisch beeld? */
export function heeftDesigner(source: string): boolean {
  return heeftVoorbladPlek(source) || !!hoofdstukMetFormulier(source) || DESIGNERS.some((d) => hoortBij(source, d.marker));
}
