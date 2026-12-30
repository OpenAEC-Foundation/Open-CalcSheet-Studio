/**
 * De invoervelden van een blad zoals de tabel Varianten ze toont: met het label uit het
 * blad en de kop waaronder ze staan. Zuiver, zonder React: scripts/check-varianten.mjs
 * laadt dit in Node.
 */
import { invoerNaarBron, isVerwijzingInvoer, type AstNode } from "@ifc-calc/core";
import { invoervelden, type Invoerveld } from "../bladVersie.ts";

export interface VariantVeld extends Invoerveld {
  /** De naam zoals de uitvoer hem in de taal van de app toont; zonder vertaling gelijk aan `naam`. */
  toonNaam: string;
  /** De uitleg naast het veld in het blad ("hoogte"), of bij een keuzelijst zijn label. */
  label: string;
  /** De kop waaronder het veld in het blad staat; leeg vóór de eerste kop. */
  kop: string;
  /**
   * Een veld dat alleen meedoet onder een keuze (`#if profiel ≡ 28`): die keuze. Vult een
   * variant het veld in, dan zet de tabel de keuze erbij, anders telt de waarde niet mee.
   */
  voorwaarde?: { veld: string; waarde: string };
}

/** `naam ≡ waarde` of `naam == waarde` als voorwaarde van een tak; anders null. */
function leesVoorwaarde(conditie: string): { veld: string; waarde: string } | null {
  const m = /^\s*([\p{L}_][\p{L}\p{N}_]*)\s*(?:≡|==)\s*(-?\d+(?:\.\d+)?|"[^"]*")\s*$/u.exec(conditie);
  return m ? { veld: m[1], waarde: m[2].replace(/^"|"$/g, "") } : null;
}

const zonderHtml = (t: string) => t.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/** Wat na een `?`-veld op dezelfde regel staat: ", hoogte" wordt "hoogte". */
const naastVeld = (t: string) => zonderHtml(t).replace(/^[,;:–—-]\s*/, "");

/**
 * De invoervelden van een ingelezen blad, in de volgorde van het blad, met label en
 * kop. Een naam die twee keer voorkomt, telt één keer (`invoervelden`), met de kop van
 * de eerste keer. Staat hij in meer takken met een ander label ("lengte van de
 * uitkraging", "veld 1"), dan staan die labels er allemaal, één keer.
 */
export function variantVelden(ast: AstNode[], namen: Readonly<Record<string, string>> = {}): VariantVeld[] {
  const extra = new Map<string, { labels: string[]; kop: string; voorwaarde?: { veld: string; waarde: string } | null }>();
  let kop = "";
  // De voorwaarde van de tak waar we nu in staan: alleen de eerste tak van een #if, met naam ≡ waarde.
  let voorwaarde: { veld: string; waarde: string } | null = null;
  const loop = (lijst: AstNode[]) => {
    lijst.forEach((n, i) => {
      if (n.type === "heading") kop = zonderHtml(n.text);
      else if (n.type === "conditional") {
        const buiten = voorwaarde;
        n.branches.forEach((tak, j) => {
          voorwaarde = j === 0 ? leesVoorwaarde(tak.condition) ?? buiten : null;
          loop(tak.body);
        });
        voorwaarde = null;
        loop(n.elseBody);
        voorwaarde = buiten;
      } else if (n.type === "repeat") loop(n.body);
      else if (n.type === "input-prompt" || n.type === "select") {
        const volgende = lijst[i + 1];
        const label =
          n.type === "select"
            ? zonderHtml(n.label)
            : volgende?.type === "text" && volgende.inline
              ? naastVeld(volgende.text)
              : "";
        const al = extra.get(n.name) ?? { labels: [], kop };
        if (label && label !== n.name && !al.labels.includes(label)) al.labels.push(label);
        // Staat het veld onder meer voorwaarden, of ook zonder, dan heeft het er geen.
        al.voorwaarde = al.voorwaarde === undefined
          ? voorwaarde
          : al.voorwaarde && voorwaarde && al.voorwaarde.veld === voorwaarde.veld && al.voorwaarde.waarde === voorwaarde.waarde ? voorwaarde : null;
        extra.set(n.name, al);
      }
    });
  };
  loop(ast);
  const alle = invoervelden(ast);
  const namenVanVelden = new Set(alle.map((v) => v.naam));
  return alle.map((v) => {
    const e = extra.get(v.naam);
    // Alleen een keuze die zelf invoer is: een uitkomst (`gerekend`) kan een variant niet zetten.
    const voorwaarde = e?.voorwaarde && e.voorwaarde.veld !== v.naam && namenVanVelden.has(e.voorwaarde.veld) ? e.voorwaarde : undefined;
    return { ...v, toonNaam: namen[v.naam] ?? v.naam, label: e?.labels.join(" / ") ?? "", kop: e?.kop ?? "", ...(voorwaarde ? { voorwaarde } : {}) };
  });
}

/** De fout van een getal dat twee kanten op kan; de tabel toont er een eigen tekst bij. */
export const DUBBELZINNIG = "dubbelzinnig";

/**
 * Een getal dat een duizendtal of een decimaal kan zijn: 5.000 is in het Nederlands 5000
 * en in het Engels 5; 1.234,5 en 1,234.5 hebben beide tekens. Een invoerveld leest het
 * als decimaal, en dan staat er stil een factor 1000 naast. Daarom weigert een cel het.
 */
function isDubbelzinnig(tekst: string): boolean {
  const getal = tekst.trim().match(/^[-+]?[\d.,]+/)?.[0] ?? "";
  if (getal.includes(".") && getal.includes(",")) return true;
  return /^[-+]?[1-9]\d{0,2}([.,]\d{3})+$/.test(getal);
}

/**
 * Wat iemand in een cel typt of plakt, in de eenheid van het blad: zoals een invoerveld
 * van het blad (Preview.tsx, `invoerNaarBron`), met een eenheid, een komma of een
 * verwijzing naar een ander blad. Een keuzelijst neemt de waarde of de tekst van een
 * keuze. Een dubbelzinnig getal wordt niet opgeslagen.
 */
export function leesCel(veld: Invoerveld, tekst: string): { waarde: string } | { fout: string } {
  const t = tekst.trim();
  if (veld.soort === "keuze") {
    const k = veld.keuzes.find((x) => x.value === t) ?? veld.keuzes.find((x) => x.text.toLowerCase() === t.toLowerCase());
    return k ? { waarde: k.value } : { fout: t };
  }
  if (isVerwijzingInvoer(t)) return { waarde: t };
  if (isDubbelzinnig(t)) return { fout: DUBBELZINNIG };
  return veld.eenheid ? invoerNaarBron(tekst, veld.eenheid, veld.eenheid) : { waarde: tekst };
}
