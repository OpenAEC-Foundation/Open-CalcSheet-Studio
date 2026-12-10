/**
 * De tabel uit het model (`@tabel`, core: modelTabelBlok.ts): van de beschrijving in het blad
 * en wat het model weet naar koppen, rijen en een totaal.
 *
 * De getallen komen uit de vorm van een element: de omhullende doos (hoogte, breedte, lengte,
 * onderkant, bovenkant) en het grondvlak (oppervlakte). Dat is wat er in het model getekend is,
 * niet een hoeveelheid die het tekenpakket erbij heeft gezet. Voor een ruimte met rechte wanden
 * is dat hetzelfde; bij een schuin dak of een ruimte die niet langs de assen ligt, is de
 * breedte die van de doos.
 *
 * Puur en zonder imports van waarde: de controlescripts laden dit bestand in Node.
 */
import type { ModelRij, ModelTabel, TabelEenheid, TabelVeld } from "@ifc-calc/core";
import type { Doos } from "./aanzichten.ts";
import type { ModelPeil } from "./modellen.ts";

/** Een rij uit het model: een ruimte of een bouwdeel. */
export interface TabelBron {
  id: string;
  naam: string;
  bouwlaag: string;
  klasse: string;
  doos: Doos;
  /** Het grondvlak in m². */
  oppervlakte: number;
}

export type TabelMelding = { soort: "onbekend"; tekst: string } | { soort: "geenBron" } | { soort: "leeg" };

export interface TabelUitkomst {
  titel: string;
  koppen: { tekst: string; getal: boolean }[];
  /** Per toets het oordeel; null als de grens niet rekende. */
  rijen: { cellen: string[]; oordelen: (boolean | null)[] }[];
  /** De somrij, even lang als de koppen; leeg zonder `totaal`. */
  totaal: string[];
  meldingen: TabelMelding[];
}

/** De woorden van de tabel in de taal van de app. */
export interface TabelWoorden {
  veld: Record<TabelVeld, string>;
  eis: string;
  oordeel: string;
  voldoet: string;
  voldoetNiet: string;
  nietGetoetst: string;
  totaal: string;
  /** Een getal met dit aantal decimalen. */
  getal: (n: number, decimalen: number) => string;
}

const TEKST: readonly TabelVeld[] = ["naam", "bouwlaag", "klasse"];

/** De waarde van een veld: een tekst, of een getal in m of m². Null als de bron dat veld niet heeft. */
export function veldWaarde(b: TabelBron, veld: TabelVeld): string | number | null {
  const d = b.doos;
  const dx = d.max[0] - d.min[0];
  const dy = d.max[1] - d.min[1];
  switch (veld) {
    case "naam": return b.naam;
    case "bouwlaag": return b.bouwlaag;
    case "klasse": return b.klasse;
    case "oppervlakte": return b.oppervlakte;
    case "hoogte": return d.max[2] - d.min[2];
    case "breedte": return Math.min(dx, dy);
    case "lengte": return Math.max(dx, dy);
    case "onderkant": return d.min[2];
    case "bovenkant": return d.max[2];
    case "peil": return null;
  }
}

/** Een rij voor de rekenkern (`EvalOpties.model`): dezelfde maten als in de tabel. `soort`: de IFC-klasse zonder haar varianten. */
export function alsModelRij(b: TabelBron, soort: string): ModelRij {
  const maat = (veld: TabelVeld) => veldWaarde(b, veld) as number;
  return {
    naam: b.naam, bouwlaag: b.bouwlaag, klasse: b.klasse, soort,
    oppervlakte: b.oppervlakte, hoogte: maat("hoogte"), breedte: maat("breedte"), lengte: maat("lengte"), onderkant: maat("onderkant"), bovenkant: maat("bovenkant"),
  };
}

const standaardEenheid = (veld: TabelVeld): TabelEenheid => (veld === "oppervlakte" ? "m²" : "m");
const FACTOR: Record<TabelEenheid, number> = { m: 1, cm: 100, mm: 1000, "m²": 1 };
const DECIMALEN: Record<TabelEenheid, number> = { m: 2, cm: 1, mm: 0, "m²": 1 };

const vergelijk = (waarde: number, op: string, grens: number) => {
  // Een halve mm speling: 2,6 m in het model is zelden precies 2,6.
  const e = 0.0005;
  return op === ">=" ? waarde >= grens - e : op === "<=" ? waarde <= grens + e : op === ">" ? waarde > grens + e : waarde < grens - e;
};
const TEKEN: Record<string, string> = { ">=": "≥", "<=": "≤", ">": ">", "<": "<" };

