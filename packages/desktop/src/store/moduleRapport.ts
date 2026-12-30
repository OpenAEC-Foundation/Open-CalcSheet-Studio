/**
 * Een compleet rapport bij een module: wie een dakkapel, een doorbraak of een aanbouw in één keer
 * wil, krijgt niet alleen de rekenbladen maar ook het rapport eromheen, met de titel, de
 * projectomschrijving, de uitvoering en de belastingklassen al ingevuld. Het staat bij de module
 * (`rapport` in een modulebestand, of templates/onderdelen.ts voor een ingebouwde) en verschijnt
 * bij Rapport toevoegen onder Complete rapporten.
 *
 * Wat niet genoemd is, houdt de standaard van een nieuw rapport. Los van de store, zodat de
 * controles het in Node laden.
 */
import type { Rapport } from "../rapport/model";

interface Tweetalig { nl: string; en: string }

export interface ModuleRapport {
  /** De naam van het rapport, en zijn titel op het voorblad. */
  titel: Tweetalig;
  /** Per tekst-id van het rapport (rapport/opzet.ts) de tekst. */
  teksten?: Record<string, Tweetalig>;
  /** Een verbouwing: de paragraaf over de bestaande situatie staat erin. */
  bestaand?: boolean;
  /** De belastingklassen in hoofdstuk Belastingen, als code (rapport/normwaarden.ts), met de dakhelling of de lichte scheidingswanden. */
  klassen?: { categorie: string; symbool: string; lichteScheidingswanden?: string; dakhelling?: string; qlast?: string }[];
}

const tweetalig = (x: unknown): x is Tweetalig => typeof (x as Tweetalig)?.nl === "string" && typeof (x as Tweetalig)?.en === "string";

/** Wat er mis is met het rapport van een module uit een bestand; null als het klopt. */
export function moduleRapportFout(x: unknown): string | null {
  const r = x as ModuleRapport | null;
  if (!r || typeof r !== "object" || !tweetalig(r.titel) || !r.titel.nl.trim() || !r.titel.en.trim()) return "rapport: titel";
  if (r.teksten !== undefined && (typeof r.teksten !== "object" || r.teksten === null)) return "rapport: teksten";
  for (const [id, t] of Object.entries(r.teksten ?? {})) if (!tweetalig(t)) return `rapport: ${id}`;
  if (r.klassen !== undefined && !(Array.isArray(r.klassen) && r.klassen.every((k) =>
    k && typeof k.categorie === "string" && typeof k.symbool === "string" && Object.values(k).every((w) => typeof w === "string")))) return "rapport: klassen";
  return null;
}

/** Het rapport met de titel, de teksten en de belastingklassen van de module, in de taal van het rapport. */
export function vulRapport(r: Rapport, m: ModuleRapport): Rapport {
  const taal = r.taal === "nl" ? "nl" : "en";
  const teksten = Object.entries(m.teksten ?? {});
  return {
    ...r,
    titel: m.titel[taal],
    teksten: { ...r.teksten, ...Object.fromEntries(teksten.map(([id, t]) => [id, t[taal]])) },
    tekstTaal: { ...r.tekstTaal, ...Object.fromEntries(teksten.map(([id]) => [id, taal])) },
    uitgangspunten: { ...r.uitgangspunten, bestaand: { ...r.uitgangspunten.bestaand, opnemen: m.bestaand ?? r.uitgangspunten.bestaand.opnemen } },
    belastingen: {
      ...r.belastingen,
      klassen: m.klassen?.map((k) => ({ lichteScheidingswanden: "", dakhelling: "", qlast: "", ...k })) ?? r.belastingen.klassen,
    },
  };
}
