/**
 * #include resolution table. Files referenced via `#include name.cpd`
 * in a calc source are looked up here and inlined at parse time.
 *
 * Add new entries by importing the raw file content via Vite's `?raw` suffix.
 *
 * Een SVG-bestand in deze tabel komt met `@img(naam.svg)` als tekening in het
 * blad (parser.ts, inlineSvgImages). In de SVG geen apostrof: die zou de regel
 * opsplitsen in formule en tekst.
 */

import type { IncludeStaat } from "@ifc-calc/core";

/**
 * Detail bij het voorbeeldblad (templates/rekentaal-demo.ts, hoofdstuk 12): een
 * ligger met kopplaat op een kolom, schematisch.
 */
const detailOpleggingNl = `<svg viewBox="0 0 480 250" xmlns="http://www.w3.org/2000/svg" style="width:100%; max-width:560px; font-size:12px; font-family:sans-serif;">
  <rect width="480" height="250" rx="6" style="fill:#fafaf9"/>
  <!-- kolom: twee flenzen en het lijf, in aanzicht -->
  <rect x="70" y="14" width="44" height="222" style="fill:#e2e8f0; stroke:#334155; stroke-width:1.2"/>
  <line x1="80" y1="14" x2="80" y2="236" style="stroke:#334155; stroke-width:0.8"/>
  <line x1="104" y1="14" x2="104" y2="236" style="stroke:#334155; stroke-width:0.8"/>
  <!-- kopplaat -->
  <rect x="114" y="66" width="10" height="112" style="fill:#94a3b8; stroke:#1e293b; stroke-width:1.2"/>
  <!-- ligger: bovenflens, lijf en onderflens -->
  <rect x="124" y="76" width="300" height="9" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:1.2"/>
  <rect x="124" y="85" width="300" height="74" style="fill:#e2e8f0; stroke:#1e293b; stroke-width:0.8"/>
  <rect x="124" y="159" width="300" height="9" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:1.2"/>
  <line x1="424" y1="70" x2="424" y2="174" style="stroke:#64748b; stroke-width:1; stroke-dasharray:6 4"/>
  <!-- lasnaden tussen kopplaat en ligger -->
  <polygon points="124,85 131,85 124,92" style="fill:#1e293b"/>
  <polygon points="124,159 131,159 124,152" style="fill:#1e293b"/>
  <!-- bouten door kopplaat en kolomflens -->
  <rect x="96" y="93" width="38" height="8" style="fill:#475569"/>
  <rect x="134" y="90" width="6" height="14" style="fill:#475569"/>
  <rect x="96" y="143" width="38" height="8" style="fill:#475569"/>
  <rect x="134" y="140" width="6" height="14" style="fill:#475569"/>
  <!-- aanwijzers -->
  <line x1="92" y1="40" x2="170" y2="40" style="stroke:#64748b; stroke-width:0.8"/>
  <text x="176" y="44" style="fill:#334155">kolom (HE-profiel)</text>
  <line x1="119" y1="190" x2="170" y2="214" style="stroke:#64748b; stroke-width:0.8"/>
  <text x="176" y="218" style="fill:#334155">kopplaat, gelast aan de ligger</text>
  <line x1="137" y1="147" x2="200" y2="190" style="stroke:#64748b; stroke-width:0.8"/>
  <text x="206" y="194" style="fill:#334155">bouten 8.8</text>
  <text x="300" y="122" text-anchor="middle" style="fill:#334155; font-weight:700">IPE-ligger</text>
  <text x="470" y="244" text-anchor="end" style="fill:#64748b; font-size:10px">detail oplegging, schematisch</text>
</svg>`;

/** Dezelfde tekening met de teksten in het Engels, voor elke app-taal behalve het Nederlands. */
const detailOpleggingEn = detailOpleggingNl
  .replace("kolom (HE-profiel)", "column (HE section)")
  .replace("kopplaat, gelast aan de ligger", "end plate, welded to the beam")
  .replace("bouten 8.8", "bolts 8.8")
  .replace("IPE-ligger", "IPE beam")
  .replace("detail oplegging, schematisch", "support detail, schematic");

/**
 * Het recept voor de kosten van een vloer op palen, per m² vloer: `#include
 * recept/vloer-op-palen.cpd`. Een recept is een rekentaalbestand met een `@kosten`-blok.
 * De prijzen staan er niet in: elke regel verwijst naar een artikel in de prijslijst van
 * het project, met de codes van de Nederlandse prijsbibliotheek van Open Calc Studio.
 * Het blad geeft de namen die de hoeveelheden gebruiken; die staan in het blok.
 */
