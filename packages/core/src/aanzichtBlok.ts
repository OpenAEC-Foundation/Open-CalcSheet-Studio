/**
 * `@aanzicht` — een bewaarde blik op het 3D-model van het project, op deze plek in het blad.
 *
 *   @aanzicht "Begane grond"
 *   @aanzicht Voorgevel breedte=120
 *   @view "Ground floor"
 *
 * De naam is die van een aanzicht uit het scherm Model (een 3D-beeld, een plattegrond of een
 * aanzicht van opzij, met zijn doorsnededoos); met spaties tussen aanhalingstekens. `breedte`
 * is de breedte van de figuur op papier in mm; zonder: de breedte van de tekst.
 *
 * De rekenkern kent het model niet. De regel wordt een lege figuur met de naam in een
 * data-attribuut; de app tekent het beeld erin, op het scherm en op papier, met de naam, de
 * soort en het model als bijschrift (desktop: components/model/aanzichtBlok.ts). Een rapport
 * dat een rekenblad is, haalt zo zijn figuren uit het model.
 *
 * Uitvoer
 * -------
 *   <figure class="calc-aanzicht" data-aanzicht="Begane grond" data-breedte="120"></figure>
 */

export const AANZICHT_RE = /^@(?:aanzicht|view)(?:\s+(.*))?$/i;

export interface AanzichtRegel {
  /** De naam van het aanzicht; leeg als de regel er geen noemt. */
  naam: string;
  /** De breedte op papier in mm, of null voor de breedte van de tekst. */
  breedte: number | null;
}

/** De kleinste en grootste breedte van een figuur op papier, in mm. */
export const AANZICHT_BREEDTE = { min: 30, max: 180 } as const;

/** Leest wat na `@aanzicht` staat. */
export function leesAanzicht(rest: string): AanzichtRegel {
  let s = rest.trim();
  let breedte: number | null = null;
  const b = /(?:^|\s)(?:breedte|width)\s*=\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*$/i.exec(s);
  if (b) {
    const mm = Number(b[1].replace(',', '.'));
    if (Number.isFinite(mm)) breedte = Math.min(AANZICHT_BREEDTE.max, Math.max(AANZICHT_BREEDTE.min, mm));
    s = s.slice(0, b.index).trim();
  }
  const gequoot = /^"([^"]*)"$/.exec(s);
  return { naam: (gequoot ? gequoot[1] : s).trim(), breedte };
}

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** De lege figuur waar de app het beeld in tekent. */
export function aanzichtHtml(a: AanzichtRegel): string {
  return `<figure class="calc-aanzicht" data-aanzicht="${attr(a.naam)}"${a.breedte !== null ? ` data-breedte="${a.breedte}"` : ''}></figure>`;
}
