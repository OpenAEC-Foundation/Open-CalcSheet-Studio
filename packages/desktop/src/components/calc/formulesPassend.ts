/** Kleiner dan dit is een formule op papier niet meer te lezen. */
const KLEINST = 0.62;

/** Hoeveel een deel van een formule moet krimpen om rechts binnen de regel te vallen; 1 als het past. */
function krimp(deel: HTMLElement, rechts: number): number {
  let factor = 1;
  for (const stuk of deel.querySelectorAll<HTMLElement>(":scope > .base")) {
    const r = stuk.getBoundingClientRect();
    if (r.right > rechts + 1 && r.width > 0) factor = Math.min(factor, (rechts - r.left) / r.width);
  }
  return factor;
}

/**
 * Lange formules passend op het papier. De rekenkern breekt een regel af bij een `=`, `+` of `·`,
 * maar een breuk, een wortel of een `max(…)` is één stuk: is dat breder dan de regel, dan viel het
 * einde buiten het blad, en soms de uitkomst ook. Hier krijgt zo'n regel eerst de volle breedte in
 * plaats van zijn kolom, dan een kleinere letter. Past het ook dan niet leesbaar, dan staat er `…`
 * op die plaats; de naam en de uitkomst blijven altijd staan, en op het scherm staat de hele formule.
 */
export function maakFormulesPassend(bron: HTMLElement) {
  for (const formule of bron.querySelectorAll<HTMLElement>(".print-blad .calc-line .katex-html")) {
    const regel = formule.closest<HTMLElement>(".calc-line")!;
    const delen = [...formule.querySelectorAll<HTMLElement>(":scope > .calc-deel")];
    if (!delen.length || regel.offsetWidth === 0) continue;
    const rechts = () => regel.getBoundingClientRect().right;
    if (delen.every((d) => krimp(d, rechts()) === 1)) continue;
    if (regel.querySelector(".kolom-2, .kolom-3, .kolom-4")) regel.classList.add("calc-heel");
    delen.forEach((deel, i) => {
      const factor = krimp(deel, rechts());
      if (factor === 1) return;
      const laatste = i === delen.length - 1;
      if (factor >= KLEINST || laatste) {
        deel.style.fontSize = `${Math.floor(factor * 98) / 100}em`;
        return;
      }
      // Twee keer achter elkaar (de formule en de ingevulde waarden): één keer `…` is genoeg.
      if (delen[i - 1]?.classList.contains("calc-ingekort")) deel.classList.add("calc-weg");
      deel.classList.add("calc-ingekort");
    });
  }
}
