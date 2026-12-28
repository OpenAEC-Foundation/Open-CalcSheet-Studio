/** Heeft een rekentekst de opmaak van een verslag (de `rb-`-klassen van de rapporten)? */
export const isVerslag = (bron: string) => /class="rb-/.test(bron);

/** Een toetsregel (`UC… =`) buiten een verslag: dan is het blad een berekening. */
export const isToetsblad = (bron: string) => !isVerslag(bron) && /^\s*UC[\p{L}\p{N}_,]*\s*=/mu.test(bron);

/**
 * Rekent de tekst iets uit: een regel met een naam, een `=` en een waarde, buiten een verslag en
 * buiten de opmaak van een bestek? Zo'n blad krijgt op papier zijn bladkop met naam en uitslag,
 * ook zonder getekend beeld en zonder toets.
 */
export const isRekentekst = (bron: string) =>
  !isVerslag(bron) && !/^@style\s/mu.test(bron) && /^[ \t]*[\p{L}_][\p{L}\p{N}_,.′']*(?:\([^)\n]*\))?[ \t]*=[ \t]*[^=\s]/mu.test(bron);
