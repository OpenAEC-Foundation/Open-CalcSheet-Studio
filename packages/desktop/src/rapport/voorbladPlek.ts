/**
 * Het voorblad in het blad Voorblad: geen kopie van wat het rapport toonde, maar een plek
 * (`<div data-voorblad></div>`) die bij het tonen en het afdrukken wordt gevuld uit de
 * projectgegevens en de documentgegevens van het rapport (titel, kenmerk, fase, revisies,
 * constructeurs). Wijzigt daar iets, of komt er een revisie bij, dan staat het meteen op het
 * voorblad. De opmaak is die van het rapport zelf (components/rapport/afdruk/Voorblad.tsx).
 *
 * Puur en zonder React: de controlescripts laden dit bestand.
 */
import type { Invulwaarden } from "./invullen.ts";

export const VOORBLAD_PLEK = "<div data-voorblad></div>";

/** Heeft dit blad de plek voor het voorblad? */
export const heeftVoorbladPlek = (bron: string | undefined) => !!bron && bron.includes(VOORBLAD_PLEK);

/** Wat het voorblad uit het project invult: dezelfde waarden als in het rapport (useRapportWeergave.ts). */
export function voorbladInvul(
  gegevens: Readonly<Record<string, string | undefined>>,
  projectNaam: string,
  rapport: { verantwoordelijk: string; uitvoerend: string },
  bureauNaam: string,
): Invulwaarden {
  return {
    adviseur: bureauNaam,
    projectnummer: gegevens.project_nummer || "",
    projectnaam: gegevens.project_naam || projectNaam,
    opdrachtgever: gegevens.opdrachtgever || "",
    locatie: gegevens.locatie || "",
    verantwoordelijk: rapport.verantwoordelijk,
    uitvoerend: rapport.uitvoerend,
  };
}

/**
 * Zet het voorblad op zijn plek. `sectie` is de sectie van het voorblad zoals het rapport hem
 * maakt (`<section class="rpa-sectie rpa-voorblad">…</section>`); de plek staat in het blad al
 * in zo'n sectie, dus alleen de inhoud komt erin.
 */
export function vulVoorblad(html: string, sectie: string): string {
  if (!html.includes(VOORBLAD_PLEK)) return html;
  const binnen = sectie.replace(/^\s*<section\b[^>]*>/, "").replace(/<\/section>\s*$/, "");
  return html.split(VOORBLAD_PLEK).join(binnen);
}
