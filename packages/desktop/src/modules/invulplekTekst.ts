/** De invulplekken in een rapporttekst, zonder scherm: zie Invulplek.tsx. */
export const PLEK_RE = /<span class="rb-merk rb-open">([\s\S]*?)<\/span>/g;
/** "in te vullen: status", "nagaan: de afstand": een opdracht, een dubbele punt en de vraag. */
export const VRAAG_RE = /^([^:<>]{2,28}):\s*(\S[\s\S]*)$/;

export const kaal = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
/**
 * Een antwoord als rekentekst, voor in een tekstregel of een tabelcel. Een apostrof zou de tekst
 * afsluiten, een rechte streep een cel, en een nieuwe regel de tekstregel.
 */
export const alsRekentekst = (s: string) =>
  s.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "’").replace(/\|/g, "&#124;").replace(/\s*\r?\n\s*/g, "<br>");

/** Zet `waarde` op de plek van het `nummer`-de merkteken met deze tekst. Geeft null als het er niet is. */
export function vulInvulplek(bron: string, tekst: string, nummer: number, waarde: string): string | null {
  let n = -1;
  let gedaan = false;
  const nieuw = bron.replace(PLEK_RE, (heel: string, binnen: string) => {
    if (gedaan || kaal(binnen) !== tekst || ++n !== nummer) return heel;
    gedaan = true;
    return alsRekentekst(waarde);
  });
  return gedaan ? nieuw : null;
}

