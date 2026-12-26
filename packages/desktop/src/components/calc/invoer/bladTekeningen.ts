/**
 * De tekeningen van een blad die in het invoerscherm als invoer dienen (BladBeeld.tsx).
 *
 * Het blad levert de tekening zelf, zodat elke module er een kan hebben:
 *   @3d   met een maatlijn of een los getal: `maat 0 0 0 {{L}} 0 0 L`, `veld 0 0 {{H}} H`
 *         (packages/core/src/drieD.ts);
 *   @svg  met `data-invoer="L"` op de tekst bij de maat, en desgewenst een naam voor het
 *         tabje op de tekening zelf: `<svg data-titel="Aanzicht" …>`. Met `data-tabel` erbij is
 *         het een tabel: elk getal staat dan zonder naam in zijn cel, in de letter van de tekening.
 * Elke maat waarvan de naam een invoerveld van het blad is, wordt aanklikbaar.
 */

export interface BladTekening {
  soort: "3d" | "svg";
  /** De naam op het tabje; leeg: de app noemt hem zelf. */
  titel: string;
  html: string;
}

/** Heeft deze uitwerking een tekening met maten van invoervelden? Zonder de html in te lezen. */
export function heeftBladBeeld(html: string): boolean {
  return html.includes("data-invoer=") || (html.includes("calc-3d") && html.includes("&quot;invoer&quot;:"));
}

/** De tekeningen met maten, op volgorde van het blad, een ruimtelijk beeld voorop. `doc`: de ingelezen uitwerking. */
export function bladTekeningen(doc: ParentNode): BladTekening[] {
  const uit: BladTekening[] = [];
  for (const el of doc.querySelectorAll<HTMLElement>(".calc-3d, svg")) {
    if (el.matches(".calc-3d")) {
      if ((el.getAttribute("data-scene") ?? "").includes('"invoer":')) uit.push({ soort: "3d", titel: "", html: el.outerHTML });
    } else if (el.querySelector("[data-invoer]")) {
      uit.push({ soort: "svg", titel: el.getAttribute("data-titel") ?? "", html: el.outerHTML });
    }
  }
  return [...uit.filter((t) => t.soort === "3d"), ...uit.filter((t) => t.soort === "svg")];
}

export interface Plek {
  invoer: string;
  tekst: string;
  x: number;
  y: number;
  /** Een cel in een tabel: de lettergrootte in beeld. Hij blijft op zijn plek en toont alleen het getal. */
  cel?: number;
}

/** Een maat op zijn plek in beeld; `ax`, `ay`: het punt waar hij bij hoort, als hij daarnaast staat. */
export interface GezettePlek extends Plek {
  ax: number;
  ay: number;
}

/** De hoogte van een maat in beeld, en ongeveer de breedte per teken. */
const REGEL = 19;
const TEKEN = 6.2;

interface Kader { x0: number; y0: number; x1: number; y1: number }

/**
 * Zet elke maat op de vrije plek die het dichtst bij zijn punt ligt, binnen het vak en niet
 * over een andere maat of over `bezet` (de knoppen): bij het draaien van een ruimtelijk
 * beeld komen maatlijnen achter elkaar te liggen.
 */
export function schuifUit(plekken: readonly Plek[], vak: { b: number; h: number }, bezet: readonly Kader[] = []): GezettePlek[] {
  const klem = (w: number, lo: number, hi: number) => Math.min(Math.max(w, lo), Math.max(lo, hi));
  const vol: Kader[] = [...bezet];
  const gezet: GezettePlek[] = [];
  for (const p of plekken) {
    if (p.cel) {
      gezet.push({ ...p, ax: p.x, ay: p.y });
      continue;
    }
    const half = (p.tekst.length * TEKEN) / 2 + 3;
    const op = (x: number, y: number) => ({ x: klem(x, half, vak.b - half), y: klem(y, REGEL / 2, vak.h - REGEL / 2) });
    const kader = (q: { x: number; y: number }): Kader => ({ x0: q.x - half, x1: q.x + half, y0: q.y - REGEL / 2, y1: q.y + REGEL / 2 });
    const vrij = (q: { x: number; y: number }) => {
      const k = kader(q);
      return vol.every((v) => k.x1 <= v.x0 || k.x0 >= v.x1 || k.y1 <= v.y0 || k.y0 >= v.y1);
    };
    let plek = op(p.x, p.y);
    zoek: for (let r = 0; r < Math.max(vak.b, vak.h); r += 6) {
      for (let k = 0; k < 16; k++) {
        const q = op(p.x + r * Math.cos((k * Math.PI) / 8), p.y + r * Math.sin((k * Math.PI) / 8));
        if (vrij(q)) { plek = q; break zoek; }
      }
    }
    vol.push(kader(plek));
    gezet.push({ ...p, ax: p.x, ay: p.y, x: plek.x, y: plek.y });
  }
  return gezet;
}

/** Zoveel decimalen als het getal in het blad heeft, hooguit drie. */
export function decimalenVan(waarde: string): number {
  return Math.min(3, waarde.replace(",", ".").split(".")[1]?.length ?? 0);
}
