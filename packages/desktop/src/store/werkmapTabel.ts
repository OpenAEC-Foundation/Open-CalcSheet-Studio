/**
 * Een werkmapbereik als html-tabel met de opmaak van de werkmap (store/werkmapBereik.ts):
 * samengevoegde cellen, kolombreedtes in verhouding, rijhoogtes, achtergrond, letter,
 * randen, uitlijning, inspringen, terugloop en de getalnotatie met haar kleur.
 * Verborgen rijen en kolommen blijven weg. De tabel is nooit breder dan in de werkmap
 * en krimpt als geheel, met de letter mee, als het vel smaller is.
 *
 * Alles uit de werkmap wordt gecontroleerd voor het in de html komt: tekst wordt
 * ontsnapt, een kleur is `#rrggbb`, een lettertype alleen letters en cijfers, en de
 * maten zijn getallen.
 */
import type { CapturedCellFormat, CapturedColor, SelectionFormatting, WorkbookHandle } from "@betteroffice/xlsx";
import { adres, ontleedBereik } from "../components/calc/spreadsheetLogica.ts";

type TabelKern = Pick<WorkbookHandle, "cellRect" | "captureFormat" | "selectionFormatting" | "mergedRanges">;

/** Wat de werkmap van de waarde in een cel weet. */
export interface CelWaarde {
  kind: string;
  value?: unknown;
}

const veilig = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const kleur = (s?: string) => (s && /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : undefined);
const maat = (n: number) => Math.round(n * 1000) / 1000;

/** De pixels van de werkmap in punten. */
const PT_PER_PX = 0.75;
const PUNTEN_PER_MM = 72 / 25.4;

const KANTEN = ["top", "right", "bottom", "left"] as const;
type Kant = (typeof KANTEN)[number];
type Randen = CapturedCellFormat["border"];

/** De kleur van een rand: een vaste kleur uit de cel zelf, anders wat de werkmap voor de cel oplost. */
function randKleur(c: CapturedColor | null | undefined, opgelost: string | undefined): string {
  const rgb = typeof c === "object" && c && "Rgb" in c ? kleur(`#${c.Rgb.slice(-6)}`) : undefined;
  return rgb ?? (c && c !== "Auto" ? kleur(opgelost) : undefined) ?? "#000000";
}

function randStijl(kant: Kant, lijn: NonNullable<Randen[Kant]>, opgelost: string | undefined): string {
  const s = String(lijn.style);
  const dik = s === "Thick" || s === "Double" ? "3px" : s.startsWith("Medium") || s === "SlantDashDot" ? "2px" : s === "Hair" ? "0.5px" : "1px";
  const soort = s === "Double" ? "double" : s === "Dotted" ? "dotted" : /dash/i.test(s) ? "dashed" : "solid";
  return `border-${kant}:${dik} ${soort} ${randKleur(lijn.color, opgelost)}`;
}

/** De kleuren die een getalnotatie bij naam kan noemen. */
const NOTATIEKLEUREN: Record<string, string> = {
  black: "#000000", blue: "#0000ff", cyan: "#00ffff", green: "#008000",
  magenta: "#ff00ff", red: "#ff0000", white: "#ffffff", yellow: "#ffff00",
};

/**
 * De kleur die de getalnotatie aan deze waarde geeft, zoals `#,##0;[Red]-#,##0`: het
 * eerste deel voor positief, het tweede voor negatief, het derde voor nul.
 */
export function notatieKleur(patroon: string | undefined, getal: number): string | undefined {
  if (!patroon) return undefined;
  // Tekst tussen aanhalingstekens en ontsnapte tekens kunnen een `;` bevatten.
  const delen = patroon.replace(/"[^"]*"|\\./g, "").split(";");
  const deel = getal < 0 ? delen[1] ?? delen[0] : getal === 0 ? delen[2] ?? delen[0] : delen[0];
  const naam = /\[(black|blue|cyan|green|magenta|red|white|yellow)\]/i.exec(deel ?? "");
  return naam ? NOTATIEKLEUREN[naam[1].toLowerCase()] : undefined;
}

