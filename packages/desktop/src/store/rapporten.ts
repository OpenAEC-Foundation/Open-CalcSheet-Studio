/**
 * Meerdere rapporten in één project.
 *
 * Een project heeft één of meer rapporten: elk met zijn eigen titel, kenmerk, revisies,
 * teksten, belastingen en bladen. De projectgegevens zijn van het project en gelden voor
 * alle rapporten.
 *
 * Eén rapport staat open. Dat is het rapport waar de app mee werkt: `rapport`, `exemplaren`
 * en `activeId` in de store (projectStore.ts) zijn die van het open rapport, zodat de
 * werkruimte, de afdruk, de inhoudsopgave en de nummering per rapport gaan. De andere
 * staan in `rapporten`, in de volgorde van de projectbrowser. Het open rapport heeft daar
 * ook een regel, maar zijn inhoud staat in de store zelf: lees de lijst daarom met
 * `rapportenVan`.
 *
 * In het bestand staat het open rapport zoals altijd, als knopen van het project. De
 * andere staan in `openaec::calcsheet::project`, onder `rapporten`: zie projectBestand.ts.
 *
 * Laadt zonder React of stores.
 */
import type { Rapport } from "../rapport/model.ts";
import type { Exemplaar } from "./projectStore";

/** Eén rapport van het project met zijn bladen. */
export interface RapportDeel {
  id: string;
  rapport: Rapport;
  exemplaren: Exemplaar[];
  /** Wat er open stond toen dit rapport voor het laatst open was. */
  activeId: string;
}

/** Een rapport zoals het uit een bestand of uit de bewaarde stand komt: nog niet aangevuld. */
export interface BewaardRapportDeel {
  id: string;
  rapport?: Rapport;
  exemplaren?: Exemplaar[];
  activeId?: string;
}

/**
 * De rapporten van een project met meer dan één rapport. `lijst` is de hele lijst op
 * volgorde; de regel van het open rapport (`actief`) telt alleen voor zijn plek.
 */
export interface ProjectRapporten {
  actief: string;
  lijst: BewaardRapportDeel[];
}

/** Het id van het rapport in een project met één rapport. */
export const EERSTE_RAPPORT = "r1";

/** Het eerste vrije id: r1, r2, … */
export function nieuweRapportId(bezet: readonly string[]): string {
  const set = new Set(bezet);
  for (let n = 1; ; n++) {
    const id = `r${n}`;
    if (!set.has(id)) return id;
  }
}

interface Stand {
  rapportId: string;
  rapporten: RapportDeel[];
  rapport: Rapport;
  exemplaren: Exemplaar[];
  activeId: string;
}

/** Alle rapporten op volgorde, het open rapport met zijn inhoud van nu. */
export function rapportenVan(s: Stand): RapportDeel[] {
  return s.rapporten.map((r) =>
    r.id === s.rapportId ? { id: r.id, rapport: s.rapport, exemplaren: s.exemplaren, activeId: s.activeId } : r,
  );
}

/** De rapporten voor het bestand of de bewaarde stand; niets bij één rapport. */
export function rapportenVoorOpslag(s: Stand): ProjectRapporten | undefined {
  if (s.rapporten.length < 2) return undefined;
  return { actief: s.rapportId, lijst: rapportenVan(s) };
}

/** Klopt de lijst: minstens twee rapporten, elk een eigen id, en het open rapport zit erbij. */
export function isProjectRapporten(x: unknown): x is ProjectRapporten {
  if (!x || typeof x !== "object") return false;
  const r = x as { actief?: unknown; lijst?: unknown };
  if (typeof r.actief !== "string" || !Array.isArray(r.lijst) || r.lijst.length < 2) return false;
  const ids = r.lijst.map((d) => (d && typeof d === "object" ? (d as { id?: unknown }).id : undefined));
  if (ids.some((id) => typeof id !== "string" || id === "")) return false;
  return new Set(ids).size === ids.length && ids.includes(r.actief);
}
