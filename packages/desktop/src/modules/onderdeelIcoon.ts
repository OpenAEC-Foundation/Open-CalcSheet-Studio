/**
 * Het icoon van een berekening naar wat zij rekent: een balklaag, een stalen ligger, een paal.
 * Zo is in het projectpaneel zonder lezen te zien wat voor onderdeel onder een dakkapel of een
 * vloer hangt. De naam van het blad telt eerst, dan de titel in de tekst, dan de module: een
 * blad dat je "Dak" noemt, houdt zo het icoon van een balklaag.
 *
 * De iconen staan in public/icons/rapport.svg met een id dat met `onderdeel.` begint.
 */
const SOORTEN: readonly [RegExp, string][] = [
  // Een toets onder een onderdeel eerst: "Houttoets opvangbalk" is geen balk maar de controle ervan.
  [/toets(?!en)|opwaaien|controle met|\bcheck\b|uplift/i, "toets"],
  [/pons|punching/i, "pons"],
  [/dakkapel|dormer/i, "dakkapel"],
  [/dakopbouw|rooftop extension/i, "dakopbouw"],
  [/doorbraak|wall opening/i, "doorbraak"],
  [/balklaag|vloerbalk|joist/i, "balklaag"],
  [/sporenkap|spant|kapconstructie|hanenbalk|rafter roof|truss/i, "sporenkap"],
  [/gording|raveel|spoor|purlin|rafter/i, "gording"],
  [/vloer|floor|\bslab\b/i, "vloer"],
  [/poer|fundering op staal|strook|pile cap|footing/i, "fundering"],
  [/paal|pile/i, "paal"],
  [/muur|metselwerk|penant|oplegging|wand|masonry|wall|bearing/i, "wand"],
  [/kopplaat|voetplaat|bout|hoeklas|verbinding|aansluiting|weld|bolt|connection|end plate|base plate/i, "verbinding"],
  [/kolom|column|\bstijl\b/i, "kolom"],
  [/sneeuw|wind|belasting|gewicht|snow|load/i, "belasting"],
  [/doorsnede|laplengte|wapening|section|reinforcement/i, "doorsnede"],
  [/stalen|staal|gevelligger|steel|\bhea\b|\bipe\b/i, "staalligger"],
  [/ligger|balk|regel|slaper|latei|beam|lintel|trimmer/i, "balk"],
];

const soortVan = (tekst: string): string | undefined => SOORTEN.find(([re]) => re.test(tekst))?.[1];

/** De titel van een blad: de eerste kop in de tekst. */
const titelVan = (bron: string): string => /^\s*(?:#(?!\w)\s*|'\s*<h[12][^>]*>)([^\n<]+)/m.exec(bron)?.[1] ?? "";

/** Het id van het icoon in de sprite `rapport`. */
export function onderdeelIcoon(blad: { naam: string; source: string; templateId: string }): string {
  return `onderdeel.${soortVan(blad.naam) ?? soortVan(titelVan(blad.source)) ?? soortVan(blad.templateId) ?? "rekenblad"}`;
}
