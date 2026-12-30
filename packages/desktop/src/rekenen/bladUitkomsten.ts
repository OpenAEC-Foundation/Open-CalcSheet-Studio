/**
 * De uitkomsten van een rekenblad, om een invoerveld van een ander blad eraan te koppelen
 * (invoer/InvoerPaneel.tsx, de kiezer achter het koppelknopje). Het veld krijgt dan
 * `#2.L` als waarde: de kern neemt L uit blad 2 over en rekent het om naar de eenheid van
 * het veld (rekenen/verwijzingen.ts, docs/rekentaal.md).
 *
 * Het blad wordt hier één keer doorgerekend, met zijn eigen invoer en zijn eigen
 * verwijzingen, zonder Open FEM Studio: een uitkomst die daarop wacht, staat er nog niet.
 * Wat telt, is wat het blad laat zien: elke toekenning en elke getoonde waarde, de
 * invoervelden erbij. Een uitkomst die geen getal is (een tekst, een matrix), valt weg.
 */
import { evaluateMetScope, invoerNaarBron, parse, type EvalOpties } from "@ifc-calc/core";
import { knopen } from "../components/calc/bladLezen.ts";
import { isPdfBlad } from "../store/pdfBijlage.ts";
import { isRequirementsBlad, isSpreadsheetBlad } from "../store/spreadsheetBlad.ts";
import { isMarkdownBlad } from "../store/markdownBlad.ts";
import { isGraafBlad } from "../store/graafBlad.ts";
import { isEisenBlad } from "../store/eisenBlad.ts";
import { isTekenBlad } from "../store/tekenBlad.ts";
import { isJupyterBlad } from "../store/jupyterBlad.ts";
import { isMarimoBlad } from "../store/marimoBlad.ts";
import { scopeMetVerwijzingen, verwezenBladen } from "./verwijzingen.ts";

/** Een uitkomst van een blad: de naam, de getoonde waarde en eenheid. */
export interface BladUitkomst {
  naam: string;
  /** Het getal in de getoonde eenheid. */
  waarde: number;
  /** De eenheid zoals het blad hem toont (`m`, `kN/m^2`); leeg zonder eenheid. */
  eenheid: string;
  /** Een invoerveld van dat blad, geen uitkomst van een formule. */
  invoer: boolean;
}

interface BladLike {
  id: string;
  ref?: string;
  naam: string;
  templateId?: string;
  source: string;
  waarden: Record<string, string>;
  xlsx?: { data: string };
}

/** Een rekenblad met een kenmerk: een blad met uitkomsten om aan te koppelen. */
export function isKoppelBron(e: BladLike): boolean {
  if (!e.ref || typeof e.source !== "string" || !e.source.trim()) return false;
  return ![isPdfBlad, isSpreadsheetBlad, isRequirementsBlad, isMarkdownBlad, isGraafBlad, isEisenBlad, isTekenBlad, isJupyterBlad, isMarimoBlad].some((is) => is(e));
}

/**
 * Verwijst `blad` (via via) naar `doel`? Dan zou een koppeling van `doel` naar `blad` een
 * kring maken, en die rekent niet.
 */
export function verwijstNaar(blad: BladLike, doelRef: string, alle: readonly BladLike[]): boolean {
  return verwezenBladen(blad.source, blad.waarden, alle).some((b) => b.ref === doelRef);
}

/** De getoonde uitkomsten van een blad, in de volgorde van het blad; elke naam één keer, de laatste telt. */
export function uitkomstenVan(blad: BladLike, alle: readonly BladLike[], scope: Record<string, unknown>, evalOpties: EvalOpties = {}): BladUitkomst[] {
  try {
    const opties = { eenheden: (evalOpties.eigenEenheden ?? []).map((e) => e.naam) };
    const bladen = verwezenBladen(blad.source, blad.waarden, alle);
    const metVerwijzingen = scopeMetVerwijzingen(blad.source, blad.waarden, scope, bladen, opties, evalOpties);
    const { nodes } = evaluateMetScope(parse(blad.source, opties), blad.waarden, metVerwijzingen, evalOpties);
    const uit = new Map<string, BladUitkomst>();
    for (const n of knopen(nodes)) {
      if ((n.type === "assignment" || n.type === "var-display") && !n.matrix) {
        const w = typeof n.waarde === "number" ? n.waarde : parseFloat(String(n.result).replace(",", "."));
        if (!Number.isFinite(w)) continue;
        uit.delete(n.name);
        uit.set(n.name, { naam: n.name, waarde: w, eenheid: (n.unit ?? "").trim(), invoer: false });
      } else if (n.type === "input-prompt" && !uit.has(n.name)) {
        const tekst = (n.currentValue?.trim() || n.standaard || "").replace(",", ".");
        const w = parseFloat(tekst);
        if (Number.isFinite(w) && !tekst.startsWith("#")) uit.set(n.name, { naam: n.name, waarde: w, eenheid: (n.toonEenheid ?? n.unit ?? "").trim(), invoer: true });
      }
    }
    // Een naam die de kern zelf maakt (een verwijzing, een celkoppeling) is geen uitkomst om aan te koppelen.
    return [...uit.values()].filter((u) => !u.naam.startsWith("ref__") && !u.naam.startsWith("cel__"));
  } catch {
    return [];
  }
}

/**
 * De waarde van een uitkomst in de eenheid van het veld, als tekst (`12000` voor 12 m in
 * een veld in mm), of `null` als de eenheid niet past. Een veld zonder eenheid neemt
 * alleen een uitkomst zonder eenheid.
 */
export function inVeldEenheid(u: BladUitkomst, veldEenheid: string): string | null {
  const veld = veldEenheid.trim();
  if (!veld) return u.eenheid ? null : String(u.waarde);
  if (!u.eenheid) return null;
  const r = invoerNaarBron(`${u.waarde} ${u.eenheid}`, veld, veld);
  return "waarde" in r ? r.waarde : null;
}
