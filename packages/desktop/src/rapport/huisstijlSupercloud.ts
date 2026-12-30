/**
 * De huisstijl van een klantomgeving (schema `huisstijl/1`) als huisstijlpakket. Het antwoord
 * wordt omgezet naar dezelfde bestanden als een bedrijfsmap, zodat er maar één manier is om
 * een pakket te lezen.
 *
 * Het ophalen zelf zit hier niet in: de adressen van letters en briefpapier zijn getekend en
 * kort geldig, dus wie ophaalt, haalt alles meteen op en bewaart het pakket.
 */
import { leesHuisstijlpakket, type Huisstijlpakket, type MaakBeeld, type Pakketbestanden } from "./huisstijlPakket.ts";

interface Huisstijl1 {
  schema: string;
  handelsnaam?: { naam?: string; telefoon?: string | null; adressen?: { bezoek?: Record<string, unknown> } };
  merk?: { naam?: string; slug?: string };
  kleuren?: Record<string, { hex?: string }>;
  fonts?: { rollen?: Record<string, string>; bestanden?: Record<string, { url?: string; bestandsnaam?: string | null }> };
  briefpapier?: Record<string, { bron?: string | null }>;
  rapportbestanden?: { pad?: string; url?: string }[];
}

/** Paginatype in de klantomgeving → het sjabloon waarin zijn achtergrond hoort. */
const PAPIER: Record<string, string> = { colofon: "colofon", content: "standaard", appendix_divider: "bijlagen", backcover: "achterblad" };

const q = (s: string) => JSON.stringify(s);

export async function pakketUitHuisstijl1(x: unknown, haal: (url: string) => Promise<Uint8Array>, beeld: MaakBeeld): Promise<Huisstijlpakket> {
  const h = x as Huisstijl1;
  if (!h || h.schema !== "huisstijl/1") throw new Error("geenHuisstijl");
  const bestanden: Pakketbestanden = new Map();
  for (const r of h.rapportbestanden ?? []) if (r.pad && r.url) bestanden.set(r.pad, await haal(r.url));
  for (const [naam, f] of Object.entries(h.fonts?.bestanden ?? {})) {
    if (f.url) bestanden.set(`fonts/${naam}.${/[.](otf|ttf|woff2?)$/i.exec(f.bestandsnaam ?? "")?.[1]?.toLowerCase() ?? "ttf"}`, await haal(f.url));
  }
  for (const [type, b] of Object.entries(h.briefpapier ?? {})) {
    const pad = PAPIER[type] && `stationery/${PAPIER[type]}.pdf`;
    if (pad && b.bron && !bestanden.has(pad)) bestanden.set(pad, await haal(b.bron));
  }
  // brand.yaml uit de velden van de omgeving: die zijn nieuwer dan een meegeleverd bestand.
  const naam = h.handelsnaam?.naam || h.merk?.naam || "";
  const a = h.handelsnaam?.adressen?.bezoek ?? {};
  const veld = (...namen: string[]) => namen.map((n) => a[n]).find((v): v is string => typeof v === "string" && v !== "") ?? "";
  const adres = [veld("straat", "regel1", "adres"), [veld("postcode"), veld("plaats")].filter(Boolean).join(" "), h.handelsnaam?.telefoon ? `T. ${h.handelsnaam.telefoon}` : ""].filter(Boolean).join("  |  ");
  const regels = ["brand:", `  name: ${q(naam)}`, `  slug: ${q(h.merk?.slug ?? naam)}`, "contact:", `  address: ${q(adres)}`];
  const kleuren = Object.entries(h.kleuren ?? {}).filter(([, k]) => k.hex);
  if (kleuren.length) regels.push("colors:", ...kleuren.map(([n, k]) => `  ${n}: ${q(k.hex!)}`));
  const rollen = Object.entries(h.fonts?.rollen ?? {});
  if (rollen.length) regels.push("fonts:", ...rollen.map(([r, n]) => `  ${r}: ${q(n)}`));
  bestanden.set("brand.yaml", new TextEncoder().encode(regels.join("\n")));
  return leesHuisstijlpakket(bestanden, beeld);
}
