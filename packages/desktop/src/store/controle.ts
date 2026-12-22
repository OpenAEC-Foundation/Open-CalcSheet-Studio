/**
 * De controles die een eerdere versie van de app bij een blad vastlegde (`openaec::calcsheet::blad::controle`):
 * wie, op welke datum, met welke uitkomst en opmerkingen, en de sha256 van het blad van toen.
 *
 * De app legt geen controles meer vast en toont ze niet. Dit leest ze uit een bestand en
 * schrijft ze ongewijzigd terug, zodat een bestaand project ze bij het opslaan niet verliest.
 */

import type { ControleGegevens } from "@ifc-calc/core";

export type ControleUitkomst = "akkoord" | "opmerkingen" | "afgekeurd";
export const CONTROLE_UITKOMSTEN: readonly ControleUitkomst[] = ["akkoord", "opmerkingen", "afgekeurd"];

export interface BladHash {
  rekentekst: string;
  invoer: string;
  uitkomst: string;
  totaal: string;
}

export interface Registratie {
  id: string;
  controleur: string;
  /** JJJJ-MM-DD. */
  datum: string;
  uitkomst: ControleUitkomst;
  opmerkingen: string;
  /** Vrijgegeven: kan alleen bij akkoord of akkoord met opmerkingen. */
  vrijgegeven: boolean;
  /** Het moment van vastleggen (ISO 8601). */
  tijd: string;
  /** De rekenversie van de bladtekst (bladVersie.ts), ter informatie. */
  rekenversie?: string;
  hash: BladHash;
}

export interface Controle {
  registraties: Registratie[];
}

const isHash = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{64}$/.test(x);

/** Een registratie uit een bestand, nagelezen; wat niet klopt valt weg. */
function leesRegistratie(x: unknown): Registratie | null {
  if (!x || typeof x !== "object") return null;
  const r = x as Record<string, unknown>;
  const h = r.hash as Record<string, unknown> | undefined;
  if (!h || !isHash(h.rekentekst) || !isHash(h.invoer) || !isHash(h.uitkomst) || !isHash(h.totaal)) return null;
  const uitkomst = CONTROLE_UITKOMSTEN.includes(r.uitkomst as ControleUitkomst) ? (r.uitkomst as ControleUitkomst) : null;
  if (!uitkomst || typeof r.controleur !== "string" || typeof r.datum !== "string") return null;
  return {
    id: typeof r.id === "string" && r.id ? r.id : `c-${r.tijd ?? r.datum}`,
    controleur: r.controleur,
    datum: r.datum,
    uitkomst,
    opmerkingen: typeof r.opmerkingen === "string" ? r.opmerkingen : "",
    // Een afgekeurd blad is nooit vrijgegeven, ook niet als het bestand dat zegt.
    vrijgegeven: r.vrijgegeven === true && uitkomst !== "afgekeurd",
    tijd: typeof r.tijd === "string" ? r.tijd : "",
    ...(typeof r.rekenversie === "string" ? { rekenversie: r.rekenversie } : {}),
    hash: { rekentekst: h.rekentekst, invoer: h.invoer, uitkomst: h.uitkomst, totaal: h.totaal },
  };
}

/** De controle van een blad uit een bestand of de bewaarde staat; zonder registraties: undefined. */
export function leesControle(x: unknown): Controle | undefined {
  const lijst = (x as { registraties?: unknown } | undefined)?.registraties;
  if (!Array.isArray(lijst)) return undefined;
  const registraties = lijst.map(leesRegistratie).filter((r): r is Registratie => r !== null);
  return registraties.length ? { registraties } : undefined;
}

/** Voor het bestand (core: ControleGegevens). */
export function controleVoorBestand(c: Controle): ControleGegevens {
  return { registraties: c.registraties.map((r) => ({ ...r })) };
}
