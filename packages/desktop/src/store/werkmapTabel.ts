import type { CapturedCellFormat, SelectionFormatting, WorkbookHandle } from "@betteroffice/xlsx";
import { adres, ontleedBereik } from "../components/calc/spreadsheetLogica.ts";

type TabelKern = Pick<WorkbookHandle, "cellRect" | "captureFormat" | "selectionFormatting" | "mergedRanges">;

const veilig = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const kleur = (s?: string) => s && /^#[0-9a-f]{6}$/i.test(s) ? s : undefined;

function celStijl(f: SelectionFormatting, rand: CapturedCellFormat["border"] | undefined, getal: boolean, breedte: number) {
  const stijl = ["border:none", "background:white", "color:black"];
  const punten = f.fontSize && f.fontSize > 0 ? f.fontSize : 11;
  stijl.push(`font-size:min(${punten}pt,${100 * punten * 96 / (72 * breedte)}cqw)`, "padding:0 0.15em");
  if (kleur(f.fillColor)) stijl.push("background:" + f.fillColor);
  if (kleur(f.textColor)) stijl.push("color:" + f.textColor);
  stijl.push("font-weight:" + (f.bold ? "bold" : "normal"));
  if (f.italic) stijl.push("font-style:italic");
  stijl.push("text-align:" + (f.horizontalAlignment ?? (getal ? "right" : "left")));
  if (f.verticalAlignment) stijl.push("vertical-align:" + f.verticalAlignment);
  stijl.push("white-space:" + (f.textWrapping === "wrap" ? "pre-wrap" : "pre"), "overflow:hidden");
  for (const kant of ["top", "bottom", "left", "right"] as const) {
    const lijn = rand?.[kant];
    if (!lijn) continue;
    const dikte = lijn.style === "Thick" || lijn.style === "Double" ? 3 : lijn.style.startsWith("Medium") ? 2 : 1;
    const soort = /dash/i.test(lijn.style) ? "dashed" : lijn.style === "Dotted" ? "dotted" : lijn.style === "Double" ? "double" : "solid";
    const rgb = typeof lijn.color === "object" && lijn.color && "Rgb" in lijn.color ? kleur("#" + lijn.color.Rgb.slice(-6)) : undefined;
    stijl.push(`border-${kant}:${dikte}px ${soort} ${rgb ?? kleur(f.borderColor) ?? "black"}`);
  }
  return stijl.join(";");
}

/** HTML blijft doorzoekbaar en bewaart de celstructuur bij opslaan en afdrukken. */
export function werkmapTabel(wb: TabelKern, blad: number, a1: string, tekst: string[][], getallen: boolean[][]): string {
  const gebied = ontleedBereik(a1);
  if (!gebied || !tekst.length) return "";
  const { top, bottom, left, right } = gebied;
  const kolommen = right - left + 1;
  const maten = Array.from({ length: kolommen }, (_, i) => wb.cellRect(blad, top, left + i).w);
  const totaal = maten.reduce((a, b) => a + b, 0) || 1;
  const kolomgroep = maten.map(w => `<col style="width:${100 * w / totaal}%">`).join("");
  const samengevoegd = new Map<number, string>();
  for (const { start, end } of wb.mergedRanges(blad, a1)) {
    const boven = Math.max(top, start.row), links = Math.max(left, start.col);
    const onder = Math.min(bottom, end.row), rechts = Math.min(right, end.col);
    for (let r = boven; r <= onder; r++) for (let k = links; k <= rechts; k++) {
      samengevoegd.set((r - top) * kolommen + k - left, r === boven && k === links
        ? ` rowspan="${onder - boven + 1}" colspan="${rechts - links + 1}"` : "");
    }
  }
  const opmaak = wb.captureFormat(blad, a1);
  const rijen = tekst.map((rij, r) => {
    const cellen = rij.map((waarde, k) => {
      const index = r * kolommen + k;
      const span = samengevoegd.get(index);
      if (span === "") return "";
      const f = wb.selectionFormatting(blad, adres({ row: top + r, col: left + k }));
      const rand = (opmaak.formats[index] as CapturedCellFormat | undefined)?.border;
      return `<td${span ?? ""} style="${celStijl(f, rand, getallen[r]?.[k], totaal)}">${veilig(waarde).replace(/\r?\n/g, "<br>")}</td>`;
    });
    return `<tr>${cellen.join("")}</tr>`;
  });
  return `<table class="werkmap-tabel" style="width:100%;table-layout:fixed;border-collapse:collapse"><colgroup>${kolomgroep}</colgroup><tbody>${rijen.join("")}</tbody></table>\n`;
}
