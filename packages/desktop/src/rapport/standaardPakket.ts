/**
 * De standaardopmaak van een rapport, als huisstijlpakket (huisstijlPakket.ts). Zo komt elk
 * rapport op dezelfde manier op papier: omslag, colofon, inhoud, de vellen en het achterblad,
 * ook als er geen pakket is gekozen.
 *
 *   • zonder pakket: uit het bureauprofiel (kleuren, letter, logo, voetafbeelding, kop en voet);
 *   • OpenAEC: hetzelfde, met de stijl die in de app zit: wit, millimeterraster en amber;
 *   • een pakket dat een onderdeel mist (een omslag, briefpapier): dat onderdeel komt hiervandaan,
 *     in de kleuren en met het logo van het pakket (`vulPakketAan`).
 *
 * De vlakken en lijnen zijn SVG. Teksten staan er niet in: een SVG als afbeelding kent de letters
 * van de pagina niet. Die staan als `vast` in het pakket en komen als gewone tekst op het vel.
 *
 * Puur, zonder React; de toets is scripts/check-huisstijl.mjs.
 */
import { A4_PT, bureauMetPakket, type Huisstijlpakket, type VasteTekst } from "./huisstijlPakket.ts";
import type { BureauProfiel } from "./model.ts";

const { b: B, h: H } = A4_PT;
/** De marges van de standaardvellen, in punten. */
const MARGE = { links: 57, rechts: 45, boven: 57, onder: 57 } as const;
/** Tot hier loopt het vlak op de omslag. */
const VLAK = 560;

