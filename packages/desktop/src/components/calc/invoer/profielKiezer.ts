/**
 * Het zoeken in de profieltabel van het hulpmiddel Staalprofielen (ProfielKiezerBeeld.tsx).
 * Zuiver, zonder React: scripts/check-hulpmiddelen.mjs laadt dit.
 */

/** Het `templateId` van het hulpmiddel Staalprofielen. */
export const STAALPROFIELEN = "hm-staalprofielen";

/** Het invoerveld van het blad met de naam van het profiel, als tekst tussen aanhalingstekens. */
export const PROFIEL_VELD = "profielnaam";

/** De naam van het profiel uit wat er in het veld staat: `"HEA 200"` → HEA 200. */
export function profielUitInvoer(waarde: string | undefined): string | null {
  const m = (waarde ?? "").trim().match(/^"([^"]*)"$/);
  return m ? m[1].trim() : null;
}

const kaal = (tekst: string) => tekst.replace(/\s/g, "").replace(/[×*]/g, "x").replace(/,/g, ".").toUpperCase();

/**
 * De profielen bij een zoektekst en een reeks. De zoektekst telt zonder spaties en zonder
 * verschil tussen hoofd- en kleine letters, en een maalteken telt als x: `hea2`, `HEA 2`,
 * `200x100` en `200×100` vinden wat je verwacht. Een lege reeks is alle reeksen.
 */
export function filterProfielen<P extends { naam: string; reeks: string }>(profielen: readonly P[], zoek: string, reeks: string): P[] {
  const z = kaal(zoek);
  return profielen.filter((p) => (!reeks || p.reeks === reeks) && (!z || kaal(p.naam).includes(z)));
}
