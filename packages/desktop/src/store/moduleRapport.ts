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

/** De titels als één titel: "Aanbouw en dakkapel", "Aanbouw, dakkapel en doorbraak". */
function samenTitel(titels: string[], en: string): string {
  const uniek = [...new Set(titels)].map((t, i) => (i && /^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t));
  return uniek.length < 2 ? uniek[0] ?? "" : `${uniek.slice(0, -1).join(", ")} ${en} ${uniek[uniek.length - 1]}`;
}

/** Teksten van meer modules onder elkaar; een regel die er al staat, komt niet nog eens. */
function samenTekst(teksten: string[]): string {
  const uit: string[] = [];
  for (const regel of teksten.flatMap((t) => t.split(/\r?\n/))) if (!regel.trim() || !uit.includes(regel)) uit.push(regel);
  return uit.join("\n").trim();
}

/**
 * Eén rapport voor meer modules (de aanbouw én de dakkapel van dezelfde woning): de teksten per
 * onderdeel van het rapport onder elkaar, zonder dubbele regels, en elke belastingklasse één keer.
 * Twee verschillende klassen met hetzelfde symbool krijgen elk een eigen nummer.
 */
export function moduleRapportenSamen(lijst: readonly ModuleRapport[]): ModuleRapport | null {
  if (lijst.length < 2) return lijst[0] ?? null;
  const ids = [...new Set(lijst.flatMap((m) => Object.keys(m.teksten ?? {})))];
  const klassen: NonNullable<ModuleRapport["klassen"]> = [];
  for (const k of lijst.flatMap((m) => m.klassen ?? [])) {
    const zonder = ({ symbool: _s, ...rest }: typeof k) => JSON.stringify(Object.entries(rest).sort());
    if (klassen.some((x) => zonder(x) === zonder(k))) continue;
    let symbool = k.symbool;
    for (let n = 1; klassen.some((x) => x.symbool === symbool); n++) symbool = `q_k${n}`;
    klassen.push({ ...k, symbool });
  }
  const bestaand = lijst.map((m) => m.bestaand).filter((b) => b !== undefined);
  return {
    titel: { nl: samenTitel(lijst.map((m) => m.titel.nl), "en"), en: samenTitel(lijst.map((m) => m.titel.en), "and") },
    teksten: Object.fromEntries(ids.map((id) => {
      const t = lijst.flatMap((m) => m.teksten?.[id] ?? []);
      return [id, { nl: samenTekst(t.map((x) => x.nl)), en: samenTekst(t.map((x) => x.en)) }];
    })),
    ...(bestaand.length ? { bestaand: bestaand.some(Boolean) } : {}),
    ...(klassen.length ? { klassen } : {}),
  };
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
