/** Heeft een rekentekst de opmaak van een verslag (de `rb-`-klassen van de rapporten)? */
export const isVerslag = (bron: string) => /class="rb-/.test(bron);

/** Een toetsregel (`UC… =`) buiten een verslag: dan is het blad een berekening. */
export const isToetsblad = (bron: string) => !isVerslag(bron) && /^\s*UC[\p{L}\p{N}_,]*\s*=/mu.test(bron);
