/**
 * Ontwerpen in het scherm Model: wat een berekening met een parametrisch model (rekenModel.ts)
 * naast het beeld laat zien. De onderdelen met hun toets, het oordeel over het geheel, en een
 * vingerafdruk van de invoer waarmee de lichtste maten opnieuw gekozen worden.
 *
 * Zuiver, zonder React of stores: scripts/check-ontwerp.mjs laadt dit in Node.
 */
import { kiesbaar, leesMaten } from "../rekenen/matenKiezen.ts";
import { onder, padVan } from "../store/bladBoom.ts";
import { bronVeld } from "../store/bronVeld.ts";
import { heeftRekenModel, type ModelBlad, type ModelVeld } from "./rekenModel.ts";

/** Een onderdeel van het ontwerp: zijn blad, en de bladen die het toetsen. */
export interface OntwerpRij {
  id: string;
  naam: string;
  /** Het blad zelf en de toetsbladen eronder die geen eigen rij hebben. */
  toetsen: string[];
  /** Er zijn maten om uit te kiezen (`//@maten`). */
  kiesbaar: boolean;
}

/** Het bovenste blad van de berekening waar een modelblad onder hangt. */
export const topVan = <T extends ModelBlad>(bladen: readonly T[], modelBlad: T): T => padVan(bladen, modelBlad)[0] ?? modelBlad;

/**
 * De rijen van een ontwerp: elk blad waar een maat te kiezen is of waar bladen onder hangen. Een
 * los toetsblad hoort bij de rij erboven. Het modelblad toetst niets en telt niet mee.
 */
export function ontwerpRijen<T extends ModelBlad>(bladen: readonly T[], top: T): OntwerpRij[] {
  const delen = onder(bladen, top).filter((b) => !heeftRekenModel(b.source));
  const keuzes = new Set(kiesbaar(bladen, top).map((b) => b.id));
  const rijen = new Map<string, OntwerpRij>();
  for (const b of delen) {
    if (keuzes.has(b.id) || delen.some((d) => d.ouder === b.ref) || padVan(bladen, b).length === 1) {
      rijen.set(b.id, { id: b.id, naam: b.naam, toetsen: [b.id], kiesbaar: keuzes.has(b.id) });
    } else {
      const boven = padVan(bladen, b).reverse().find((p) => rijen.has(p.id));
      if (boven) rijen.get(boven.id)!.toetsen.push(b.id);
      else rijen.set(b.id, { id: b.id, naam: b.naam, toetsen: [b.id], kiesbaar: false });
    }
  }
  return [...rijen.values()];
}

/** Wat een toets van een blad opleverde; null zolang het blad niet is gerekend. */
export interface Toets {
  uc: number | null;
  voldoet: boolean | null;
  nietGetoetst?: boolean;
  vervalt?: boolean;
}

export type Staat = "rekent" | "goed" | "fout" | "open" | "vervalt";
export interface Oordeel {
  staat: Staat;
  uc: number | null;
}

/** Het oordeel over de toetsen van één onderdeel. Zonder UC en zonder afkeuring is er niets getoetst. */
export function oordeelVan(toetsen: readonly (Toets | null)[]): Oordeel {
  if (toetsen.some((t) => !t)) return { staat: "rekent", uc: null };
  const mee = toetsen.filter((t): t is Toets => !!t && !t.vervalt);
  if (!mee.length) return { staat: "vervalt", uc: null };
  const ucs = mee.map((t) => t.uc).filter((u): u is number => u !== null);
  const uc = ucs.length ? Math.max(...ucs) : null;
  if (mee.some((t) => t.voldoet === false) || (uc ?? 0) > 1) return { staat: "fout", uc };
  if (uc === null || mee.some((t) => t.nietGetoetst)) return { staat: "open", uc };
  return { staat: "goed", uc };
}