const receptVloerOpPalen = `@kosten K "Vloer op palen, per m² vloer"
  // Het blad geeft: h (vloerdikte), L_x en L_y (paalafstanden), m_wap (wapening per m²
  // vloer, in kg/m^2) en l_paal (paallengte). De prijzen staan in de prijslijst van het project.
  artikel NL.BOUW.B.002; h*1 m^2
  artikel NL.BOUW.B.003; m_wap*1 m^2
  artikel NL.BOUW.B.010; l_paal*1 m^2/(L_x*L_y)
  artikel NL.BOUW.OA.001; l_paal*1 m^2/(L_x*L_y)
@end
`;

/** De recepten die de app meelevert, op de naam waarmee een blad ze invoegt. */
export const RECEPTEN: ReadonlyMap<string, string> = new Map([["recept/vloer-op-palen.cpd", receptVloerOpPalen]]);

const INGEBOUWD = new Map<string, string>([["detail-oplegging.svg", detailOpleggingNl], ...RECEPTEN]);

/** De bestanden die in de app zijn ingebouwd. Die gaan voor een bestand op schijf. */
export const ingebouwdeIncludes: ReadonlyMap<string, string> = INGEBOUWD;

/**
 * De teksten in een ingebouwde tekening volgen de taal van de app. Bij een andere taal rekent
 * elk blad dat de tekening invoegt opnieuw, via dezelfde melding als een gewijzigd bestand.
 */
export function zetIngebouwdeTaal(taal: string | undefined): void {
  const nl = !taal || taal.startsWith("nl");
  const nieuw = nl ? detailOpleggingNl : detailOpleggingEn;
  if (INGEBOUWD.get("detail-oplegging.svg") === nieuw) return;
  INGEBOUWD.set("detail-oplegging.svg", nieuw);
  // Een bestand van het project met dezelfde naam gaat voor de ingebouwde: dat blijft staan.
  if (rekentaalIncludes.has("detail-oplegging.svg") && rekentaalIncludes.get("detail-oplegging.svg") !== nieuw
    && [detailOpleggingNl, detailOpleggingEn].includes(rekentaalIncludes.get("detail-oplegging.svg") ?? "")) {
    rekentaalIncludes.set("detail-oplegging.svg", nieuw);
    includeVersie++;
    for (const l of luisteraars) l();
  }
}

/**
 * De tabel voor `#include` bij het inlezen: de ingebouwde bestanden en de bestanden op
 * schijf die de bladen van het open project invoegen, zoals ze laatst gelezen zijn
 * (store/includes.ts). De app werkt hem bij (components/calc/includeBestanden.ts); elke
 * plek die een blad inleest, gebruikt deze ene tabel, ook voor een blad waarnaar een
 * ander blad verwijst.
 */
export const rekentaalIncludes: Map<string, string> = new Map(ingebouwdeIncludes);

/** Per sleutel waarom een bestand er niet (vers) is; komt als melding in het blad (core: include.ts). */
export const rekentaalIncludeStaat: Map<string, IncludeStaat> = new Map();

let includeVersie = 0;
const luisteraars = new Set<() => void>();

/** Zet de bestanden van het project en hun stand; de doorrekening rekent dan opnieuw. */
export function zetProjectIncludes(tabel: ReadonlyMap<string, string>, staat: ReadonlyMap<string, IncludeStaat>): void {
  const zelfde = <T>(a: ReadonlyMap<string, T>, b: ReadonlyMap<string, T>) =>
    a.size === b.size && [...a].every(([k, v]) => JSON.stringify(b.get(k)) === JSON.stringify(v));
  if (zelfde(rekentaalIncludes, tabel) && zelfde(rekentaalIncludeStaat, staat)) return;
  rekentaalIncludes.clear();
  for (const [k, v] of tabel) rekentaalIncludes.set(k, v);
  rekentaalIncludeStaat.clear();
  for (const [k, v] of staat) rekentaalIncludeStaat.set(k, v);
  includeVersie++;
  for (const l of luisteraars) l();
}

/** Telt op bij elke wijziging van de tabel of de stand: hoort in de sleutel van een doorrekening. */
export function rekentaalIncludeVersie(): number {
  return includeVersie;
}

export function abonneerOpIncludes(l: () => void): () => void {
  luisteraars.add(l);
  return () => {
    luisteraars.delete(l);
  };
}

/**
 * Raster images referenced inline via `<img src="./Images/Picture0.png">`.
 * Looked up by basename (case-insensitive) at parse time.
 */
export const rekentaalImageUrls: ReadonlyMap<string, string> = new Map();