const KLEUR = /^#[0-9a-f]{6}$/i;
const kleur = (k: string, anders: string) => (KLEUR.test(k) ? k : anders);
/** Een adres in een attribuut: de tekens die XML breken weg. */
const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const svg = (inhoud: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${B} ${H}" width="${B}" height="${H}">${inhoud}</svg>`)}`;

/** Millimeterpapier: een lijn per millimeter, zwaarder per centimeter. */
function raster(y: number, h: number, lijn: string): string {
  const mm = 72 / 25.4;
  return `<defs><pattern id="m" width="${mm}" height="${mm}" patternUnits="userSpaceOnUse"><path d="M ${mm} 0 H 0 V ${mm}" fill="none" stroke="${lijn}" stroke-opacity=".13" stroke-width=".25"/></pattern>` +
    `<pattern id="c" width="${10 * mm}" height="${10 * mm}" patternUnits="userSpaceOnUse"><path d="M ${10 * mm} 0 H 0 V ${10 * mm}" fill="none" stroke="${lijn}" stroke-opacity=".3" stroke-width=".4"/></pattern></defs>` +
    `<rect y="${y}" width="${B}" height="${h}" fill="url(#m)"/><rect y="${y}" width="${B}" height="${h}" fill="url(#c)"/>`;
}

const logoBeeld = (logo: string, x: number, y: number, b: number, h: number, plek = "xMinYMid") =>
  logo ? `<image href="${attr(logo)}" x="${x}" y="${y}" width="${b}" height="${h}" preserveAspectRatio="${plek} meet"/>` : "";

/** De omlijsting van een gewoon vel: de voetafbeelding van het bureau, of een lijn met een accent. */
function velBeeld(b: BureauProfiel, hoofd: string, accent: string): string {
  const y = H - MARGE.onder + 18;
  const kop = b.logoInKop ? logoBeeld(b.logo, B - MARGE.rechts - 110, 18, 110, 26, "xMaxYMid") : "";
  if (b.voetafbeelding) return svg(`${kop}<image href="${attr(b.voetafbeelding)}" x="0" y="${H - MARGE.onder}" width="${B}" height="${MARGE.onder}" preserveAspectRatio="xMidYMax meet"/>`);
  return svg(`${kop}<rect x="${MARGE.links}" y="${y}" width="${B - MARGE.links - MARGE.rechts}" height=".5" fill="${hoofd}" fill-opacity=".35"/><rect x="${MARGE.links}" y="${y - 0.75}" width="42" height="2" fill="${accent}"/>`);
}

/** Het adres van een bureau op één regel. */
export const adresregel = (b: BureauProfiel) => [b.adres, [b.postcode, b.plaats].filter(Boolean).join(" ")].filter(Boolean).join(", ");

/** De standaardopmaak in de stijl van dit bureau. */
export function pakketVanBureau(b: BureauProfiel): Huisstijlpakket {
  const hoofd = kleur(b.huisstijl.hoofdkleur, "#111111");
  const accent = kleur(b.huisstijl.accentkleur, "#d97706");
  const tekst = kleur(b.huisstijl.tabeltekst, "#1f2937");
  // Kleine tekst in de kleur van de invoer: die is voor kleine letters gekozen, het accent voor vlakken.
  const klein = kleur(b.huisstijl.invoerkleur, accent);
  const eerste = b.huisstijl.lettertype;
  // Space Grotesk is een kopletter: de lopende tekst staat dan in Inter.
  const gewoon = /^\s*"?Space Grotesk/i.test(eerste) ? 'Inter, "Segoe UI", Arial, sans-serif' : eerste;
  const regel = adresregel(b);
  const contact = [regel, b.telefoon, b.email].filter(Boolean).join("   ");
  const merk = (x: number, y: number, pt: number): VasteTekst[] => (b.logo || !b.naam ? [] : [{ x, y, pt, kleur: hoofd, letter: "", kop: true, vet: true, tekst: b.naam }]);
  return {
    versie: 1,
    slug: "standaard",
    naam: b.naam,
    adres: regel,
    ...(b.logo ? { logo: b.logo } : {}),
    kleuren: { hoofd, accent, tekst, kop2: klein, tabelkop: hoofd, tabelkoptekst: "#ffffff", lijn: "#d9dbe0" },
    letters: {},
    gewoon: "",
    vet: "",
    cursief: "",
    families: { gewoon, kop: eerste },
    omslag: {
      laag: svg(
        `${raster(0, VLAK, hoofd)}<rect y="${VLAK}" width="${B}" height="${H - VLAK}" fill="#ffffff"/>` +
        `<rect y="${VLAK}" width="${B}" height="1" fill="${hoofd}"/><rect x="${MARGE.links}" y="${VLAK - 3}" width="120" height="7" fill="${accent}"/>` +
        (b.logo ? `<rect x="${MARGE.links - 12}" y="44" width="184" height="62" fill="#ffffff"/>` : "") + logoBeeld(b.logo, MARGE.links, 50, 160, 50)),
      // Alleen met een foto van het gebouw: zonder foto is het raster het beeld.
      foto: { x: 0, y: 130, b: B, h: VLAK - 130 },
      alleenMetFoto: true,
      titel: { x: MARGE.links, y: 640, pt: 30, kleur: hoofd, letter: "", kop: true, vet: true },
      ondertitel: { x: MARGE.links, y: 672, pt: 16, kleur: klein, letter: "" },
      vast: merk(MARGE.links, 84, 26),
    },
    colofon: {
      achtergrond: velBeeld({ ...b, logoInKop: true }, hoofd, accent),
      titel: { x: MARGE.links, y: 130, pt: 24, kleur: hoofd, letter: "", kop: true, vet: true },
      ondertitel: { x: MARGE.links, y: 156, pt: 13, kleur: klein, letter: "" },
      velden: [],
      tabel: { x: MARGE.links, y: 200, breedte: B - MARGE.links - MARGE.rechts },
    },
    pagina: {
      achtergrond: velBeeld(b, hoofd, accent),
      marge: { ...MARGE },
      kop: b.kopTekst?.trim() || "{project}||{blad}",
      voet: b.voetafbeelding ? "||{pagina}" : b.voetTekst?.trim() || "{bureau}||{pagina}",
    },
    bijlage: {
      achtergrond: svg(`${raster(0, H, hoofd)}<rect x="${MARGE.links - 20}" y="250" width="${B - 2 * (MARGE.links - 20)}" height="120" fill="#ffffff"/><rect x="${MARGE.links}" y="352" width="120" height="7" fill="${accent}"/>`),
      nummer: { x: MARGE.links, y: 292, pt: 15, kleur: klein, letter: "", kop: true },
      titel: { x: MARGE.links, y: 330, pt: 28, kleur: hoofd, letter: "", kop: true, vet: true },
    },
    achterblad: svg(
      `${raster(0, H, hoofd)}<rect x="0" y="330" width="${B}" height="170" fill="#ffffff"/><rect x="0" y="330" width="${B}" height="1" fill="${hoofd}"/><rect x="0" y="499" width="${B}" height="1" fill="${hoofd}"/>` +
      `<rect x="${MARGE.links}" y="327" width="120" height="7" fill="${accent}"/>${logoBeeld(b.logo, MARGE.links, 372, 220, 56)}`),
    achterVast: [...merk(MARGE.links, 414, 34), ...(contact ? [{ x: MARGE.links, y: 462, pt: 9.5, kleur: tekst, letter: "", tekst: contact }] : [])],
  };
}

/**
 * Een pakket zoals het op papier komt: wat het zelf heeft blijft, wat het mist (een omslag, een
 * colofon, briefpapier, het achterblad) komt uit de standaardopmaak in zijn eigen kleuren,
 * letters en met zijn logo. Zo ziet een rapport met een half pakket er toch af uit.
 */
export function vulPakketAan(p: Huisstijlpakket, bureau: BureauProfiel): Huisstijlpakket {
  const eigenVel = !!p.pagina.achtergrond;
  if (p.omslag && p.colofon && eigenVel && p.achterblad) return p;
  const s = pakketVanBureau({
    ...bureauMetPakket(bureau, p),
    naam: p.naam,
    adres: p.adres, postcode: "", plaats: "", telefoon: "", email: "",
    // De kop en de voet van het profiel horen bij het bureau, niet bij dit pakket.
    voetafbeelding: "", kopTekst: "", voetTekst: "", logoInKop: false,
    ...(p.logoLicht || p.logo ? { logo: p.logoLicht ?? p.logo! } : {}),
  });
  return {
    ...p,
    omslag: p.omslag ?? s.omslag,
    colofon: p.colofon ?? s.colofon,
    pagina: eigenVel ? p.pagina : { ...s.pagina, marge: p.pagina.marge, nummer: undefined },
    bijlage: p.bijlage ?? s.bijlage,
    achterblad: p.achterblad || s.achterblad,
    ...(p.achterblad ? {} : { achterVast: s.achterVast }),
  };
}