/** De tabel: `bronnen` zijn de rijen van het soort dat de tabel vraagt, `peilen` de bouwlagen. */
export function maakTabel(def: ModelTabel, bronnen: readonly TabelBron[], peilen: readonly ModelPeil[], w: TabelWoorden): TabelUitkomst {
  const uit: TabelUitkomst = { titel: def.titel, koppen: [], rijen: [], totaal: [], meldingen: def.onbekend.map((tekst) => ({ soort: "onbekend", tekst })) };
  if (!def.bron) {
    uit.meldingen.push({ soort: "geenBron" });
    return uit;
  }
  const bouwlagen = def.bron.soort === "bouwlagen";
  const kolommen = def.kolommen.length > 0
    ? def.kolommen
    : (bouwlagen ? (["naam", "peil"] as TabelVeld[]) : (["naam", "bouwlaag", "oppervlakte"] as TabelVeld[])).map((veld) => ({ kop: null, veld, eenheid: null }));

  // De waarde van een veld in een rij, voor bouwlagen en voor elementen.
  type Rij = { waarde: (veld: TabelVeld) => string | number | null };
  const rijen: Rij[] = bouwlagen
    ? peilen.map((p) => ({ waarde: (veld) => (veld === "naam" ? p.naam : veld === "peil" ? p.peil : null) }))
    : bronnen
      .filter((b) => def.waar.every((f) => String(veldWaarde(b, f.veld) ?? "").trim().toLowerCase() === f.waarde.trim().toLowerCase()))
      .map((b) => ({ waarde: (veld) => veldWaarde(b, veld) }));

  const cel = (waarde: string | number | null, eenheid: TabelEenheid) => (waarde === null ? "—" : typeof waarde === "string" ? waarde : w.getal(waarde * FACTOR[eenheid], DECIMALEN[eenheid]));
  for (const k of kolommen) {
    const tekst = TEKST.includes(k.veld);
    const eenheid = k.eenheid ?? standaardEenheid(k.veld);
    uit.koppen.push({ tekst: `${k.kop ?? w.veld[k.veld]}${tekst ? "" : ` (${eenheid})`}`, getal: !tekst });
  }
  for (const t of def.toetsen) {
    uit.koppen.push({ tekst: `${w.eis} ${w.veld[t.veld].toLowerCase()}`, getal: false }, { tekst: w.oordeel, getal: false });
  }
  for (const r of rijen) {
    const cellen = kolommen.map((k) => cel(r.waarde(k.veld), k.eenheid ?? standaardEenheid(k.veld)));
    const oordelen: (boolean | null)[] = [];
    for (const t of def.toetsen) {
      const waarde = r.waarde(t.veld);
      // Een grens die een uitdrukking van het blad is en niet rekende: niet getoetst.
      const goed = t.grens === null ? null : typeof waarde === "number" && vergelijk(waarde, t.op, t.grens);
      oordelen.push(goed);
      cellen.push(`${TEKEN[t.op]} ${t.tekst}`, goed === null ? w.nietGetoetst : goed ? w.voldoet : w.voldoetNiet);
    }
    uit.rijen.push({ cellen, oordelen });
  }
  if (rijen.length === 0) uit.meldingen.push({ soort: "leeg" });
  else if (def.totalen.length > 0) {
    uit.totaal = uit.koppen.map(() => "");
    let gezet = false;
    kolommen.forEach((k, i) => {
      if (!def.totalen.includes(k.veld)) return;
      const eenheid = k.eenheid ?? standaardEenheid(k.veld);
      const som = rijen.reduce((s, r) => s + (typeof r.waarde(k.veld) === "number" ? (r.waarde(k.veld) as number) : 0), 0);
      uit.totaal[i] = cel(som, eenheid);
      gezet = true;
    });
    if (gezet && uit.totaal[0] === "") uit.totaal[0] = w.totaal;
    if (!gezet) uit.totaal = [];
  }
  return uit;
}

const veilig = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** De tabel als html, in de opmaak van de andere tabellen van een blad. */
export function tabelHtml(t: TabelUitkomst): string {
  if (t.koppen.length === 0) return "";
  const kop = t.titel ? `<p class="calc-kosten-kop"><strong>${veilig(t.titel)}</strong></p>` : "";
  const klasse = (i: number) => (t.koppen[i].getal ? ' class="getal"' : "");
  const hoofd = `<tr>${t.koppen.map((k, i) => `<th${klasse(i)}>${veilig(k.tekst)}</th>`).join("")}</tr>`;
  const aantalToetsen = t.rijen[0]?.oordelen.length ?? 0;
  const eerste = t.koppen.length - 2 * aantalToetsen;
  const rijen = t.rijen.map((r) => `<tr>${r.cellen.map((c, i) => {
    // De cel met het oordeel krijgt zijn kleur.
    const nr = i >= eerste && (i - eerste) % 2 === 1 ? (i - eerste - 1) / 2 : -1;
    const oordeel = nr >= 0 ? (r.oordelen[nr] === null ? "" : ` class="calc-modeltabel-${r.oordelen[nr] ? "goed" : "fout"}"`) : klasse(i);
    return `<td${oordeel}>${veilig(c)}</td>`;
  }).join("")}</tr>`).join("");
  const som = t.totaal.length ? `<tr class="som">${t.totaal.map((c, i) => `<td${klasse(i)}>${veilig(c)}</td>`).join("")}</tr>` : "";
  return `${kop}<table class="calc-kosten-tabel"><thead>${hoofd}</thead><tbody>${rijen}${som}</tbody></table>`;
}
