/**
 * De inhoudsopgave, gemaakt uit de bladen van het project: de koppen van de hoofdstukbladen
 * (H1 … H6, met hun nummer en anker in de opmaak van het rapport) en daarna de andere
 * bladen in bijlage A. Een blad dat `<div data-inhoudsopgave></div>` bevat (het Voorblad),
 * krijgt hier de inhoudsopgave (UitwerkingHtml.tsx); de paginanummers vult het
 * afdrukvoorbeeld in via `data-inhoud-doel`, net als in het rapport.
 *
 * Puur en zonder React: de controlescripts laden dit bestand.
 */
import { tekstBreedte } from "./materialen.ts";
import { bijlageBladAnker } from "./opzet.ts";
import { BEREKENINGEN, UIT_PLEK, UITWERKING_VAN } from "./hoofdstukPlek.ts";

export const INHOUD_PLEK = '<div data-inhoudsopgave></div>';

export interface InhoudRegel {
  nummer: string;
  titel: string;
  anker: string;
  /** 1 hoofdstuk, 2 paragraaf of blad, 3 kop in een blad. */
  niveau: 1 | 2 | 3;
  /** De kop van een bijlage: het nummer is de letter, en in de inhoudsopgave staat "Bijlage A". */
  bijlage?: true;
}

/** Een blad in de opmaak van het rapport (Voorblad, H1 … H6: hoofdstukkenAlsBladen.ts). */
export const isRapportBlad = (bron: string | undefined) => !!bron && bron.includes("rpa-in-blad");

/** Heeft het project een eigen Voorblad-blad? Dan is het project zelf het rapport. */
export const heeftEigenVoorblad = (bladen: readonly { source?: string }[]) =>
  bladen.some((b) => (b.source ?? "").includes(INHOUD_PLEK));

/**
 * De bladen waarvan de uitwerking al in een hoofdstukblad staat (een paragraaf van H6): die
 * komen niet nog eens in bijlage A.
 *
 * - H6 met een plek (hoofdstukPlek.ts): de bladen die volgens het rapport in het hoofdstuk
 *   staan (`inHoofdstuk`); is de plek al gevuld, dan de bladen met hun uitwerking erin
 *   (UITWERKING_VAN). Een blad met alleen een paragraaf ("zie bijlage A.2") blijft in de bijlage.
 * - H6 als kopie (van vóór de plek): elk blad met een paragraaf, met het blad als anker.
 */
export function ingebedInHoofdstuk(
  bladen: readonly { id: string; source?: string }[],
  inHoofdstuk: (id: string) => boolean = () => false,
): Set<string> {
  const rapport = bladen.filter((b) => isRapportBlad(b.source)).map((b) => b.source ?? "");
  const staatIn = (id: string) => rapport.some((r) => {
    if (r.includes(`data-hoofdstuk="${BEREKENINGEN}"`)) return inHoofdstuk(id);
    if (r.includes(`${UIT_PLEK}="${BEREKENINGEN}"`)) return r.includes(`${UITWERKING_VAN}="${id}"`) || inHoofdstuk(id);
    return r.includes(`data-inhoud="${id}"`);
  });
  return new Set(bladen.filter((b) => !isRapportBlad(b.source) && staatIn(b.id)).map((b) => b.id));
}

/**
 * De bladen van bijlage A in een project met een eigen Voorblad: alles wat geen blad in de
 * opmaak van het rapport is en niet al in een hoofdstuk staat, met zijn nummer (A.1, A.2, …).
 * Een leeg rekenblad telt niet mee; een blad van een eigen soort (een PDF, een werkmap) wel.
 */
export function bijlageBladen<B extends { id: string; source?: string; templateId?: string }>(
  bladen: readonly B[],
  eigenSoort: (b: B) => boolean = () => false,
  /** Staat de uitwerking van dit blad volgens het rapport in H6 (ingebedInHoofdstuk)? */
  inHoofdstuk?: (id: string) => boolean,
): { blad: B; nummer: string }[] {
  const ingebed = ingebedInHoofdstuk(bladen, inHoofdstuk);
  return bladen
    .filter((b) => !isRapportBlad(b.source) && !ingebed.has(b.id) && ((b.source ?? "").trim() !== "" || eigenSoort(b)))
    .map((blad, i) => ({ blad, nummer: `A.${i + 1}` }));
}

