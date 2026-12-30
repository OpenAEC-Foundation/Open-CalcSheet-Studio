/**
 * De cursor in een blok dat op het vel opengaat: op de plek waar je klikte. Het blok staat in de
 * bewerker op dezelfde plek en in dezelfde opmaak als op het vel, dus het punt van de klik wijst
 * dezelfde letter aan. Valt de klik naast de tekst, dan komt de cursor achteraan.
 */
let laatste = { x: 0, y: 0 };
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", (e) => { laatste = { x: e.clientX, y: e.clientY }; }, true);
}

export function zetCaretOpKlik(omhulsel: HTMLElement | null): void {
  if (!omhulsel) return;
  const sel = document.getSelection();
  const bewerkbaar = (n: Node | null) => (n?.nodeType === 1 ? (n as Element) : n?.parentElement)?.closest<HTMLElement>('[contenteditable="true"], [contenteditable=""]') ?? null;
  const bereik = document.caretRangeFromPoint?.(laatste.x, laatste.y) ?? null;
  const doel = bereik && omhulsel.contains(bereik.startContainer) ? bewerkbaar(bereik.startContainer) : null;
  if (doel && bereik) {
    doel.focus({ preventScroll: true });
    sel?.removeAllRanges();
    sel?.addRange(bereik);
    return;
  }
  // Naast de tekst geklikt: het laatste stuk tekst van het blok, cursor achteraan.
  const alle = omhulsel.querySelectorAll<HTMLElement>('[contenteditable="true"], [contenteditable=""]');
  const eind = alle[alle.length - 1];
  if (!eind) return;
  eind.focus({ preventScroll: true });
  const r = document.createRange();
  r.selectNodeContents(eind);
  r.collapse(false);
  sel?.removeAllRanges();
  sel?.addRange(r);
}