/** Het geheel: pas goed als elk onderdeel dat meedoet goed is; `maatgevend` is de rij met de hoogste UC. */
export function geheelVan(oordelen: readonly Oordeel[]): Oordeel & { maatgevend: number } {
  let maatgevend = -1;
  oordelen.forEach((o, i) => {
    if (o.uc !== null && (maatgevend < 0 || o.uc > oordelen[maatgevend].uc!)) maatgevend = i;
  });
  const uc = maatgevend < 0 ? null : oordelen[maatgevend].uc;
  const is = (s: Staat) => oordelen.some((o) => o.staat === s);
  const staat: Staat = is("fout") ? "fout" : is("rekent") ? "rekent" : is("open") || uc === null ? "open" : "goed";
  return { staat, uc, maatgevend };
}

/**
 * De invoer waar de lichtste maten van afhangen: alles wat in de groep is ingevuld, behalve de
 * gekozen maten zelf en de plaats van het model. Verandert deze tekst, dan zijn de maten van een
 * vorige zoektocht misschien niet meer de lichtste.
 */
export function ontwerpSleutel<T extends ModelBlad>(bladen: readonly T[], top: T, gegevens: Readonly<Record<string, string>>): string {
  const maat = new Set(kiesbaar(bladen, top).flatMap((b) => leesMaten(b.source).flatMap((r) => r.velden.map((v) => {
    const bron = bronVeld(bladen, b, v);
    return bron ? `${bron.blad.id} ${bron.naam}` : `${b.id} ${v}`;
  }))));
  const groep = [top, ...onder(bladen, top)].filter((b) => !heeftRekenModel(b.source));
  return JSON.stringify([gegevens, groep.map((b) => [b.id, b.source.length, Object.entries(b.waarden).filter(([n]) => !maat.has(`${b.id} ${n}`)).sort(([a], [c]) => (a < c ? -1 : 1))])]);
}

/** De stap waarop een gesleepte maat springt, in meters. */
export const SLEEP_STAP = 0.05;
export const SLEEP_FIJN = 0.01;

/** Een gesleepte lengte op een hele stap, nooit kleiner dan één stap van 5 cm. */
export function opStap(meters: number, stap: number): number {
  return Math.max(SLEEP_STAP, Math.round(Math.round(meters / stap) * stap * 1000) / 1000);
}

/** Een maat die is aangepast zodat het model weer past. */
export interface Passend {
  veld: ModelVeld;
  waarde: string;
}

/**
 * De kleinste aanpassing waarmee de maten weer bij elkaar passen, bijvoorbeeld na een andere vorm:
 * per maat steeds 5% kleiner, tot het model met één gewijzigde maat past. De maat die relatief het
 * minst verandert, wint. Lukt het met één maat niet, dan met twee tegelijk. Null als ook dat niet lukt.
 */
export function maakPassend<T extends ModelBlad>(bladen: readonly T[], velden: readonly ModelVeld[], past: (bladen: T[]) => boolean): Passend[] | null {
  const maten = velden.flatMap((veld) => {
    const nu = Number(veld.waarde.replace(",", "."));
    return veld.veld.soort === "invoer" && veld.veld.eenheid === "m" && nu > 0.5 ? [{ veld, nu }] : [];
  });
  const kleiner = (m: (typeof maten)[number], deel: number): Passend => ({ veld: m.veld, waarde: String(Math.max(0.05, Math.floor(m.nu * deel * 20 + 1e-6) / 20)) });
  const met = (w: readonly Passend[]) => bladen.map((b) => {
    const hier = w.filter((x) => x.veld.bladId === b.id);
    return hier.length ? { ...b, waarden: { ...b.waarden, ...Object.fromEntries(hier.map((x) => [x.veld.veld.naam, x.waarde])) } } : b;
  });
  // Elke poging rekent een blad door: eerst kijken welke maten op zichzelf helpen, dan alleen die verfijnen.
  const helpt = maten.filter((m) => [50, 30].some((deel) => past(met([kleiner(m, deel / 100)]))));
  for (let deel = 95; deel >= 30; deel -= 5) {
    for (const m of helpt.length ? helpt : maten) {
      const w = [kleiner(m, deel / 100)];
      if (past(met(w))) return w;
    }
  }
  for (let deel = 80; deel >= 40; deel -= 20) {
    for (let i = 0; i < maten.length; i++) {
      for (let j = i + 1; j < maten.length; j++) {
        const w = [kleiner(maten[i], deel / 100), kleiner(maten[j], deel / 100)];
        if (past(met(w))) return w;
      }
    }
  }
  return null;
}