/** De uitlijning; "algemeen" hangt van de waarde af: getallen rechts, ja/nee en fouten in het midden. */
function uitlijning(h: CapturedCellFormat["alignment"]["h"] | undefined, waarde: CelWaarde | undefined): string {
  switch (h) {
    case "Left": case "Fill": return "left";
    case "Center": case "CenterContinuous": case "Distributed": return "center";
    case "Right": return "right";
    case "Justify": return "justify";
    default: return waarde?.kind === "number" ? "right" : waarde?.kind === "boolean" || waarde?.kind === "error" ? "center" : "left";
  }
}

/** HTML blijft doorzoekbaar en bewaart de celstructuur bij opslaan en afdrukken. */
export function werkmapTabel(wb: TabelKern, blad: number, a1: string, tekst: string[][], waarden: CelWaarde[][]): string {
  const gebied = ontleedBereik(a1);
  if (!gebied || !tekst.length) return "";
  const { top, bottom, left, right } = gebied;
  const kolommen = right - left + 1;
  const breedtes = Array.from({ length: kolommen }, (_, k) => wb.cellRect(blad, top, left + k).w);
  const hoogtes = tekst.map((_, r) => wb.cellRect(blad, top + r, left).h);
  // Verborgen rijen en kolommen hebben geen maat.
  const zichtbaar = breedtes.flatMap((w, k) => (w > 0 ? [k] : []));
  const rijNummers = hoogtes.flatMap((h, r) => (h > 0 ? [r] : []));
  if (!zichtbaar.length || !rijNummers.length) return "";
  const totaal = zichtbaar.reduce((a, k) => a + breedtes[k], 0);
  /** Een maat in pixels van de werkmap als deel van de beschikbare breedte, met haar grootte als bovengrens. */
  const mee = (px: number) => `min(${maat(px * PT_PER_PX)}pt,${maat((100 * px) / totaal)}cqw)`;

  const opmaak = wb.captureFormat(blad, a1).formats as CapturedCellFormat[];
  const vorm = (r: number, k: number) => opmaak[r * kolommen + k];
  const leeg = (r: number, k: number) => (tekst[r]?.[k] ?? "").trim() === "";

  /** Per samengevoegd vak: linksboven het bereik, de vakken die het bedekt `null`. */
  const vakken = new Map<number, { r1: number; r2: number; k1: number; k2: number } | null>();
  const voegSamen = (r1: number, r2: number, k1: number, k2: number) => {
    const rs = rijNummers.filter((r) => r >= r1 && r <= r2);
    const ks = zichtbaar.filter((k) => k >= k1 && k <= k2);
    if (!rs.length || !ks.length) return;
    for (const r of rs) for (const k of ks) vakken.set(r * kolommen + k, null);
    vakken.set(rs[0] * kolommen + ks[0], { r1, r2, k1, k2 });
  };
  for (const { start, end } of wb.mergedRanges(blad, a1)) {
    voegSamen(Math.max(top, start.row) - top, Math.min(bottom, end.row) - top, Math.max(left, start.col) - left, Math.min(right, end.col) - left);
  }
  // "Centreren over selectie": de tekst loopt over de lege cellen erna met dezelfde uitlijning.
  const doorlopend = (r: number, k: number) => vorm(r, k)?.alignment.h === "CenterContinuous" && !vakken.has(r * kolommen + k);
  for (const r of rijNummers) {
    for (let k = 0; k < kolommen; k++) {
      if (leeg(r, k) || !doorlopend(r, k)) continue;
      let eind = k;
      while (eind + 1 < kolommen && leeg(r, eind + 1) && doorlopend(r, eind + 1)) eind++;
      if (eind > k) voegSamen(r, r, k, eind);
    }
  }

  const cel = (r: number, k: number): string => {
    const vak = vakken.get(r * kolommen + k);
    if (vak === null) return "";
    // De tekst van een samengevoegd vak staat linksboven, ook als die rij of kolom verborgen is.
    const br = vak?.r1 ?? r, bk = vak?.k1 ?? k;
    const er = vak?.r2 ?? r, ek = vak?.k2 ?? k;
    const span = vak
      ? ` rowspan="${rijNummers.filter((n) => n >= br && n <= er).length}" colspan="${zichtbaar.filter((n) => n >= bk && n <= ek).length}"`
      : "";
    const f: SelectionFormatting = wb.selectionFormatting(blad, adres({ row: top + br, col: left + bk }));
    const c = vorm(br, bk);
    const waarde = waarden[br]?.[bk];
    const inhoud = tekst[br]?.[bk] ?? "";
    const punten = Number.isFinite(f.fontSize) && f.fontSize! > 0 ? f.fontSize! : 11;
    const letterPx = punten / PT_PER_PX;
    const uit = uitlijning(c?.alignment.h, waarde);
    const terugloop = c?.alignment.wrap_text === true || c?.alignment.h === "Justify";
    const hoogte = rijNummers.filter((n) => n >= br && n <= er).reduce((a, n) => a + hoogtes[n], 0);
    // Tekst zonder terugloop loopt door in een lege cel ernaast en wordt bij een volle afgebroken.
    const verder = zichtbaar.find((n) => n > ek);
    const knippen = !terugloop && waarde?.kind !== "number" && verder !== undefined && !leeg(br, verder);

    const stijl = ["border:none", "box-sizing:border-box", `height:${mee(hoogte)}`, "padding:0 0.2em", "line-height:1.25"];
    stijl.push(`font-size:min(${punten}pt,${maat((100 * letterPx) / totaal)}cqw)`);
    const letter = f.fontFamily && /^[\p{L}\p{N} _-]{1,40}$/u.test(f.fontFamily) ? `'${f.fontFamily}',` : "";
    stijl.push(`font-family:${letter}Carlito,Arial,sans-serif`);
    stijl.push(`background-color:${kleur(f.fillColor) ?? "#ffffff"}`);
    const getalKleur = waarde?.kind === "number" ? notatieKleur(f.numberFormatPattern, Number(waarde.value)) : undefined;
    stijl.push(`color:${getalKleur ?? kleur(f.textColor) ?? "#000000"}`);
    stijl.push(`font-weight:${f.bold ? "bold" : "normal"}`);
    if (f.italic) stijl.push("font-style:italic");
    const strepen = [c?.font.underline ? "underline" : "", f.strikethrough || c?.font.strike ? "line-through" : ""].filter(Boolean);
    if (strepen.length) stijl.push(`text-decoration:${strepen.join(" ")}`);
    stijl.push(`text-align:${uit}`);
    stijl.push(`vertical-align:${f.verticalAlignment === "top" || f.verticalAlignment === "middle" ? f.verticalAlignment : "bottom"}`);
    const inspring = Math.min(15, Math.max(0, Number((c?.alignment as { indent?: number | null } | undefined)?.indent) || 0));
    if (inspring) stijl.push(`padding-${uit === "right" ? "right" : "left"}:${maat(0.2 + inspring * 0.8)}em`);
    stijl.push(`white-space:${terugloop ? "pre-wrap" : "pre"}`, "overflow-wrap:normal", "word-break:normal", `overflow:${knippen ? "hidden" : "visible"}`);
    // De randen van een samengevoegd vak staan op de cellen langs zijn rand.
    const randVan: Record<Kant, Randen | undefined> = { top: c?.border, left: c?.border, right: vorm(br, ek)?.border, bottom: vorm(er, bk)?.border };
    for (const kant of KANTEN) {
      const lijn = randVan[kant]?.[kant];
      if (lijn) stijl.push(randStijl(kant, lijn, f.borderColor));
    }
    return `<td${span} data-pt="${maat(punten)}" style="${veilig(stijl.join(";"))}">${veilig(inhoud).replace(/\r?\n/g, "<br>")}</td>`;
  };

  const kolomgroep = zichtbaar.map((k) => `<col style="width:${maat((100 * breedtes[k]) / totaal)}%">`).join("");
  const rijen = rijNummers.map((r) => `<tr>${zichtbaar.map((k) => cel(r, k)).join("")}</tr>`);
  const breedte = maat(totaal * PT_PER_PX);
  return `<table class="werkmap-tabel" data-mm="${maat(breedte / PUNTEN_PER_MM)}" style="width:100%;max-width:${breedte}pt;table-layout:fixed;border-collapse:collapse"><colgroup>${kolomgroep}</colgroup><tbody>${rijen.join("")}</tbody></table>\n`;
}
