/**
 * De secties van een blad in de opmaak van het rapport (Voorblad, H1 … H6:
 * hoofdstukkenAlsBladen.ts), uit zijn uitwerking gehaald. Op papier staan ze rechtstreeks in
 * een wortel van het rapport, zonder de wikkels van een rekenblad eromheen: dan gelden de
 * opmaak en de verdeling over de vellen van het rapport zelf.
 *
 * Een gewoon blad heeft één uitwerking; elke sectie daarin begint op een nieuw vel. Een
 * canvasblad (H5) heeft er één per blok, elk met een eigen sectie. Die lopen door in één
 * sectie, zoals het hoofdstuk in het rapport; alleen een sectie met `data-nieuw-vel` begint
 * een nieuw vel (de groep WANDEN van 5.5).
 *
 * Zonder React. De lezer van de html komt van buiten: in de app de DOMParser van de browser.
 */

/** Tussen de uitwerkingen van de blokken van een canvasblad; een stuurteken, dus nooit in echte tekst. */
export const RAPPORTBLAD_SCHEIDING = "\u0004rapportblad\u0004";

/** Op een sectie van een blok: dit blok begint op een nieuw vel. */
export const NIEUW_VEL = "data-nieuw-vel";

interface Lezer {
  parseFromString(html: string, soort: "text/html"): Document;
}

/** De secties als html, in volgorde; leeg als er geen blad in de opmaak van het rapport in staat. */
export function sectiesVanRapportBlad(htmls: readonly string[], lezer: Lezer = new DOMParser()): string {
  const uit: Element[] = [];
  htmls.forEach((html, i) => {
    const doc = lezer.parseFromString(html, "text/html");
    for (const wortel of Array.from(doc.querySelectorAll(".rpa-in-blad"))) {
      for (const sectie of Array.from(wortel.children)) {
        if (sectie.tagName !== "SECTION") continue;
        const vorige = uit[uit.length - 1];
        if (i > 0 && vorige && !sectie.hasAttribute(NIEUW_VEL)) vorige.append(...Array.from(sectie.childNodes));
        else uit.push(sectie);
      }
    }
  });
  return uit.map((s) => s.outerHTML).join("");
}
