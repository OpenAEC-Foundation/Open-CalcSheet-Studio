/**
 * Teksten, kleuren en getalnotatie die de editor en het rapport van de quickscans delen.
 */
import { useMemo } from "react";
import { kernApi, useKern } from "../kern";
import type { Context, Euro, QuickscanDocument, QuickscanOordeel, QuickscanThema, QuickscanUitkomst, Stage, Voertuig } from "../typen";

export const THEMA_TEKST: Record<QuickscanThema, string> = { stikstof: "Stikstof-quickscan", archeologie: "Archeologische toets", oo: "Quickscan ontplofbare oorlogsresten", bodem: "Bodem-quickscan", ecologie: "Ecologische quickscan" };

export const OORDEEL_TEKST: Record<QuickscanOordeel, string> = {
  geen: "Geen belemmering",
  aandacht: "Aandachtspunt",
  onbekend: "Nog niet bekend",
  onderzoek: "Onderzoek of berekening nodig",
  vergunning: "Vergunning waarschijnlijk",
};

/** Het oordeel voluit; "onderzoek" heet bij stikstof een berekening en bij archeologie onderzoek. */
export function oordeelTekst(oordeel: QuickscanOordeel, thema?: QuickscanThema): string {
  if (oordeel === "onderzoek" && thema === "stikstof") return "Berekening nodig";
  if (oordeel === "onderzoek" && thema === "archeologie") return "Onderzoek nodig";
  if (oordeel === "onderzoek" && thema === "oo") return "Vervolgonderzoek nodig";
  if (oordeel === "onbekend" && thema === "oo") return "Status onbekend";
  if (oordeel === "onderzoek" && thema === "bodem") return "Bodemonderzoek nodig";
  if (oordeel === "aandacht" && thema === "bodem") return "Licht verontreinigd";
  if (oordeel === "onderzoek" && thema === "ecologie") return "Nader onderzoek nodig";
  if (oordeel === "aandacht" && thema === "ecologie") return "Let op";
  return OORDEEL_TEKST[oordeel];
}

/** De korte naam van het oordeel in tabellen; bij stikstof heet onderzoek "berekening". */
export function oordeelKort(oordeel: QuickscanOordeel, thema?: QuickscanThema): string {
  if (thema === "ecologie" && oordeel === "onderzoek") return "nader onderzoek";
  return thema === "stikstof" && oordeel === "onderzoek" ? "berekening" : OORDEEL_KORT[oordeel];
}

export const OORDEEL_KORT: Record<QuickscanOordeel, string> = {
  geen: "geen",
  aandacht: "let op",
  onbekend: "onbekend",
  onderzoek: "onderzoek",
  vergunning: "vergunning",
};

export const OORDEEL_KLEUR: Record<QuickscanOordeel, string> = {
  geen: "#2e9d4f",
  aandacht: "#f9a825",
  onbekend: "#90a4ae",
  onderzoek: "#f39200",
  vergunning: "#e3312d",
};

export const STAGE_TEKST: Record<Stage, string> = {
  V: "Stage V",
  IV: "Stage IV",
  IIIB: "Stage IIIB",
  IIIA: "Stage IIIA",
  II: "Stage II",
  onbekend: "Onbekend (vlootgemiddelde)",
  elektrisch: "Elektrisch",
};

export const VOERTUIG_TEKST: Record<Voertuig, string> = {
  bestelbus: "Bestelbus (tot 3,5 t)",
  lichte_vrachtauto: "Lichte vrachtauto (3,5-10 t)",
  middelzware_vrachtauto: "Middelzware vrachtauto (10-19,5 t)",
  zware_vrachtauto: "Zware vrachtauto (vanaf 19,5 t)",
};

export const EURO_TEKST: Record<Euro, string> = { gemiddeld: "Vlootgemiddelde", euro6: "Euro 6/VI" };

/** Een getal in Nederlandse notatie. */
export function nl(x: number | null | undefined, decimalen = 0): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "—";
  return x.toLocaleString("nl-NL", { minimumFractionDigits: decimalen, maximumFractionDigits: decimalen });
}

export function afstand(m: number): string {
  return m < 1000 ? `${nl(m)} m` : `${nl(m / 1000, 1)} km`;
}

export function datum(d: string): string {
  if (!d) return "";
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" });
}

/** De toets van de quickscan; null zolang de kern laadt of als het document niet leesbaar is. */
export function useQuickscanUitkomst(doc: QuickscanDocument | undefined, context: Context): QuickscanUitkomst | null {
  const klaar = useKern((s) => s.klaar);
  return useMemo(() => {
    if (!klaar || !doc) return null;
    try {
      return kernApi.quickscanToets(doc, context);
    } catch (err) {
      console.error("Toets van de quickscan mislukt:", err);
      return null;
    }
  }, [klaar, doc, context]);
}
