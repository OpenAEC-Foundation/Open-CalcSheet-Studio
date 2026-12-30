/**
 * Insluiten: de webversie als één rekenblad in een andere website (docs/insluiten.md).
 *
 * Met `?insluiten` in het adres toont de app alleen het blad: links de invoer, rechts de
 * uitwerking, en op verzoek de rekentekst. Geen lint, geen projectpaneel, geen welkom. Wat
 * de lezer verandert, blijft in dat venster; er wordt niets bewaard.
 *
 * Het adres zegt wat er komt; zonder `insluiten` opent de hele app met dat blad:
 *   voorbeeld=<naam>   een lesblad uit deze map (voorbeelden/), in de taal van de app
 *   module=<id>        een module uit de app (templates/index.ts)
 *   project=<url>      een projectbestand van een webadres (de server moet CORS toestaan)
 *   blad=<naam>        bij een project: welk blad open gaat (anders het eerste)
 *   code=ja            de rekentekst meteen tonen
 *   taal=nl|en|…       de taal van de app; zonder die de taal van de browser
 *   thema=licht|donker
 */
import { drijvendeWoning } from "./voorbeelden/drijvende-woning";
import { drijvendeWoningEn } from "./voorbeelden/drijvende-woning.en";

export interface Insluiten {
  /** Alleen het blad tonen (`?insluiten`); zonder: de hele app, met dit blad geopend. */
  ingesloten: boolean;
  voorbeeld: string | null;
  module: string | null;
  project: string | null;
  blad: string | null;
  code: boolean;
  taal: string | null;
  thema: string | null;
}

function lees(): Insluiten | null {
  if (typeof window === "undefined") return null;
  const p = new URLSearchParams(window.location.search);
  const ingesloten = p.has("insluiten");
  if (!ingesloten && !p.has("voorbeeld") && !p.has("module") && !p.has("project")) return null;
  const ja = (v: string | null) => v !== null && /^(|1|ja|yes|true)$/i.test(v);
  return {
    ingesloten,
    voorbeeld: p.get("voorbeeld"),
    module: p.get("module"),
    project: p.get("project"),
    blad: p.get("blad"),
    code: ja(p.get("code")),
    taal: p.get("taal"),
    thema: p.get("thema"),
  };
}

/** Wat het adres vraagt, of `null` als het niets vraagt. Eén keer gelezen. */
export const ADRES: Insluiten | null = lees();

/** De app toont alleen het blad. */
export const INSLUITEN: boolean = ADRES?.ingesloten ?? false;

/** Een lesblad: de titel volgt uit de eerste regel van de tekst. */
interface Voorbeeld {
  naam: Record<string, string>;
  bron: Record<string, string>;
}

const VOORBEELDEN: Record<string, Voorbeeld> = {
  "drijvende-woning": {
    naam: { nl: "Drijvende woning", en: "Floating home" },
    bron: { nl: drijvendeWoning, en: drijvendeWoningEn },
  },
};

/** Het lesblad in de gevraagde taal; Engels als die taal er niet is. */
export function voorbeeldVoor(naam: string, taal: string): { naam: string; bron: string } | null {
  const v = VOORBEELDEN[naam];
  if (!v) return null;
  const t = v.bron[taal] ? taal : "en";
  return { naam: v.naam[t] ?? v.naam.en, bron: v.bron[t] };
}

/** Het adres van de volledige webversie met hetzelfde blad, om in een nieuw tabblad te openen. */
export function volledigeAppAdres(): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("insluiten");
  url.searchParams.delete("code");
  url.searchParams.delete("thema");
  return url.toString();
}
