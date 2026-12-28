/**
 * Wat het colofon van de afdruk zegt, voor het bewerkbare document (DOCX, ODT). Daar passen de
 * vellen van een huisstijl niet in; de titel, het logo en de documentgegevens gaan wel mee.
 * advies/Voorwerk.tsx legt ze vast bij zijn vel, tauri/rapportDocument.ts leest ze.
 */
export interface Voorwerk {
  titel: string;
  ondertitel: string;
  /** Het logo voor op wit papier, als data-URL. */
  logo?: string;
  gegevens: { label: string; waarde: string }[];
}

const bij = new WeakMap<Element, Voorwerk>();

export function legVoorwerkVast(vel: Element | null, v: Voorwerk): void {
  if (vel) bij.set(vel, v);
}

/** Het voorwerk van de afdruk in `bron`; niets als er geen colofon in staat. */
export function voorwerkVan(bron: ParentNode): Voorwerk | undefined {
  const vel = bron.querySelector("[data-voorwerk]");
  return vel ? bij.get(vel) : undefined;
}