/** Een kop in de opmaak van het rapport: hoofdstuk (h1), paragraaf (h2) of een blad in hoofdstuk 6 (rpa-hb). */
const KOP_RE = /<h([12]) class="rpa-(?:h[12]|hb)[^"]*" data-inhoud="([^"]+)">([^<]+)<\/h\1>/g;

const ontsnap = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Een tekst uit de rekentekst terug: de tekens die de omzetting verving, en die de opmaak van
 * een hoofdstuk op zijn plek vervangt (hoofdstukPlek.ts).
 */
const lees = (s: string) =>
  s.replace(/&#39;|&#x27;/g, "'").replace(/&#36;/g, "$").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/**
 * De regels van de inhoudsopgave: de koppen van de bladen met de opmaak van het rapport, in
 * de volgorde van de projectboom, en de andere rekenbladen als bijlage A.1, A.2, …
 */
export function inhoudVanBladen<B extends { id: string; naam: string; source?: string; templateId?: string }>(
  bladen: readonly B[],
  bijlageTitel: string,
  /** Het anker van een blad in de afdruk; standaard dat van een blad in bijlage A van het rapport. */
  bladAnker: (id: string) => string = bijlageBladAnker,
  /** De koppen van het eerste niveau in de rekentekst van een blad (uitBladen.ts, koppenUitBron). */
  koppenVan: (bron: string) => readonly string[] = () => [],
  /** Is dit een blad van een eigen soort (een PDF, een werkmap)? Dat heeft geen rekentekst. */
  eigenSoort: (b: B) => boolean = () => false,
  /** Staat de uitwerking van dit blad volgens het rapport in H6 (ingebedInHoofdstuk)? */
  inHoofdstuk?: (id: string) => boolean,
): InhoudRegel[] {
  const uit: InhoudRegel[] = [];
  for (const b of bladen) {
    const bron = b.source ?? "";
    if (bron.includes("data-inhoudsopgave")) continue;
    for (const [, niveau, anker, tekst] of bron.matchAll(KOP_RE)) {
      const t = lees(tekst).trim();
      const m = t.match(/^(\d+(?:\.\d+)*)\s+(.*)$/);
      uit.push({ nummer: m ? m[1] : "", titel: m ? m[2] : t, anker, niveau: niveau === "1" ? 1 : 2 });
    }
  }
  const bijlage = bijlageBladen(bladen, eigenSoort, inHoofdstuk);
  if (bijlage.length) uit.push({ nummer: "A", titel: bijlageTitel, anker: BIJLAGE_ANKER, niveau: 1, bijlage: true });
  for (const { blad, nummer } of bijlage) {
    uit.push({ nummer, titel: blad.naam, anker: bladAnker(blad.id), niveau: 2 });
    // De koppen in het blad zelf, zonder nummer, onder de naam van het blad.
    for (const kop of koppenVan(blad.source ?? "")) uit.push({ nummer: "", titel: kop, anker: bladAnker(blad.id), niveau: 3 });
  }
  return uit;
}

/** Het anker van de kop van bijlage A (opzet.ts, bijlageAnker). */
export const BIJLAGE_ANKER = "bijlage-A";

/** Zoveel regels mag de inhoudsopgave tellen met de koppen uit de bladen erbij; daarboven vervallen die. */
export const MAX_MET_KOPPEN = 60;

/** De inhoudsopgave als HTML in de opmaak van het rapport (Inhoud.tsx, raster.tsx). */
export function inhoudHtml(regels: readonly InhoudRegel[], titel: string, bijlageWoord = "Bijlage"): string {
  const cel = (k: number, n: number, inhoud: string, klasse = "") =>
    `<span class="rpa-cel${klasse ? ` ${klasse}` : ""}" style="grid-column: ${k} / span ${n}">${inhoud}</span>`;
  const pagina = (anker: string) => cel(10, 1, `<span data-inhoud-doel="${ontsnap(anker)}"></span>`, "rpa-io-pagina");
  const rijen = (regels.length > MAX_MET_KOPPEN ? regels.filter((r) => r.niveau < 3) : regels).map((r, i) => {
    // De kop van een bijlage: "Bijlage A" vet in de kolom van de nummers, zoals in het rapport
    // (Inhoud.tsx). Een langer woord ("Appendix A") staat rechts tegen de titel, over de kolom ervoor.
    if (r.bijlage) {
      const label = `${bijlageWoord} ${r.nummer}`;
      const nummer = tekstBreedte(label) * 1.08 * 10 <= 51 ? cel(2, 1, ontsnap(label), "rpa-vet") : cel(1, 2, ontsnap(label), "rpa-vet rpa-rechts");
      return `<div class="rpa-rij rpa-voor">${nummer}${cel(3, 7, ontsnap(r.titel), "rpa-io-titel")}${pagina(r.anker)}</div>`;
    }
    const klasse = r.niveau === 1 ? (i === 0 ? "rpa-rij rpa-io1" : "rpa-rij rpa-io1 rpa-voor") : "rpa-rij";
    // Een kop in een blad: kleiner, zonder eigen paginanummer (dat van het blad staat erboven).
    if (r.niveau === 3) return `<div class="rpa-rij">${cel(3, 7, ontsnap(r.titel), "rpa-io-titel rpa-io-kop3")}</div>`;
    return `<div class="${klasse}">${cel(2, 1, ontsnap(r.nummer))}${cel(3, 7, ontsnap(r.titel), "rpa-io-titel")}${pagina(r.anker)}</div>`;
  });
  return `<div class="rpa-vlak"><h1 class="rpa-h1">${ontsnap(titel)}</h1>${rijen.join("")}</div>`;
}
